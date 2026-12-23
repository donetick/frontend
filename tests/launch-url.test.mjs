import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { URL } from 'node:url'
import vm from 'node:vm'

const source = readFileSync(
  new URL('../src/CapacitorListener.js', import.meta.url),
  'utf8',
)
const logicStart = source.indexOf('const LAUNCH_URL_CHECKED_KEY')
const logicEnd = source.indexOf('let listenersRegistered')
assert.ok(
  logicStart !== -1 && logicEnd > logicStart,
  'launch URL slice markers not found in CapacitorListener.js; update the sentinels above',
)
const logic = source.slice(logicStart, logicEnd)

// One app launch. Each loadPage() is a new document: module state starts over,
// while sessionStorage and the native launch URL stay.
function launchApp(url) {
  const app = { opened: [], url }
  const storage = new Map()
  app.loadPage = () => {
    const context = vm.createContext({
      console: { error() {}, log() {} },
      handleUrlOpen: (...args) => app.opened.push(args),
      mobileApp: {
        getLaunchUrl: async () => (app.url ? { url: app.url } : undefined),
      },
      sessionStorage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
    })
    return vm.runInContext(`${logic}\nhandleLaunchUrl()`, context)
  }
  return app
}

test('the page load after logout does not reopen the launch link', async () => {
  const app = launchApp('donetick://chores/add')
  await app.loadPage()
  await app.loadPage()
  assert.deepEqual(app.opened, [['donetick://chores/add', true]])
})

test('a link opened while running is not replayed as a launch link', async () => {
  const app = launchApp(null)
  await app.loadPage()
  app.url = 'donetick://chores/5'
  await app.loadPage()
  assert.deepEqual(app.opened, [])
})

test('the next launch handles its own link', async () => {
  await launchApp('donetick://chores/5').loadPage()
  const next = launchApp('donetick://chores/5')
  await next.loadPage()
  assert.equal(next.opened.length, 1)
})
