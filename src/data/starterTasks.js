import catalog from './taskTemplates.json' with { type: 'json' }

/**
 * The first-run starter step: a few recurring tasks suggested from what the
 * user says they want remembered, instead of an empty list.
 *
 * Each interest has a ranked pool of candidates. Most point into the template
 * library (template id + task index) for their schedule and description; a
 * `title` overrides the library wording where it reads as a catalog row
 * ("Clean the filter — Dishwasher") rather than a task, and a `repeat`
 * overrides a weekday schedule ("every monday") that would pin the first due
 * date. A few staples the library has no template for are written inline.
 *
 * The builder then applies a handful of rules, so any combination of answers
 * gives a list that reads like a plan rather than a sample:
 * - every chosen interest is represented before any gets a second task;
 * - a duplicate or a rule clash falls through to the interest's next
 *   candidate instead of losing the slot;
 * - at most one daily habit, so the list is not a wall of "every day";
 * - first due dates follow each task's cadence (a weekly chore this week, a
 *   yearly check within the month), on distinct days where possible, with
 *   exactly one ticked task due today, the most frequent one, so a real
 *   completion is possible in the first session.
 */

// Display order of the interest chips: roughly the order of demand in the
// template library (cleaning first, then kitchen, pets, money...).
export const STARTER_INTERESTS = [
  'cleaning',
  'kitchen',
  'pets',
  'money',
  'car',
  'homeMaintenance',
  'appliances',
  'tech',
  'documents',
  'todos',
]

export const HOUSEHOLD_TYPES = ['solo', 'partner', 'roommates', 'family']

export const isSharedHousehold = household =>
  Boolean(household) && household !== 'solo'

// Chores that are worth a reminder once more than one person shares them:
// whose turn it is is the whole point. Ranked first in the pools they belong
// to, for shared households only, and only when the user picked that pool.
const TRASH = {
  title: 'Take out the trash and recycling',
  repeat: 'every week',
}
const LAUNDRY = {
  template: 'home-reset',
  task: 1,
  title: 'Do the laundry: wash, dry, fold, put away',
  repeat: 'every week',
}

const STARTER_POOLS = {
  cleaning: [
    { template: 'room-cleaning', task: 3, title: 'Vacuum the floors' },
    { template: 'bathroom', task: 1, title: 'Clean the toilet' },
    { template: 'room-cleaning', task: 0, title: 'Ten-minute tidy-up' },
    { template: 'home-reset', task: 6 },
    { template: 'bathroom', task: 2 },
    { template: 'room-cleaning', task: 8, title: 'Mop the floors' },
  ],
  kitchen: [
    { template: 'home-reset', task: 0, title: 'Reset the kitchen' },
    { title: 'Clear out old food from the fridge', repeat: 'every week' },
    {
      template: 'dishwasher',
      task: 0,
      title: 'Clean the dishwasher filter',
    },
    {
      template: 'microwave',
      task: 0,
      title: 'Clean the inside of the microwave',
    },
    { template: 'oven', task: 3 },
  ],
  pets: [
    { template: 'pet-care', task: 0 },
    { template: 'pet-care', task: 1 },
    { template: 'pet-care', task: 4 },
    { template: 'pet-care', task: 3 },
  ],
  money: [
    { title: 'Check the bills due this week', repeat: 'every week' },
    { template: 'money-review', task: 0 },
    { template: 'money-review', task: 3 },
    { template: 'money-review', task: 2 },
  ],
  car: [
    { template: 'car', task: 0 },
    { template: 'car', task: 9 },
    { template: 'car', task: 2 },
    { template: 'car', task: 8 },
  ],
  homeMaintenance: [
    { template: 'home-safety-devices', task: 0 },
    { template: 'hvac', task: 0, title: 'Replace the HVAC air filter' },
    {
      template: 'water-heater',
      task: 1,
      title: 'Flush the water heater tank',
    },
    { template: 'home-safety-devices', task: 2 },
  ],
  appliances: [
    {
      template: 'washing-machine',
      task: 0,
      title: 'Run a washing machine cleaning cycle',
    },
    {
      template: 'vacuum-cleaner',
      task: 1,
      title: 'Clean the vacuum cleaner filter',
    },
    {
      template: 'dishwasher',
      task: 0,
      title: 'Clean the dishwasher filter',
    },
    {
      template: 'refrigerator',
      task: 1,
      title: 'Check the fridge door seals',
    },
  ],
  tech: [
    { template: 'backup-system', task: 0, title: 'Check the backup ran' },
    { template: 'computer', task: 0 },
    { template: 'digital-security', task: 1 },
    { template: 'backup-system', task: 2 },
  ],
  documents: [
    { template: 'home-reset', task: 8 },
    { template: 'documents-renewals', task: 1 },
    { template: 'documents-renewals', task: 3 },
    { template: 'documents-renewals', task: 0 },
  ],
  // Free-form to-dos have no sensible starter; that choice goes to quick add.
  todos: [],
}

const SHARED_POOLS = {
  cleaning: [TRASH, LAUNDRY],
  kitchen: [TRASH],
}

const MAX_SUGGESTIONS = 8
const MAX_SELECTED = 5
const MAX_DAILY = 1

// How many tasks each interest may contribute, by how many were picked: one
// interest gets a fuller list, many share the cap.
const perInterestFor = count => (count === 1 ? 4 : count === 2 ? 3 : 2)

const templatesById = new Map(catalog.map(t => [t.id, t]))

const UNIT_DAYS = { day: 1, week: 7, month: 30, year: 365 }

