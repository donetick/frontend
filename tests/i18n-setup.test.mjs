import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  formatProblem,
  pluralCategoriesFor,
} from '../scripts/i18n/locale-files.mjs'
import { getStoredLanguage } from '../src/i18n/storedLanguage.js'

const read = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const offered = [
  ...read('src/contexts/LocalizationContext.jsx').matchAll(
    /\{ code: '([^']+)'/g,
  ),
].map(match => match[1])

test('the languages in Settings are exactly the ones with files', () => {
  const folders = readdirSync(new URL('../src/i18n/locales/', import.meta.url))
  assert.deepEqual([...offered].sort(), folders.sort())
})

test('saved Spanish (Spain) preferences use the shared Spanish catalog', t => {
  const previous = globalThis.window
  t.after(() => {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  for (const [saved, expected] of [
    ['es-ES', 'es'],
    ['es', 'es'],
    ['zh-CN', 'zh-CN'],
    [null, 'en'],
  ]) {
    globalThis.window = {
      localStorage: { getItem: () => JSON.stringify(saved) },
    }
    assert.equal(getStoredLanguage(), expected)
  }
})

test('every offered language has its dates translated', () => {
  const config = read('src/i18n/config.js')
  const momentNames = { pt: 'pt-br', 'zh-CN': 'zh-cn' }
  for (const language of offered.filter(code => code !== 'en')) {
    const name = momentNames[language] ?? language
    assert.ok(config.includes(`'moment/dist/locale/${name}'`), language)
  }
})

test('translators are only asked for plural forms that whole numbers use', () => {
  assert.deepEqual(pluralCategoriesFor('es').sort(), ['one', 'other'])
  assert.deepEqual(pluralCategoriesFor('pl').sort(), ['few', 'many', 'one'])
  assert.deepEqual(pluralCategoriesFor('ja'), ['other'])
  assert.equal(pluralCategoriesFor('ar').length, 6)
})

test('placeholders have to survive translation', () => {
  assert.equal(formatProblem('a', 'Hi {{name}}', 'Hallo {{name}}'), null)
  assert.match(formatProblem('a', 'Hi {{name}}', 'Hallo'), /missing/)
  assert.match(formatProblem('a', 'Hi {{name}}', 'Hallo {{nom}}'), /unknown/)
  assert.equal(formatProblem('a_one', '{{count}} task', 'Eine Aufgabe'), null)
  assert.match(formatProblem('a_other', '{{count}} tasks', 'x'), /missing/)
})

test('a singular translation can show a count supplied by the plural family', () => {
  const other = 'Done {{count}} times'
  assert.equal(
    formatProblem('done_one', 'Done once', 'Выполнено {{count}} раз', other),
    null,
  )
  assert.match(
    formatProblem('done_one', 'Done once', '{{count}}', 'Done often'),
    /unknown/,
  )
  assert.match(
    formatProblem('done_one', 'Done once', '{{name}}', other),
    /unknown/,
  )
  const ru = JSON.parse(read('src/i18n/locales/ru/history.json'))
  const category = new Intl.PluralRules('ru').select(21)
  assert.equal(
    ru.summary['done_' + category].replace('{{count}}', '21'),
    'Выполнено 21 раз',
  )
})
