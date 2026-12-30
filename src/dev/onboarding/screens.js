/**
 * Every screen of the onboarding flow, in the order people meet them.
 *
 * `path` and `state` are what the router is given. `server` pins the kind of
 * server a screen only exists on, `starter` opens the starter tasks part-way
 * through, and `account` is what the fake server already knows (see
 * fakeServer.js).
 */
export const ONBOARDING_SCREENS = [
  {
    id: 'slides',
    group: 'Before signup',
    label: 'Slides',
    path: '/onboarding',
  },
  {
    id: 'join-signed-out',
    group: 'Before signup',
    label: 'Join with a code',
    path: '/circle/join',
    state: { fromOnboarding: true },
  },
  {
    id: 'get-started',
    group: 'Before signup',
    label: 'Get started',
    path: '/get-started',
  },
  { id: 'signup', group: 'Before signup', label: 'Sign up', path: '/signup' },

  {
    id: 'heard-about',
    group: 'After signup',
    label: 'Heard about us',
    path: '/heard-about',
    server: 'official',
    account: {},
  },
  {
    id: 'privacy',
    group: 'After signup',
    label: 'Privacy choices',
    path: '/heard-about',
    server: 'selfhosted',
    account: {},
  },
  {
    id: 'circle-setup',
    group: 'After signup',
    label: 'Your circle',
    path: '/circle-setup',
    account: {},
  },

  {
    id: 'circle-join',
    group: 'Joining a circle',
    label: 'Enter the code',
    path: '/circle-setup',
    state: { mode: 'join' },
    account: {},
  },
  {
    id: 'circle-waiting',
    group: 'Joining a circle',
    label: 'Waiting for the admin',
    path: '/circle-waiting',
    state: { code: 'PREVIEW' },
    account: { joinRequest: 'pending' },
  },
  {
    id: 'circle-declined',
    group: 'Joining a circle',
    label: 'Turned down',
    path: '/circle-waiting',
    state: { code: 'PREVIEW' },
    account: { joinRequest: 'declined' },
  },
  {
    id: 'ready-joined',
    group: 'Joining a circle',
    label: 'Let in',
    path: '/ready',
    state: { joinedCircle: true, circleName: 'Maple Street' },
    account: {},
  },

  {
    id: 'starter',
    group: 'Starting your own',
    label: 'What to remember',
    path: '/starter',
    account: {},
  },
  {
    id: 'starter-review',
    group: 'Starting your own',
    label: 'Suggested tasks',
    path: '/starter',
    starter: {
      stage: 'review',
      household: 'family',
      interests: ['cleaning', 'kitchen', 'pets'],
    },
    account: {},
  },
  {
    id: 'starter-typed',
    group: 'Starting your own',
    label: 'Type your own',
    path: '/starter',
    starter: { stage: 'typed', household: 'solo', interests: ['todos'] },
    account: {},
  },
  {
    id: 'starter-reminders',
    group: 'Starting your own',
    label: 'Reminder time',
    path: '/starter',
    starter: {
      stage: 'reminders',
      household: 'family',
      interests: ['cleaning', 'kitchen', 'pets'],
    },
    account: {},
  },
  {
    id: 'circle-invite',
    group: 'Starting your own',
    label: 'Invite people',
    path: '/circle-invite',
    account: {},
  },
  {
    id: 'bridge',
    group: 'Starting your own',
    label: 'Donetick Bridge',
    path: '/bridge-intro',
    server: 'selfhosted',
    account: {},
  },
  {
    id: 'ready',
    group: 'Starting your own',
    label: 'Your week',
    path: '/ready',
    account: { hasTasks: true },
  },
  {
    id: 'ready-empty',
    group: 'Starting your own',
    label: 'Ready, no tasks',
    path: '/ready',
    account: {},
  },
]

export const DEFAULT_OPTIONS = {
  server: 'official',
  device: 'phone',
  theme: 'light',
  size: 'regular',
}

export const findScreen = id =>
  ONBOARDING_SCREENS.find(screen => screen.id === id) ?? ONBOARDING_SCREENS[0]
