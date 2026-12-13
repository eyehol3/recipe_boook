import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'

// We need to set config before importing the module
let notesDir
let listNotes, readNote, appendNote, writeNote

before(async () => {
  notesDir = await mkdtemp(join(tmpdir(), 'recipe-book-test-'))

  // Set env before importing config-dependent modules
  process.env.NOTES_DIR = notesDir
  process.env.TELEGRAM_BOT_TOKEN = 'test'
  process.env.ALLOWED_CHAT_ID = '123'
  process.env.OPENROUTER_API_KEY = 'test'

  const notes = await import('../services/notes.js')
  listNotes = notes.listNotes
  readNote = notes.readNote
  appendNote = notes.appendNote
  writeNote = notes.writeNote
})

after(async () => {
  await rm(notesDir, { recursive: true })
})

beforeEach(async () => {
  // Clean up test dir between tests
  const { readdir, unlink } = await import('fs/promises')
  const files = await readdir(notesDir)
  await Promise.all(files.map(f => unlink(join(notesDir, f))))
})

describe('listNotes', () => {
  it('lists .md files', async () => {
    await writeFile(join(notesDir, 'a.md'), '# A')
    await writeFile(join(notesDir, 'b.md'), '# B')
    await writeFile(join(notesDir, 'c.txt'), 'not a note')

    const files = await listNotes()
    assert.deepEqual(files.sort(), ['a.md', 'b.md'])
  })

  it('returns empty array when no files', async () => {
    const files = await listNotes()
    assert.deepEqual(files, [])
  })
})

describe('readNote', () => {
  it('reads full file content', async () => {
    await writeFile(join(notesDir, 'test.md'), 'line1\nline2\nline3')
    const content = await readNote('test.md')
    assert.equal(content, 'line1\nline2\nline3')
  })

  it('reads tail lines', async () => {
    await writeFile(join(notesDir, 'test.md'), 'line1\nline2\nline3\nline4\nline5')
    const content = await readNote('test.md', { tail: 2 })
    assert.equal(content, 'line4\nline5')
  })

  it('rejects path traversal', async () => {
    await assert.rejects(() => readNote('../etc/passwd'), /Invalid filename/)
  })
})

describe('appendNote', () => {
  it('appends to existing file', async () => {
    await writeFile(join(notesDir, 'test.md'), '# Notes\n')
    await appendNote('test.md', 'new entry')
    const content = await readFile(join(notesDir, 'test.md'), 'utf-8')
    assert.ok(content.includes('new entry'))
  })

  it('adds newline prefix when file does not end with newline', async () => {
    await writeFile(join(notesDir, 'test.md'), '# Notes')
    await appendNote('test.md', 'new entry')
    const content = await readFile(join(notesDir, 'test.md'), 'utf-8')
    assert.ok(content.includes('\n\nnew entry'))
  })
})

describe('writeNote', () => {
  it('overwrites file content', async () => {
    await writeFile(join(notesDir, 'test.md'), 'old content')
    await writeNote('test.md', 'new content')
    const content = await readFile(join(notesDir, 'test.md'), 'utf-8')
    assert.equal(content, 'new content')
  })

  it('rejects path traversal', async () => {
    await assert.rejects(() => writeNote('../etc/evil', 'hack'), /Invalid filename/)
  })
})
