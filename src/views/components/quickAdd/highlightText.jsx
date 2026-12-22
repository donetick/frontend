const CLASS_NAMES = {
  assignee: 'highlight-assignee',
  dueDate: 'highlight-date',
  label: 'highlight-label',
  points: 'highlight-points',
  priority: 'highlight-priority',
  repeat: 'highlight-repeat',
}

/**
 * The text as strings and spans, one span per recognized piece. `seen` holds
 * the pieces already shown, so only new ones animate.
 */
export const highlightText = (text, highlights, seen) => {
  const parts = []
  const keys = new Set()
  let last = 0
  for (const { end, start, type } of highlights) {
    if (start > last) parts.push(text.slice(last, start))
    const content = text.slice(start, end)
    const key = `${type}:${content.toLowerCase()}`
    keys.add(key)
    parts.push(
      <span
        key={start}
        className={`${CLASS_NAMES[type]}${seen.has(key) ? '' : ' highlight-appear'}`}
        style={{
          textDecoration: 'underline',
          textDecorationStyle: 'dashed',
          textDecorationThickness: '2px',
        }}
      >
        {content}
      </span>,
    )
    last = end
  }
  if (last < text.length) parts.push(text.slice(last))
  return { keys, parts }
}

/**
 * The same parts while newer text waits to be read: spans before the edit stay,
 * so existing colors don't flicker away on every keystroke.
 */
export const keepHighlights = ({ parts, text }, nextText) => {
  if (text === nextText) return parts
  let common = 0
  while (common < text.length && text[common] === nextText[common]) common++

  const kept = []
  let length = 0
  for (const part of parts) {
    const content = typeof part === 'string' ? part : part.props.children
    if (length + content.length > common) break
    kept.push(part)
    length += content.length
  }
  return [...kept, nextText.slice(length)]
}
