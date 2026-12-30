const CLASS_NAMES = {
  assignee: 'highlight-assignee',
  dueDate: 'highlight-date',
  label: 'highlight-label',
  points: 'highlight-points',
  priority: 'highlight-priority',
  repeat: 'highlight-repeat',
}

/**
 * The recognized pieces of the text and the ones the user ignored, in order.
 * `seen` holds the pieces already shown, so only new ones animate.
 */
export const markMatches = (text, highlights, ignored, seen) => {
  const keys = new Set()
  const found = highlights.map(highlight => {
    const { end, start, type } = highlight
    const key = `${type}:${text.slice(start, end).toLowerCase()}`
    keys.add(key)
    return { ...highlight, isNew: !seen.has(key) }
  })
  const matches = [
    ...found,
    ...ignored.map(span => ({ ...span, isIgnored: true })),
  ].sort((a, b) => a.start - b.start)
  return { keys, matches }
}

/**
 * The matches that still hold while newer text waits to be read: the ones
 * before the edit, so their colors don't flicker away on every keystroke.
 */
export const keepMatches = ({ matches, text }, nextText) => {
  if (text === nextText) return matches
  let common = 0
  while (common < text.length && text[common] === nextText[common]) common++
  return matches.filter(({ end }) => end <= common)
}

/**
 * The text as strings and spans, one span per match. Ignored ones look like
 * any other text, but can still be found by their `data-start`.
 */
export const highlightText = (text, matches) => {
  const parts = []
  let last = 0
  for (const { end, isIgnored, isNew, start, type } of matches) {
    if (start > last) parts.push(text.slice(last, start))
    parts.push(
      <span
        key={start}
        data-start={start}
        {...(!isIgnored && {
          className: `${CLASS_NAMES[type]}${isNew ? ' highlight-appear' : ''}`,
          style: {
            textDecoration: 'underline',
            textDecorationStyle: 'dashed',
            textDecorationThickness: '2px',
          },
        })}
      >
        {text.slice(start, end)}
      </span>,
    )
    last = end
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
