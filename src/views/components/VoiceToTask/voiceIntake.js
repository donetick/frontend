import { parseTaskText } from '../../../utils/taskParser/index.js'
import {
  findAssignees,
  findLabels,
} from '../../../utils/taskParser/mentions.js'
import { maskSpans, removeSpans } from '../../../utils/taskParser/text.js'
import { generateUUID } from '../../../utils/UUID.js'
import { normalizeSpokenText } from './voiceNormalizer.js'

// A conjunction alone isn't enough: keep object lists, shared verbs ("wash
// and then fold laundry") and repeat days together.
const ACTION = new RegExp(
  '^(?:book|bring|buy|call|cancel|change|check|clean|collect|contact|cook|do|drop off|email|feed|' +
    'file|finish|fix|get|go|make|meet|mop|order|organize|pay|pick up|plan|prepare|print|put|renew|' +
    'repair|replace|reply|return|review|schedule|send|set up|submit|take|text|update|vacuum|visit|' +
    'walk|wash|water|write)\\s+(?!(?:it|them|that|those|today|tomorrow)\\b)\\S',
  'i',
)
const REQUEST =
  /^(?:please )?(?:(?:i|we) (?:also )?(?:need|have|want) to|remind me to|remember to|don['’]?t forget to)\b[ ,]*/i
const trim = text => text.replace(/^[\s,;:.!?]+|[\s,;:.!?]+$/g, '')
const clean = text =>
  trim(text)
    .replace(/^(?:(?:ok(?:ay)?|so|let['’]?s see)[, ]+)+/i, '')
    .replace(REQUEST, '')
    .replace(
      /\b(?:by|due(?: on)?) (?=(?:today|tomorrow|(?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)/gi,
      '',
    )
    .replace(/\bat (noon|midnight)\b/gi, '$1')
    .replace(/(?:,? and |, )(?=[@#*]|(?:high |medium |low )?priority\b)/gi, ' ')
    .trim()

const BOUNDARY = new RegExp(
  [
    String.raw`\b(?<drop>scratch (?:that|this|it)|never ?mind)\b`,
    String.raw`\b(?<remove>forget|delete|remove|cancel) (?:that|this|it|(?:the )?last(?: one| task)?)(?=[.,!?;]|$)`,
    String.raw`\b(?:and )?(?<edit>(?:actually[, ]+)?(?:i meant|make (?:that|it)|change (?:that|it) to)|actually)\b`,
    String.raw`\b(?:and )?(?:also|(?:next|new|another) task)\b`,
    String.raw`(?<join>[,;.!?]\s+|\b(?:and then|then|and)\s+)`,
  ].join('|'),
  'gi',
)

// Read from left to right so "A, next task B, scratch that, C" keeps A.
// Mask known names so a label such as "Buy and Sell" cannot act as a command.
function* commands(text, context) {
  const masked = maskSpans(text, [
    ...findAssignees(text, context.members).spans,
    ...findLabels(text, context.labels).spans,
  ])
  let start = 0
  let kind = 'continue'
  const piece = value => ({
    kind,
    text: kind === 'edit' ? value.replace(/ instead$/i, '') : value,
  })
  for (const match of masked.matchAll(BOUNDARY)) {
    const { drop, edit, join, remove } = match.groups
    const before = clean(text.slice(start, match.index))
    const end = match.index + match[0].length
    const after = trim(masked.slice(end))
    if (join) {
      if (!REQUEST.test(after) && !ACTION.test(after)) continue
      if (before && kind !== 'edit' && !/\S+\s+\S/.test(before)) continue
      if (!before && kind !== 'continue') continue
    }
    // A correction needs a new action or a recognized field right after
    // it. Don't truncate "check if it actually works tomorrow".
    if (edit && !ACTION.test(after) && !REQUEST.test(after)) {
      const replacement = clean(text.slice(end))
      if (parseTaskText(replacement, context).highlights[0]?.start !== 0)
        continue
    }
    if (/^also$/i.test(match[0]) && /\b(?:i|we)$/i.test(before)) continue
    if (remove && /\b(?:don['’]?t|not)$/i.test(before)) continue
    if (before) yield piece(before)
    if (drop || remove) yield { kind: 'drop' }
    kind = edit ? 'edit' : 'new'
    start = end
  }
  const tail = clean(text.slice(start))
  if (tail) yield piece(tail)
}

const CLOCK =
  /\b(?:at \d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?|\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2}|noon|midnight)\b/i

// Preserve the unedited half of "Friday at 5pm" on "actually Saturday"
// or "make that at 6pm". Keep the date and clock adjacent for Quick Add.
const reviseDate = (previous, next) => {
  const clock = previous.match(CLOCK)?.[0]
  if (!CLOCK.test(next)) return clock ? `${next} ${clock}` : next
  if (trim(next.replace(CLOCK, ''))) return next
  return `${trim(previous.replace(CLOCK, ''))} ${next}`.trim()
}

const revise = (previous, text, parsed, context, explicit) => {
  const old = parseTaskText(previous, context)
  const changed = new Set(parsed.highlights.map(h => h.type))
  const replace = old.highlights.filter(
    ({ type }) =>
      changed.has(type) && (explicit || !['assignee', 'label'].includes(type)),
  )
  const oldDate = replace.find(h => h.type === 'dueDate')
  const newDate = parsed.highlights.find(h => h.type === 'dueDate')
  if (oldDate && newDate) {
    const date = reviseDate(
      previous.slice(oldDate.start, oldDate.end),
      text.slice(newDate.start, newDate.end),
    )
    text = text.slice(0, newDate.start) + date + text.slice(newDate.end)
  }
  return `${removeSpans(previous, replace)} ${text}`.trim()
}

// Only a final transcript changes the editable cards. The same operation can
// run on an interim result for preview without mutating the previous state.
export const applyVoiceUtterance = (
  segments,
  raw,
  {
    activeId,
    held = false,
    makeId = generateUUID,
    members = [],
    now = new Date(),
    userLabels = [],
  } = {},
) => {
  const context = { labels: userLabels, members, now }
  const text = normalizeSpokenText(raw, { members, userLabels })
  const next = [...segments]
  let dropped = false
  for (const command of commands(text, context)) {
    const last = next.at(-1)
    if (command.kind === 'drop') {
      if (last) {
        next.pop()
        dropped = true
        activeId = null
      }
      continue
    }
    const edit = command.kind === 'edit'
    const continuing = command.kind === 'continue' && last?.id === activeId
    const piece = command.text
    if (last && (edit || continuing)) {
      const parsed = parseTaskText(piece, context)
      const detailsOnly = !parsed.title && parsed.highlights.length > 0
      if (
        detailsOnly ||
        edit ||
        held ||
        !parseTaskText(last.text, context).title
      ) {
        const revised = detailsOnly
          ? revise(last.text, piece, parsed, context, edit)
          : edit
            ? piece
            : `${last.text} ${piece}`
        next[next.length - 1] = { ...last, text: revised }
        activeId = last.id
        continue
      }
    }
    activeId = makeId()
    next.push({ id: activeId, text: piece })
  }
  return { activeId, dropped, segments: next }
}
