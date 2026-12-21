import path from 'node:path'

/** Durable attachment ids are `sha256:` followed by 64 lowercase hex digits. */
export const ATTACHMENT_ID_PATTERN = /^sha256:([0-9a-f]{64})$/

export function isAttachmentId(value) {
  return typeof value === 'string' && ATTACHMENT_ID_PATTERN.test(value)
}

/**
 * Collect durable attachment ids from session event data.
 *
 * DSH puts attachments in message content arrays, queued inbox messages, tool
 * results and PTC dispatches. Those are different shapes but every durable
 * reference carries exactly one `attachmentId` property, so walking the event
 * value is safer than assuming one message shape.
 */
export function collectAttachmentIds(value, into = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) collectAttachmentIds(item, into)
    return into
  }
  if (value === null || typeof value !== 'object') return into
  for (const [key, nested] of Object.entries(value)) {
    if (key === 'attachmentId' && isAttachmentId(nested)) {
      into.add(nested)
    } else {
      collectAttachmentIds(nested, into)
    }
  }
  return into
}

/**
 * The local stores may contain one image object, one canonical file object,
 * and file-reference hard links for the same digest. The caller only removes
 * them after proving that no remaining session references the id.
 *
 * Paths follow @deepseek-ai/dsh-attachment-local's documented v1 layout.
 */
export function attachmentStoragePaths(home, attachmentId) {
  if (!isAttachmentId(attachmentId)) return null
  const hex = attachmentId.slice('sha256:'.length)
  const prefix = hex.slice(0, 2)
  const base = path.join(home, 'attachments', 'v1')
  return {
    imageObject: path.join(base, 'objects', prefix, hex),
    fileObject: path.join(base, 'file-objects', prefix, hex),
    fileAliases: path.join(base, 'files', prefix, hex),
  }
}
