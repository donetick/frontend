/**
 * The one-tap starters offered on the onboarding first-chore step.
 *
 * Deliberately three, deliberately boring: the point is that the user leaves
 * onboarding with a real recurring task on a real schedule, not that they
 * discover the scheduler. Each one is a chore people genuinely forget — which
 * is also the pitch the paywall makes on the next screen.
 *
 * `id` is a stable catalog identifier reported as `starter_id` on
 * first_chore_added — keep it in sync with the enum in analytics/eventSchemas.js.
 * Labels live in `common:onboarding.firstChore.starters.*` so they translate.
 */

// Shared by every starter. Mirrors the payload AddTaskModal builds (see
// src/views/components/AddTaskModal.jsx) minus everything the onboarding step
// has no opinion about — the backend fills the rest with its own defaults.
const BASE_CHORE = {
  description: '',
  assignees: [],
  assignedTo: null,
  assignStrategy: 'keep_last_assigned',
  isRolling: false,
  labelsV2: [],
  priority: 0,
  points: null,
  deadlineOffset: null,
  completionWindow: null,
  requireApproval: false,
  isPrivate: false,
  status: 0,
  notification: false,
  notificationMetadata: {},
  subTasks: null,
  projectId: null,
  sectionId: null,
}

/**
 * Next occurrence of a weekday (0 = Sunday), at 9am local time. Starters are
 * created with a concrete due date because the backend only derives
 * nextDueDate from what create sends — a recurring task posted without one
 * lands with nextDueDate: null and never shows up as due.
 */
const nextWeekdayAt9am = weekday => {
  const date = new Date()
  date.setHours(9, 0, 0, 0)
  const delta = (weekday - date.getDay() + 7) % 7
  // Today-at-9am is in the past by the time most people onboard; push to the
  // next one so the first task they own isn't born overdue.
  date.setDate(date.getDate() + (delta === 0 ? 7 : delta))
  return date
}

const inDaysAt9am = days => {
  const date = new Date()
  date.setHours(9, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return date
}

export const FIRST_CHORE_STARTERS = [
  {
    id: 'trash_day',
    // Monday bin night: the canonical "whose turn was it" argument.
    buildChore: () => {
      const due = nextWeekdayAt9am(1)
      return {
        ...BASE_CHORE,
        name: '🗑️ Take out the trash',
        frequencyType: 'days_of_the_week',
        frequency: 1,
        frequencyMetadata: { days: ['monday'], unit: 'days' },
        dueDate: due.toISOString(),
        nextDueDate: due.toISOString(),
      }
    },
  },
  {
    id: 'ac_filter',
    buildChore: () => {
      const due = inDaysAt9am(90)
      return {
        ...BASE_CHORE,
        name: '💨 Change the AC filter',
        frequencyType: 'interval',
        frequency: 3,
        frequencyMetadata: { unit: 'months' },
        dueDate: due.toISOString(),
        nextDueDate: due.toISOString(),
      }
    },
  },
  {
    id: 'water_plants',
    buildChore: () => {
      const due = inDaysAt9am(2)
      return {
        ...BASE_CHORE,
        name: '🪴 Water the plants',
        frequencyType: 'interval',
        frequency: 3,
        frequencyMetadata: { unit: 'days' },
        dueDate: due.toISOString(),
        nextDueDate: due.toISOString(),
      }
    },
  },
]

/**
 * A chore from a name the user typed. No schedule: picking a frequency for
 * someone else's task is a guess, and a one-off task is still a real task they
 * can reschedule from the list.
 */
export const buildCustomFirstChore = name => {
  const due = inDaysAt9am(1)
  return {
    ...BASE_CHORE,
    name: name.trim(),
    frequencyType: 'once',
    frequencyMetadata: {},
    dueDate: due.toISOString(),
    nextDueDate: due.toISOString(),
  }
}
