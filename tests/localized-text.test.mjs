import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

import { transformSync } from '@swc/core'

const require = createRequire(import.meta.url)
const moment = require('moment')
const i18next = require('i18next')
const read = (language, ns) =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/locales/${language}/${ns}.json`, import.meta.url),
      'utf8',
    ),
  )
const files = language => ({
  chores: read(language, 'chores'),
  common: read(language, 'common'),
})
await i18next.init({
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  lng: 'en',
  ns: ['common', 'chores'],
  resources: { de: files('de'), en: files('en') },
  showSupportNotice: false,
})

const run = (path, modules) => {
  const { code } = transformSync(
    readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8'),
    {
      jsc: { parser: { jsx: true, syntax: 'ecmascript' }, target: 'es2022' },
      module: { type: 'commonjs' },
    },
  )
  const module = { exports: {} }
  vm.runInNewContext(code, {
    console,
    Date,
    exports: module.exports,
    module,
    require: name => {
      assert.ok(modules[name], `Unexpected import: ${name}`)
      return modules[name]
    },
  })
  return module.exports
}
const asDefault = value => ({ __esModule: true, default: value })
const intl = run('utils/IntlFormat.js', { i18next: asDefault(i18next) })

const scheduled = []
const { scheduleChoreNotification } = run(
  'views/Chores/LocalNotificationScheduler.js',
  {
    '../../utils/Away': { reminderBlocks: () => [], shouldRemind: () => true },
    '../../utils/IntlFormat': intl,
    '@capacitor/core': { Capacitor: {} },
    '@capacitor/local-notifications': {
      LocalNotifications: {
        cancel: async () => {},
        getPending: async () => ({ notifications: [] }),
        schedule: async ({ notifications }) => scheduled.push(...notifications),
      },
    },
    '@capacitor/preferences': { Preferences: {} },
    i18next: asDefault(i18next),
    murmurhash: asDefault({ v3: value => value.length }),
  },
)
const remind = async (due, ...templates) => {
  scheduled.length = 0
  const chore = {
    id: 1,
    name: 'Water the plants',
    nextDueDate: due.toISOString(),
    notificationMetadata: { templates },
  }
  const formatTime = date => moment(date).format('HH:mm')
  await scheduleChoreNotification([chore], { id: 1 }, null, {}, [], formatTime)
  return scheduled.map(item => item.body)
}

test('reminders say when the task is due, using the clock from Settings', async () => {
  const due = moment().add(10, 'days').hour(18).minute(30).second(0)
  const date = intl.formatIntl(due, intl.MONTH_DAY)
  assert.deepEqual(
    await remind(
      due,
      { unit: 'd', value: -3 },
      { unit: 'd', value: -1 },
      { unit: 'h', value: -1 },
      { unit: 'm', value: 0 },
      { unit: 'h', value: 1 },
      { unit: 'd', value: 1 },
    ),
    [
      `Due ${date} at 18:30`,
      'Due tomorrow at 18:30',
      'Due today at 18:30',
      'Due now',
      'Overdue. It was due today at 18:30.',
      'Overdue. It was due yesterday at 18:30.',
    ],
  )
})

test('short dates follow the order of the language', () => {
  const day = new Date(2026, 11, 24)
  assert.equal(intl.formatIntl(day, intl.MONTH_DAY, 'en'), 'Dec 24')
  assert.equal(intl.formatIntl(day, intl.MONTH_DAY, 'de'), '24. Dez.')
  assert.equal(intl.formatIntl(day, intl.MONTH_DAY, 'ja'), '12月24日')
  assert.match(intl.formatIntl(day, intl.MONTH_DAY, 'ar-EG'), /24/)
})

test('task list sections are named in the current language', async () => {
  const { ChoresGrouper } = run('utils/Chores.jsx', {
    './Colors.jsx': { TASK_COLOR: {} },
    './IntlFormat': intl,
    './TaskDates.js': {
      activeDueDate: chore => chore.nextDueDate,
      isOnHold: () => false,
    },
    i18next: asDefault(i18next),
    moment: asDefault(moment),
  })
  const names = () =>
    Array.from(
      ChoresGrouper('default', [
        { nextDueDate: moment().subtract(2, 'days').toISOString() },
        { nextDueDate: null },
      ]),
      group => group.name,
    )
  assert.deepEqual(names(), ['Overdue', 'No Due Date'])
  await i18next.changeLanguage('de')
  assert.deepEqual(names(), [
    read('de', 'chores').group.overdue,
    read('de', 'chores').group.noDueDate,
  ])
  await i18next.changeLanguage('en')
})

test('the device only schedules fixed templates, never a learned suggestion', async () => {
  const due = moment().add(10, 'days')
  const task = {
    id: 7,
    frequencyType: 'adaptive',
    nextDueDate: due.toISOString(),
    adaptivePattern: {
      suggestedReminderAt: due.clone().subtract(1, 'hour').toISOString(),
    },
    notification: true,
    notificationMetadata: { adaptiveReminder: true },
  }
  const schedule = preferences =>
    scheduleChoreNotification([task], { id: 1 }, null, preferences, [], date =>
      moment(date).format('HH:mm'),
    )
  assert.equal((await schedule({})).length, 0)
  task.notificationMetadata.templates = [{ unit: 'h', value: -1 }]
  assert.equal((await schedule({})).length, 1)
  assert.equal((await schedule({ pre_due: false })).length, 0)
})
