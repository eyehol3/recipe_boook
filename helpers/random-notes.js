import { randomInt } from 'node:crypto'

/** A note begins at a horizontal rule followed by a timestamp. Keep internal rules intact. */
export function splitNotes(content) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const starts = []
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^---\s*$/.test(lines[i]) && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?\s*$/.test(lines[i + 1])) starts.push(i)
  }
  if (!starts.length) return content.trim() ? [content.trim()] : []
  return starts.map((start, index) => lines.slice(start, starts[index + 1] ?? lines.length).join('\n').trim())
}

export function sampleNotes(notes, count) {
  const pool = [...notes]
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const j = randomInt(i, pool.length)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count)
}
