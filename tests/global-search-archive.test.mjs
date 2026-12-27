import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

import { transformSync } from '@swc/core'

const source = readFileSync(
  new URL('../src/search/searchProviders.js', import.meta.url),
  'utf8',
)
const { code } = transformSync(source, { module: { type: 'commonjs' } })
const exports = {}
vm.runInNewContext(code, {
  exports,
  require: name => {
    if (name === '../constants/settingsSections')
      return { SETTINGS_SECTIONS: [] }
    if (name === '../utils/Helpers') return { stripHtml: value => value || '' }
    if (name === '../utils/IntlFormat') return { formatIntl: () => '' }
    throw new Error(`Unexpected import: ${name}`)
  },
})
const { filterSearchDocuments, getSearchGroup, resolveSearchRecents } = exports

const chores = [
  { id: 1, name: 'Active task', isActive: true },
  { id: 2, name: 'Archived task', isActive: false },
  { id: 3, name: 'Task without an archive flag' },
]
const sources = {
  chores,
  choresById: new Map(chores.map(chore => [String(chore.id), chore])),
  history: [
    { id: 10, choreId: 1, notes: 'Active task note' },
    { id: 20, choreId: 2, notes: 'Archived task note' },
  ],
  labels: [],
  members: [],
  membersById: new Map(),
  projects: [{ id: 1, name: 'Project' }],
  projectsById: new Map(),
  t: key => key,
}
const documents = Array.from(exports.getSearchProviders()).flatMap(provider =>
  provider.getDocuments(sources),
)
const ids = items => items.map(item => item.id)

test('default search scope excludes archived tasks and their notes', () => {
  assert.deepEqual(ids(filterSearchDocuments(documents, false)), [
    'task:1',
    'task:3',
    'history:10',
    'project:1',
  ])
})

test('showing archives puts archived tasks in a separate result group', () => {
  const all = filterSearchDocuments(documents, true)
  const inGroup = group =>
    ids(all.filter(item => getSearchGroup(item) === group))
  assert.deepEqual(inGroup('tasks'), ['task:1', 'task:3'])
  assert.deepEqual(inGroup('archivedTasks'), ['task:2'])
  assert.deepEqual(inGroup('history'), ['history:10', 'history:20'])
})

test('legacy recent snapshots cannot bypass the archive filter', () => {
  const recents = [
    { id: 'task:2', provider: 'tasks', title: 'Previous task title' },
    { id: 'history:20', provider: 'history' },
    { id: 'task:1', provider: 'tasks' },
    { id: 'task:99', provider: 'tasks' },
    { id: 'label:1', provider: 'labels' },
  ]
  const resolve = showArchived =>
    resolveSearchRecents(
      recents,
      filterSearchDocuments(documents, showArchived),
    )
  assert.deepEqual(ids(resolve(false)), ['task:1', 'label:1'])
  const withArchive = resolve(true)
  assert.deepEqual(ids(withArchive), [
    'task:2',
    'history:20',
    'task:1',
    'label:1',
  ])
  assert.equal(withArchive[0].title, 'Archived task')
})
