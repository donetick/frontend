import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(
  new URL('../src/service/WidgetService.js', import.meta.url),
  'utf8',
)
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
  .replace(/^export const /gm, 'var ')
  .concat('\nglobalThis.__widgetOptions = widgetOptions\n')

function loadWidgetService(storedOpacity) {
  const storage = new Map()
  if (storedOpacity !== undefined) {
    storage.set('widgetOpacity', storedOpacity)
  }

  const context = vm.createContext({
    Capacitor: { isNativePlatform: () => false },
    registerPlugin: () => ({}),
    apiClient: {},
    applyFilter: () => [],
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
  })
  vm.runInContext(source, context)
  return context
}

test('getWidgetOpacity defaults to 100 when unset or blank', () => {
  for (const value of [undefined, '', '   ', 'not-a-number']) {
    const { DEFAULT_WIDGET_OPACITY, getWidgetOpacity } =
      loadWidgetService(value)
    assert.equal(getWidgetOpacity(), DEFAULT_WIDGET_OPACITY)
    assert.equal(getWidgetOpacity(), 100)
  }
})

test('getWidgetOpacity preserves 0 and clamps stored percentages', () => {
  assert.equal(loadWidgetService('0').getWidgetOpacity(), 0)
  assert.equal(loadWidgetService('75').getWidgetOpacity(), 75)
  assert.equal(loadWidgetService('42.6').getWidgetOpacity(), 43)
  assert.equal(loadWidgetService('-10').getWidgetOpacity(), 0)
  assert.equal(loadWidgetService('150').getWidgetOpacity(), 100)
})

test('widgetOptions pushes default opacity 100 before first save', () => {
  const { __widgetOptions } = loadWidgetService(undefined)
  assert.deepEqual(JSON.parse(__widgetOptions()), {
    opacity: 100,
    theme: 'auto',
  })
})
