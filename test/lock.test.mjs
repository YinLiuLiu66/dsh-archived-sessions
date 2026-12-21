import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { probeSessionLock } from '../lib/lock.js'

test('reports an unopened lock file as free', async (t) => {
  if (process.platform === 'win32') return t.skip('lsof probe is POSIX-only')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'as-lock-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const lockPath = path.join(dir, 'session.lock')
  await fs.writeFile(lockPath, '')

  const result = await probeSessionLock(lockPath)
  assert.equal(result.state, 'free')
})

test('reports an open lock file as locked', async (t) => {
  if (process.platform === 'win32') return t.skip('lsof probe is POSIX-only')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'as-lock-test-'))
  const handle = await fs.open(path.join(dir, 'session.lock'), 'w')
  t.after(async () => {
    await handle.close()
    await fs.rm(dir, { recursive: true, force: true })
  })

  const result = await probeSessionLock(path.join(dir, 'session.lock'))
  assert.equal(result.state, 'locked')
  assert.equal(result.pids.includes(process.pid), true)
})

test('reports a missing lsof binary as unknown rather than free', async (t) => {
  if (process.platform === 'win32') return t.skip('lsof probe is POSIX-only')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'as-lock-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const lockPath = path.join(dir, 'session.lock')
  await fs.writeFile(lockPath, '')

  const result = await probeSessionLock(lockPath, { command: path.join(dir, 'missing-lsof') })
  assert.equal(result.state, 'unknown')
})
