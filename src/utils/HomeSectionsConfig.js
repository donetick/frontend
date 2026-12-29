export const DEFAULT_HOME_SECTIONS_CONFIG = [
  {
    id: 'greeting',
    name: 'Daily progress',
    description: 'Completed and remaining tasks for today',
    iconName: 'WavingHand',
    enabled: true,
    order: 0,
  },
  {
    id: 'glance',
    name: 'At a Glance',
    description: 'Overdue / due today / needs review / unplanned counts',
    iconName: 'Checklist',
    enabled: true,
    order: 1,
  },
  {
    id: 'review',
    name: 'Needs Review',
    description: 'Finished tasks waiting to be signed off',
    iconName: 'FactCheck',
    enabled: true,
    order: 2,
  },
  {
    id: 'overdue',
    name: 'Overdue',
    description: 'Tasks that have slipped past their due date',
    iconName: 'ErrorOutline',
    enabled: true,
    order: 3,
  },
  {
    id: 'nextUp',
    name: 'Today and tomorrow',
    description: "What's due today and tomorrow",
    iconName: 'Upcoming',
    enabled: true,
    order: 4,
  },
  {
    id: 'circle',
    name: 'Your Circle',
    description: 'Daily progress and overdue tasks for each person',
    iconName: 'Groups',
    enabled: true,
    order: 5,
  },
  {
    id: 'filters',
    name: 'Filters',
    description: 'Quick access to your pinned and most useful filters',
    iconName: 'FilterAlt',
    enabled: true,
    order: 6,
  },
  {
    id: 'projects',
    name: 'Projects',
    description: 'Where the work is piling up, by project',
    iconName: 'FolderOpen',
    enabled: true,
    order: 7,
  },
]

const STORAGE_KEY = 'homeSectionsConfig'
const TASK_SCOPE_KEY = 'homeTaskScope'

export const getHomeTaskScope = () =>
  localStorage.getItem(TASK_SCOPE_KEY) === 'mine' ? 'mine' : 'everyone'

export const saveHomeTaskScope = scope => {
  localStorage.setItem(TASK_SCOPE_KEY, scope === 'mine' ? 'mine' : 'everyone')
  window.dispatchEvent(new Event('homeSectionsConfigChanged'))
}

export const getHomeSectionsConfig = () => {
  const saved = localStorage.getItem(STORAGE_KEY)
  let savedConfig = []

  if (saved) {
    try {
      savedConfig = JSON.parse(saved)
    } catch (error) {
      console.error('Error parsing home sections config:', error)
      return DEFAULT_HOME_SECTIONS_CONFIG
    }
  }

  savedConfig = savedConfig.filter(
    item => !['suggestion', 'today'].includes(item.id),
  )

  // Merge saved config with default config
  // This ensures new sections added to DEFAULT_HOME_SECTIONS_CONFIG show up for
  // existing users instead of silently disappearing.
  const mergedConfig = DEFAULT_HOME_SECTIONS_CONFIG.map(defaultItem => {
    const savedItem = savedConfig.find(item => item.id === defaultItem.id)
    return savedItem || defaultItem
  })

  // Keep any saved sections that are no longer in default, for backwards compat.
  const newSavedItems = savedConfig.filter(
    savedItem =>
      !DEFAULT_HOME_SECTIONS_CONFIG.find(item => item.id === savedItem.id),
  )

  return [...mergedConfig, ...newSavedItems]
}

export const saveHomeSectionsConfig = config => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  window.dispatchEvent(new Event('homeSectionsConfigChanged'))
}

export const resetHomeSectionsConfig = () => {
  saveHomeSectionsConfig(DEFAULT_HOME_SECTIONS_CONFIG)
  return DEFAULT_HOME_SECTIONS_CONFIG
}
