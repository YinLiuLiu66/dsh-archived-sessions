/**
 * Host half of dsh-archived-sessions-plugin.
 *
 * DSH's session persistence seam deliberately has no delete API. This plugin
 * closes that gap for the shipped JSONL backend while keeping every registry
 * mutation on the official WorkspaceRegistry API. The browser only ever sends
 * a session id; all safety checks and path resolution happen here.
 */

import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { isSessionId, sessionDirectoryFromLocation } from './lib/safety.js'
import { probeSessionLock } from './lib/lock.js'
import {
  attachmentStoragePaths,
  collectAttachmentIds,
  isAttachmentId,
} from './lib/attachments.js'

export const inject = [
  'workspaceRegistry',
  'sessionPersistence',
  'sessionQuery',
  'connection',
  'sessions',
  'agents',
]

const ROUTE_PREFIX = '/api/archived-sessions'
const LIST_ROUTE = `${ROUTE_PREFIX}/list`
const PREVIEW_ROUTE = `${ROUTE_PREFIX}/attachment-preview`
const DELETE_ROUTE = `${ROUTE_PREFIX}/delete`
const LIST_CONCURRENCY = 4
const ATTACHMENT_SCAN_CONCURRENCY = 4

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function projectionCachePath(id) {
  return path.join(dshHome(), 'storages', 'session_projcache', 'sessions', `${id}.json`)
}

function rewindSnapshotPath(id) {
  return path.join(dshHome(), 'rewind-snapshots', id)
}

function archivedIds(ctx) {
  const current = ctx.workspaceRegistry.archivedSessionIds
  return [...new Set(Array.from(current, (id) => String(id)))]
}

function fail(code, message, details) {
  return {
    ok: false,
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
    },
  }
}

function success(data) {
  return { ok: true, data }
}

function readJson(request) {
  return request
    .json()
    .then((value) => (value && typeof value === 'object' ? value : null))
    .catch(() => null)
}

async function mapLimit(items, limit, work) {
  const results = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next
      next += 1
      results[index] = await work(items[index], index)
    }
  })
  await Promise.all(workers)
  return results
}

