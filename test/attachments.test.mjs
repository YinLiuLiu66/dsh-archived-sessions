import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'

import {
  attachmentStoragePaths,
  collectAttachmentIds,
  isAttachmentId,
} from '../lib/attachments.js'

const ID = `sha256:${'e'.repeat(64)}`

test('collects attachment ids from nested message and tool-result shapes', () => {
  const value = {
    content: [
      { type: 'text', text: ID },
      { type: 'image', attachment: { attachmentId: ID } },
      { type: 'file', attachment: { attachmentId: ID } },
    ],
    nested: [{ deep: { attachmentId: `sha256:${'f'.repeat(64)}` } }],
  }
  const found = collectAttachmentIds(value)
  assert.deepEqual([...found].sort(), [ID, `sha256:${'f'.repeat(64)}`].sort())
})

test('does not treat arbitrary text or malformed ids as attachment references', () => {
  assert.equal(isAttachmentId(ID), true)
  assert.equal(isAttachmentId('sha256:abc'), false)
  assert.equal(isAttachmentId('md5:' + 'a'.repeat(32)), false)
  assert.deepEqual([...collectAttachmentIds({ text: ID, attachmentId: '../escape' })], [])
})

test('maps a valid id to the documented local attachment stores', () => {
  const hex = ID.slice('sha256:'.length)
  const paths = attachmentStoragePaths('/home/u/.dsh', ID)
  assert.equal(paths.imageObject, path.join('/home/u/.dsh', 'attachments', 'v1', 'objects', hex.slice(0, 2), hex))
  assert.equal(paths.fileObject, path.join('/home/u/.dsh', 'attachments', 'v1', 'file-objects', hex.slice(0, 2), hex))
  assert.equal(paths.fileAliases, path.join('/home/u/.dsh', 'attachments', 'v1', 'files', hex.slice(0, 2), hex))
  assert.equal(attachmentStoragePaths('/home/u/.dsh', '../escape'), null)
})
