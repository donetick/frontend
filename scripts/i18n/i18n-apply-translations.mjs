#!/usr/bin/env node
/**
 * Writes translated strings produced for scripts/i18n/i18n-find-missing.mjs
 * gaps back into src/i18n/locales/<lang>/<ns>.json.
 *
 * Input is a JSON file (or stdin) shaped like:
 *   {
 *     "ar": {
 *       "chores": {
 *         "archived.selectSectionTitle": "تحديد كل المهام في هذا القسم",
 *         "results": { "one": "{{count}} نتيجة", "other": "{{count}} نتائج" }
 *       }
 *     }
 *   }
 * A plain string sets a leaf key directly; an object at a plural-base key
 * (matching a `plural: true` gap) expands to `<key>_<suffix>` entries.
 *
 * Every write is merged into the *existing* file rebuilt in en's key order
 * (new keys get inserted at their en position instead of appended), so
 * locale files stay structurally parallel to en for easy diffing.
 *
 * Usage:
 *   node scripts/i18n/i18n-apply-translations.mjs translations.json
 *   cat translations.json | node scripts/i18n/i18n-apply-translations.mjs
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
  LOCALES_DIR,
  pluralBase,
  pluralSuffix,
  SOURCE_LANG,
} from './locale-files.mjs'

const inputPath = process.argv[2]
const raw = inputPath
  ? readFileSync(inputPath, 'utf8')
  : readFileSync(0, 'utf8')
const patch = JSON.parse(raw)

const getPath = (obj, key) =>
  key
    .split('.')
    .reduce((cur, part) => (cur == null ? undefined : cur[part]), obj)

const setPath = (obj, key, value) => {
  const parts = key.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) {
      cur[parts[i]] = {}
    }
    cur = cur[parts[i]]
  }
  cur[parts[parts.length - 1]] = value
}

const suffixOrder = ['zero', 'one', 'two', 'few', 'many', 'other']

// Rebuild `target` in English key order, with every plural form next to its
// siblings, so files stay easy to diff. Gaps are left out rather than filled
// with English: pasted English looks translated and never gets picked up.
const rebuildInOrder = (en, target) => {
  const result = {}
  for (const [key, source] of Object.entries(en)) {
    if (source !== null && typeof source === 'object') {
      const child = rebuildInOrder(source, target?.[key] ?? {})
      if (Object.keys(child).length) result[key] = child
      continue
    }
    const base = pluralBase(key)
    const keys =
      pluralSuffix(key) && `${base}_other` in en
        ? [base, ...suffixOrder.map(suffix => `${base}_${suffix}`)]
        : [key]
    for (const k of keys) {
      if (target[k] !== undefined && target[k] !== '') result[k] = target[k]
    }
  }
  return result
}

let filesWritten = 0

for (const [lang, nsMap] of Object.entries(patch)) {
  for (const [ns, entries] of Object.entries(nsMap)) {
    const enPath = join(LOCALES_DIR, SOURCE_LANG, `${ns}.json`)
    const targetPath = join(LOCALES_DIR, lang, `${ns}.json`)
    const en = JSON.parse(readFileSync(enPath, 'utf8'))
    const target = existsSync(targetPath)
      ? JSON.parse(readFileSync(targetPath, 'utf8'))
      : {}

    for (const [key, value] of Object.entries(entries)) {
      if (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
      ) {
        // Plural expansion: { one: "...", other: "..." } -> key_one, key_other
        for (const [suffix, str] of Object.entries(value)) {
          setPath(target, `${key}_${suffix}`, str)
        }
      } else {
        if (getPath(en, key) === undefined) {
          console.warn(
            `Warning: ${lang}/${ns} key "${key}" has no matching en source key — skipping`,
          )
          continue
        }
        setPath(target, key, value)
      }
    }

    const ordered = rebuildInOrder(en, target)
    mkdirSync(dirname(targetPath), { recursive: true })
    writeFileSync(targetPath, JSON.stringify(ordered, null, 2) + '\n')
    filesWritten++
    console.log(`Wrote ${targetPath}`)
  }
}

console.log(`\n${filesWritten} file(s) updated.`)