async function pathExists(target) {
  try {
    await fs.lstat(target)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
}

/**
 * Measure all regular files below a session-owned directory without following
 * symlinks. `modifiedAt` uses the newest file mtime as the best available
 * "last write" signal (old archived sessions may have no prompt timestamp).
 */
async function directoryFootprint(root) {
  let bytes = 0
  let modifiedAt = 0
  const pending = [root]
  while (pending.length > 0) {
    const directory = pending.pop()
    const entries = await fs.readdir(directory, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(directory, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        pending.push(full)
        continue
      }
      if (!entry.isFile()) continue
      const stat = await fs.lstat(full)
      bytes += stat.size
      if (stat.mtimeMs > modifiedAt) modifiedAt = stat.mtimeMs
    }
  }
  return { bytes, modifiedAt: modifiedAt > 0 ? modifiedAt : null }
}

async function fileFootprint(target) {
  try {
    const stat = await fs.lstat(target)
    if (stat.isFile()) return stat.size
    if (stat.isDirectory()) return (await directoryFootprint(target)).bytes
    return 0
  } catch (error) {
    if (error?.code === 'ENOENT') return 0
    throw error
  }
}

function workspaceBySession(ctx, archivedSet) {
  const map = new Map()
  for (const workspace of ctx.workspaceRegistry.list()) {
    let ids
    try {
      ids = workspace.sessionIds
    } catch {
      continue
    }
    for (const id of ids ?? []) {
      if (archivedSet.has(String(id))) {
        map.set(String(id), { id: String(workspace.id), title: workspace.title })
      }
    }
  }
  return map
}

/**
 * Distinguish an Agent that is actually running a turn from one that is merely
 * still loaded in this DSH process. Both hold the session write handle, so
 * both block deletion; only the running one is "in use" in the UI's sense.
 */
function loadState(ctx, id) {
  const agent = ctx.agents.get(id)
  const session = ctx.sessions.get(id)
  if (agent?.status === 'running') return 'running'
  if (agent !== undefined || session !== undefined) return 'loaded'
  return null
}

function emptyRow(id, workspace) {
  return {
    id,
    title: null,
    workspace,
    createdAt: null,
    modifiedAt: null,
    logBytes: 0,
    projectionCacheBytes: 0,
    rewindSnapshotBytes: 0,
    totalBytes: 0,
    state: 'ready',
    reason: null,
  }
}

async function describeArchivedSession(ctx, id, workspace) {
  const row = emptyRow(id, workspace)

  let snapshot
  try {
    snapshot = await ctx.sessionPersistence.stat(id)
  } catch (error) {
    console.error(`[archived-sessions] sessionPersistence.stat(${id}) failed`, error)
    return { ...row, state: 'error', reason: 'stat-failed' }
  }
  if (snapshot === undefined) {
    return { ...row, state: 'missing', reason: 'missing' }
  }

  row.createdAt = snapshot.header?.createdAt ?? null
  try {
    const title = await ctx.sessionQuery.readTitle(id)
    row.title = title?.title ?? null
  } catch (error) {
    console.error(`[archived-sessions] readTitle(${id}) failed`, error)
  }

  const location = sessionDirectoryFromLocation(id, snapshot.location)
  if (location === null) {
    return {
      ...row,
      state: snapshot.location === undefined ? 'missing' : 'error',
      reason: snapshot.location === undefined ? 'missing' : 'unsupported-layout',
    }
  }

  let footprint
  try {
    footprint = await directoryFootprint(location.dir)
  } catch (error) {
    if (error?.code === 'ENOENT') return { ...row, state: 'missing', reason: 'missing' }
    console.error(`[archived-sessions] measuring ${location.dir} failed`, error)
    return { ...row, state: 'error', reason: 'stat-failed' }
  }
  row.logBytes = footprint.bytes
  row.modifiedAt = footprint.modifiedAt

  try {
    row.projectionCacheBytes = await fileFootprint(projectionCachePath(id))
    row.rewindSnapshotBytes = await fileFootprint(rewindSnapshotPath(id))
  } catch (error) {
    console.error(`[archived-sessions] measuring sidecars of ${id} failed`, error)
  }
  row.totalBytes = row.logBytes + row.projectionCacheBytes + row.rewindSnapshotBytes

  const loaded = loadState(ctx, id)
  if (loaded === 'running') {
    return { ...row, state: 'blocked', reason: 'live' }
  }
  if (loaded === 'loaded') {
    return { ...row, state: 'blocked', reason: 'loaded' }
  }

  const lock = await probeSessionLock(path.join(location.dir, 'session.lock'))
  if (lock.state === 'locked') {
    return { ...row, state: 'blocked', reason: 'locked' }
  }
  if (lock.state === 'unknown') {
    return { ...row, state: 'blocked', reason: 'lock-check-unavailable' }
  }

  return row
}

async function listArchived(ctx) {
  let ids
  try {
    ids = archivedIds(ctx)
  } catch (error) {
    return fail('REGISTRY_UNAVAILABLE', `无法读取归档列表：${String(error?.message || error)}`)
  }

  let workspacesBySession
  try {
    workspacesBySession = workspaceBySession(ctx, new Set(ids))
  } catch (error) {
    return fail('REGISTRY_UNAVAILABLE', `无法读取工作区：${String(error?.message || error)}`)
  }

  const rows = await mapLimit(ids, LIST_CONCURRENCY, async (id) => {
    try {
      return await describeArchivedSession(ctx, id, workspacesBySession.get(id) ?? null)
    } catch (error) {
      console.error(`[archived-sessions] listing ${id} failed`, error)
      return { ...emptyRow(id, workspacesBySession.get(id) ?? null), state: 'error', reason: 'internal' }
    }
  })

  rows.sort((left, right) => (right.modifiedAt ?? 0) - (left.modifiedAt ?? 0))
  let readyCount = 0
  let reclaimableBytes = 0
  for (const row of rows) {
    if (row.state !== 'ready') continue
    readyCount += 1
    reclaimableBytes += row.totalBytes
  }

  return success({
    generatedAt: Date.now(),
    rows,
    counts: { archived: rows.length, ready: readyCount, reclaimableBytes },
  })
}

async function clearWorkspaceReferences(ctx, id) {
  const registry = ctx.workspaceRegistry
  if (registry.archivedSessionIds.includes(id)) {
    await registry.unarchiveSession(id)
  }
  if (registry.pinnedSessionIds.includes(id)) {
    await registry.unpinSession(id)
  }
  for (const workspace of registry.list()) {
    let ids
    try {
      ids = workspace.sessionIds
    } catch {
      continue
    }
    if (Array.isArray(ids) && ids.includes(id)) {
      await workspace.detachSession(id)
    }
  }
}

/**
 * Collect every attachment id carried by one session's complete raw event log.
 * This is deliberately the raw log, not only the current model surface: old
 * messages that are hidden by a rewind are still stored and may still point at
 * objects the user could inspect later.
 */
async function readSessionAttachmentIds(ctx, id) {
  const snapshot = await ctx.sessionQuery.readSession(id)
  return collectAttachmentIds(snapshot.events)
}

/**
 * Scan every session that will remain after the delete. Any read failure makes
 * the whole answer unknown: the caller must keep the shared attachments rather
 * than risk deleting an object referenced by an unreadable session.
 */
async function remainingAttachmentIds(ctx, removedId) {
  let records
  try {
    records = await ctx.sessionQuery.listSessions()
  } catch (error) {
    console.error('[archived-sessions] listSessions for attachment references failed', error)
    return null
  }

  const referenced = new Set()
  let failed = false
  const ids = records
    .map((record) => String(record.header.id))
    .filter((id) => id !== removedId)

  await mapLimit(ids, ATTACHMENT_SCAN_CONCURRENCY, async (otherId) => {
    try {
      const snapshot = await ctx.sessionQuery.readSession(otherId)
      collectAttachmentIds(snapshot.events, referenced)
    } catch (error) {
      failed = true
      console.error(`[archived-sessions] reading attachment references of ${otherId} failed`, error)
    }
  })

  return failed ? null : referenced
}

/**
 * Remove the three possible storage entries for one unreferenced attachment:
 * normalized image object, canonical file object, and file-name hard links.
 * The content-addressed storage layout is documented by dsh-attachment-local.
 */
async function removeAttachmentObjects(attachmentId) {
  const storage = attachmentStoragePaths(dshHome(), attachmentId)
  if (storage === null) throw new Error('invalid attachment id')

  let freedBytes = 0
  let removed = false
  for (const objectPath of [storage.imageObject, storage.fileObject]) {
    let stat
    try {
      stat = await fs.lstat(objectPath)
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      throw error
    }
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`attachment object is not a regular file: ${objectPath}`)
    }
    await fs.rm(objectPath, { force: false })
    removed = true
    freedBytes += stat.size
  }

  const aliases = await fs.lstat(storage.fileAliases).catch((error) => {
    if (error?.code === 'ENOENT') return null
    throw error
  })
  if (aliases !== null) {
    if (!aliases.isDirectory() || aliases.isSymbolicLink()) {
      throw new Error(`attachment aliases path is not a directory: ${storage.fileAliases}`)
    }
    await fs.rm(storage.fileAliases, { recursive: true, force: false })
    removed = true
  }

  return { removed, freedBytes }
}

