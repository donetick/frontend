import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// Runs src/utils/NativePaywall.js with fake Capacitor and RevenueCat plugins.
const setup = ({ platform = 'android', present } = {}) => {
  const events = []
  const exceptions = []
  let presentCalls = 0
  const source = readFileSync(
    new URL('../src/utils/NativePaywall.js', import.meta.url),
    'utf8',
  )
    .replace(/^import[\s\S]*?from '.*'\n/gm, '')
    .replace(/^export const (\w+)/gm, 'globalThis.$1')
    .replace("import('@revenuecat/purchases-capacitor')", 'rcCore()')
    .replace("import('@revenuecat/purchases-capacitor-ui')", 'rcUi()')

  const Purchases = {
    isConfigured: async () => ({ isConfigured: true }),
    getAppUserID: async () => ({ appUserID: '1' }),
    getOfferings: async () => ({ current: null }),
  }
  const RevenueCatUI = {
    presentPaywall: () => {
      presentCalls++
      return present()
    },
  }
  const context = vm.createContext({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => platform,
    },
    track: (name, props) => events.push([name, props]),
    captureException: (error, props) => exceptions.push([error, props]),
    statusBarManager: { restoreAfterNativeOverlayDismissal: async () => {} },
    rcCore: async () => ({ Purchases }),
    rcUi: async () => ({ RevenueCatUI }),
    Date,
    Error,
    Promise,
    String,
  })
  // `import.meta.env` is not valid in a script: stand in a test key.
  vm.runInContext(
    source.replace(
      /import\.meta\.env/g,
      "({ VITE_REACT_APP_REVENUECAT_API_KEY_IOS: 'k', VITE_REACT_APP_REVENUECAT_API_KEY_ANDROID: 'k' })",
    ),
    context,
  )
  return {
    paywall: context,
    events,
    exceptions,
    presentCalls: () => presentCalls,
  }
}

test('a second request while one is presenting is ignored, not failed', async () => {
  let resolve
  const { events, paywall, presentCalls } = setup({
    present: () =>
      new Promise(r => {
        resolve = r
      }),
  })
  const first = paywall.presentNativePaywall({ appUserID: 1, invoker: 'a' })
  const second = paywall.presentNativePaywall({ appUserID: 1, invoker: 'b' })
  await new Promise(r => setTimeout(r, 0))
  resolve({ result: 'CANCELLED' })

  assert.equal(await first, 'CANCELLED')
  assert.equal(await second, 'CANCELLED')
  assert.equal(presentCalls(), 1)
  assert.deepEqual(
    events.map(([name]) => name),
    ['paywall_shown', 'paywall_request_ignored', 'paywall_result'],
  )
})

test('after one finishes, the next request presents normally', async () => {
  const { paywall, presentCalls } = setup({
    present: async () => ({ result: 'CANCELLED' }),
  })
  await paywall.presentNativePaywall({ appUserID: 1, invoker: 'a' })
  await paywall.presentNativePaywall({ appUserID: 1, invoker: 'a' })
  assert.equal(presentCalls(), 2)
})

test('errors report the plugin code and message', async () => {
  const { events, exceptions, paywall } = setup({
    present: async () => {
      throw Object.assign(
        new Error('A paywall presentation is already in progress'),
        { code: 'PAYWALL_ERROR' },
      )
    },
  })
  await assert.rejects(
    paywall.presentNativePaywall({ appUserID: 1, invoker: 'file_upload' }),
  )
  const [, props] = events.find(([name]) => name === 'paywall_result')
  assert.equal(props.result, 'ERROR')
  assert.equal(props.error_code, 'PAYWALL_ERROR')
  assert.match(props.error_message, /already in progress/)
  assert.equal(exceptions[0][1].source, 'paywall')
})
