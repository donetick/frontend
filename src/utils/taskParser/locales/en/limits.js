import moment from 'moment'

import { findPhrases, isWholeWord, overlaps } from '../../text.js'
import { DAY, MONTH, MONTHS, namesIn } from './repeat.js'

// English for when a repeat ends and which part of the year it runs.

const ONES = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
]
const TEENS = [
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
]
const TENS = [
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
]
const NUMBER =
  `(?:[1-9]\\d{0,3}|(?:${TENS.join('|')})(?:[\\s-](?:${ONES.join('|')}))?|` +
  `${[...TEENS, ...ONES].join('|')})`
const UNIT = '(?:days?|weeks?|months?|years?)'

const toNumber = text => {
  if (/^\d/.test(text)) return Number(text)
  return text
    .toLowerCase()
    .split(/[\s-]+/)
    .reduce((sum, word) => {
      if (TENS.includes(word)) return sum + (TENS.indexOf(word) + 2) * 10
      if (TEENS.includes(word)) return sum + TEENS.indexOf(word) + 10
      return sum + ONES.indexOf(word) + 1
    }, 0)
}

// "Until March" stops before it, "through March" after it.
const UNTIL = '(?:up\\s+)?(?:until|till|til)'
const THROUGH = 'through|thru'
export const endWords = `${UNTIL}|${THROUGH}|(?:and\\s+)?(?:ending|ends)`
const END_OF = /^end\s+of\s+(?:(?:the|this)\s+)?/i
const isUntil = text => new RegExp(`^\\s*(?:${UNTIL})\\s`, 'i').test(text)

const AFTER = '(?:ending|ends)\\s+after'
// What follows how often something is done: "3 times a day".
const NOT_A_RATE =
  '(?!\\s*/|\\s+(?:an?|per|each|daily|weekly|monthly|yearly|tables?)(?![a-z]))'
const RATE =
  `(?:for\\s+)?(?:once|twice|${NUMBER}\\s*(?:times?|x|${UNIT}))` +
  '\\s+(?:an?|per|each)\\s+(?:day|week|month|year)'
const COUNT = `(?:(for|${AFTER})\\s+)?(${NUMBER})\\s+(?:times|occurrences?)${NOT_A_RATE}`
const LENGTH =
  `(?:for\\s+(?:the\\s+)?(?:next\\s+)?|${AFTER}\\s+)(${NUMBER}|an?)\\s+` +
  `(?:more\\s+)?(${UNIT})${NOT_A_RATE}`
const NEXT_LENGTH = `for\\s+the\\s+next()\\s+(${UNIT})`
const CONNECTOR = `\\s+(?:to|${UNTIL}|${THROUGH})\\s+|\\s*[-–]\\s*`
const MONTH_RANGE =
  `(?:(?:from\\s+)?(${MONTH})(${CONNECTOR})(${MONTH}))|` +
  `(?:between\\s+(${MONTH})(\\s+and\\s+)(${MONTH}))`
const EXCEPT = '(?:except|excluding)(?:\\s+(?:for|in|on|during))?'
const EXCEPT_NAMES = `${EXCEPT}\\s+(?:${MONTH}|${DAY})(?:(?:\\s*,\\s*|\\s+(?:and|or)\\s+|\\s*&\\s*)(?:${MONTH}|${DAY}))*`

const toSpan = ({ end, start }) => ({ end, start })
const isFree = (span, taken) => !taken.some(other => overlaps(other, span))

const has = (part, ...units) => units.some(unit => part.isCertain(unit))
const isCalendarDay = part => has(part, 'day', 'weekday')
const isCalendar = part => isCalendarDay(part) || has(part, 'month', 'year')

// The date `text` begins with. A time after it belongs to the task, not to its
// end: "until jan 5 at 9am".
const dateAt = (text, parse) => {
  const read = piece => {
    const [date] = parse(piece)
    return date?.index === 0 && isCalendar(date.start) ? date : null
  }
  const whole = read(text)
  if (!whole || !isWholeWord(text, { end: whole.text.length, start: 0 })) {
    return null
  }
  let date = whole
  let piece = whole.text
  while (date && (date.end || has(date.start, 'hour'))) {
    const cut = piece.search(/\s+\S+$/)
    if (cut < 0) return whole
    piece = piece.slice(0, cut)
    const shorter = read(piece)
    date =
      shorter?.text.length === piece.length
        ? shorter
        : { end: true, start: whole.start }
  }
  return date
}

