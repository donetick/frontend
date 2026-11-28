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
  NewReleases,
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
// Shared by the overview, contextual navigation, and global search.
export const SETTINGS_GROUPS = [
  'account',
  'circle',
  'preferences',
  'connections',
  'data',
  'advanced',
]

export const SETTINGS_SECTIONS = [
  { id: 'profile', icon: Person, group: 'account' },
  { id: 'account', icon: AccountCircle, group: 'account', parentOnly: true },
  { id: 'mfa', icon: Security, group: 'account', parentOnly: true },
  { id: 'circle', icon: Circle, group: 'circle', parentOnly: true },
  {
    id: 'subaccounts',
    icon: FamilyRestroom,
    parent: 'circle',
    parentOnly: true,
  },
  { id: 'notifications', icon: Notifications, group: 'preferences' },
  { id: 'theme', icon: Palette, group: 'preferences' },
  { id: 'layout', icon: ViewSidebar, group: 'preferences' },
  { id: 'home-sections', icon: SpaceDashboard, parent: 'layout' },
  { id: 'quick-add', icon: Tune, parent: 'layout' },
  { id: 'widgets', icon: Widgets, parent: 'layout', nativeOnly: true },
  { id: 'localization', icon: Language, group: 'preferences', isBeta: true },
  { id: 'integrations', icon: Hub, group: 'connections' },
  { id: 'calendar', icon: CalendarMonth, parent: 'integrations' },
  { id: 'notification-integrations', icon: Link, parent: 'integrations' },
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
  { id: 'storage', icon: Storage, group: 'data' },
  { id: 'privacy', icon: PrivacyTip, group: 'data' },
  { id: 'advanced', icon: Settings, group: 'advanced' },
  { id: 'whats-new', icon: NewReleases, group: 'advanced' },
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
    group: 'advanced',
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
