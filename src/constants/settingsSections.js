import {
  AccountCircle,
  Api,
  AutoAwesomeMotion,
  CalendarMonth,
  Circle,
  CloudQueue,
  CloudSync,
  Code,
  FamilyRestroom,
  Hub,
  Language,
  Link,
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

import { TEMPLATE_ENTRY_POINT } from '../data/taskTemplates'

// Routes stay stable; parent identifies the destination's home in settings.
// `contents` lists the labels of the controls on a page, so searching settings
// for "date format" finds it without knowing which page it lives on.
// Shared by the settings navigation, contextual links, and global search.
export const SETTINGS_GROUPS = ['account', 'preferences', 'apps']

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
      'notifications.profileLabel',
      'notifications.eventDailyDigestTitle',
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
      'layout.taskEditor.title',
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
  { id: 'integrations', icon: Hub, group: 'apps' },
  { id: 'calendar', icon: CalendarMonth, parent: 'integrations' },
  {
    id: 'notification-integrations',
    icon: Link,
    parent: 'integrations',
    contents: ['notifications.targetTelegram', 'notifications.targetPushover'],
  },
  { id: 'apitokens', icon: Api, parent: 'integrations', parentOnly: true },
  { id: 'mcp', icon: SmartToy, parent: 'integrations', parentOnly: true },
  { id: 'webhooks', icon: Webhook, parent: 'integrations', parentOnly: true },
  {
    id: 'bridge',
    icon: CloudQueue,
    group: 'apps',
    parentOnly: true,
    selfHostedOnly: true,
    isBeta: true,
  },
  {
    id: 'storage',
    icon: Storage,
    group: 'apps',
    contents: ['storage.clearLocal'],
  },
  {
    id: 'privacy',
    icon: PrivacyTip,
    group: 'apps',
    contents: [
      'privacyAnalytics.analyticsToggle',
      'privacyAnalytics.crashToggle',
    ],
  },
  {
    id: 'advanced',
    icon: Settings,
    group: 'apps',
    contents: ['advanced.offlineTitle', 'advanced.realtime.toggleLabel'],
  },
  // Reached from the sync indicator when something is wrong, and from Advanced
  // when someone goes looking for "which server am I on?".
  { id: 'connection', icon: CloudSync, parent: 'advanced' },
  // Not a settings page: `to` sends this row to the library's own route.
  // It lives here because Settings is where people look for a feature they
  // remember existing, and it sits with storage because both are about
  // getting tasks into and out of the app.
  {
    id: 'templates',
    icon: AutoAwesomeMotion,
    group: 'apps',
    isBeta: true,
    to: `/templates?from=${TEMPLATE_ENTRY_POINT.SETTINGS}`,
  },
  { id: 'developer', icon: Code, parent: 'advanced' },
]

export const getVisibleSettings = ({ isCloud, isNative, isParent }) =>
  SETTINGS_SECTIONS.filter(
    section =>
      (!section.parentOnly || isParent) &&
      (!section.nativeOnly || isNative) &&
      (!section.selfHostedOnly || isCloud === false),
  )
