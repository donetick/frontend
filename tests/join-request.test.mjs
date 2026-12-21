import assert from 'node:assert/strict'
import test from 'node:test'

import {
  findOwnCircle,
  JOIN_STATUS,
  parseInviteCode,
  resolveJoinRequest,
} from '../src/utils/JoinRequest.js'

const own = { id: 1, invite_code: 'MINE', name: 'Mine' }
const theirs = { id: 2, invite_code: 'THEIRS', name: 'Theirs' }

test('a listed circle is pending until the profile moves to it', () => {
  const circles = [theirs, own]
  assert.deepEqual(
    resolveJoinRequest({ circles, code: 'THEIRS', profile: { circleID: 1 } }),
    { circleName: 'Theirs', status: JOIN_STATUS.PENDING },
  )
  assert.equal(
    resolveJoinRequest({ circles, code: 'THEIRS', profile: { circleID: 2 } })
      .status,
    JOIN_STATUS.APPROVED,
  )
})

test('a request that is gone was declined', () => {
  assert.equal(
    resolveJoinRequest({
      circles: [own],
      code: 'THEIRS',
      profile: { circleID: 1 },
    }).status,
    JOIN_STATUS.DECLINED,
  )
})

test('the own circle is never the one still waited on', () => {
  assert.equal(findOwnCircle([theirs, own], { circleID: 1 }), own)
  assert.equal(findOwnCircle([theirs], { circleID: 1 }), null)
  assert.equal(findOwnCircle(null, null), null)
})

test('accepts a bare code or a pasted invite link', () => {
  assert.equal(parseInviteCode('  AB12 '), 'AB12')
  assert.equal(
    parseInviteCode('https://app.donetick.com/circle/join?code=AB%2012&auto=1'),
    'AB 12',
  )
  assert.equal(
    parseInviteCode('Tap to join: https://x.io/circle/join?code=AB12'),
    'AB12',
  )
  assert.equal(parseInviteCode(''), '')
})
