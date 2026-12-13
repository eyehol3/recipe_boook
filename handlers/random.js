import { listNotes, readNote } from '../services/notes.js'
import { splitNotes, sampleNotes } from '../helpers/random-notes.js'

export const handleRandom = async (ctx) => {
  const arg = ctx.message.text.replace(/^\/random(?:@\w+)?/, '').trim()
  const count = arg ? Number(arg) : 3
  if (!/^\d*$/.test(arg) || !Number.isInteger(count) || count < 1 || count > 10) {
    return ctx.reply('Use /random or /random 1–10, then choose a file.')
  }
  const files = await listNotes()
  if (!files.length) return ctx.reply('No note files found.')
  // Use indices so long filenames cannot exceed Telegram callback-data limits.
  ctx.session.randomFiles = files
  await ctx.reply(`Choose a file for ${count} random notes.`, {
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
  const notes = sampleNotes(splitNotes(await readNote(filename)), count)
  if (!notes.length) return ctx.reply('This file has no notes.')
  await ctx.reply(`${filename} — ${notes.length} random note${notes.length === 1 ? '' : 's'}`)
  for (const note of notes) {
    // Plain text preserves note content without Telegram Markdown interpretation.
    for (let offset = 0; offset < note.length; offset += 4000) await ctx.reply(note.slice(offset, offset + 4000))
  }
}
