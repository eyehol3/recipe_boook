import { listNotes, readNote } from '../services/notes.js'
import { savePending, savedLabel } from '../services/pending-note.js'
import { transcribe } from '../services/transcribe.js'
import { config } from '../config.js'
import { scheduleAutoSave, cancelAutoSave } from '../helpers/autoSaveTimer.js'
import { parseCapture, messageTimestamp, buildPreview, captureKeyboard } from '../helpers/note-format.js'

export const handleCapture = async (ctx) => {
  if (!ctx.message.text) return
  const editMode = ctx.message.reply_to_message?.message_id === ctx.session.pendingNote?.previewMsgId
    && !!ctx.session.pendingNote
  await processCapture(ctx, ctx.message.text, { editMode })
}

export const handleVoice = async (ctx) => {
  if (!config.togetherApiKey) return ctx.reply('Voice transcription is not configured (missing TOGETHER_API_KEY).')
  await ctx.sendChatAction('typing')
  const fileId = ctx.message.voice.file_id
  const link = await ctx.telegram.getFileLink(fileId)
  const text = await transcribe(link.href, { language: 'uk' })
  ctx.session.voiceFileId = fileId
  ctx.session.voiceLang = 'uk'
  const editMode = !!ctx.session.pendingNote && ctx.message.reply_to_message?.message_id === ctx.session.pendingNote.previewMsgId
  const sent = await ctx.reply(text)
  ctx.session.transcriptionMsgId = sent.message_id
  await processCapture(ctx, text, { isVoice: true, editMode })
}

export async function processCapture(ctx, message, { isVoice = false, lang = 'uk', editMode = false } = {}) {
  let parsed
  try {
    parsed = parseCapture(message, messageTimestamp(ctx.message.date))
  } catch (err) {
    return ctx.reply(err.message)
  }
  const previous = ctx.session.pendingNote
  if (previous && !editMode) {
    cancelAutoSave(ctx.chat.id)
    try {
      await savePending(ctx.session, previous)
    } catch (err) {
      await ctx.reply(`Could not auto-save to ${previous.filename}. ${err.message} Your pending note is still available.`)
      return
    }
    if (previous.previewMsgId) {
      try {
        await ctx.telegram.editMessageText(ctx.chat.id, previous.previewMsgId, undefined,
          `⚡ ${savedLabel(previous)} ${previous.filename}.`, { reply_markup: { inline_keyboard: [] } })
      } catch (_) { /* best effort */ }
    }
  }
  const files = await listNotes()
  if (!files.length) return ctx.reply('No note files found. Add .md files to the notes directory first.')
  const filename = editMode ? previous.filename
    : parsed.operation === 'continue' && files.includes(ctx.session.lastAddedFile)
      ? ctx.session.lastAddedFile : files[0]
  const pending = {
    ...parsed, filename, originalMessage: message, isVoice,
    previewMsgId: editMode ? previous.previewMsgId : undefined,
  }
  if (parsed.operation === 'continue') {
    pending.baseContent = await readNote(filename)
    if (!pending.baseContent.trim()) return ctx.reply('This file has no note to append to. Send a regular note first.')
  }
  cancelAutoSave(ctx.chat.id)
  ctx.session.pendingNote = pending
  const options = { reply_markup: captureKeyboard(isVoice, lang) }
  if (editMode) {
    await ctx.telegram.editMessageText(ctx.chat.id, pending.previewMsgId, undefined, buildPreview(pending), options)
  } else {
    const sent = await ctx.reply(buildPreview(pending), options)
    pending.previewMsgId = sent.message_id
  }
  scheduleAutoSave(ctx.chat.id, { telegram: ctx.telegram, session: ctx.session })
}
