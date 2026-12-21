import path from 'node:path'

/** Accepted shape of a DSH session id for ids this plugin will ever delete. */
export const SESSION_ID_PATTERN =
  /^session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Whether `value` is a session id this plugin is willing to act on. */
export function isSessionId(value) {
  return typeof value === 'string' && SESSION_ID_PATTERN.test(value)
}

/**
 * Resolve the session-owned directory from the location the persistence
 * backend reported for one stored JSONL session.
 *
 * The storage contract says a session location names a backend-owned
 * per-session artifact, not arbitrary data. We still prove that the path is
 * the expected shape before returning anything that can be recursively
 * removed: the directory basename must equal the requested session id and the
 * artifact basename must be a JSONL session-log generation.
 *
 * @param {string} id - requested session id
 * @param {{ kind?: string, path?: string } | undefined} location
 * @returns {{ dir: string, file: string } | null}
 */
export function sessionDirectoryFromLocation(id, location) {
  if (!isSessionId(id) || location === null || typeof location !== 'object') return null
  if (location.kind !== 'jsonl' || typeof location.path !== 'string') return null

  const file = path.resolve(location.path)
  if (!/^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(path.basename(file))) return null
  if (path.dirname(file) === file) return null

  const dir = path.dirname(file)
  if (path.basename(dir) !== id) return null

  return { dir, file }
}
