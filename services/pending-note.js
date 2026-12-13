import { appendNote, readNoteSnapshot, writeNote } from './notes.js'

/** Save through one shared path for confirmation and both auto-save flows. */
export async function savePending(session, pending) {
  const op = pending.operation || 'append'
  if (op === 'continue') {
    const { content: existing, revision } = await readNoteSnapshot(pending.filename)
    if (existing !== pending.baseContent) {
      throw new Error('The file changed after the preview. Cancel and send :append again.')
    }
    await writeNote(pending.filename, `${existing.replace(/\n+$/, '')}\n${pending.content}\n`, { revision })
  } else if (op === 'replace' || op === 'delete') {
    // Support previews created before the deterministic capture flow was deployed.
    const { content: existing, revision } = await readNoteSnapshot(pending.filename)
    if (!existing.includes(pending.oldContent)) throw new Error('Content not found in file — it may have changed.')
    const updated = op === 'delete'
      ? existing.replace(pending.oldContent, '').replace(/\n{3,}/g, '\n\n').trim() + '\n'
      : existing.replace(pending.oldContent, pending.content)
    await writeNote(pending.filename, updated, { revision })
  } else {
    await appendNote(pending.filename, pending.content)
  }
  session.lastAddedFile = pending.filename
  if (session.pendingNote === pending) session.pendingNote = null
}

export function savedLabel(pending) {
  return pending.operation === 'delete' ? 'Deleted from' : pending.operation === 'replace' ? 'Updated in' : 'Saved to'
}
