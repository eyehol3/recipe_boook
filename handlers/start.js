export const handleStart = (ctx) => {
  return ctx.reply(
    'Recipe Book bot.\n\n' +
    'Send a note to preview an append to the most recently modified file.\n' +
    'Use :append to continue a note, :date for a custom timestamp, or /random for random notes.\n' +
    'Use /ask or start with ? to query your notes.\n\n' +
    '/help for all commands.'
  )
}
