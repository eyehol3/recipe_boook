import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mockCtx } from './helpers.js'

let dir, handleCapture, handleConfirm, handleRefile, handleRefileSelect, listNotes, handleRandom, handleRandomSelect
const contexts = []
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'capture-'))
  Object.assign(process.env, { NOTES_DIR: dir, TELEGRAM_BOT_TOKEN: 'test', ALLOWED_CHAT_ID: '123', DROPBOX_REFRESH_TOKEN: '', OPENROUTER_API_KEY: '' })
  ;({ handleCapture } = await import('../handlers/capture.js'))
  ;({ handleConfirm, handleRefile, handleRefileSelect } = await import('../handlers/callbacks.js'))
  ;({ listNotes } = await import('../services/notes.js'))
  ;({ handleRandom, handleRandomSelect } = await import('../handlers/random.js'))
})
beforeEach(async () => {
  await writeFile(join(dir, 'old.md'), '---\n2026-01-01 10:00\nold\n')
  await writeFile(join(dir, 'new.md'), '---\n2026-01-02 10:00\nnew\n')
  await utimes(join(dir, 'old.md'), 100, 100)
  await utimes(join(dir, 'new.md'), 200, 200)
})
after(async () => {
  const { cancelAutoSave } = await import('../helpers/autoSaveTimer.js')
  for (const ctx of contexts) cancelAutoSave(ctx.chat.id)
  await rm(dir, { recursive: true })
})
function context(text, session) {
  const ctx = mockCtx({ message: { text, date: Date.parse('2026-12-13T10:26:00Z') / 1000 }, session })
  contexts.push(ctx)
  return ctx
}

test('new notes and file picker use descending modification order', async () => {
  assert.deepEqual(await listNotes(), ['new.md', 'old.md'])
  const ctx = context('hello')
  await handleCapture(ctx)
  assert.equal(ctx.session.pendingNote.filename, 'new.md')
  assert.equal(ctx.session.pendingNote.content, '---\n2026-12-13 12:26\nhello')
  await handleRefile(ctx)
  assert.deepEqual(ctx._editedMessages.at(-1).markup.inline_keyboard.map(row => row[0].text), ['new.md', 'old.md'])
  ctx.match = ['', 'old.md']
  await handleRefileSelect(ctx)
  assert.equal(ctx.session.pendingNote.filename, 'old.md')
  assert.equal(ctx.session.pendingNote.content, '---\n2026-12-13 12:26\nhello')
})
test('append auto-saves pending note then continues it with one newline', async () => {
  const ctx = context('first')
  await handleCapture(ctx)
  ctx.message.text = ':append\nsecond'
  await handleCapture(ctx)
  assert.equal(ctx.session.pendingNote.operation, 'continue')
  assert.equal(ctx.session.pendingNote.filename, 'new.md')
  await handleConfirm(ctx)
  assert.ok((await readFile(join(dir, 'new.md'), 'utf8')).endsWith('---\n2026-12-13 12:26\nfirst\nsecond\n'))
})
test('append refuses to overwrite a file changed after preview', async () => {
  const ctx = context(':append\nextra')
  await handleCapture(ctx)
  await writeFile(join(dir, 'new.md'), 'external change\n')
  await handleConfirm(ctx)
  assert.ok(ctx.session.pendingNote)
  assert.equal(await readFile(join(dir, 'new.md'), 'utf8'), 'external change\n')
})
test('reply edits preserve chosen file and support custom date', async () => {
  const ctx = context('first')
  await handleCapture(ctx)
  const id = ctx.session.pendingNote.previewMsgId
  ctx.message = { text: ':date 2024-02-29 12:26\nrevised', reply_to_message: { message_id: id } }
  await handleCapture(ctx)
  assert.equal(ctx.session.pendingNote.previewMsgId, id)
  assert.equal(ctx.session.pendingNote.content, '---\n2024-02-29 12:26\nrevised')
  assert.ok(!(await readFile(join(dir, 'new.md'), 'utf8')).includes('first'))
})
test('random command picks a file and returns original note text without saving', async () => {
  const ctx = context('/random 5')
  await handleRandom(ctx)
  assert.equal(ctx._sentMessages[0].reply_markup.inline_keyboard[0][0].text, 'new.md')
  ctx.match = ['', '5', '0']
  await handleRandomSelect(ctx)
  assert.equal(ctx._sentMessages.at(-1).text, '---\n2026-01-02 10:00\nnew')
  assert.equal(ctx.session.pendingNote, null)
})
