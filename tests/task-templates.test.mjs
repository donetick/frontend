import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'

import {
  filterTaskTemplates,
  isTemplateCategory,
  starterTemplates,
  taskTemplates,
  TEMPLATE_ENTRY_POINT,
} from '../src/data/taskTemplates.js'

const ids = (query, category) =>
  filterTaskTemplates(query, category).map(template => template.id)

test('everyday words find the template they mean first', () => {
  for (const [query, id] of [
    ['dog', 'pet-care'],
    ['dogs', 'pet-care'],
    ['cat', 'pet-care'],
    ['car', 'car'],
    ['fridge', 'refrigerator'],
    ['Living Room', 'room-cleaning'],
    ['garden', 'garden-care'],
    ['lawn', 'lawn-care'],
    ['pool', 'pool-care'],
    ['snow', 'winter-upkeep'],
    ['mower', 'lawn-mower'],
    ['water plants', 'houseplants'],
    ['school lunch', 'school-days'],
    ['flatmates', 'shared-home'],
    ['bin day', 'bin-night'],
    ['signed forms', 'school-days'],
    ['litter box', 'pet-care'],
    ['bills', 'money-review'],
    ['bike', 'bicycle'],
  ])
    assert.equal(ids(query)[0], id, query)
})

test('a short term does not match the middle or start of unrelated prose', () => {
  assert.deepEqual(ids('cat'), ['pet-care'])
})

test('task text is still searchable and every term has to match', () => {
  assert.ok(ids('filter').length > 3)
  assert.deepEqual(ids('dog carburetor'), [])
  assert.deepEqual(ids('???'), [])
})

test('an empty query keeps the catalog, narrowed by category', () => {
  assert.equal(ids('  ').length, taskTemplates.length)
  assert.ok(
    filterTaskTemplates('', 'kitchen').every(
      template => template.category === 'kitchen',
    ),
  )
})

test('the catalog is complete enough to browse', () => {
  assert.ok(starterTemplates.every(Boolean))
  const icons = readFileSync(
    new URL('../src/views/components/templateIcons.js', import.meta.url),
    'utf8',
  )
  for (const template of taskTemplates) {
    assert.ok(template.keywords?.length, template.id)
    assert.ok(isTemplateCategory(template.category), template.id)
    assert.match(icons, new RegExp(`\\n  '?${template.id}'?: `), template.id)
  }
})

test('every entry point is accepted by the analytics schema', () => {
  const schema = readFileSync(
    new URL('../src/analytics/eventSchemas.js', import.meta.url),
    'utf8',
  ).match(/TEMPLATE_ENTRY_POINT_SCHEMA =([\s\S]*?)\n\n/)[1]
  const allowed = schema.replace(/'\s*\+\s*'/g, '').match(/enum:([^']+)/)[1]
  for (const entryPoint of Object.values(TEMPLATE_ENTRY_POINT))
    assert.ok(allowed.split(',').includes(entryPoint), entryPoint)
})