/** Days between repeats, from the import format's "every N unit" phrase. */
export const cadenceDays = repeat => {
  const match = /^every\s+(?:(\d+)\s+)?(day|week|month|year)s?$/i.exec(
    repeat?.trim() ?? '',
  )
  if (!match) return null
  return Number(match[1] ?? 1) * UNIT_DAYS[match[2].toLowerCase()]
}

// When the first occurrence lands, by cadence: [earliest, latest] days out.
// Soon enough to show the app working, spread enough to not all land at once.
const dueWindow = cadence => {
  if (cadence === null || cadence <= 1) return [0, 1]
  if (cadence <= 14) return [1, 6]
  if (cadence <= 31) return [2, 14]
  return [5, 30]
}

const resolveCandidate = (candidate, interest) => {
  const template = candidate.template
    ? templatesById.get(candidate.template)
    : null
  const source = template?.document.tasks[candidate.task]
  if (candidate.template && !source) return null

  const title =
    candidate.title ??
    source.title.replace(/\s*[—-]\s*\{\{\s*item\s*\}\}\s*$/, '')
  if (/\{\{/.test(title)) return null
  const repeat = candidate.repeat ?? source?.repeat ?? null

  return {
    key: candidate.template
      ? `${candidate.template}:${candidate.task}`
      : `inline:${title}`,
    interest,
    title,
    repeat,
    description: source?.description ?? null,
    cadence: cadenceDays(repeat),
  }
}

const poolFor = (interest, household) => [
  ...(isSharedHousehold(household) ? (SHARED_POOLS[interest] ?? []) : []),
  ...(STARTER_POOLS[interest] ?? []),
]

/**
 * First due dates in days from today. One selected task, the most frequent,
 * is due today; everything else lands inside its cadence window on a day no
 * other task has taken yet, if there is one. Returns new items, in the order
 * given; run again whenever the ticks change.
 */
export const scheduleStarterDue = items => {
  const suggestions = items.map(item => ({ ...item }))
  const used = new Set()
  const byCadence = (a, b) => (a.cadence ?? Infinity) - (b.cadence ?? Infinity)

  const today = suggestions.filter(item => item.selected).sort(byCadence)[0]
  if (today) {
    today.due = 0
    used.add(0)
  }

  // Shortest cadence first: a weekly chore has fewer days to choose from than
  // a yearly check, so it claims its day first.
  ;[...suggestions].sort(byCadence).forEach(item => {
    if (item === today) return
    const [start, end] = dueWindow(item.cadence)
    let day = Math.max(start, 1)
    while (used.has(day) && day < end) day++
    item.due = day
    used.add(day)
  })
  return suggestions
}

/**
 * The suggestions for a set of answers, in display order, each marked whether
 * it starts ticked. Ticked ones come first, each group soonest first, so the
 * list reads as the week ahead.
 */
export const buildStarterSuggestions = ({ household, interests = [] }) => {
  const chosen = STARTER_INTERESTS.filter(
    interest => interests.includes(interest) && poolFor(interest).length,
  )
  if (!chosen.length) return []

  const perInterest = perInterestFor(chosen.length)
  const queues = new Map(
    chosen.map(interest => [
      interest,
      poolFor(interest, household)
        .map(candidate => resolveCandidate(candidate, interest))
        .filter(Boolean),
    ]),
  )

  const suggestions = []
  const seen = new Set()
  let dailies = 0

  const fits = item =>
    !seen.has(item.key) &&
    !(item.cadence !== null && item.cadence <= 1 && dailies >= MAX_DAILY)

  // Round-robin across interests, so the first pick of each lands before the
  // second of any: the cap never crowds out a whole interest, and the first
  // round is what gets ticked.
  for (let round = 0; round < perInterest; round++) {
    for (const interest of chosen) {
      if (suggestions.length >= MAX_SUGGESTIONS) break
      const queue = queues.get(interest)
      const index = queue.findIndex(fits)
      if (index === -1) continue
      const [item] = queue.splice(index, 1)
      seen.add(item.key)
      if (item.cadence !== null && item.cadence <= 1) dailies++
      suggestions.push({ ...item, selected: suggestions.length < MAX_SELECTED })
    }
  }

  return scheduleStarterDue(suggestions).sort(
    (a, b) => Number(b.selected) - Number(a.selected) || a.due - b.due,
  )
}

/** What "When should we remind you?" offers. */
export const REMINDER_TIMES = [
  { key: 'morning', hour: 8 },
  { key: 'afterWork', hour: 18 },
  { key: 'evening', hour: 20 },
]

/** Preselected, and used where that question isn't asked (the web). */
export const DEFAULT_REMINDER_HOUR = 18

/**
 * When a suggestion is first due. Today's moves to tomorrow once the hour has
 * passed: a repeating task keeps the time it starts with, so it can't just
 * start later today.
 */
export const starterDueDate = (
  item,
  now = new Date(),
  hour = DEFAULT_REMINDER_HOUR,
) => {
  const due = new Date(now)
  due.setDate(due.getDate() + (item.due ?? 0))
  due.setHours(hour, 0, 0, 0)
  if (due <= now) due.setDate(due.getDate() + 1)
  return due
}

/**
 * The picked suggestions as a portable import document, the same format the
 * template library hands to the importer: one parser and one payload builder
 * for every way tasks are created in bulk.
 */
export const starterImportText = (suggestions, now = new Date(), hour) =>
  JSON.stringify({
    format: 'donetick',
    version: 2,
    title: 'Starter tasks',
    tasks: suggestions.map(item => ({
      title: item.title,
      ...(item.description ? { description: item.description } : {}),
      ...(item.repeat ? { repeat: item.repeat } : {}),
      due: starterDueDate(item, now, hour).toISOString(),
    })),
  })
