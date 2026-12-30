import { isWordChar, overlaps } from './text.js'

// Ranges of the text that look like a date, a label and so on, but that the
// user said are just words.

const joinsWord = (text, { end, start }) =>
  (isWordChar(text[start - 1]) && isWordChar(text[start])) ||
  (isWordChar(text[end - 1]) && isWordChar(text[end]))

/**
 * Where ranges of `before` are in `after`. Ranges the edit touched are left
 * out, also when it only made their word longer. `caret` is where the edit
 * ended, which tells which "a" of "aa" is the new one.
 */
export const moveSpans = (spans, before, after, caret = 0) => {
  if (before === after) return spans
  const shortest = Math.min(before.length, after.length)
  const longestTail = Math.min(shortest, after.length - caret)
  let tail = 0
  while (
    tail < longestTail &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail++
  }
  let start = 0
  while (start < shortest - tail && before[start] === after[start]) start++
  const end = before.length - tail
  const shift = after.length - before.length

  return spans.flatMap(span => {
    if (span.start < end && span.end > start) return []
    const by = span.start >= end ? shift : 0
    const moved = { ...span, end: span.end + by, start: span.start + by }
    return joinsWord(after, moved) && !joinsWord(before, span) ? [] : [moved]
  })
}

/**
 * The ignored ranges after asking for one of them back. A task has one due
 * date, so in "Today call April" using April makes Today just a word.
 * `findHighlights` reads the text with the given ranges ignored.
 */
export const restoreSpan = (ignored, span, findHighlights) => {
  const rest = ignored.filter(({ start }) => start !== span.start)
  let next = rest
  for (;;) {
    const highlights = findHighlights(next)
    if (highlights.some(found => overlaps(found, span))) return next
    // A stop competes with another stop, never with the repeat it needs.
    const rivals = highlights.filter(
      found => found.type === span.type && found.repeatPart === span.repeatPart,
    )
    if (!rivals.length) return rest
    next = [...next, ...rivals]
  }
}
