import assert from 'node:assert/strict'
import test from 'node:test'

import { buildAgenda } from '../src/utils/Agenda.js'

const now = new Date(2026, 4, 12, 15, 0)
const at = (day, hour = 18) => new Date(2026, 4, day, hour).toISOString()
const chore = (id, nextDueDate, rest = {}) => ({
  id,
  nextDueDate,
  assignedTo: 1,
  status: 0,
  ...rest,
})
const chores = [
  chore('tomorrow', at(13)),
  chore('tonight', at(12)),
  chore('this-morning', at(12, 9)),
  chore('last-week', at(5)),
  chore('someone-else', at(12), { assignedTo: 2 }),
  chore('rotates-to-me-later', at(12), {
    assignedTo: 2,
    assignees: [{ userId: 1 }, { userId: 2 }],
  }),
  chore('unassigned', at(12, 20), { assignedTo: null }),
  chore('waiting-for-approval', at(12), { status: 3 }),
  chore('no-date', null),
  chore('day-seven', at(18)),
  chore('day-eight', at(19, 0)),
]
const ids = list => list.map(({ id }) => id)

test('today keeps tasks already late today, apart from earlier days', () => {
  const agenda = buildAgenda(chores, { days: 1, now, userId: 1 })
  assert.deepEqual(ids(agenda.overdue), ['last-week'])
  assert.equal(agenda.days.length, 1)
  assert.deepEqual(ids(agenda.days[0].chores), [
    'this-morning',
    'tonight',
    'unassigned',
  ])
})

test('the next 7 days include today, skip empty days and stop at midnight', () => {
  const agenda = buildAgenda(chores, { days: 7, now, userId: 1 })
  assert.deepEqual(
    agenda.days.map(day => [day.offset, ids(day.chores)]),
    [
      [0, ['this-morning', 'tonight', 'unassigned']],
      [1, ['tomorrow']],
      [6, ['day-seven']],
    ],
  )
})
