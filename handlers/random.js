import { listNotes, readNote } from '../services/notes.js'
import { splitNotes, sampleNotes } from '../helpers/random-notes.js'

export const handleRandom = async (ctx) => {
  const arg = ctx.message.text.replace(/^\/random(?:@\w+)?/, '').trim()
  const count = arg ? Number(arg) : 1
  if (!/^\d*$/.test(arg) || !Number.isInteger(count) || count < 1 || count > 10) {
    return ctx.reply('Use /random or /random 1–10, then choose a file.')
  }
  const files = await listNotes()
  if (!files.length) return ctx.reply('No note files found.')
  // Use indices so long filenames cannot exceed Telegram callback-data limits.
  ctx.session.randomFiles = files
  await ctx.reply(`Choose a file for ${count === 1 ? 'a random note' : `${count} random notes`}.`, {
    reply_markup: { inline_keyboard: files.map((f, index) => [{
      text: f, callback_data: `random:${count}:${index}`,
    }]) },
  })
}

export const handleRandomSelect = async (ctx) => {
  const count = Number(ctx.match[1])
  const filename = ctx.session.randomFiles?.[Number(ctx.match[2])]
  if (!filename || !(await listNotes()).includes(filename)) return ctx.answerCbQuery('File no longer available. Use /random again.')
  await ctx.answerCbQuery()
  const allNotes = splitNotes(await readNote(filename))
  const render = notes => {
    const text = `${filename}\n\n${notes.join('\n\n') || 'This file has no notes.'}`
    // Keep the interaction in one message within Telegram's text limit.
    return text.length > 4000 ? `${text.slice(0, 3970).replace(/[\uD800-\uDBFF]$/, '')}\n\n[Note text truncated]` : text
  }
  const previousText = ctx.callbackQuery.message?.text
  const candidates = count === 1 && allNotes.length > 1
    ? allNotes.filter(note => render([note]) !== previousText)
    : allNotes
  const notes = sampleNotes(candidates.length ? candidates : allNotes, count)
  try {
    // Plain text preserves note content without Telegram Markdown interpretation.
    await ctx.editMessageText(render(notes), {
      reply_markup: { inline_keyboard: [[{
        text: 'Reroll', callback_data: `random:${count}:${ctx.match[2]}`,
      }]] },
    })
  } catch (err) {
    // Rerolling a file with one note can produce the same message.
    if (!err.description?.includes('message is not modified')) throw err
  }
}
