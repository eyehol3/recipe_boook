import { describe, it, before, beforeEach, after, mock } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'

let notesDir
let handleConfirm

before(async () => {
  notesDir = await mkdtemp(join(tmpdir(), 'recipe-book-cb-'))
  process.env.NOTES_DIR = notesDir
  process.env.TELEGRAM_BOT_TOKEN = 'test'
  process.env.ALLOWED_CHAT_ID = '123'
  process.env.OPENROUTER_API_KEY = 'test'

  const callbacks = await import('../handlers/callbacks.js')
  handleConfirm = callbacks.handleConfirm
})

after(async () => {
  await rm(notesDir, { recursive: true })
})

beforeEach(async () => {
  const { readdir, unlink } = await import('fs/promises')
  const files = await readdir(notesDir)
  await Promise.all(files.map(f => unlink(join(notesDir, f))))
})

function makeCtx(pendingNote) {
  const answered = []
  const edited = []
  return {
    chat: { id: 123 },
    session: { pendingNote },
    callbackQuery: { message: { text: 'preview text' } },
    answerCbQuery: async (msg) => answered.push(msg),
    editMessageText: async (text) => edited.push(text),
    _answered: answered,
    _edited: edited,
  }
}

describe('handleConfirm', () => {
  it('appends note on confirm (default operation)', async () => {
    await writeFile(join(notesDir, 'test.md'), '# Notes\n')
    const ctx = makeCtx({
      filename: 'test.md',
      content: 'new entry',
      originalMessage: 'new entry',
    })

    await handleConfirm(ctx)

    const content = await readFile(join(notesDir, 'test.md'), 'utf-8')
    assert.ok(content.includes('new entry'))
    assert.equal(ctx.session.pendingNote, null)
    assert.ok(ctx._edited[0].includes('Saved to'))
  })

  it('replaces content on confirm with operation=replace', async () => {
    await writeFile(join(notesDir, 'recipe.md'), '# Recipes\n\ncoconut milk\n')
    const ctx = makeCtx({
      filename: 'recipe.md',
      content: 'almond milk',
      oldContent: 'coconut milk',
      operation: 'replace',
      originalMessage: 'change coconut to almond',
    })

    await handleConfirm(ctx)

    const content = await readFile(join(notesDir, 'recipe.md'), 'utf-8')
    assert.ok(content.includes('almond milk'))
    assert.ok(!content.includes('coconut milk'))
    assert.ok(ctx._edited[0].includes('Updated in'))
  })

  it('deletes content on confirm with operation=delete', async () => {
    await writeFile(join(notesDir, 'todos.md'), '# TODO\n\n- [ ] Buy milk\n- [ ] Fix deploy\n')
    const ctx = makeCtx({
      filename: 'todos.md',
      content: '',
      oldContent: '- [ ] Buy milk\n',
      operation: 'delete',
      originalMessage: 'delete buy milk',
    })

    await handleConfirm(ctx)

    const content = await readFile(join(notesDir, 'todos.md'), 'utf-8')
    assert.ok(!content.includes('Buy milk'))
    assert.ok(content.includes('Fix deploy'))
    assert.ok(ctx._edited[0].includes('Deleted from'))
  })

  it('handles missing content gracefully for replace', async () => {
    await writeFile(join(notesDir, 'test.md'), '# Notes\n\nsome other content\n')
    const ctx = makeCtx({
      filename: 'test.md',
      content: 'new thing',
      oldContent: 'nonexistent content',
      operation: 'replace',
      originalMessage: 'change x to y',
    })

    await handleConfirm(ctx)

    // Preserve the pending note when saving fails.
    assert.ok(ctx.session.pendingNote)
    assert.ok(ctx._edited[0].includes('not found'))
  })

  it('returns early with no pending note', async () => {
    const ctx = makeCtx(null)
    await handleConfirm(ctx)
    assert.ok(ctx._answered[0] === 'No pending note.')
  })
})
