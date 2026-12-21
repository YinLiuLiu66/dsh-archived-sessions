import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'

import { isSessionId, sessionDirectoryFromLocation } from '../lib/safety.js'

const ID = 'session-12345678-1234-4234-8234-123456789abc'
const LOG = `session.v4.jsonl.zstd`

test('accepts only uuid-shaped session ids', () => {
  assert.equal(isSessionId(ID), true)
  assert.equal(isSessionId(ID.toUpperCase()), true)
  assert.equal(isSessionId('session-../escape'), false)
  assert.equal(isSessionId('not-a-session'), false)
  assert.equal(isSessionId(undefined), false)
})

test('resolves the session-owned directory from a JSONL location', () => {
  const file = path.join('/tmp/dsh/sessions/--work--', ID, LOG)
  const result = sessionDirectoryFromLocation(ID, { kind: 'jsonl', path: file })
  assert.deepEqual(result, { dir: path.dirname(file), file })
})

test('accepts the historic JSONL generation names', () => {
  for (const name of [
    'session.jsonl',
    'session.v1.jsonl.zstd',
    'session.v12.jsonl',
    'session.v4.jsonl.zstd',
  ]) {
    const file = path.join('/tmp/dsh/sessions/group', ID, name)
    assert.notEqual(sessionDirectoryFromLocation(ID, { kind: 'jsonl', path: file }), null)
  }
})

test('rejects paths that are not shaped like a session-owned JSONL file', () => {
  const good = path.join('/tmp/dsh/sessions/group', ID, LOG)
  assert.equal(sessionDirectoryFromLocation(ID, { kind: 'jsonl', path: good.replace(ID, 'session-other') }), null)
  assert.equal(sessionDirectoryFromLocation(ID, { kind: 'jsonl', path: good.replace(LOG, 'session.lock') }), null)
  assert.equal(sessionDirectoryFromLocation(ID, { kind: 'jsonl', path: good.replace(LOG, '../escape.jsonl') }), null)
  assert.equal(sessionDirectoryFromLocation(ID, { kind: 'sqlite', path: good }), null)
  assert.equal(sessionDirectoryFromLocation(ID, undefined), null)
})
