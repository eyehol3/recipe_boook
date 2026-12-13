/**
 * Dropbox API client — thin wrapper for file operations.
 *
 * Uses the Dropbox HTTP API directly (no SDK needed).
 * Token refresh is handled automatically.
 *
 * Required env vars: DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN
 * Optional: DROPBOX_NOTES_PATH (default: /[md notes]/ongoing)
 */

import { config } from '../config.js'
import { bot as log } from '../helpers/logger.js'

const API = 'https://api.dropboxapi.com/2'
const CONTENT_API = 'https://content.dropboxapi.com/2'

/**
 * JSON.stringify with non-ASCII chars escaped to \uXXXX.
 * Required for the Dropbox-API-Arg HTTP header (must be ASCII-only).
 */
function asciiJson(obj) {
  return JSON.stringify(obj).replace(/[\u0080-\uffff]/g, (ch) =>
    '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')
  )
}

let accessToken = null
let tokenExpiresAt = 0

/**
 * Get a valid access token, refreshing if needed.
 */
async function getToken() {
  if (accessToken && Date.now() < tokenExpiresAt - 60_000) {
    return accessToken
  }

  log.info('Refreshing Dropbox access token')

  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: config.dropboxRefreshToken,
      client_id: config.dropboxAppKey,
      client_secret: config.dropboxAppSecret,
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Dropbox token refresh failed (${res.status}): ${text}`)
  }

  const data = await res.json()
  accessToken = data.access_token
  tokenExpiresAt = Date.now() + data.expires_in * 1000

  return accessToken
}

/**
 * Make an RPC-style Dropbox API call.
 */
async function rpc(endpoint, body) {
  const token = await getToken()
  const res = await fetch(`${API}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Dropbox API ${endpoint} failed (${res.status}): ${text}`)
  }

  return res.json()
}

/**
 * List .md files in the notes folder.
 */
export async function dbxListFiles() {
  let data = await rpc('/files/list_folder', {
    path: config.dropboxNotesPath,
    limit: 100,
  })

  const entries = [...data.entries]
  while (data.has_more) {
    data = await rpc('/files/list_folder/continue', { cursor: data.cursor })
    entries.push(...data.entries)
  }
  return entries
    .filter(e => e['.tag'] === 'file' && e.name.endsWith('.md'))
    .sort((a, b) => Date.parse(b.server_modified) - Date.parse(a.server_modified) || a.name.localeCompare(b.name))
    .map(e => e.name)
}

/**
 * Download a file's content as text.
 */
export async function dbxReadFile(filename) {
  return (await dbxReadFileSnapshot(filename)).content
}

/** Read content and its matching revision from the same response. */
export async function dbxReadFileSnapshot(filename) {
  const token = await getToken()
  const path = `${config.dropboxNotesPath}/${filename}`

  const res = await fetch(`${CONTENT_API}/files/download`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Dropbox-API-Arg': asciiJson({ path }),
    },
  })

  if (!res.ok) {
    const text = await res.text()
    const error = new Error(`Dropbox download "${filename}" failed (${res.status}): ${text}`)
    if (res.status === 409) {
      try {
        const detail = JSON.parse(text).error
        error.notFound = detail?.['.tag'] === 'path' && detail.path?.['.tag'] === 'not_found'
      } catch (_) { /* Preserve the original API error. */ }
    }
    throw error
  }

  const metadata = JSON.parse(res.headers.get('Dropbox-API-Result'))
  if (!metadata?.rev) throw new Error('Dropbox download returned no file revision. Save refused.')
  return { content: await res.text(), revision: metadata.rev }
}

/** Upload only if the revision still matches, or create without replacing a file. */
async function dbxUpload(filename, content, revision) {
  const token = await getToken()
  const path = `${config.dropboxNotesPath}/${filename}`

  const res = await fetch(`${CONTENT_API}/files/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Dropbox-API-Arg': asciiJson({
        path,
        mode: revision ? { '.tag': 'update', update: revision } : 'add',
        autorename: false,
        strict_conflict: true,
        mute: true,
      }),
      'Content-Type': 'application/octet-stream',
    },
    body: Buffer.from(content, 'utf-8'),
  })

  if (!res.ok) {
    const text = await res.text()
    if (res.status === 409) {
      throw new Error(`Dropbox save conflict for "${filename}". Refresh the file and try again. No file was overwritten. (${text})`)
    }
    throw new Error(`Dropbox upload "${filename}" failed (${res.status}): ${text}`)
  }

  return res.json()
}

/** Write full content with a revision precondition. */
export async function dbxWriteFile(filename, content, { revision } = {}) {
  if (revision === undefined) {
    try {
      revision = (await dbxReadFileSnapshot(filename)).revision
    } catch (err) {
      if (!err.notFound) throw err
    }
  }
  await dbxUpload(filename, content, revision)
}

/**
 * Append text to a file. Downloads current content, appends, re-uploads.
 */
export async function dbxAppendFile(filename, text) {
  let existing = ''
  let revision
  try {
    const snapshot = await dbxReadFileSnapshot(filename)
    existing = snapshot.content
    revision = snapshot.revision
  } catch (err) {
    if (!err.notFound) throw err
  }

  const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n\n' : '\n'
  const updated = existing + prefix + text + '\n'

  await dbxUpload(filename, updated, revision)
}
