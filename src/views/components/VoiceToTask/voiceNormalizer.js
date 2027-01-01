// Deterministic transforms that turn spoken language into the typed syntax
// taskParser understands. No LLM — instant, predictable, fully offline.
//
// "label groceries"     → "#groceries"   (only when it matches an existing label)
// "assign to Sarah"     → "@Sarah"        (only when Sarah is a circle member)
// "worth five points"   → "*5"
// "p one" / "top priority" → "priority 1" (parsePriority already handles that)

const FILLER_REGEX = /(?:^|\s)(?:um+|uh+|erm+|hmm+|mmm+)(?=[\s,.!?]|$)[,.]?/gi

const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirty: 30,
  forty: 40,
  'forty five': 45,
  'forty-five': 45,
  fifteen: 15,
  twenty: 20,
  'twenty five': 25,
  'twenty-five': 25,
  fifty: 50,
  hundred: 100,
  'one hundred': 100,
}

const NUMBER_WORD_PATTERN = Object.keys(NUMBER_WORDS)
  // Longest first so "twenty five" wins over "five"
  .sort((a, b) => b.length - a.length)
  .join('|')

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const stripFillers = text =>
  text.replace(FILLER_REGEX, ' ').replace(/\s+/g, ' ').trim()

const normalizePriority = text =>
  text
    .replace(/\b(?:top|highest)\s+priority\b/gi, 'priority 1')
    .replace(
      /\b(?:priority\s+|p[\s-]?)(one|two|three|four|[1-4])\b/gi,
      (_, n) => `priority ${NUMBER_WORDS[n.toLowerCase()] || n}`,
    )

// Only turn number words into times in a clock context.
const normalizeTime = text =>
  text.replace(
    new RegExp(
      String.raw`\bat (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)` +
        String.raw`(?: (fifteen|thirty|forty[ -]five))?\b(?: o['’]?clock)?`,
      'gi',
    ),
    (_, hour, minute) =>
      `at ${NUMBER_WORDS[hour.toLowerCase()]}${minute ? ':' + NUMBER_WORDS[minute.toLowerCase()] : ''}`,
  )

const normalizePoints = text =>
  text.replace(
    new RegExp(
      `\\b(?:worth\\s+)?(\\d+|${NUMBER_WORD_PATTERN})\\s+points?\\b`,
      'gi',
    ),
    (_, n) => `*${NUMBER_WORDS[n.toLowerCase()] || n} points`,
  )

// A bare "for" needs an exact match. Even after "assign", keep uncertain
// words in the draft rather than silently assigning work to the wrong person.
const ASSIGN_VERB =
  '(?:assign(?:ed|ee)?(?:\\s+(?:this|that|it))?(?:\\s+to)?|for)'
const STRICT_ASSIGN_VERB =
  '(?:assign(?:ed|ee)?(?:\\s+(?:this|that|it))?(?:\\s+to)?)'
const MIN_MATCH_SCORE = 0.65

const levenshtein = (a, b) => {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      diag = tmp
    }
  }
  return prev[b.length]
}

const similarity = (a, b) =>
  1 - levenshtein(a, b) / Math.max(a.length, b.length)

const memberNameVariants = member =>
  [
    member.displayName,
    member.displayName?.split(/\s+/)[0],
    member.username,
  ].filter(n => n && n.length > 1)

// Reject ties (including two people with the same first name).
const findBestFuzzyMatch = (candidate, items, getVariants) => {
  const c = candidate.toLowerCase()
  let best = null
  let bestScore = MIN_MATCH_SCORE
  for (const item of items) {
    for (const name of getVariants(item)) {
      const n = name.toLowerCase()
      if (n !== c && (c.length < 3 || n.length < 3 || n[0] !== c[0])) continue
      const score = similarity(n, c)
      if (score > bestScore) {
        bestScore = score
        best = item
      } else if (score === bestScore && best !== item) {
        best = null
      }
    }
  }
  return best
}

// Match whole known names longest first. Only guess spellings for single words.
const LABEL_VERB =
  '(?:with\\s+)?(?:hash\\s?tag|labell?ed(?:\\s+as)?|label|tagged(?:\\s+as)?|tag)'

const normalizeLabels = (text, userLabels = []) => {
  const singleWordLabels = userLabels.filter(l => l.name && !/\s/.test(l.name))
  let out = text

  // Exact pass first so a clean spoken match always wins over the fuzzy pass
  const byLengthDesc = userLabels
    .filter(l => l.name)
    .sort((a, b) => b.name.length - a.name.length)
  for (const label of byLengthDesc) {
    out = out.replace(
      new RegExp(
        `\\b${LABEL_VERB}\\s+${escapeRegex(label.name)}(?![\\p{L}\\p{N}_-])`,
        'giu',
      ),
      () => `#${label.name}`,
    )
  }

  // Fuzzy pass — the spoken word after the verb, matched against the closest
  // existing single-word label
  out = out.replace(
    new RegExp(`\\b${LABEL_VERB}\\s+([\\p{L}][\\p{L}'-]*)`, 'giu'),
    (match, candidate) => {
      const label = findBestFuzzyMatch(candidate, singleWordLabels, l => [
        l.name,
      ])
      return label ? `#${label.name}` : match
    },
  )
  return out
}

const normalizeAssignees = (text, members = []) => {
  let out = text.replace(
    new RegExp(`\\b${ASSIGN_VERB}\\s+(?:anyone|anybody|everyone)\\b`, 'gi'),
    '@Anyone',
  )

  // Resolve aliases across *all* members before substituting a first name.
  const named = members.filter(m => m.displayName)
  const aliases = new Map()
  for (const member of named) {
    for (const name of memberNameVariants(member)) {
      const key = name.toLowerCase()
      if (!aliases.has(key)) aliases.set(key, member)
      else if (aliases.get(key) !== member) aliases.set(key, null)
    }
  }
  for (const [name, member] of [...aliases].sort(
    (a, b) => b[0].length - a[0].length,
  )) {
    if (!member) continue
    out = out.replace(
      new RegExp(
        `\\b${ASSIGN_VERB}\\s+${escapeRegex(name)}(?![\\p{L}\\p{N}_-])`,
        'giu',
      ),
      () => `@${member.displayName}`,
    )
  }

  // Fuzzy pass — requires an assign verb (not bare "for") so only clearly
  // intended names get corrected
  out = out.replace(
    new RegExp(`\\b${STRICT_ASSIGN_VERB}\\s+([\\p{L}][\\p{L}'-]*)`, 'giu'),
    (match, candidate) => {
      const member = findBestFuzzyMatch(candidate, named, memberNameVariants)
      return member ? `@${member.displayName}` : match
    },
  )
  return out
}

export const normalizeSpokenText = (
  text,
  { members = [], userLabels = [] } = {},
) => {
  let out = stripFillers(text)
  out = normalizeTime(out)
  out = normalizePriority(out)
  out = normalizePoints(out)
  out = normalizeLabels(out, userLabels)
  out = normalizeAssignees(out, members)
  return out.replace(/\s+/g, ' ').trim()
}
