import assert from 'node:assert/strict'
import { test } from 'node:test'

import i18next from 'i18next'

import {
  buildStarterSuggestions,
  HOUSEHOLD_TYPES,
  STARTER_INTERESTS,
} from '../src/data/starterTasks.js'
import {
  createTemplateFilter,
  localizeTemplate,
  taskTemplates,
} from '../src/data/taskTemplates.js'
import routines from '../src/i18n/locales/en/routines.json' with { type: 'json' }
import {
  createTemplateSetup,
  resolveTemplateSetup,
} from '../src/utils/taskImport/templateSetup.js'

const i18n = i18next.createInstance()
await i18n.init({
  lng: 'en',
  fallbackLng: 'en',
  resources: { en: { routines } },
})

test('English routine text matches every catalog task, step, option and input', () => {
  for (const template of taskTemplates) {
    assert.deepEqual(localizeTemplate(template, i18n.t), template, template.id)
  }
  for (const household of HOUSEHOLD_TYPES) {
    for (const interest of STARTER_INTERESTS) {
      const options = { household, interests: [interest] }
      assert.deepEqual(
        buildStarterSuggestions(options, i18n.t),
        buildStarterSuggestions(options),
      )
    }
  }
})

test('localized text is searchable and imported without changing the schedule', ctx => {
  ctx.mock.timers.enable({
    apis: ['Date'],
    now: new Date('2026-12-28T12:00:00Z'),
  })
  const source = taskTemplates.find(template => template.id === 'kitchen-close')
  const translated = localizeTemplate(source, key => 'Xyz ' + i18n.t(key))
  assert.deepEqual(createTemplateFilter([translated])('xyz'), [translated])
  const resolve = template =>
    resolveTemplateSetup(template, createTemplateSetup(template)).tasks
  const original = resolve(source)
  const tasks = resolve(translated)
  assert.equal(tasks.length, original.length)
  tasks.forEach((task, index) => {
    assert.equal(task.title, 'Xyz ' + original[index].title)
    assert.deepEqual(task.repeat, original[index].repeat)
  })
  const options = {
    household: HOUSEHOLD_TYPES[0],
    interests: ['cleaning', 'kitchen'],
  }
  const suggestions = buildStarterSuggestions(
    options,
    key => 'Xyz ' + i18n.t(key),
  )
  assert.ok(suggestions.length)
  assert.deepEqual(
    suggestions,
    buildStarterSuggestions(options).map(item => ({
      ...item,
      title: 'Xyz ' + item.title,
      description: item.description && 'Xyz ' + item.description,
    })),
  )
})
