import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const asScript = path =>
  read(path)
    .replace(/^import[\s\S]*?from '.*'\n/gm, '')
    .replace(/^export const (\w+)/gm, 'globalThis.$1')

// Runs AccountDeletionLink.js as if the browser had just opened `url`.
const openLink = (url, basePath = '') => {
  const { hash, pathname, search } = new URL(url, 'https://app.example.com')
  const replaced = []
  const context = vm.createContext({
    URLSearchParams,
    appPathname: () => pathname.slice(basePath.length),
    window: {
      history: {
        replaceState: (_state, _title, next) => replaced.push(next),
        state: null,
      },
      location: { hash, pathname, search },
    },
  })
  vm.runInContext(asScript('../src/utils/AccountDeletionLink.js'), context)
  return { link: context, replaced }
}

test('the token moves from the address bar into memory, padding included', () => {
  const { link, replaced } = openLink('/account/delete#token=aB-_9=')
  assert.equal(link.captureDeletionToken(), true)
  assert.equal(link.getDeletionToken(), 'aB-_9=')
  assert.deepEqual(replaced, ['/account/delete'])
  link.clearDeletionToken()
  assert.equal(link.getDeletionToken(), '')
})

test('the token is captured under a base path and with escaped padding', () => {
  const { link, replaced } = openLink(
    '/donetick/account/delete#token=abc%3D',
    '/donetick',
  )
  link.captureDeletionToken()
  assert.equal(link.getDeletionToken(), 'abc=')
  assert.deepEqual(replaced, ['/donetick/account/delete'])
})

test('other pages and links without a token are left alone', () => {
  for (const url of ['/chores#token=abc', '/account/delete']) {
    const { link, replaced } = openLink(url)
    assert.equal(link.captureDeletionToken(), false)
    assert.equal(link.getDeletionToken(), '')
    assert.deepEqual(replaced, [])
  }
})

test('the token is captured before the app, router and analytics load', () => {
  const main = read('../src/main.jsx')
  const capture = main.indexOf('captureDeletionToken()')
  assert.ok(capture !== -1)
  assert.ok(capture < main.indexOf("import('./Application.jsx')"))
})

// Runs SignOutDeletedAccount.js against a session the server answers with
// `profile`, and a refresh that ends with `refresh`.
const checkSession = async ({ expired = false, profile, refresh, token }) => {
  const calls = []
  let current = token
  const context = vm.createContext({
    apiClient: {
      get: async (endpoint, options) => {
        calls.push('profile')
        assert.equal(options.skipAuthRecovery, true)
        if (profile === 'offline') throw new Error('offline')
        return { status: profile }
      },
      getToken: () => current,
      handleLogout: async () => {
        calls.push('logout')
        current = null
      },
      refreshToken: async () => {
        calls.push('refresh')
        return refresh
      },
    },
    hasValidAccessToken: () => !expired,
  })
  vm.runInContext(asScript('../src/utils/SignOutDeletedAccount.js'), context)
  return { calls, signedIn: await context.signOutDeletedAccount() }
}

test('a signed-out browser needs no session check', async () => {
  assert.deepEqual(await checkSession({ token: null }), {
    calls: [],
    signedIn: false,
  })
})

test('the deleted account is signed out', async () => {
  assert.deepEqual(await checkSession({ profile: 401, token: 'jwt' }), {
    calls: ['profile', 'logout'],
    signedIn: false,
  })
})

test('a different account, or one that cannot be checked, stays signed in', async () => {
  for (const profile of [200, 429, 503, 'offline']) {
    assert.deepEqual(await checkSession({ profile, token: 'jwt' }), {
      calls: ['profile'],
      signedIn: true,
    })
  }
})

test('an expired token is refreshed before deciding whose it is', async () => {
  const check = refresh =>
    checkSession({ expired: true, profile: 401, refresh, token: 'jwt' })
  assert.deepEqual(await check({ success: true }), {
    calls: ['profile', 'refresh'],
    signedIn: true,
  })
  assert.deepEqual(await check({ status: 503, success: false }), {
    calls: ['profile', 'refresh'],
    signedIn: true,
  })
  assert.deepEqual(await check({ status: 401, success: false }), {
    calls: ['profile', 'refresh', 'logout'],
    signedIn: false,
  })
})