async function attachmentObjectBytes(attachmentId) {
  const storage = attachmentStoragePaths(dshHome(), attachmentId)
  if (storage === null) return 0
  let bytes = 0
  for (const objectPath of [storage.imageObject, storage.fileObject]) {
    try {
      const stat = await fs.lstat(objectPath)
      if (stat.isFile() && !stat.isSymbolicLink()) bytes += stat.size
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
  }
  return bytes
}

/**
 * Read-only preview for the confirmation dialog: how many attachments would
 * become unreferenced if exactly the requested archived sessions were gone?
 * No file is modified here.
 */
async function attachmentPreview(ctx, payload) {
  let archived
  try {
    archived = new Set(archivedIds(ctx))
  } catch (error) {
    return fail('REGISTRY_UNAVAILABLE', `无法读取归档列表：${String(error?.message || error)}`)
  }
  const requested = Array.isArray(payload?.sessionIds)
    ? [...new Set(payload.sessionIds.filter(isSessionId).filter((id) => archived.has(id)))]
    : []
  if (requested.length === 0) {
    return success({ attachmentCount: 0, attachmentBytes: 0, complete: true })
  }

  let records
  try {
    records = await ctx.sessionQuery.listSessions()
  } catch (error) {
    return fail('ATTACHMENT_SCAN_FAILED', `无法读取会话列表：${String(error?.message || error)}`)
  }

  const selected = new Set(requested)
  const owners = new Map()
  let failed = false
  await mapLimit(
    records.map((record) => String(record.header.id)),
    ATTACHMENT_SCAN_CONCURRENCY,
    async (sessionId) => {
      try {
        const snapshot = await ctx.sessionQuery.readSession(sessionId)
        for (const attachmentId of collectAttachmentIds(snapshot.events)) {
          let set = owners.get(attachmentId)
          if (set === undefined) {
            set = new Set()
            owners.set(attachmentId, set)
          }
          set.add(sessionId)
        }
      } catch (error) {
        failed = true
        console.error(`[archived-sessions] preview: reading ${sessionId} failed`, error)
      }
    },
  )
  if (failed) {
    return fail('ATTACHMENT_SCAN_FAILED', '无法确认全部会话的附件引用，未列出附件。')
  }

  let attachmentCount = 0
  let attachmentBytes = 0
  for (const [attachmentId, ownerSet] of owners) {
    let onlySelected = true
    for (const owner of ownerSet) {
      if (!selected.has(owner)) {
        onlySelected = false
        break
      }
    }
    if (!onlySelected) continue
    attachmentCount += 1
    try {
      attachmentBytes += await attachmentObjectBytes(attachmentId)
    } catch (error) {
      console.error(`[archived-sessions] preview: measuring ${attachmentId} failed`, error)
    }
  }

  return success({ attachmentCount, attachmentBytes, complete: true })
}

async function deleteArchivedSession(ctx, payload) {
  const id = payload?.sessionId
  if (!isSessionId(id)) {
    return fail('INVALID_ID', '会话标识无效。')
  }

  let ids
  try {
    ids = archivedIds(ctx)
  } catch (error) {
    return fail('REGISTRY_UNAVAILABLE', `无法读取归档列表：${String(error?.message || error)}`)
  }
  if (!ids.includes(id)) {
    return fail('NOT_ARCHIVED', '会话已不再归档，未执行删除。')
  }
  const loaded = loadState(ctx, id)
  if (loaded === 'running') {
    return fail('SESSION_LIVE', '会话正在使用中，未执行删除。')
  }
  if (loaded === 'loaded') {
    return fail('SESSION_LOADED', '会话仍被当前 DSH 进程加载并持有写入锁，未执行删除。')
  }

  let snapshot
  try {
    snapshot = await ctx.sessionPersistence.stat(id)
  } catch (error) {
    return fail('STAT_FAILED', `读取会话存储信息失败：${String(error?.message || error)}`)
  }
  if (snapshot === undefined) {
    return fail('MISSING_LOG', '找不到该会话的本地日志，未执行删除。')
  }

  const location = sessionDirectoryFromLocation(id, snapshot.location)
  if (location === null) {
    return fail('UNSUPPORTED_LAYOUT', '当前会话存储布局不受此插件支持，未执行删除。')
  }

  let directoryStat
  try {
    directoryStat = await fs.lstat(location.dir)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return fail('MISSING_LOG', '找不到该会话的本地日志，未执行删除。')
    }
    return fail('STAT_FAILED', `读取会话日志目录失败：${String(error?.message || error)}`)
  }
  if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
    return fail('UNSUPPORTED_LAYOUT', '会话日志路径不是预期目录，未执行删除。')
  }

  // If another page or process owns the write handle, deleting files beneath
  // it would corrupt an in-flight conversation. An undecidable probe also
  // blocks the operation.
  const lock = await probeSessionLock(path.join(location.dir, 'session.lock'))
  if (lock.state === 'locked') {
    return fail('LOCKED', '会话仍被其他窗口或进程占用，未执行删除。')
  }
  if (lock.state === 'unknown') {
    return fail('LOCK_CHECK_UNAVAILABLE', '无法确认会话是否被占用，为安全起见未执行删除。')
  }

  let footprint
  try {
    footprint = await directoryFootprint(location.dir)
  } catch (error) {
    return fail('STAT_FAILED', `统计会话日志大小失败：${String(error?.message || error)}`)
  }

  let projectionBytes = 0
  let rewindBytes = 0
  try {
    projectionBytes = await fileFootprint(projectionCachePath(id))
    rewindBytes = await fileFootprint(rewindSnapshotPath(id))
  } catch (error) {
    console.error(`[archived-sessions] measuring sidecars of ${id} failed`, error)
  }

  const warnings = []
  let attachmentCandidates = null
  try {
    attachmentCandidates = await readSessionAttachmentIds(ctx, id)
  } catch (error) {
    warnings.push(`attachments: ${String(error?.message || error)}`)
    console.error(`[archived-sessions] reading attachment references of ${id} failed`, error)
  }

  // DSH has no cross-store transaction. Do the reversible metadata work
  // through official registry methods before removing the log; a metadata
  // failure therefore leaves all bytes on disk.
  try {
    await clearWorkspaceReferences(ctx, id)
  } catch (error) {
    return fail('REFERENCE_CLEANUP_FAILED', `清理归档与工作区引用失败：${String(error?.message || error)}`)
  }

  try {
    await fs.rm(location.dir, { recursive: true, force: false })
  } catch (error) {
    return fail('DELETE_FAILED', `删除会话日志失败：${String(error?.message || error)}`)
  }

  let freedBytes = footprint.bytes
  let projectionCacheRemoved = false
  let rewindSnapshotsRemoved = false
  try {
    if (await pathExists(projectionCachePath(id))) {
      await fs.rm(projectionCachePath(id), { force: true })
      projectionCacheRemoved = true
      freedBytes += projectionBytes
    }
  } catch (error) {
    warnings.push(`projection-cache: ${String(error?.message || error)}`)
  }
  try {
    if (await pathExists(rewindSnapshotPath(id))) {
      await fs.rm(rewindSnapshotPath(id), { recursive: true, force: true })
      rewindSnapshotsRemoved = true
      freedBytes += rewindBytes
    }
  } catch (error) {
    warnings.push(`rewind-snapshots: ${String(error?.message || error)}`)
  }

  const attachments = {
    removed: 0,
    freedBytes: 0,
    stillReferenced: 0,
  }
  if (attachmentCandidates !== null && attachmentCandidates.size > 0) {
    const stillReferenced = await remainingAttachmentIds(ctx, id)
    if (stillReferenced === null) {
      warnings.push('attachments: could not verify the remaining session references')
    } else {
      for (const attachmentId of attachmentCandidates) {
        if (!isAttachmentId(attachmentId)) continue
        if (stillReferenced.has(attachmentId)) {
          attachments.stillReferenced += 1
          continue
        }
        try {
          const result = await removeAttachmentObjects(attachmentId)
          if (result.removed) {
            attachments.removed += 1
            attachments.freedBytes += result.freedBytes
            freedBytes += result.freedBytes
          }
        } catch (error) {
          warnings.push(`attachment ${attachmentId}: ${String(error?.message || error)}`)
        }
      }
    }
  }

  // The log was removed outside the Session persistence seam, so its usual
  // session/disposed → api-session/removed notification never fires. Emit the
  // same Host event session-controller emits on disposal; its Client listener
  // removes the already-deleted summary (otherwise it lingers as an Ungrouped row).
  try {
    ctx.emit('api-session/removed', id)
  } catch (error) {
    warnings.push(`client-list-refresh: ${String(error?.message || error)}`)
  }

  return success({
    sessionId: id,
    // Count only bytes this request actually removed. A failed sidecar
    // cleanup stays on disk, so it must not be reported as reclaimed.
    freedBytes,
    removed: {
      log: true,
      projectionCache: projectionCacheRemoved,
      rewindSnapshots: rewindSnapshotsRemoved,
    },
    attachments,
    warnings,
  })
}

