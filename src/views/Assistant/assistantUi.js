import {
  BalanceOutlined,
  ContentPasteGoOutlined,
  EventNoteOutlined,
  FlightTakeoffOutlined,
  HistoryOutlined,
  InsightsOutlined,
  LabelOutlined,
} from '@mui/icons-material'

// Starting points. `send` ones run straight away; the others set the mode and
// wait for the user to type.
export const CHIPS = [
  { key: 'capture', mode: 'capture', icon: ContentPasteGoOutlined },
  { key: 'plan', mode: 'plan', send: true, icon: EventNoteOutlined },
  { key: 'catchup', mode: 'catchup', send: true, icon: HistoryOutlined },
  { key: 'balance', mode: 'balance', send: true, icon: BalanceOutlined },
  { key: 'organize', mode: 'organize', send: true, icon: LabelOutlined },
  { key: 'review', mode: 'review', send: true, icon: InsightsOutlined },
  { key: 'away', mode: 'away', icon: FlightTakeoffOutlined },
]

// Above the drawer (popup + 5), for its menus and tooltips.
export const OVERLAY_Z = 'calc(var(--joy-zIndex-popup) + 6)'

// New messages rise into place; reduced motion just shows them.
export const enterSx = {
  animation: 'assistantEnter 220ms cubic-bezier(.2,.8,.2,1) both',
  '@keyframes assistantEnter': {
    from: { opacity: 0, transform: 'translateY(6px)' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
