import { listNotes, readNote } from '../services/notes.js'
import { savePending, savedLabel } from '../services/pending-note.js'
import { transcribe } from '../services/transcribe.js'
import { scheduleAutoSave, cancelAutoSave } from '../helpers/autoSaveTimer.js'
import { parseCapture, buildPreview, captureKeyboard } from '../helpers/note-format.js'

const LANGUAGES = [
  { code: 'uk', label: '🇺🇦 Українська' },
  { code: 'en', label: '🇬🇧 English' },
  { code: 'ru', label: '🇷🇺 Русский' },
  { code: 'auto', label: '🌐 Auto' },
]

export const handleConfirm = async (ctx) => {
  cancelAutoSave(ctx.chat.id)
  const pending = ctx.session.pendingNote
  if (!pending) return ctx.answerCbQuery('No pending note.')
  try {
    await savePending(ctx.session, pending)
  } catch (err) {
    await ctx.answerCbQuery('Could not save.')
    await ctx.editMessageText(`${err.message}\nYour pending note is still available.`, {
      reply_markup: captureKeyboard(pending.isVoice, ctx.session.voiceLang),
    })
    return
  }
  await ctx.answerCbQuery('Saved!')
  await ctx.editMessageText(`${ctx.callbackQuery.message.text}\n\n${savedLabel(pending)} ${pending.filename}.`)
}

export const handleCancel = async (ctx) => {
  cancelAutoSave(ctx.chat.id)
  ctx.session.pendingNote = null
  await ctx.answerCbQuery('Cancelled.')
  await ctx.editMessageText('Note cancelled.')
}

export const handleRefile = async (ctx) => {
  if (!ctx.session.pendingNote) return ctx.answerCbQuery('No pending note.')
  cancelAutoSave(ctx.chat.id)
  const files = await listNotes()
  await ctx.answerCbQuery()
  await ctx.editMessageReplyMarkup({ inline_keyboard: files.map(f => [{ text: f, callback_data: `refile:${f}` }]) })
}

export const handleRefileSelect = async (ctx) => {
  const pending = ctx.session.pendingNote
  if (!pending) return ctx.answerCbQuery('No pending note.')
  const filename = ctx.match[1]
  if (!(await listNotes()).includes(filename)) return ctx.answerCbQuery('File no longer available.')
  if (pending.operation === 'continue') {
    const content = await readNote(filename)
    if (!content.trim()) return ctx.answerCbQuery('This file has no note to append to.')
    pending.baseContent = content
  }
  pending.filename = filename
  await ctx.answerCbQuery()
  await ctx.editMessageText(buildPreview(pending), {
    reply_markup: captureKeyboard(pending.isVoice, ctx.session.voiceLang),
  })
  scheduleAutoSave(ctx.chat.id, { telegram: ctx.telegram, session: ctx.session })
}

export const handleLangPicker = async (ctx) => {
  if (!ctx.session.pendingNote) return ctx.answerCbQuery('No pending note.')
  cancelAutoSave(ctx.chat.id)
  const buttons = LANGUAGES.map(({ code, label }) => [{
    text: `${label}${code === ctx.session.voiceLang ? ' ✓' : ''}`, callback_data: `lang:${code}`,
  }])
  await ctx.answerCbQuery()
  await ctx.editMessageReplyMarkup({ inline_keyboard: buttons })
}

export const handleLangSelect = async (ctx) => {
  const pending = ctx.session.pendingNote
  if (!pending) return ctx.answerCbQuery('No pending note.')
  const lang = ctx.match[1]
  if (!LANGUAGES.some(l => l.code === lang)) return ctx.answerCbQuery('Unknown language.')
  if (!ctx.session.voiceFileId) return ctx.answerCbQuery('Voice file not available.')
  await ctx.answerCbQuery('Retranscribing…')
  const link = await ctx.telegram.getFileLink(ctx.session.voiceFileId)
  const text = await transcribe(link.href, { language: lang })
  let parsed
  try {
    parsed = parseCapture(text, pending.timestamp)
  } catch (err) {
    await ctx.reply(err.message)
    return
  }
  if (parsed.operation === 'continue') {
    const content = await readNote(pending.filename)
    if (!content.trim()) return ctx.reply('This file has no note to append to.')
    pending.baseContent = content
  }
  Object.assign(pending, parsed, { originalMessage: text })
  ctx.session.voiceLang = lang
  if (ctx.session.transcriptionMsgId) {
    try {
      await ctx.telegram.editMessageText(ctx.chat.id, ctx.session.transcriptionMsgId, undefined, text)
    } catch (_) { /* best effort */ }
  }
  await ctx.editMessageText(buildPreview(pending), { reply_markup: captureKeyboard(true, lang) })
  scheduleAutoSave(ctx.chat.id, { telegram: ctx.telegram, session: ctx.session })
}
