import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'
import vm from 'node:vm'

import { transformSync } from '@swc/core'

const source = readFileSync(
  new URL('../src/views/Rewards/RewardsView.jsx', import.meta.url),
  'utf8',
)
const { code } = transformSync(source.replace(/^import[^']*'[^']*'$/gm, ''), {
  jsc: {
    parser: { syntax: 'ecmascript', jsx: true },
    transform: { react: { runtime: 'classic' } },
    target: 'es2022',
  },
  module: { type: 'es6' },
})

const members = [
  { userId: 1, role: 'admin', points: 0, pointsRedeemed: 0 },
  { userId: 2, role: 'member', points: 100, pointsRedeemed: 50 },
]
const reward = { id: 7, name: 'Movie', pointsCost: 50, isActive: true }

// Renders RewardsView with stubbed hooks and returns the reward card props
const render = impersonatedUser => {
  const redeemed = []
  const states = []
  const elements = []
  const stubs = {
    React: {
      createElement: (type, props) => {
        elements.push({ type, props })
        return null
      },
    },
    useState: initial => [initial, value => states.push(value)],
    useMemo: factory => factory(),
    useTranslation: () => ({ t: key => key }),
    useQueryClient: () => ({ invalidateQueries: () => {} }),
    useImpersonateUser: () => ({ impersonatedUser }),
    useUserProfile: () => ({ data: { id: 1 } }),
    useRewards: () => ({ data: [reward] }),
    useCircleMembers: () => ({ data: { res: members } }),
    useRedemptions: () => ({ data: [] }),
    RedeemReward: (...args) => {
      redeemed.push(args)
      return Promise.resolve()
    },
    PropTypes: new Proxy(function () {}, {
      get: function get() {
        return new Proxy(function () {}, { get, apply: () => ({}) })
      },
    }),
  }
  // Any other import (UI components, icons) is only passed to createElement
  const context = new Proxy(stubs, {
    has: (target, key) => key in target || !(key in globalThis),
    get: (target, key) => (key in target ? target[key] : () => ({})),
  })
  const RewardsView = vm.runInNewContext(
    `with (context) { ${code.replace(/export default \w+;?/, '')}; RewardsView }`,
    { context },
  )
  RewardsView({})
  const card = elements.find(element => element.props?.onRedeem).props
  const redeem = () => {
    card.onRedeem(reward)
    states.at(-1).onClose(true)
    return redeemed.at(-1)
  }
  return { card, redeem }
}

test('rewards use the impersonated user balance and redeem on their behalf', () => {
  const { card, redeem } = render({ userId: 2 })
  assert.equal(card.availablePoints, 50)
  assert.equal(card.isAdmin, true)
  assert.deepEqual([...redeem()], [7, null, 2])
})

test('rewards keep using the logged in user without impersonation', () => {
  const { card, redeem } = render(null)
  assert.equal(card.availablePoints, 0)
  assert.equal(redeem()[2], undefined)
})
