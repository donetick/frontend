// Text helpers shared by every language. Nothing here knows any words.

const WORD = '[\\p{L}\\p{N}_]'
export const isWordChar = char => /[\p{L}\p{N}_]/u.test(char || '')

// "sun" is not a word of its own in "sunny", "sun-dried" or "sun's".
const WORD_END = `(?!['’-]?${WORD})`

export const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const startsWord = (text, start) =>
  !isWordChar(text[start - 1]) &&
  !(/['’-]/.test(text[start - 1] || '') && isWordChar(text[start - 2]))

export const isWholeWord = (text, { end, start }) =>
  startsWord(text, start) &&
  new RegExp(`^${WORD_END}`, 'u').test(text.slice(end))

// Starts are checked by hand because older Safari can't load a regex with a
// lookbehind.
const findAll = (text, source, canStart) => {
  const regex = new RegExp(source, 'giu')
  const found = []
  let match
  while ((match = regex.exec(text)) !== null) {
    const start = match.index
    if (canStart(start)) {
      found.push({ end: start + match[0].length, captures: match, start })
    } else {
      regex.lastIndex = start + 1
    }
  }
  return found
}

/** Every place `source` matches as whole words, ignoring case. */
export const findPhrases = (text, source) =>
  findAll(text, `(?:${source})${WORD_END}`, start => startsWord(text, start))

/**
 * Every place a symbol like "#" is used. It may touch the text before it, as
 * in languages written without spaces, unless that matches `notAfter`.
 */
export const findSymbols = (text, source, { notAfter, wholeWord } = {}) =>
  findAll(
    text,
    `(?:${source})${wholeWord ? WORD_END : '(?![A-Za-z0-9_])'}`,
    start => !notAfter?.test(text[start - 1] || ''),
  )

export const overlaps = (a, b) => a.start < b.end && b.start < a.end

/** Blanks out ranges without moving the text around them. */
export const maskSpans = (text, spans) =>
  spans.reduce(
    (masked, { end, start }) =>
      masked.slice(0, start) + '\uFFFC'.repeat(end - start) + masked.slice(end),
    text,
  )

/** What is left of a range outside another one: nothing, or one or two parts. */
export const subtractSpan = (text, span, taken) => {
  if (!taken || !overlaps(span, taken)) return [span]
  return [
    { end: taken.start, start: span.start },
    { end: span.end, start: taken.end },
  ]
    .filter(({ end, start }) => start < end)
    .map(({ end, start }) => {
      const part = text.slice(start, end)
      return {
        end: end - (part.length - part.trimEnd().length),
        start: start + (part.length - part.trimStart().length),
      }
    })
    .filter(({ end, start }) => start < end)
}

/** The text without the given ranges, tidied up where they were cut out. */
export const removeSpans = (text, spans) => {
  if (!spans.length) return text.replace(/\s+/g, ' ').trim()
  let kept = ''
  let last = 0
  const append = part => {
    const next = part.trimStart()
    const closes = /^(?:[,.;:!?](?=\s|$)|\))/.test(next)
    const opens = /\($/.test(kept)
    kept =
      kept.trimEnd() + (kept && next && !closes && !opens ? ' ' : '') + next
  }
  for (const { end, start } of [...spans].sort((a, b) => a.start - b.start)) {
    append(text.slice(last, start))
    last = end
  }
  append(text.slice(last))
  return kept
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:]+|[\s,;:]+$/g, '')
}
