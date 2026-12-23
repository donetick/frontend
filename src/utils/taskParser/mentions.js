import { escapeRegex, findPhrases, findSymbols, overlaps } from './text.js'

// The symbols that mean the same in every language: @person, #label, *points
// and !p1. Each finder returns `spans`, the ranges of text it recognized.

const toSpan = ({ end, start }) => ({ end, start })
// "bob@al.com" is an address and "2*3" a sum.
const PERSON = { notAfter: /\w/, wholeWord: true }
const LABEL = { wholeWord: true }
const POINTS = { notAfter: /\d/ }

const byLongest = getName => (a, b) => getName(b).length - getName(a).length

// Matches "@name" or "#name" for known names only. The longest name goes first
// and claims its text, so "@Al Smith" is never also "@Al".
const findNames = (text, symbol, items, getName, options) => {
  const found = []
  const named = items.filter(getName).sort(byLongest(getName))
  for (const item of named) {
    const source = escapeRegex(symbol + getName(item))
    for (const span of findSymbols(text, source, options).map(toSpan)) {
      if (!found.some(other => overlaps(other.span, span))) {
        found.push({ item, span })
      }
    }
  }
  found.sort((a, b) => a.span.start - b.span.start)
  return {
    items: [...new Set(found.map(({ item }) => item))],
    spans: found.map(({ span }) => span),
  }
}

export const findLabels = (text, labels) =>
  findNames(text, '#', labels, label => label.name, LABEL)

export const findAssignees = (text, members) => {
  const anyone = findSymbols(text, '@anyone', PERSON)
  if (anyone.length) {
    return {
      isAnyone: true,
      items: [],
      spans: anyone.map(toSpan),
    }
  }
  return {
    isAnyone: false,
    ...findNames(text, '@', members, member => member.displayName, PERSON),
  }
}

export const findPoints = (text, { pointsWord }) => {
  const [match] = findSymbols(
    text,
    `\\*([1-9]\\d*)(?:\\s*(?:${pointsWord}))?`,
    POINTS,
  )
  if (!match) return { spans: [], value: null }
  return {
    spans: [toSpan(match)],
    value: parseInt(match.captures[1], 10),
  }
}

/** "!p2" is deliberate, so it wins over words like "urgent". */
export const findPriority = (text, { priorityWords }) => {
  const marks = findSymbols(text, '!p([1-4])')
  const findWords = level => findPhrases(text, priorityWords[level].join('|'))
  const level =
    marks[0]?.captures[1] ||
    Object.keys(priorityWords).find(key => findWords(key).length)
  if (!level) return { spans: [], value: 0 }
  return {
    spans: [
      ...marks.filter(({ captures }) => captures[1] === level),
      ...findWords(level),
    ].map(toSpan),
    value: Number(level),
  }
}
