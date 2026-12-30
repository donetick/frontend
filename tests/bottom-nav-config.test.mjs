import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { URL } from 'node:url'
import vm from 'node:vm'

import { transformSync } from '@swc/core'

const read = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const load = saved => {
  const exports = {}
  vm.runInNewContext(
    transformSync(read('src/utils/BottomNavConfig.js'), {
      jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' },
      module: { type: 'commonjs' },
    }).code,
    {
      exports,
      localStorage: { getItem: () => saved && JSON.stringify(saved) },
      require: () => ({ TEMPLATE_ENTRY_POINT: { NAVIGATION: 'navigation' } }),
    },
  )
  return exports
}
const ids = items => Array.from(items, item => item.id)

test('new users get the default bar', () => {
  assert.deepEqual(ids(load().getEnabledBottomNavItems()), [
    'home',
    'today',
    'tasks',
    'search',
  ])
})

test('a customized bar is left alone when destinations are added', () => {
  const saved = ['things', 'archived', 'tasks', 'points'].map((id, order) => ({
    id,
    enabled: true,
    order,
  }))
  const config = load(saved)
  assert.deepEqual(ids(config.getEnabledBottomNavItems()), ids(saved))
  assert.equal(
    config.getBottomNavConfig().find(({ id }) => id === 'today').enabled,
    false,
  )
})

test('every destination has a route, a label and an icon', () => {
  const router = read('src/contexts/RouterContext.jsx')
  const icons = read('src/constants/navigationIcons.js')
  const { navigation } = JSON.parse(read('src/i18n/locales/en/common.json'))
  const { BOTTOM_NAV_ITEM_POOL, NAV_GROUPS } = load()
  for (const item of BOTTOM_NAV_ITEM_POOL) {
    assert.ok(navigation[item.translationKey.split('.')[1]], item.id)
    assert.ok(icons.includes(`  ${item.iconName},`), item.id)
    if (item.to) {
      const path = item.to.split('?')[0].slice(1)
      assert.match(router, new RegExp(`path: '/?${path}/?'`), item.id)
    }
  }
  assert.ok(NAV_GROUPS.flat().every(Boolean))
})

test('destinations stay active on their sub-pages, single tasks belong to none', () => {
  const { BOTTOM_NAV_ITEM_POOL, isNavItemActive } = load()
  const active = pathname =>
    ids(BOTTOM_NAV_ITEM_POOL.filter(item => isNavItemActive(item, pathname)))
  assert.deepEqual(active('/settings/theme'), ['settings'])
  assert.deepEqual(active('/templates'), ['templates'])
  assert.deepEqual(active('/chores'), ['tasks'])
  assert.deepEqual(active('/chores/12'), [])
  assert.deepEqual(active('/more'), [])
})
