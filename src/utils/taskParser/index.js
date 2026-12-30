import { findDueDate } from './dates.js'
import { applyLimits } from './limits.js'
import en from './locales/en/index.js'
import {
  findAssignees,
  findLabels,
  findPoints,
  findPriority,
} from './mentions.js'
import {
  findPhrases,
  maskSpans,
  overlaps,
  removeSpans,
  subtractSpan,
} from './text.js'

// "Until the 5th of January" is an end, though "5th of January" alone would be
// a repeat. `ends` are the phrases passed over for that.
const findRepeat = (text, language, now, ends = []) => {
  const repeat = language.findRepeat(text, now)
  if (!repeat) return { ends, repeat }
  const before = text.slice(0, repeat.span.start).trimEnd()
  const isEnd = findPhrases(
    before,
    `(?:${language.endWords})(?:\\s+(?:on|the))*`,
  ).some(({ end }) => end === before.length)
  return isEnd
    ? findRepeat(maskSpans(text, [repeat.span]), language, now, [
        ...ends,
        repeat.span,
      ])
    : { ends, repeat }
}

/**
 * Reads one line of text as a task. Each finder says which ranges of the text
 * it recognized; those exact ranges are highlighted and left out of the title,
 * so the two always agree. Nothing is recognized in the `ignored` ranges.
 */
export const parseTaskText = (
  text,
  {
    ignored = [],
    labels = [],
    language = en,
    members = [],
    now = new Date(),
  } = {},
) => {
  const highlights = []
  const claim = (type, spans) =>
    highlights.push(
      ...spans
        .filter(span => !highlights.some(taken => overlaps(taken, span)))
        .map(span => ({ ...span, type })),
    )

  const readable = maskSpans(text, ignored)
  const label = findLabels(readable, labels)
  const assignee = findAssignees(readable, members)
  const points = findPoints(readable, language)
  claim('label', label.spans)
  claim('assignee', assignee.spans)
  claim('points', points.spans)

  // A label called "daily" or a person called May is not a schedule.
  const words = maskSpans(readable, highlights)
  const priority = findPriority(words, language)
  const schedule = maskSpans(words, priority.spans)
  const { ends, repeat } = findRepeat(schedule, language, now)
  const limits = language.findLimits(schedule, {
    ...language,
    now,
    repeat,
  })
  // An end must never be read as the start, whether it can be kept or not.
  const limitSpans = [
    ...ends,
    ...limits.plain,
    ...limits.stops.map(({ span }) => span),
    ...[limits.season, limits.start].map(part => part?.span),
  ].filter(Boolean)
  const dueDate = findDueDate(maskSpans(schedule, limitSpans), {
    language,
    now,
    repeat,
    start: limits.start,
  })
  const limited = repeat && applyLimits(repeat, limits, dueDate, now)
  if (repeat) claim('repeat', [repeat.span, ...limited.spans])
  claim('priority', priority.spans)
  for (const span of dueDate?.spans || []) {
    claim('dueDate', subtractSpan(text, span, repeat?.span))
  }

  return {
    assignees: assignee.items,
    dueDate: (limited ? limited.dueDate : dueDate?.value) ?? null,
    highlights: highlights.sort((a, b) => a.start - b.start),
    isAnyone: assignee.isAnyone,
    labels: label.items,
    points: points.value,
    priority: priority.value,
    repeat: repeat && {
      // How long it goes on for, if that is how its end was given.
      length: limited.length,
      name: repeat.name,
      value: limited.value,
    },
    title: removeSpans(text, highlights),
  }
}
