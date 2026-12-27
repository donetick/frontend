import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

import { EVENT_SCHEMAS } from '../src/analytics/eventSchemas.js'

// Loads a source module into a sandbox: imports are dropped (the sandbox
// provides what the tested functions use) and exports become globals.
const load = (path, globals = {}) => {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace(/^import[\s\S]*?from '.*'\n/gm, '')
    .replace(/^export const (\w+)/gm, 'globalThis.$1')
  const context = vm.createContext({ ...globals })
  vm.runInContext(source, context)
  return context
}

const identity = load('../src/utils/SignupIdentity.js')
const postAuth = load('../src/utils/PostAuth.js')
const inviteLink = load('../src/utils/InviteLink.js', {
  URL,
  apiClient: { getApiURL: () => 'https://api.donetick.com/api/v1' },
  window: { location: { origin: 'https://localhost' } },
})

test('requires a user-chosen username that follows the API rules', () => {
  const validate = identity.getSignupUsernameError
  assert.equal(validate(''), 'usernameRequired')
  assert.equal(validate('ale'), 'usernameMinLength')
  assert.equal(validate('a'.repeat(21)), 'usernameMaxLength')
  assert.equal(validate('alex_smith'), 'usernameCharsInvalid')
  assert.equal(validate('alex'), null)
  assert.equal(validate('alex.smith-1'), null)
  assert.equal(validate('a'.repeat(20)), null)
})

test('guesses a display name from the email, or nothing', () => {
  assert.equal(identity.nameFromEmail('alex.smith@x.io'), 'Alex Smith')
  assert.equal(identity.nameFromEmail('MARIA_garcia92@x.io'), 'Maria Garcia')
  assert.equal(identity.nameFromEmail('j9@x.io'), '')
})

test('treats only a just-created account as a fresh signup', () => {
  const now = Date.parse('2026-12-06T12:00:00Z')
  const fresh = postAuth.isFreshAccount
  assert.equal(fresh({ created_at: '2026-12-06T11:58:00Z' }, now), true)
  assert.equal(fresh({ created_at: '2026-12-06T11:40:00Z' }, now), false)
  // Go's zero time and missing values must never send a user to onboarding.
  assert.equal(fresh({ created_at: '0001-01-01T00:00:00Z' }, now), false)
  assert.equal(fresh({}, now), false)
  assert.equal(fresh(null, now), false)
})

test('invite links point at the web app, never the WebView origin', () => {
  assert.equal(
    inviteLink.buildInviteLink('AB 12'),
    'https://app.donetick.com/circle/join?code=AB%2012',
  )
  assert.equal(
    inviteLink.buildInviteLink('X', 'https://chores.home.lan/api/v1/'),
    'https://chores.home.lan/circle/join?code=X',
  )
  assert.equal(inviteLink.buildInviteLink(''), '')
})

test('every slide has a step name that analytics lets through', () => {
  const source = readFileSync(
    new URL('../src/views/Onboarding/OnboardingView.jsx', import.meta.url),
    'utf8',
  )
  const [, slides] = source.match(/const SLIDES = \[([\s\S]*?)\n\]/)
  const keys = [...slides.matchAll(/^\s*\{ key: '(\w+)'/gm)].map(m => m[1])
  assert.ok(keys.length > 0)
  const steps = EVENT_SCHEMAS.onboarding_step_viewed.step
    .replace('enum:', '')
    .split(',')
  for (const key of keys) assert.ok(steps.includes(`slide_${key}`), key)
})
