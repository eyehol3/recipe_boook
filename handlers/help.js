export const handleHelp = (ctx) => ctx.reply(
  'Send text or voice to preview a note in the most recently modified file.\n' +
  'Save confirms it. Change file chooses another destination, newest files first.\n' +
  'Notes auto-save after 20 seconds or when you send the next valid note. Reply to a pending preview to revise it.\n\n' +
  ':append\nsome note\nContinues the last saved note, with no new separator or timestamp. After a restart, uses the most recently modified file.\n\n' +
  '2026-12-13 12:26\nsome note\nUses that date for this note. The :date prefix is also supported. Exact YYYY-MM-DD HH:mm format, with optional :ss seconds. Valid calendar dates only. No relative dates or timezone suffixes. Message timestamps use Europe/Kyiv. Custom dates are stored as written.\n\n' +
  '/random — choose a file, then the message becomes a random note with a Reroll button\n' +
  '/random 5 — show up to 5 distinct notes in the same message (1–10). Long results are truncated.\n' +
  '/list — show files, newest first\n' +
  '/ask <question> or ?<question> — AI search (requires OpenRouter)\n' +
  '/help — this message'
)
