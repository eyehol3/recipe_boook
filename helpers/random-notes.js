import { randomInt } from 'node:crypto'

/** A note begins at a timestamp. Strip legacy separators and keep internal rules intact. */
export function splitNotes(content) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const starts = []
  for (let i = 0; i < lines.length; i++) {
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?\s*$/.test(lines[i])) starts.push(i)
  }
  if (!starts.length) return content.trim() ? [content.trim()] : []
  return starts.map((start, index) => {
    let end = starts[index + 1] ?? lines.length
    if (index + 1 < starts.length) {
      while (end > start && !lines[end - 1].trim()) end--
      if (/^---\s*$/.test(lines[end - 1])) end--
    }
    return lines.slice(start, end).join('\n').trim()
  })
}

export function sampleNotes(notes, count) {
  const pool = [...notes]
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const j = randomInt(i, pool.length)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}
