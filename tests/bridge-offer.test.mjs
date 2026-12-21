import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const ADMIN = { userId: 1, role: 'admin' }
const MEMBER = { userId: 1, role: 'member' }
const json = body => ({ json: async () => body })

const load = ({
  members = [ADMIN],
  official = false,
  resource,
  status,
} = {}) => {
  const calls = []
  const source = readFileSync(
    new URL('../src/utils/BridgeOffer.js', import.meta.url),
    'utf8',
  )
    .replace(/^import[\s\S]*?from '.*'\n/gm, '')
    .replace(/^export const (\w+)/gm, 'globalThis.$1')
  const context = vm.createContext({
    clearTimeout,
    setTimeout,
    isOfficialDonetickInstance: async () => official,
    GetAllCircleMembers: async () => ({ res: members }),
    GetBridgeStatus: async () => {
      calls.push('status')
      return json(status)
    },
    GetResource: async () => {
      calls.push('resource')
      if (resource instanceof Error) throw resource
      return resource
    },
    GetUserProfile: async () => json({ res: { id: 1 } }),
  })
  vm.runInContext(source, context)
  return { calls, getBridgeOffer: context.getBridgeOffer }
}

const offerFor = async options => {
  const offer = await load(options).getBridgeOffer()
  return offer && { ...offer }
}

test('offers Bridge to a self-hosted admin, noting if it must be enabled', async () => {
  const off = load({ resource: { bridge_enabled: false } })
  assert.equal((await off.getBridgeOffer()).needsEnabling, true)
  // The status route does not exist while Bridge is off.
  assert.ok(!off.calls.includes('status'))

  assert.deepEqual(
    await offerFor({
      resource: { bridge_enabled: true },
      status: { connected: false, code: 'DISABLED' },
    }),
    { needsEnabling: false },
  )
})

test('never offers Bridge on donetick.com', async () => {
  const cloud = load({ official: true, resource: { bridge_enabled: false } })
  assert.equal(await cloud.getBridgeOffer(), null)
  assert.deepEqual(cloud.calls, [])
})

test('skips members, old servers and servers already set up', async () => {
  const enabled = { bridge_enabled: true }
  assert.equal(
    await offerFor({ members: [MEMBER], resource: { bridge_enabled: false } }),
    null,
  )
  assert.equal(await offerFor({ resource: {} }), null)
  assert.equal(
    await offerFor({ resource: enabled, status: { connected: true } }),
    null,
  )
  assert.equal(
    await offerFor({
      resource: enabled,
      status: { connected: false, code: 'REVOKED_TOKEN' },
    }),
    null,
  )
})

test('skips the offer when the server cannot be reached', async () => {
  assert.equal(await offerFor({ resource: new Error('offline') }), null)
})
