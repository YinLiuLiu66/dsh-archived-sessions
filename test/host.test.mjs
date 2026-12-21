import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { apply } from '../index.js'

const ID = 'session-11111111-2222-4333-8444-555555555555'
const OTHER = 'session-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

function responseJson(response) {
  return response.json()
}

async function fixture(t) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'as-host-test-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  t.after(async () => {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    await fs.rm(home, { recursive: true, force: true })
  })

  const dir = path.join(home, 'sessions', '--tmp-work--', ID)
  const file = path.join(dir, 'session.v4.jsonl.zstd')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(file, 'fake compressed bytes')
  await fs.writeFile(path.join(dir, 'session.lock'), '')
  const cacheFile = path.join(home, 'storages', 'session_projcache', 'sessions', `${ID}.json`)
  await fs.mkdir(path.dirname(cacheFile), { recursive: true })
  await fs.writeFile(cacheFile, 'cache')
  const rewindDir = path.join(home, 'rewind-snapshots', ID)
  await fs.mkdir(rewindDir, { recursive: true })
  await fs.writeFile(path.join(rewindDir, 'meta.json'), '{}')

  const state = {
    archivedSessionIds: [ID],
    pinnedSessionIds: [],
    calls: [],
    emitted: [],
    targetEvents: [],
    otherSessions: new Map(),
    failReadSessions: new Set(),
    workspaces: [
      {
        id: 'ws-1',
        title: 'Temporary workspace',
        sessionIds: [ID],
        async detachSession(id) {
          state.calls.push(['detach', id])
          this.sessionIds = this.sessionIds.filter((candidate) => candidate !== id)
        },
      },
    ],
    async unarchiveSession(id) {
      state.calls.push(['unarchive', id])
      state.archivedSessionIds = state.archivedSessionIds.filter((candidate) => candidate !== id)
    },
    async unpinSession(id) {
      state.calls.push(['unpin', id])
      state.pinnedSessionIds = state.pinnedSessionIds.filter((candidate) => candidate !== id)
    },
    list() {
      return state.workspaces
    },
  }

  const routes = new Map()
  const ctx = {
    workspaceRegistry: state,
    sessions: { get: () => undefined },
    agents: { get: () => undefined },
    sessionPersistence: {
      async stat(id) {
        if (id !== ID) return undefined
        return {
          header: { id, createdAt: 1700000000000 },
          location: { kind: 'jsonl', path: file },
          formatStatus: 'current',
        }
      },
    },
    sessionQuery: {
      async readTitle(id) {
        return id === ID ? { title: 'A test session', updatedAt: 1 } : undefined
      },
      async readSession(id) {
        if (state.failReadSessions.has(id)) throw new Error(`cannot read ${id}`)
        if (id === ID) return { events: state.targetEvents }
        if (state.otherSessions.has(id)) return { events: state.otherSessions.get(id) }
        throw new Error(`unknown session ${id}`)
      },
      async listSessions() {
        const ids = [...state.otherSessions.keys()]
        if (state.archivedSessionIds.includes(ID)) ids.unshift(ID)
        return ids.map((id) => ({ header: { id } }))
      },
    },
    connection: {
      fetch: {
        register(route) {
          routes.set(route.path, route)
          return async () => {}
        },
      },
    },
    effect(fn) {
      fn()
    },
    emit(event, ...args) {
      state.emitted.push([event, ...args])
    },
  }

  apply(ctx)
  assert.equal(routes.has('/api/archived-sessions/list'), true)
  assert.equal(routes.has('/api/archived-sessions/attachment-preview'), true)
  assert.equal(routes.has('/api/archived-sessions/delete'), true)

  const call = async (routeName, payload) => {
    const route = routes.get(`/api/archived-sessions/${routeName}`)
    return responseJson(
      await route.fetch(
        new Request(`http://127.0.0.1/api/archived-sessions/${routeName}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }),
      ),
    )
  }

  return { home, dir, file, cacheFile, rewindDir, state, ctx, call }
}

test('list reports the archived session and its measured footprint', async (t) => {
  const f = await fixture(t)
  const result = await f.call('list', {})
  assert.equal(result.ok, true)
  assert.equal(result.data.rows.length, 1)
  const row = result.data.rows[0]
  assert.equal(row.id, ID)
  assert.equal(row.title, 'A test session')
  assert.equal(row.state, 'ready')
  assert.equal(row.workspace.title, 'Temporary workspace')
  assert.ok(row.logBytes > 0)
  assert.ok(row.projectionCacheBytes > 0)
  assert.ok(row.rewindSnapshotBytes > 0)
})

test('delete refuses an unarchived id without touching files', async (t) => {
  const f = await fixture(t)
  const result = await f.call('delete', { sessionId: OTHER })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NOT_ARCHIVED')
  await fs.stat(f.dir)
})

test('delete clears references, removes the log and sidecars, and reports bytes', async (t) => {
  const f = await fixture(t)
  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, true)
  assert.equal(result.data.sessionId, ID)
  assert.ok(result.data.freedBytes > 0)
  assert.deepEqual(f.state.calls, [
    ['unarchive', ID],
    ['detach', ID],
  ])
  await assert.rejects(fs.stat(f.dir), { code: 'ENOENT' })
  await assert.rejects(fs.stat(f.cacheFile), { code: 'ENOENT' })
  await assert.rejects(fs.stat(f.rewindDir), { code: 'ENOENT' })
  assert.equal(f.state.archivedSessionIds.includes(ID), false)
  assert.equal(f.state.workspaces[0].sessionIds.includes(ID), false)
  assert.deepEqual(f.state.emitted, [['api-session/removed', ID]])
})

test('a second delete of the same id is rejected as no longer archived', async (t) => {
  const f = await fixture(t)
  assert.equal((await f.call('delete', { sessionId: ID })).ok, true)
  const second = await f.call('delete', { sessionId: ID })
  assert.equal(second.ok, false)
  assert.equal(second.error.code, 'NOT_ARCHIVED')
})

test('malformed ids never reach the persistence layer', async (t) => {
  const f = await fixture(t)
  for (const bad of ['../x', '', 'session-123', null, 42]) {
    const result = await f.call('delete', { sessionId: bad })
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'INVALID_ID')
  }
  await fs.stat(f.dir)
})

test('a loaded but idle Agent blocks deletion until DSH releases the write handle', async (t) => {
  const f = await fixture(t)
  f.ctx.agents.get = (id) => (id === ID ? { id, status: 'idle' } : undefined)
  const list = await f.call('list', {})
  assert.equal(list.data.rows[0].state, 'blocked')
  assert.equal(list.data.rows[0].reason, 'loaded')
  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'SESSION_LOADED')
  await fs.stat(f.dir)
})

test('a running Agent is reported as live and refused', async (t) => {
  const f = await fixture(t)
  f.ctx.agents.get = (id) => (id === ID ? { id, status: 'running' } : undefined)
  const list = await f.call('list', {})
  assert.equal(list.data.rows[0].reason, 'live')
  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'SESSION_LIVE')
})

function imageReference(attachmentId) {
  return {
    type: 'user/message',
    data: { content: [{ type: 'image', attachment: { attachmentId, mediaType: 'image/png', bytes: 5 } }] },
  }
}

function attachmentObjectPath(home, attachmentId) {
  const hex = attachmentId.slice('sha256:'.length)
  return path.join(home, 'attachments', 'v1', 'objects', hex.slice(0, 2), hex)
}

test('deletes an image attachment only the removed session references', async (t) => {
  const f = await fixture(t)
  const attachmentId = `sha256:${'a'.repeat(64)}`
  f.state.targetEvents = [imageReference(attachmentId)]
  const objectPath = attachmentObjectPath(f.home, attachmentId)
  await fs.mkdir(path.dirname(objectPath), { recursive: true })
  await fs.writeFile(objectPath, 'image-bytes')

  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, true)
  assert.equal(result.data.attachments.removed, 1)
  assert.ok(result.data.attachments.freedBytes > 0)
  await assert.rejects(fs.stat(objectPath), { code: 'ENOENT' })
})

test('keeps a shared attachment when another session still references it', async (t) => {
  const f = await fixture(t)
  const attachmentId = `sha256:${'b'.repeat(64)}`
  f.state.targetEvents = [imageReference(attachmentId)]
  f.state.otherSessions.set(OTHER, [imageReference(attachmentId)])
  const objectPath = attachmentObjectPath(f.home, attachmentId)
  await fs.mkdir(path.dirname(objectPath), { recursive: true })
  await fs.writeFile(objectPath, 'image-bytes')

  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, true)
  assert.equal(result.data.attachments.removed, 0)
  assert.equal(result.data.attachments.stillReferenced, 1)
  await fs.stat(objectPath)
})

test('keeps shared attachments when another session cannot be scanned', async (t) => {
  const f = await fixture(t)
  const attachmentId = `sha256:${'c'.repeat(64)}`
  f.state.targetEvents = [imageReference(attachmentId)]
  f.state.otherSessions.set(OTHER, [])
  f.state.failReadSessions.add(OTHER)
  const objectPath = attachmentObjectPath(f.home, attachmentId)
  await fs.mkdir(path.dirname(objectPath), { recursive: true })
  await fs.writeFile(objectPath, 'image-bytes')

  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, true)
  assert.equal(result.data.attachments.removed, 0)
  assert.ok(result.data.warnings.some((warning) => warning.startsWith('attachments:')))
  await fs.stat(objectPath)
})

test('removes canonical file objects and their file-name alias directory', async (t) => {
  const f = await fixture(t)
  const attachmentId = `sha256:${'d'.repeat(64)}`
  const hex = attachmentId.slice('sha256:'.length)
  const base = path.join(f.home, 'attachments', 'v1')
  const fileObject = path.join(base, 'file-objects', hex.slice(0, 2), hex)
  const fileAlias = path.join(base, 'files', hex.slice(0, 2), hex, 'notes.txt')
  await fs.mkdir(path.dirname(fileObject), { recursive: true })
  await fs.writeFile(fileObject, 'file-bytes')
  await fs.mkdir(path.dirname(fileAlias), { recursive: true })
  await fs.link(fileObject, fileAlias)
  f.state.targetEvents = [{
    type: 'user/message',
    data: { content: [{ type: 'file', attachment: { attachmentId, name: 'notes.txt', bytes: 10 } }] },
  }]

  const result = await f.call('delete', { sessionId: ID })
  assert.equal(result.ok, true)
  assert.equal(result.data.attachments.removed, 1)
  await assert.rejects(fs.stat(fileObject), { code: 'ENOENT' })
  await assert.rejects(fs.stat(path.dirname(fileAlias)), { code: 'ENOENT' })
})

test('attachment preview reports exclusive attachments without changing files', async (t) => {
  const f = await fixture(t)
  const attachmentId = `sha256:${'1'.repeat(64)}`
  f.state.targetEvents = [imageReference(attachmentId)]
  const objectPath = attachmentObjectPath(f.home, attachmentId)
  await fs.mkdir(path.dirname(objectPath), { recursive: true })
  await fs.writeFile(objectPath, 'image-bytes')

  const preview = await f.call('attachment-preview', { sessionIds: [ID] })
  assert.equal(preview.ok, true)
  assert.equal(preview.data.attachmentCount, 1)
  assert.ok(preview.data.attachmentBytes > 0)
  await fs.stat(objectPath)

  f.state.otherSessions.set(OTHER, [imageReference(attachmentId)])
  const shared = await f.call('attachment-preview', { sessionIds: [ID] })
  assert.equal(shared.ok, true)
  assert.equal(shared.data.attachmentCount, 0)
})
