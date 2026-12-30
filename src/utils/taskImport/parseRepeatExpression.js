import { findRepeat } from '../taskParser/locales/en/repeat.js'
import { importMessage } from './importMessage.js'

const WEEKDAY =
  '(?:monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun)'
const WEEKDAYS = new RegExp(`^every ${WEEKDAY}(?:(?:, ?| and | )${WEEKDAY})*$`)
const NTH_WEEKDAY = new RegExp(
  '^(first|second|third|fourth|last|[1-4](?:st|nd|rd|th)) ' +
    '(monday|tuesday|wednesday|thursday|friday|saturday|sunday) of (?:the )?month$',
)
const INTERVAL = /^every ([1-9]\d*) (days?|weeks?|months?|years?)$/
const MONTH_DAY = /^(\d+)(?:st|nd|rd|th)? of every month$/
const SIMPLE = new RegExp(
  '^(?:every day|daily|everyday|every week|weekly|every month|monthly|every year|' +
    'bi-?weekly|every other (?:day|week|month|year))$',
)

// Imports accept a documented subset of quick-add expressions, always in English. An anchored
// grammar is essential: the sentence parser intentionally ignores unknown words.
export function parseRepeatExpression(
  value,
  { referenceDate = new Date() } = {},
) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(importMessage('repeatRequired'))
  }
  const expression = value.trim().toLowerCase().replace(/\s+/g, ' ')
  const interval = expression.match(INTERVAL)
  const monthDay = expression.match(MONTH_DAY)
  if (
    !(
      SIMPLE.test(expression) ||
      interval ||
      monthDay ||
      WEEKDAYS.test(expression) ||
      NTH_WEEKDAY.test(expression)
    ) ||
    (interval && !Number.isSafeInteger(Number(interval[1]))) ||
    (monthDay && (Number(monthDay[1]) < 1 || Number(monthDay[1]) > 31))
  ) {
    throw new Error(importMessage('unsupportedRepeat', { value }))
  }
  const parsed = findRepeat(expression, new Date(referenceDate))
  if (
    !parsed ||
    parsed.span.start !== 0 ||
    parsed.span.end !== expression.length
  ) {
    throw new Error(importMessage('incompleteRepeat', { value }))
  }
  // Keep the same reference-time default as quick add. The payload builder
  // overrides it when the template supplies a first due date.
  return {
    dueDate: parsed.dueDate?.toISOString(),
    name: parsed.name,
    result: parsed.value,
  }
}
