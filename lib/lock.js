import { execFile } from 'node:child_process'

const LSOF_TIMEOUT_MS = 5_000
const MAX_OUTPUT_BYTES = 64 * 1024

function parsePids(text) {
  return String(text || '')
    .split(/\s+/)
    .map((part) => Number.parseInt(part, 10))
    .filter((value) => Number.isInteger(value) && value > 0)
}

/**
 * Ask the operating system whether any process currently has the session
 * write-lock file open. The persistence backend holds this file open for the
 * lifetime of a write handle (including while a page is editing the session),
 * so an open descriptor is a direct activity signal.
 *
 * Anything other than a definitive "free" answer becomes `unknown`, which the
 * caller treats as non-deletable. We never guess that a busy or unreadable
 * lock is safe to remove.
 *
 * @param {string} lockPath - absolute path to the session's `session.lock`
 * @param {{ command?: string, timeoutMs?: number }} [options]
 * @returns {Promise<{ state: 'free' } | { state: 'locked', pids: number[] } | { state: 'unknown', detail: string }>}
 */
export function probeSessionLock(lockPath, options = {}) {
  if (process.platform === 'win32') {
    return Promise.resolve({
      state: 'unknown',
      detail: 'session lock probe is not available on Windows',
    })
  }

  return new Promise((resolve) => {
    execFile(
      options.command ?? 'lsof',
      ['-nP', '-t', '--', lockPath],
      { timeout: options.timeoutMs ?? LSOF_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES },
      (error, stdout, stderr) => {
        const pids = parsePids(stdout)
        if (pids.length > 0) {
          resolve({ state: 'locked', pids })
          return
        }
        if (error === null) {
          resolve({ state: 'free' })
          return
        }
        // lsof exits 1 when the file exists but no process has it open.
        if (error.code === 1) {
          resolve({ state: 'free' })
          return
        }
        resolve({
          state: 'unknown',
          detail: String(stderr || error.message || error).trim().slice(0, 500),
        })
      },
    )
  })
}