/**
 * The last day that `part` allows as a function of the first one, as dates
 * without a year follow it. A month or year is left out unless `isIncluded`.
 */
const lastDayOf = (part, isIncluded) => first => {
  const day = moment(part.date()).startOf('day')
  const from = moment(first).startOf('day')
  let step = has(part, 'year') ? null : 'years'
  let last = day
  if (!isCalendarDay(part)) {
    const unit = has(part, 'month') ? 'month' : 'year'
    // A month alone is the next one that ends the repeat after it began.
    if (step) day.year(from.year() - 1)
    last = isIncluded ? day.endOf(unit) : day.startOf(unit).subtract(1, 'day')
    last = last.startOf('day')
  } else if (!has(part, 'day')) {
    step = 'weeks'
  }
  while (step && last.isBefore(from)) {
    const isMonthEnd = !isCalendarDay(part)
    last = last.add(1, step)
    if (isMonthEnd) last = last.endOf('month').startOf('day')
  }
  return last
}

const endOfThis = unit => now => () => moment(now).endOf(unit).startOf('day')
const THIS_PERIOD = {
  month: endOfThis('month'),
  year: endOfThis('year'),
}

const findEnds = (text, { now, parse }) =>
  findPhrases(text, `(?:${endWords})(?=\\s)`)
    .map(({ end, start }) => {
      const phrase = text.slice(start)
      const lead = text.slice(end).match(/^\s+(?:(?:on|in|the)\s+)*/i)[0]
      let at = end + lead.length
      const endOf = text.slice(at).match(END_OF)?.[0]
      if (endOf) {
        at += endOf.length
        const period = text.slice(at).match(/^(?:month|year)(?![\w'’-])/i)?.[0]
        if (period) {
          return {
            lastDay: THIS_PERIOD[period.toLowerCase()](now),
            span: { end: at + period.length, start },
          }
        }
      }
      const rest = text.slice(at)
      const date = dateAt(rest, parse)
      if (!date) {
        // "Until 5pm" is no end, but not when the task is due either.
        const [time] = parse(rest)
        return time?.index === 0
          ? { span: { end: at + time.text.length, start } }
          : null
      }
      const span = { end: at + date.text.length, start }
      const isWeekday = !has(date.start, 'day')
        ? has(date.start, 'weekday')
        : false
      // "Monday through Friday" are the days it is done on.
      if (
        isWeekday &&
        new RegExp(`^(?:${THROUGH})\\s`, 'i').test(phrase) &&
        new RegExp(`(?:^|[^\\p{L}])${DAY}\\s*$`, 'iu').test(
          text.slice(0, start),
        )
      ) {
        return null
      }
      const isVague =
        /^last\s/i.test(date.text) || (endOf && isCalendarDay(date.start))
      return {
        lastDay: isVague
          ? null
          : lastDayOf(date.start, Boolean(endOf) || !isUntil(phrase)),
        span,
      }
    })
    .filter(Boolean)

const monthNumber = name =>
  Object.keys(MONTHS).indexOf(namesIn(name, MONTHS)[0]) + 1
const monthDay = (month, day) =>
  `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

const findSeason = (text, { parse }) => {
  for (const { captures, end, start } of findPhrases(text, MONTH_RANGE)) {
    const [first, connector, last] = captures.slice(1).filter(Boolean)
    const before = text.slice(0, start)
    // "5 April to October" and "starting April until October" begin on a day.
    if (
      /\d(?:st|nd|rd|th)?(?:\s+of)?\s*$/i.test(before) ||
      /(?:^|\s)(?:starting|beginning|begin|commencing|commence)(?:\s+(?:from|on|in))?\s*$/i.test(
        before,
      )
    ) {
      continue
    }
    const lastDate = dateAt(text.slice(end - last.length), parse)
    if (lastDate && has(lastDate.start, 'day', 'year')) {
      // "January to March 30" says when to stop but not when to start.
      return {
        span: { end: end - last.length + lastDate.text.length, start },
      }
    }
    const month = isUntil(connector)
      ? ((monthNumber(last) + 10) % 12) + 1
      : monthNumber(last)
    // In a leap year, so February is whole in every year.
    const days = new Date(2000, month, 0).getDate()
    return {
      span: { end, start },
      value: {
        end: monthDay(month, days),
        start: monthDay(monthNumber(first), 1),
      },
    }
  }
  return null
}

// "From Jan 4 to March 30". The dates are read as one range.
const findRange = (text, { parse, startWords }) => {
  const plain = text.replace(
    /(\bbetween\s(?:(?!\bbetween\b).)+?\s)and(?=\s)/gi,
    '$1to ',
  )
  for (const { end, index, start, text: matched } of parse(plain)) {
    if (
      !end ||
      !isCalendar(end) ||
      !(has(start, 'day') || has(start, 'month')) ||
      moment(start.date()).isSame(end.date(), 'day')
    ) {
      continue
    }
    const before = text.slice(0, index).trimEnd()
    const lead = findPhrases(before, `${startWords}|between`).find(
      phrase => phrase.end === before.length,
    )
    const from = lead?.start ?? index
    const to = index + matched.length
    if (!isWholeWord(text, { end: to, start: from })) continue
    const words = matched.match(
      new RegExp(`\\s+(?:to|${UNTIL}|${THROUGH}|[-–])\\s+`, 'i'),
    )
    const split = words ? index + words.index : from
    const wordsStart = split + (words?.[0].match(/^\s*/)[0].length || 0)
    return {
      start: { end, span: words && { end: split, start: from }, start },
      stop: {
        lastDay: lastDayOf(end, !isUntil(words?.[0] || '')),
        span: { end: to, start: wordsStart },
      },
    }
  }
  return null
}

const findLengths = text =>
  [LENGTH, NEXT_LENGTH].flatMap(source =>
    findPhrases(text, source).map(({ captures, ...span }) => {
      const [, count, unit] = captures
      return {
        length: {
          count: !count || /^an?$/i.test(count) ? 1 : toNumber(count),
          unit: `${unit.toLowerCase().replace(/s$/, '')}s`,
        },
        span: toSpan(span),
      }
    }),
  )

const findCounts = (text, repeat) =>
  findPhrases(text, COUNT)
    .filter(
      // "3 times every day" is how often, too.
      ({ captures, end }) =>
        captures[1] ||
        text.slice(end, repeat.span.start).trim() !== '' ||
        end > repeat.span.start,
    )
    .map(({ captures, ...span }) => ({
      limit: toNumber(captures[2]),
      span: toSpan(span),
    }))

/**
 * Everything that limits a repeat: its `season`, the `start` of a range and the
 * possible `stops`, best one first. A stop has a `limit`, a `length` or a
 * `lastDay`. `plain` is what looks like a date but says nothing about when the
 * task is due. Without a repeat, there is nothing to limit.
 */
export const findLimits = (text, { now, parseDates, repeat, startWords }) => {
  const parse = piece => parseDates(piece, now)
  const taken = repeat ? [repeat.span] : []
  const plain = []
  const keepFree = items => {
    const free = items.filter(({ span }) => isFree(span, taken))
    taken.push(...free.map(({ span }) => span))
    return free
  }

  for (const source of [RATE, EXCEPT_NAMES]) {
    const spans = findPhrases(text, source).map(match => ({
      span: toSpan(match),
    }))
    plain.push(...keepFree(spans).map(({ span }) => span))
  }
  for (const { end, start } of findPhrases(text, `${EXCEPT}(?=\\s)`)) {
    const at = end + text.slice(end).match(/^\s+(?:the\s+)?/i)[0].length
    const date = dateAt(text.slice(at), parse)
    const spans = date ? [{ span: { end: at + date.text.length, start } }] : []
    plain.push(...keepFree(spans).map(({ span }) => span))
  }

  let season = null
  let range = null
  if (repeat) {
    ;[season = null] = keepFree([findSeason(text, { parse })].filter(Boolean))
    range = findRange(text, { parse, startWords })
    const span = range && {
      end: range.stop.span.end,
      start: range.start.span?.start ?? range.stop.span.start,
    }
    if (!range || !keepFree([{ span }]).length) range = null
  }
  const ends = keepFree(findEnds(text, { now, parse }))
  const lengths = keepFree(findLengths(text))
  const counts = repeat ? keepFree(findCounts(text, repeat)) : []

  const stops = [...(range ? [range.stop] : []), ...ends, ...lengths, ...counts]
  return {
    plain: [...plain, ...(season && !season.value ? [season.span] : [])],
    season: season?.value ? season : null,
    start: range?.start ?? null,
    stops,
  }
}
