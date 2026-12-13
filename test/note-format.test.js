import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCapture, messageTimestamp } from '../helpers/note-format.js'
import { splitNotes, sampleNotes } from '../helpers/random-notes.js'

test('regular notes preserve text and use fixed structure', () => {
  assert.equal(parseCapture('hello\n*world*', '2026-12-13 12:26').content, '---\n2026-12-13 12:26\nhello\n*world*')
})
test('message timestamp uses Europe/Kyiv', () => {
  assert.equal(messageTimestamp(Date.parse('2026-12-13T10:26:00Z') / 1000), '2026-12-13 12:26')
})
test('date accepts exact minute or second precision with or without the flag', () => {
  for (const prefix of ['', ':date ']) {
    assert.equal(parseCapture(`${prefix}2026-12-13 12:26\nhello`, 'unused').content, '---\n2026-12-13 12:26\nhello')
    assert.equal(parseCapture(`${prefix}2024-02-29 23:59:59\nhello`, 'unused').timestamp, '2024-02-29 23:59:59')
  }
})
test('date rejects invalid and ambiguous dates', () => {
  for (const value of ['2026-02-29 12:26', '2026-04-31 12:26', '2026-12-13 24:00', 'tomorrow', '13/12/2026', '2026-12-13 12:26Z']) {
    assert.throws(() => parseCapture(`:date ${value}\nnote`, 'unused'), /valid calendar dates/)
  }
})
test('append has no separator or timestamp and requires a body', () => {
  assert.equal(parseCapture(':append\nsome note', 'now').operation, 'continue')
  assert.equal(parseCapture(':append\nsome note', 'now').content, 'some note')
  assert.throws(() => parseCapture(':append', 'now'))
  assert.throws(() => parseCapture(':append some note', 'now'))
})
test('random splitting preserves internal rules and skips file preamble', () => {
  const notes = splitNotes('# title\n---\n2026-12-13 12:26\none\n---\ninternal\n---\n2026-12-14 12:26\ntwo')
  assert.equal(notes.length, 2)
  assert.ok(notes[0].includes('---\ninternal'))
  assert.deepEqual(splitNotes('legacy note'), ['legacy note'])
  assert.deepEqual(splitNotes(''), [])
})
test('random samples are distinct and bounded by available notes', () => {
  const original = ['a', 'b', 'c', 'd']
  const sample = sampleNotes(original, 3)
  assert.equal(new Set(sample).size, 3)
  assert.equal(sampleNotes(original, 10).length, 4)
  assert.deepEqual(original, ['a', 'b', 'c', 'd'])
})
