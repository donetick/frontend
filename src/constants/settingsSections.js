import {
  AccountCircle,
  Api,
  CalendarMonth,
  Circle,
  CloudQueue,
  CloudSync,
  Code,
  FamilyRestroom,
  Hub,
  Language,
  Link,
  Luggage,
  Notifications,
  Palette,
  Person,
  PrivacyTip,
  Security,
  Settings,
  SmartToy,
  SpaceDashboard,
  Storage,
  Tune,
  ViewSidebar,
  Webhook,
  Widgets,
} from '@mui/icons-material'

// Routes stay stable; parent identifies the destination's home in settings.
// `contents` lists the labels of the controls on a page, so searching settings
// for "date format" finds it without knowing which page it lives on.
// Shared by the settings navigation, contextual links, and global search.
export const SETTINGS_GROUPS = ['account', 'preferences', 'connections', 'data']

export const SETTINGS_SECTIONS = [
  {
    id: 'profile',
    icon: Person,
    group: 'account',
    contents: [
      'profile.displayName',
      'profile.timezone',
      'profile.changePhoto',
    ],
  },
  // Other words people search for are in its translated `keywords`.
  { id: 'away', icon: Luggage, group: 'account', awayOnly: true },
  {
    id: 'account',
    icon: AccountCircle,
    group: 'account',
    parentOnly: true,
    contents: [
      'accountSettings.changePassword',
      'accountSettings.deleteAccount',
    ],
  },
  {
    id: 'mfa',
    icon: Security,
    group: 'account',
    parentOnly: true,
    contents: ['mfa.twoFactor'],
  },
  {
    id: 'circle',
    icon: Circle,
    group: 'account',
    parentOnly: true,
    contents: [
      'circleSettings.circleMembers',
      'circleSettings.shareInvite',
      'circleSettings.joinCircle',
    ],
  },
  {
    id: 'subaccounts',
    icon: FamilyRestroom,
    parent: 'circle',
    parentOnly: true,
  },
  {
    id: 'notifications',
    icon: Notifications,
    group: 'preferences',
    contents: [
      'notifications.preset',
      'notifications.profileLabel',
      'notifications.taskReminders',
      'notifications.approvals',
      'notifications.eventDailyDigestTitle',
      'notifications.eventWeeklyDigestTitle',
      'notifications.digestHourLabel',
    ],
  },
  {
    id: 'theme',
    icon: Palette,
    group: 'preferences',
    contents: ['theme.themeMode', 'theme.skin'],
  },
  {
    id: 'layout',
    icon: ViewSidebar,
    group: 'preferences',
    contents: [
      'layout.defaultView.title',
      'layout.bottomNav.title',
      'layout.sidepanel.title',
    ],
  },
  {
    id: 'home-sections',
    icon: SpaceDashboard,
    parent: 'layout',
    contents: ['homeSections.taskScope.label', 'homeSections.sectionsTitle'],
  },
  {
    id: 'quick-add',
    icon: Tune,
    parent: 'layout',
    contents: ['layout.quickAddSettings.fieldsTitle'],
  },
  {
    id: 'widgets',
    icon: Widgets,
    parent: 'layout',
    nativeOnly: true,
    contents: ['widgets.opacity.title', 'widgets.theme.title'],
  },
  {
    id: 'localization',
    icon: Language,
    group: 'preferences',
    isBeta: true,
    contents: [
      'localization.language',
      'localization.dateFormat',
      'localization.timeFormat',
      'localization.firstDayOfWeek',
    ],
  },
  { id: 'integrations', icon: Hub, group: 'connections' },
  { id: 'calendar', icon: CalendarMonth, parent: 'integrations' },
  {
    id: 'notification-integrations',
    icon: Link,
    parent: 'integrations',
    contents: ['notifications.targetTelegram', 'notifications.targetPushover'],
  },
  // Not a settings page: `to` sends this row to the feature's own route.
  { id: 'things', icon: Widgets, parent: 'integrations', to: '/things' },
  { id: 'apitokens', icon: Api, parent: 'integrations', parentOnly: true },
  { id: 'mcp', icon: SmartToy, parent: 'integrations', parentOnly: true },
  { id: 'webhooks', icon: Webhook, parent: 'integrations', parentOnly: true },
  {
    id: 'bridge',
    icon: CloudQueue,
    group: 'connections',
    parentOnly: true,
    selfHostedOnly: true,
    isBeta: true,
  },
  {
    id: 'storage',
    icon: Storage,
    group: 'data',
    contents: ['storage.clearLocal'],
  },
  {
    id: 'privacy',
    icon: PrivacyTip,
    group: 'data',
    contents: [
      'privacyAnalytics.analyticsToggle',
      'privacyAnalytics.crashToggle',
    ],
  },
  {
    id: 'advanced',
    icon: Settings,
    group: 'data',
    contents: ['advanced.offlineTitle', 'advanced.realtime.toggleLabel'],
  },
  // Reached from the sync indicator when something is wrong, and from Advanced
  // when someone goes looking for "which server am I on?".
  { id: 'connection', icon: CloudSync, parent: 'advanced' },
  { id: 'developer', icon: Code, parent: 'advanced' },
]

export const getVisibleSettings = ({ hasAway, isCloud, isNative, isParent }) =>
  SETTINGS_SECTIONS.filter(
    section =>
      (!section.parentOnly || isParent) &&
      (!section.nativeOnly || isNative) &&
      // Older servers don't have it.
      (!section.awayOnly || hasAway) &&
      (!section.selfHostedOnly || isCloud === false),
  )
