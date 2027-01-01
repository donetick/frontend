import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

import { transformSync } from '@swc/core'
import { QueryClient } from '@tanstack/react-query'

const source = readFileSync(
  new URL('../src/utils/SyncNow.js', import.meta.url),
  'utf8',
)
const { code } = transformSync(source, {
  jsc: { target: 'es2022' },
  module: { type: 'commonjs' },
})

for (const { enabled, synced } of [
  { enabled: true, synced: true },
  { enabled: true, synced: false },
  { enabled: false, synced: false },
]) {
  test(`live refresh with offline support ${enabled}, synced ${synced}`, async () => {
    const client = new QueryClient()
    for (const key of [
      ['chores', true],
      ['chores', false],
      ['chore', '1'],
      ['projects'],
    ])
      client.setQueryData(key, { res: [] })
    let pulls = 0
    const modules = {
      './OfflineFeatureToggle': { isOfflineFeatureEnabled: () => enabled },
      './OfflineDB': {
        offlineDB: {
          getSyncCursor: async () => 10,
          getChores: async () => [{ id: 1 }, { id: 2, isActive: false }],
        },
      },
      './PendingChores': {
        mergePendingCreates: async rows => [...rows, { id: 'pending' }],
      },
      './SyncEngine': {
        syncEngine: {
          sync: async () => {
            pulls += 1
            return synced
          },
        },
      },
    }
    const exports = {}
    vm.runInNewContext(code, {
      exports,
      require: name => modules[name] ?? {},
      localStorage: { getItem: () => 'session' },
      setTimeout,
      clearTimeout,
    })
    await exports.refreshLiveTasks(client)
    assert.equal(pulls, Number(enabled))
    assert.equal(client.getQueryState(['chore', '1']).isInvalidated, true)
    assert.equal(client.getQueryState(['projects']).isInvalidated, false)
    for (const archived of [true, false]) {
      const key = ['chores', archived]
      assert.equal(client.getQueryState(key).isInvalidated, !enabled)
      if (enabled)
        assert.deepEqual(
          client.getQueryData(key).res.map(row => row.id),
          archived ? [1, 2, 'pending'] : [1, 'pending'],
        )
    }
  })
}
