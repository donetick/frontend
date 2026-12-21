import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

// Runs src/analytics/index.js against a fake posthog-js and stubbed imports.
const setup = ({ consent = 'unknown', deployment = 'cloud' } = {}) => {
  const calls = []
  let distinctId = 'anon-posthog-id'
  const posthog = {
    identify: id => {
      calls.push(['identify', id])
      distinctId = id
    },
    get_distinct_id: () => distinctId,
    opt_in_capturing: () => calls.push(['opt_in']),
    opt_out_capturing: () => calls.push(['opt_out']),
    register: () => {},
    reset: () => {
      calls.push(['reset'])
      distinctId = 'anon-after-reset'
    },
    capture: (name, props, options) =>
      calls.push(['capture', name, options?.timestamp ? 'queued' : 'live']),
  }
  let resolveInstance
  const instanceCheck = new Promise(resolve => {
    resolveInstance = resolve
  })

  const source = readFileSync(
    new URL('../src/analytics/index.js', import.meta.url),
    'utf8',
  )
    .replace(/^import[\s\S]*?from '.*'\n/gm, '')
    .replace(/^export const (\w+)/gm, 'globalThis.$1')

  const context = vm.createContext({
    getAppVersion: async () => '1.0.0',
    getDeviceContext: async () => ({ osVersion: '18' }),
    isOfficialDonetickInstance: () => instanceCheck,
    getStoredConsent: async () => consent,
    setStoredConsent: async () => {},
    clearAnonymousIdentity: async () => {},
    resolveEffectiveConsent: (stored, type) =>
      stored === 'enabled' || stored === 'disabled'
        ? stored
        : type === 'cloud'
          ? 'enabled'
          : 'disabled',
    resolveIdentity: async () => ({ distinctId: 'self-hosted-anon' }),
    sanitizeEventProperties: (name, props) => props,
    sanitizeErrorProperties: (name, props) => props,
    getClient: async () => posthog,
    getClientSync: () => posthog,
    isConfigured: () => true,
    window: {},
    Date,
  })
  vm.runInContext(source, context)
  return {
    analytics: context,
    calls,
    finishInstanceCheck: () => resolveInstance(deployment === 'cloud'),
  }
}

test('cloud stays anonymous until login, so pre-login events merge into the user', async () => {
  const { analytics, calls, finishInstanceCheck } = setup()
  const init = analytics.initialize()
  finishInstanceCheck()
  await init

  assert.deepEqual(
    calls.filter(([kind]) => kind === 'identify'),
    [],
    'identify() before login marks the install identified and blocks the merge',
  )

  await analytics.identify(42)
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'identify'),
    [['identify', '42']],
  )
})

test('events tracked before initialize() resolves are queued, not dropped', async () => {
  const { analytics, calls, finishInstanceCheck } = setup()
  const init = analytics.initialize()
  analytics.track('onboarding_started')
  assert.equal(calls.filter(([kind]) => kind === 'capture').length, 0)

  finishInstanceCheck()
  await init
  analytics.track('onboarding_step_viewed', { step: 'slide_capture' })

  assert.deepEqual(
    calls.filter(([kind]) => kind === 'capture'),
    [
      ['capture', 'onboarding_started', 'queued'],
      ['capture', 'onboarding_step_viewed', 'live'],
    ],
  )
})

test('the backlog is dropped when consent is not given (self-hosted default)', async () => {
  const { analytics, calls, finishInstanceCheck } = setup({
    deployment: 'self_hosted',
  })
  const init = analytics.initialize()
  analytics.track('onboarding_started')
  finishInstanceCheck()
  await init
  assert.equal(calls.filter(([kind]) => kind === 'capture').length, 0)
})

test('logout detaches the device so the next signup gets its own person', async () => {
  const { analytics, calls, finishInstanceCheck } = setup()
  const init = analytics.initialize()
  finishInstanceCheck()
  await init
  await analytics.identify(42)
  await analytics.resetIdentity()
  assert.ok(calls.some(([kind]) => kind === 'reset'))
})
