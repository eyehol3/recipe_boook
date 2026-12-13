import { test } from 'node:test'
import assert from 'node:assert/strict'

test('Dropbox listing follows pagination and sorts by server modification time', async () => {
  Object.assign(process.env, {
    TELEGRAM_BOT_TOKEN: 'test', ALLOWED_CHAT_ID: '123',
    DROPBOX_REFRESH_TOKEN: 'test', DROPBOX_APP_KEY: 'test', DROPBOX_APP_SECRET: 'test',
  })
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    if (url.includes('oauth2/token')) return { ok: true, json: async () => ({ access_token: 'test', expires_in: 3600 }) }
    if (url.endsWith('/files/list_folder')) return {
      ok: true, json: async () => ({
        entries: [
          { '.tag': 'file', name: 'old.md', server_modified: '2026-01-01T00:00:00Z' },
          { '.tag': 'folder', name: 'folder.md' },
        ], has_more: true, cursor: 'next-page',
      }),
    }
    assert.ok(url.endsWith('/files/list_folder/continue'))
    assert.equal(JSON.parse(options.body).cursor, 'next-page')
    return { ok: true, json: async () => ({
      entries: [
        { '.tag': 'file', name: 'new.md', server_modified: '2026-02-01T00:00:00Z' },
        { '.tag': 'file', name: 'ignore.txt', server_modified: '2026-03-01T00:00:00Z' },
      ], has_more: false,
    }) }
  }
  try {
    const { dbxListFiles } = await import('../services/dropbox.js')
    assert.deepEqual(await dbxListFiles(), ['new.md', 'old.md'])
    assert.equal(calls.length, 3)
  } finally {
    globalThis.fetch = originalFetch
  }
})


async function withDropboxFile({ missing = false, conflict = false } = {}, run) {
  const originalFetch = globalThis.fetch
  const uploads = []
  globalThis.fetch = async (url, options) => {
    if (url.includes('oauth2/token')) return { ok: true, json: async () => ({ access_token: 'test', expires_in: 3600 }) }
    if (url.endsWith('/files/download')) {
      if (missing) return {
        ok: false, status: 409,
        text: async () => JSON.stringify({ error: { '.tag': 'path', path: { '.tag': 'not_found' } } }),
      }
      return {
        ok: true,
        headers: new Headers({ 'Dropbox-API-Result': JSON.stringify({ rev: 'original-revision' }) }),
        text: async () => 'original content',
      }
    }
    assert.ok(url.endsWith('/files/upload'))
    uploads.push({ args: JSON.parse(options.headers['Dropbox-API-Arg']), content: options.body.toString() })
    return conflict
      ? { ok: false, status: 409, text: async () => 'path/conflict' }
      : { ok: true, json: async () => ({ rev: 'new-revision' }) }
  }
  try {
    await run(await import('../services/dropbox.js'), uploads)
  } finally {
    globalThis.fetch = originalFetch
  }
}

test('Dropbox append updates the revision matching the downloaded content', async () => {
  await withDropboxFile({}, async ({ dbxAppendFile }, uploads) => {
    await dbxAppendFile('note.md', 'new note')
    assert.deepEqual(uploads[0].args.mode, { '.tag': 'update', update: 'original-revision' })
    assert.equal(uploads[0].args.strict_conflict, true)
    assert.equal(uploads[0].content, 'original content\n\nnew note\n')
  })
})

test('Dropbox append creates missing files without overwrite or autorename', async () => {
  await withDropboxFile({ missing: true }, async ({ dbxAppendFile }, uploads) => {
    await dbxAppendFile('new.md', 'new note')
    assert.equal(uploads[0].args.mode, 'add')
    assert.equal(uploads[0].args.autorename, false)
    assert.equal(uploads[0].args.strict_conflict, true)
  })
})

test('Dropbox write uses a supplied revision without reading a newer one', async () => {
  await withDropboxFile({}, async ({ dbxWriteFile }, uploads) => {
    await dbxWriteFile('note.md', 'updated', { revision: 'preview-revision' })
    assert.deepEqual(uploads[0].args.mode, { '.tag': 'update', update: 'preview-revision' })
  })
})

test('Dropbox write obtains a revision when none is supplied', async () => {
  await withDropboxFile({}, async ({ dbxWriteFile }, uploads) => {
    await dbxWriteFile('note.md', 'updated')
    assert.deepEqual(uploads[0].args.mode, { '.tag': 'update', update: 'original-revision' })
  })
})

test('Dropbox conflicts leave pending notes available with no overwrite retry', async () => {
  await withDropboxFile({ conflict: true }, async (_, uploads) => {
    const { savePending } = await import('../services/pending-note.js')
    for (const operation of ['append', 'continue', 'replace', 'delete']) {
      const pending = { filename: 'note.md', operation, content: 'new text', baseContent: 'original content', oldContent: 'original' }
      const session = { pendingNote: pending }
      await assert.rejects(() => savePending(session, pending), /save conflict/)
      assert.equal(session.pendingNote, pending)
      assert.equal(session.lastAddedFile, undefined)
    }
    assert.equal(uploads.length, 4)
    for (const upload of uploads) {
      assert.deepEqual(upload.args.mode, { '.tag': 'update', update: 'original-revision' })
    }
  })
})

test('Dropbox create conflicts are surfaced without overwriting', async () => {
  await withDropboxFile({ missing: true, conflict: true }, async ({ dbxAppendFile }, uploads) => {
    await assert.rejects(() => dbxAppendFile('new.md', 'note'), /save conflict/)
    assert.equal(uploads.length, 1)
    assert.equal(uploads[0].args.mode, 'add')
  })
})