function jsonResponse(result) {
  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : 400,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function routeHandler(ctx, run) {
  return async (request) => {
    try {
      const payload = await readJson(request)
      if (payload === null) return jsonResponse(fail('BAD_REQUEST', '请求体不是有效的 JSON 对象。'))
      const result = await run(ctx, payload)
      return jsonResponse(result)
    } catch (error) {
      console.error('[archived-sessions] request failed', error)
      return jsonResponse(fail('INTERNAL', String(error?.message || error)))
    }
  }
}

export function apply(ctx) {
  // Delete one session at a time. Registry writes are already serialized by
  // WorkspaceRegistry, and a single FIFO here also prevents a bulk UI action
  // from interleaving its ownership checks with another tab's delete.
  let deleteTail = Promise.resolve()
  const serialDelete = (payload) => {
    const next = deleteTail.then(
      () => deleteArchivedSession(ctx, payload),
      () => deleteArchivedSession(ctx, payload),
    )
    deleteTail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: LIST_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: routeHandler(ctx, (_context, _payload) => listArchived(_context)),
      }),
    'archived-sessions: list route',
  )

  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: PREVIEW_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: routeHandler(ctx, attachmentPreview),
      }),
    'archived-sessions: attachment preview route',
  )

  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: DELETE_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: routeHandler(ctx, (_context, payload) => serialDelete(payload)),
      }),
    'archived-sessions: delete route',
  )
}
