import catalog from './taskTemplates.json' with { type: 'json' }

// Content is data-only and portable; search and import behavior stays here.
export const taskTemplates = catalog

// The filter vocabulary, in display order. Lives here rather than in the picker
// because the `/templates` route validates its `category` query parameter
// against it before handing anything to the UI.
export const templateCategories = [
  'all',
  'daily',
  'cleaning',
  'kitchen',
  'pets',
  'personal',
  'outdoors',
  'homeAppliances',
  'homeSystems',
  'vehicles',
  'technology',
]

// The short list the library opens with, featured one first. Curated by hand to
// lead with what people do rather than what they own.
const STARTER_TEMPLATE_IDS = [
  'home-reset',
  'meals',
  'bin-night',
  'morning-routine',
  'school-days',
  'pet-care',
  'shared-home',
]
export const starterTemplates = STARTER_TEMPLATE_IDS.map(id =>
  taskTemplates.find(template => template.id === id),
)

export const isTemplateCategory = value => templateCategories.includes(value)

// The surfaces that can open the library. Passed through as the `entry_point`
// analytics property, so adding one means extending
// TEMPLATE_ENTRY_POINT_SCHEMA in src/analytics/eventSchemas.js or the events
// will be dropped.
export const TEMPLATE_ENTRY_POINT = {
  EMPTY_STATE: 'empty_state',
  PROJECT_EMPTY_STATE: 'project_empty_state',
  HOME_EMPTY_STATE: 'home_empty_state',
  ONBOARDING: 'onboarding',
  ADD_TASK: 'add_task',
  SETTINGS: 'settings',
  NAVIGATION: 'navigation',
  DIRECT_LINK: 'direct_link',
  DEVELOPER: 'developer',
}

const toWords = text =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

// Localize the copy before search, preview and import. Keep the importer's
// item token, recurrence expressions, IDs and capability flags intact.
export function localizeTemplate(template, t) {
  const text = key => t(`routines:${template.id}.${key}`)
  const name = text('name')
  return {
    ...template,
    name,
    description: text('description'),
    ...(template.week && {
      week: { ...template.week, label: text('weekLabel') },
    }),
    ...(template.capabilities && {
      capabilities: template.capabilities.map(option => ({
        ...option,
        label: text(`options.${option.id}.label`),
        description: text(`options.${option.id}.description`),
      })),
    }),
    document: {
      ...template.document,
      title: name,
      inputs: template.document.inputs.map(input => ({
        ...input,
        label: text('inputLabel'),
        default: text('defaultName'),
      })),
      tasks: template.document.tasks.map((task, index) => {
        const key = `tasks.${index}`
        return {
          ...task,
          title: `${text(`${key}.title`)} — {{ item }}`,
          ...(task.description && { description: text(`${key}.description`) }),
          ...(task.subtasks && {
            subtasks: task.subtasks.map((_, step) =>
              text(`${key}.steps.${step}`),
            ),
          }),
        }
      }),
    },
  }
}

const buildIndex = templates =>
  new Map(
    templates.map(template => [
      template,
      {
        name: toWords(template.name),
        keywords: toWords(template.keywords.join(' ')),
        body: toWords(
          [
            template.description,
            ...templateCapabilities(template).map(group => group.label),
            ...template.document.tasks.flatMap(task => [
              templateTaskTitle(task),
              ...(task.subtasks ?? []),
            ]),
          ].join(' '),
        ),
      },
    ]),
  )

// Short prefixes match far too much prose ("cat" starts "catch"), so in task
// and description text they only count as whole words.
const MIN_BODY_PREFIX = 4

function scoreTerm({ body, keywords, name }, term) {
  // "dogs" should find "dog"; the stem is still matched as a prefix.
  const stem = term.length > 3 ? term.replace(/s$/, '') : term
  const startsWithStem = word => word.startsWith(stem)
  if (name.includes(term)) return 5
  if (name.some(startsWithStem)) return 4
  if (keywords.includes(term)) return 3
  if (keywords.some(startsWithStem)) return 2
  const inBody =
    stem.length >= MIN_BODY_PREFIX
      ? body.some(startsWithStem)
      : body.includes(term)
  return inBody ? 1 : 0
}

// Every term has to match the start of a word somewhere. Results are ranked by
// where: the name first, then keywords, then task and description text. Ties
// keep catalog order, as does an empty query.
export function createTemplateFilter(templates) {
  const searchIndex = buildIndex(templates)
  return (query, category = 'all') => {
    const terms = toWords(query)
    // Punctuation alone is a query that matches nothing, not an empty one.
    if (!terms.length && query.trim()) return []
    return templates
      .filter(template => category === 'all' || template.category === category)
      .map(template => {
        const scores = terms.map(term =>
          scoreTerm(searchIndex.get(template), term),
        )
        return {
          template,
          matches: scores.every(Boolean),
          score: scores.reduce((total, score) => total + score, 0),
        }
      })
      .filter(({ matches }) => matches)
      .sort((a, b) => b.score - a.score)
      .map(({ template }) => template)
  }
}
export const filterTaskTemplates = createTemplateFilter(taskTemplates)

// A capability is a named group of optional tasks ("this vacuum has a mop").
// The tag is authoring metadata only: it is stripped before the document
// reaches the importer, so what ships stays an ordinary version 2 document with
// no conditional grammar for other consumers to implement.
export function templateCapabilities(template) {
  return template.capabilities ?? []
}

// Indexes of the tasks a template offers once `enabled` capabilities are on.
// Opening and closing tasks are only meaningful when there is a season.
export function visibleTaskIndexes(template, enabled = [], season = null) {
  return template.document.tasks
    .map((task, index) =>
      (!task.seasonOnly || season) &&
      (!task.capability || enabled.includes(task.capability))
        ? index
        : -1,
    )
    .filter(index => index !== -1)
}

export function capabilityTaskIndexes(template, capability) {
  return template.document.tasks
    .map((task, index) => (task.capability === capability ? index : -1))
    .filter(index => index !== -1)
}

export function templateTaskTitle(task) {
  return task.title.replace(' — {{ item }}', '')
}
