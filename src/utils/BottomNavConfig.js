import { TEMPLATE_ENTRY_POINT } from '../data/taskTemplates'

const MARKETING_HOSTNAMES = ['www.donetick.com', 'donetick.com']

// Eligibility is shared by navigation and settings; visibility also depends
// on the current route and is published by useMobileBottomNavVisible.
export const isMobileBottomNavEligible = (
  isMobile,
  hostname = typeof window === 'undefined' ? '' : window.location.hostname,
) => isMobile && !MARKETING_HOSTNAMES.includes(hostname)

// Every navigation destination. The sidebar, the mobile More page and the
// bottom bar all read from here. `action` marks entries with special behavior
// instead of a route.
export const BOTTOM_NAV_ITEM_POOL = [
  {
    id: 'home',
    to: '/home',
    iconName: 'SpaceDashboard',
    translationKey: 'navigation.home',
    translationDefault: 'Home',
  },
  {
    id: 'today',
    to: '/today',
    iconName: 'Today',
    translationKey: 'navigation.today',
    translationDefault: 'Today',
  },
  {
    id: 'tasks',
    to: '/chores',
    iconName: 'Checklist',
    translationKey: 'navigation.tasks',
    translationDefault: 'Tasks',
  },
  {
    id: 'search',
    action: 'search',
    iconName: 'SearchRounded',
    translationKey: 'navigation.search',
    translationDefault: 'Search',
  },
  {
    id: 'upcoming',
    to: '/upcoming',
    iconName: 'DateRange',
    translationKey: 'navigation.upcoming',
    translationDefault: 'Next 7 days',
  },
  {
    id: 'archived',
    to: '/archived',
    iconName: 'Archive',
    translationKey: 'navigation.archived',
    translationDefault: 'Archived',
  },
  {
    id: 'things',
    to: '/things',
    iconName: 'Widgets',
    translationKey: 'navigation.things',
    translationDefault: 'Things',
  },
  {
    id: 'labels',
    to: '/labels',
    iconName: 'ListAlt',
    translationKey: 'navigation.labels',
    translationDefault: 'Labels',
  },
  {
    id: 'projects',
    to: '/projects',
    iconName: 'FolderOpen',
    translationKey: 'navigation.projects',
    translationDefault: 'Projects',
  },
  {
    id: 'filters',
    to: '/filters',
    iconName: 'FilterAlt',
    translationKey: 'navigation.filters',
    translationDefault: 'Filters',
  },
  {
    id: 'templates',
    to: `/templates?from=${TEMPLATE_ENTRY_POINT.NAVIGATION}`,
    iconName: 'AutoAwesomeMotion',
    translationKey: 'navigation.templates',
    translationDefault: 'Routines',
  },
  {
    id: 'activities',
    to: '/activities',
    iconName: 'History',
    translationKey: 'navigation.activities',
    translationDefault: 'Activities',
  },
  {
    id: 'points',
    to: '/points',
    iconName: 'Toll',
    translationKey: 'navigation.points',
    translationDefault: 'Points',
  },
  {
    id: 'settings',
    to: '/settings',
    iconName: 'SettingsOutlined',
    translationKey: 'navigation.settings',
    translationDefault: 'Settings',
  },
]

// What the sidebar and the More page list, in order; read it through
// useNavGroups, which hides Things until the circle has one. Destinations
// missing here (upcoming, archived) are still available as bottom bar
// shortcuts; Archived is also linked at the end of the task list.
export const NAV_GROUPS = [
  ['search', 'home', 'today', 'tasks'],
  ['projects', 'filters', 'labels', 'templates', 'things'],
  ['activities', 'points'],
  ['settings'],
].map(ids => ids.map(id => BOTTOM_NAV_ITEM_POOL.find(item => item.id === id)))

export const isNavItemActive = (item, pathname) => {
  if (!item.to) return false
  // A single task can be opened from any list, so it belongs to none of them.
  if (item.id === 'tasks') return /^\/(my\/)?chores\/?$/.test(pathname)
  const path = item.to.split('?')[0]
  return pathname === path || pathname.startsWith(`${path}/`)
}

// The nav has a fixed last slot for "More", so only this many slots are
// user-configurable.
export const MAX_BOTTOM_NAV_ITEMS = 4

const DEFAULT_ENABLED_IDS = ['home', 'today', 'tasks', 'search']

export const DEFAULT_BOTTOM_NAV_CONFIG = BOTTOM_NAV_ITEM_POOL.map(
  (item, index) => ({
    id: item.id,
    enabled: DEFAULT_ENABLED_IDS.includes(item.id),
    order: DEFAULT_ENABLED_IDS.includes(item.id)
      ? DEFAULT_ENABLED_IDS.indexOf(item.id)
      : index,
  }),
)

const STORAGE_KEY = 'bottomNavConfig'
const HIDE_LABELS_KEY = 'bottomNavHideLabels'

export const getBottomNavConfig = () => {
  const saved = localStorage.getItem(STORAGE_KEY)
  let savedConfig = []

  if (saved) {
    try {
      savedConfig = JSON.parse(saved)
    } catch (error) {
      console.error('Error parsing bottom nav config:', error)
      return DEFAULT_BOTTOM_NAV_CONFIG
    }
  }

  if (!savedConfig.length) return DEFAULT_BOTTOM_NAV_CONFIG

  // New pool items added later show up last and disabled for people who have
  // already arranged their bar, so it neither changes nor overflows.
  return DEFAULT_BOTTOM_NAV_CONFIG.map(
    (defaultItem, index) =>
      savedConfig.find(item => item.id === defaultItem.id) || {
        ...defaultItem,
        enabled: false,
        order: savedConfig.length + index,
      },
  )
}

export const saveBottomNavConfig = config => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  window.dispatchEvent(new Event('bottomNavConfigChanged'))
}

export const resetBottomNavConfig = () => {
  saveBottomNavConfig(DEFAULT_BOTTOM_NAV_CONFIG)
  return DEFAULT_BOTTOM_NAV_CONFIG
}

export const getEnabledBottomNavItems = () =>
  getBottomNavConfig()
    .filter(item => item.enabled)
    .sort((a, b) => a.order - b.order)
    .map(configItem =>
      BOTTOM_NAV_ITEM_POOL.find(poolItem => poolItem.id === configItem.id),
    )
    .filter(Boolean)

export const getBottomNavHideLabels = () =>
  localStorage.getItem(HIDE_LABELS_KEY) === 'true'

export const saveBottomNavHideLabels = hideLabels => {
  localStorage.setItem(HIDE_LABELS_KEY, String(hideLabels))
  window.dispatchEvent(new Event('bottomNavConfigChanged'))
}
