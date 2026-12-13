const DATE_HELP = 'Use YYYY-MM-DD HH:mm (optional :ss), or :date followed by that date, then a newline and your note. Dates must be valid calendar dates. Relative dates and timezone suffixes are not supported.'

export function messageTimestamp(unixTime) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(unixTime == null ? Date.now() : unixTime * 1000))
  const values = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}`
}

export function parseCapture(message, timestamp) {
  const text = message.replace(/\r\n/g, '\n')
  const [first, ...lines] = text.split('\n')
  if (/^:append(?:\s|$)/.test(first)) {
    if (first.trim() !== ':append') throw new Error('Put :append on its own line, followed by your note.')
    const body = lines.join('\n')
    if (!body.trim()) throw new Error('Add a note after :append.')
    return { operation: 'continue', body, content: body, timestamp }
  }
  let body = text
  if (/^:date(?:\s|$)/.test(first) || /^\d{4}-\d{2}-\d{2}(?:\s|$)/.test(first)) {
    const match = first.match(/^(?::date )?(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/)
    if (!match) throw new Error(DATE_HELP)
    const [, y, m, d, h, min, sec = '00'] = match
    const date = new Date(`${y}-${m}-${d}T${h}:${min}:${sec}Z`)
    if (Number(y) < 1 || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== `${y}-${m}-${d}T${h}:${min}:${sec}`) {
      throw new Error(DATE_HELP)
    }
    timestamp = `${y}-${m}-${d} ${h}:${min}${sec === '00' && !match[6] ? '' : `:${sec}`}`
    body = lines.join('\n')
  }
  if (!body.trim()) throw new Error('Add some note text.')
  return { operation: 'append', body, content: `---\n${timestamp}\n${body}`, timestamp }
}

export function buildPreview(pending) {
  return `${pending.filename}\n\n${pending.operation === 'continue' ? 'Append to last note\n\n' : ''}${pending.content}`
}

const LANG_LABELS = { uk: '🇺🇦', en: '🇬🇧', ru: '🇷🇺', auto: '🌐' }
export function captureKeyboard(isVoice = false, lang = 'uk') {
  const buttons = [
    { text: '✓ Save', callback_data: 'note:confirm', style: 'success' },
    { text: isVoice ? '🗂️' : 'Change file', callback_data: 'note:refile' },
  ]
  if (isVoice) buttons.push({ text: LANG_LABELS[lang] || '🌐', callback_data: 'note:lang' })
  buttons.push({ text: '✗ Cancel', callback_data: 'note:cancel', style: 'danger' })
  return { inline_keyboard: [buttons] }
}
