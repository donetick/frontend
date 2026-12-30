#!/usr/bin/env node
/**
 * Checks every translated file against English.
 *
 * Fails on anything that is broken: invalid JSON, empty text, keys English no
 * longer has, placeholders or tags that do not match, and keys that are not in
 * English order. Untranslated keys
 * are fine (they fall back to English) and only show up in the coverage table.
 *
 * Usage:
 *   node scripts/i18n/i18n-verify.mjs
 *   node scripts/i18n/i18n-verify.mjs --fix              # restore key order
 *   node scripts/i18n/i18n-verify.mjs --lang=pl            # one language
 *   node scripts/i18n/i18n-verify.mjs --lang=pl --plurals  # list its plural gaps
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  flatten,
  formatProblem,
  LOCALES_DIR,
  pluralBase,
  pluralCategoriesFor,
  pluralSuffix,
  rebuildInOrder,
  SOURCE_LANG,
} from './locale-files.mjs'

const args = Object.fromEntries(
  process.argv.slice(2).map(arg => {
    const [key, value] = arg.replace(/^--/, '').split('=')
    return [key, value ?? true]
  }),
)

const readJson = (language, file) =>
  JSON.parse(readFileSync(join(LOCALES_DIR, language, file), 'utf8'))

const read = (language, file) => new Map(flatten(readJson(language, file)))

const keyOrder = json => flatten(json).map(([key]) => key)

// Reorders only when nothing would be lost: stale keys and empty text are
// reported separately and left for a person to remove.
const checkOrder = (language, file) => {
  const target = readJson(language, file)
  const ordered = rebuildInOrder(readJson(SOURCE_LANG, file), target)
  const actual = keyOrder(target)
  const expected = keyOrder(ordered)
  const known = new Set(expected)
  const current = actual.filter(key => known.has(key))
  if (current.join('\n') === expected.join('\n')) return

  if (args.fix && actual.length === expected.length) {
    const path = join(LOCALES_DIR, language, file)
    writeFileSync(path, JSON.stringify(ordered, null, 2) + '\n')
    console.log(`Reordered ${path}`)
    return
  }
  const first = expected.find((key, i) => key !== current[i])
  problems.push(
    `${language}/${file}: ${first}: keys are not in English order (run with --fix)`,
  )
}

const files = readdirSync(join(LOCALES_DIR, SOURCE_LANG))
const english = new Map(files.map(file => [file, read(SOURCE_LANG, file)]))
const languages = readdirSync(LOCALES_DIR).filter(
  language =>
    language !== SOURCE_LANG && (!args.lang || args.lang === language),
)
if (!languages.length) {
  console.error(`No locale named ${args.lang}`)
  process.exit(1)
}

const problems = []
const pluralGaps = []
const coverage = []

for (const language of languages) {
  const categories = pluralCategoriesFor(language)
  let wanted = 0
  let translated = 0
  let incomplete = 0

  for (const file of readdirSync(join(LOCALES_DIR, language))) {
    if (!english.has(file)) {
      problems.push(`${language}/${file}: English has no such file`)
    }
  }

  for (const [file, source] of english) {
    let target = new Map()
    if (existsSync(join(LOCALES_DIR, language, file))) {
      try {
        target = read(language, file)
        checkOrder(language, file)
      } catch (error) {
        problems.push(`${language}/${file}: invalid JSON (${error.message})`)
        continue
      }
    }

    const isPlural = key =>
      Boolean(pluralSuffix(key)) && source.has(`${pluralBase(key)}_other`)

    for (const [key, value] of target) {
      const text =
        source.get(key) ??
        // A plain key is what i18next shows when a plural form is missing, so
        // a translation from before a text became a plural stays useful.
        source.get(`${pluralBase(key)}_other`)
      const problem =
        text === undefined
          ? 'English has no such key'
          : value === ''
            ? 'empty text (remove the key instead)'
            : formatProblem(
                key,
                text,
                value,
                source.get(`${pluralBase(key)}_other`),
              )
      if (problem) problems.push(`${language}/${file}: ${key}: ${problem}`)
    }

    for (const key of source.keys()) {
      if (!isPlural(key)) {
        wanted++
        if (target.has(key)) translated++
        continue
      }
      if (pluralSuffix(key) !== 'other') continue
      wanted++
      const base = pluralBase(key)
      const missing = categories.filter(c => !target.has(`${base}_${c}`))
      if (!missing.length) translated++
      else if (missing.length < categories.length || target.has(base)) {
        incomplete++
        pluralGaps.push(`${language}/${file}: ${base}: ${missing.join(', ')}`)
      }
    }
  }

  coverage.push({
    language,
    translated: `${Math.floor((100 * translated) / wanted)}%`,
    missing: wanted - translated,
    'incomplete plurals': incomplete,
  })
}

console.table(coverage)
if (args.plurals) console.log(pluralGaps.join('\n'))

if (problems.length) {
  console.error(`i18n verify: ${problems.length} problem(s)\n`)
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log('i18n verify: no broken translations')
