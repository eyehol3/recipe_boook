import { savePending, savedLabel } from '../services/pending-note.js'
import { capture as log } from './logger.js'

const timers = new Map()
const AUTOSAVE_DELAY = 20_000
const POLL_INTERVAL = 5_000

/** Polling accommodates background timer throttling on Android/Termux. */
export function scheduleAutoSave(chatId, { telegram, session }) {
  cancelAutoSave(chatId)
  const deadline = Date.now() + AUTOSAVE_DELAY
  const intervalId = setInterval(async () => {
    if (Date.now() < deadline) return
    cancelAutoSave(chatId)
    const pending = session.pendingNote
    if (!pending) return
    try {
      await savePending(session, pending)
      const text = `⚡ ${savedLabel(pending)} ${pending.filename}.`
      try {
        await telegram.editMessageText(chatId, pending.previewMsgId, undefined, text,
          { reply_markup: { inline_keyboard: [] } })
      } catch (_) {
        await telegram.sendMessage(chatId, text)
      }
    } catch (err) {
      log.error({ err, chatId }, 'Auto-save failed')
      try {
        await telegram.sendMessage(chatId, `Could not auto-save. ${err.message} Your pending note is still available.`)
      } catch (_) { /* best effort */ }
    }
  }, POLL_INTERVAL)
  timers.set(chatId, intervalId)
}

export function cancelAutoSave(chatId) {
  const timer = timers.get(chatId)
  if (timer) {
    clearInterval(timer)
    timers.delete(chatId)
  }
}
