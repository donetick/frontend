import assert from 'node:assert/strict'
import { test } from 'node:test'

import { taskTemplates } from '../src/data/taskTemplates.js'
import {
  createTemplateSetup,
  hasNameConflict,
  resolveTemplateSetup,
  templateTaskCount,
} from '../src/utils/taskImport/templateSetup.js'

const car = taskTemplates.find(({ id }) => id === 'car')
const titles = (setup, template = car) =>
  resolveTemplateSetup(template, setup).tasks.map(task => task.title)

test('every template resolves with its defaults and plain titles', () => {
  for (const template of taskTemplates) {
    const setup = createTemplateSetup(template)
    const { errors, tasks } = resolveTemplateSetup(template, setup)
    assert.deepEqual(errors, [], template.id)
    assert.equal(tasks.length, templateTaskCount(setup), template.id)
    for (const { title } of tasks) assert.doesNotMatch(title, /—|{{/)
  }
})

test('a name joins the title once it says something', () => {
  const setup = createTemplateSetup(car)
  assert.equal(titles({ ...setup, names: ['Civic'] })[0].slice(-8), ' — Civic')
  // Clearing the only name is not an error; there is nothing to tell apart.
  assert.deepEqual(titles({ ...setup, names: [' '] }), titles(setup))
})

test('several names cover custom tasks too, with no duplicates', () => {
  const setup = {
    ...createTemplateSetup(car),
    names: ['Car', 'Van'],
    customTasks: [{ id: 'x', title: 'Wax {{ it }}', repeat: 'every month' }],
  }
  const all = titles(setup)
  assert.equal(all.length, templateTaskCount(setup))
  assert.equal(new Set(all).size, all.length)
  assert.ok(all.includes('Wax {{ it }} — Van'))
})

test('names can become labels instead', () => {
  const { tasks } = resolveTemplateSetup(car, {
    ...createTemplateSetup(car),
    names: ['Civic'],
    nameAsLabel: true,
  })
  assert.ok(tasks.every(({ labels }) => labels[0] === 'Civic'))
  assert.doesNotMatch(tasks[0].title, /Civic/)
})

test('an edited schedule stays with its task when others are dropped', () => {
  const setup = createTemplateSetup(car)
  const { tasks } = resolveTemplateSetup(car, {
    ...setup,
    selected: [setup.selected[1]],
    repeats: { [setup.selected[1]]: 'every 2 weeks' },
  })
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].repeat.frequency, 2)
})

test('several names have to be filled in and different', () => {
  assert.equal(hasNameConflict({ names: [''] }), false)
  assert.equal(hasNameConflict({ names: ['Car', ''] }), true)
  assert.equal(hasNameConflict({ names: ['Car', 'car '] }), true)
  assert.equal(hasNameConflict({ names: ['Car', 'Van'] }), false)
})
