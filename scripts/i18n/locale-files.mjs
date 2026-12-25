/** Helpers shared by the i18n scripts. */

export const LOCALES_DIR = 'src/i18n/locales'
export const SOURCE_LANG = 'en'

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/

export const pluralSuffix = key => key.match(PLURAL_SUFFIX)?.[1]
export const pluralBase = key => key.replace(PLURAL_SUFFIX, '')

/**
 * Plural forms the app can actually ask for. Intl also lists forms used only
 * for fractions or for millions (such as Spanish "many"), which our counts
 * never reach, so translators should not be asked for them.
 */
export const pluralCategoriesFor = language => {
  let rules
  try {
    rules = new Intl.PluralRules(language)
  } catch {
    return ['one', 'other']
  }
  const used = new Set(Array.from({ length: 1000 }, (_, n) => rules.select(n)))
  return rules.resolvedOptions().pluralCategories.filter(c => used.has(c))
}

/** [key, value] pairs with dotted keys. */
export const flatten = (value, prefix = '') =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, child]) =>
        flatten(child, prefix ? `${prefix}.${key}` : key),
      )
    : [[prefix, value]]

const placeholders = text => [
  ...new Set(
    [...String(text ?? '').matchAll(/\{\{\s*([\w-]+)/g)].map(m => m[1]),
  ),
]

const tags = text =>
  [...String(text ?? '').matchAll(/<\/?([a-zA-Z][\w-]*)\b[^>]*>/g)]
    .map(match => match[0])
    .sort()

/** Why a translation would render wrongly, or null when it is fine. */
export const formatProblem = (key, source, translation) => {
  const expected = placeholders(source)
  const actual = placeholders(translation)
  const unknown = actual.filter(name => !expected.includes(name))
  if (unknown.length) return `unknown placeholder {{${unknown.join('}}, {{')}}}`

  // "One task" and "two tasks" read naturally without the number.
  const mayDropCount = ['zero', 'one', 'two'].includes(pluralSuffix(key))
  const missing = expected.filter(
    name => !actual.includes(name) && !(mayDropCount && name === 'count'),
  )
  if (missing.length) return `missing placeholder {{${missing.join('}}, {{')}}}`

  return JSON.stringify(tags(source)) === JSON.stringify(tags(translation))
    ? null
    : 'HTML tags differ from English'
}
