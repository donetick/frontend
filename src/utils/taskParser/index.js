import { findDueDate } from './dates.js'
import en from './locales/en/index.js'
import {
  findAssignees,
  findLabels,
  findPoints,
  findPriority,
} from './mentions.js'
import { maskSpans, overlaps, removeSpans, subtractSpan } from './text.js'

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
  const repeat = language.findRepeat(schedule, now)
  const dueDate = findDueDate(schedule, {
    language,
    now,
    repeat,
  })
  if (repeat) claim('repeat', [repeat.span])
  claim('priority', priority.spans)
  for (const span of dueDate?.spans || []) {
    claim('dueDate', subtractSpan(text, span, repeat?.span))
  }

  return {
    assignees: assignee.items,
    dueDate: dueDate?.value ?? repeat?.dueDate ?? null,
    highlights: highlights.sort((a, b) => a.start - b.start),
    isAnyone: assignee.isAnyone,
    labels: label.items,
    points: points.value,
    priority: priority.value,
    repeat: repeat && { name: repeat.name, value: repeat.value },
    title: removeSpans(text, highlights),
  }
}
