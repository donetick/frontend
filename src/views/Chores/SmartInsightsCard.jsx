import {
  EventBusy,
  EventNote,
  HourglassEmpty,
  PriorityHigh,
  TrendingUp,
  WatchLater,
} from '@mui/icons-material'
import { Box } from '@mui/joy'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { applyFilter } from '../../utils/FilterEngine'
import { homeOverdueFilter } from '../../utils/TaskScope'
import Section from '../ChoreEdit/detail/Section'
import PanelRow, { PanelCount } from './components/PanelRow'

// Legacy insights use available-to-me scope. Home overdue links below carry
// Home's explicit mine/everyone scope instead.
const MINE_NOT_PENDING_APPROVAL = [
  { type: 'assignee', operator: 'is', value: 'available_for_me' },
  { type: 'status', operator: 'isNot', value: 3 },
]

// Static insight filter definitions – used for URL restoration
export const INSIGHT_FILTER_DEFS = {
  overdue: {
    name: 'Overdue',
    filter: {
      conditions: [
        { type: 'dueDate', operator: 'isOverdue', value: null },
        ...MINE_NOT_PENDING_APPROVAL,
      ],
      operator: 'AND',
    },
  },
  'due-today': {
    name: 'Due Today',
    filter: {
      conditions: [
        { type: 'dueDate', operator: 'isDueToday', value: null },
        ...MINE_NOT_PENDING_APPROVAL,
      ],
      operator: 'AND',
    },
  },
  // The task page's own shortcuts. Its list shows everyone's tasks, so unlike
  // the two above these are not narrowed to one person.
  'overdue-everyone': {
    name: 'Overdue',
    filter: homeOverdueFilter('everyone'),
  },
  'due-today-everyone': {
    name: 'Due Today',
    filter: {
      conditions: [
        { type: 'dueDate', operator: 'isDueToday', value: null },
        { type: 'status', operator: 'isNot', value: 3 },
      ],
      operator: 'AND',
    },
  },
  'due-next-two-days': {
    name: 'Due Today & Tomorrow',
    filter: {
      conditions: [
        {
          type: 'dueDate',
          operator: 'anyOf',
          value: ['isDueToday', 'isDueTomorrow'],
        },
      ],
      operator: 'AND',
    },
  },
  'pending-approval': {
    name: 'Pending Approval',
    filter: {
      conditions: [{ type: 'status', operator: 'is', value: 3 }],
      operator: 'AND',
    },
  },
  unplanned: {
    name: 'Unplanned',
    filter: {
      conditions: [{ type: 'dueDate', operator: 'hasNoDueDate', value: null }],
      operator: 'AND',
    },
  },
  'due-this-week': {
    name: 'Due This Week',
    filter: {
      conditions: [{ type: 'dueDate', operator: 'isDueThisWeek', value: null }],
      operator: 'AND',
    },
  },
  // What Home's "Coming up" triage tile links back into: due tomorrow.
  'coming-up': {
    name: 'Coming Up',
    filter: {
      conditions: [
        { type: 'dueDate', operator: 'isDueTomorrow', value: null },
        ...MINE_NOT_PENDING_APPROVAL,
      ],
      operator: 'AND',
    },
  },
  // What Home's "Next up" link opens: the week ahead plus everything already
  // late, which is the set that section is actually a preview of.
  'due-this-week-overdue': {
    name: 'Due This Week & Overdue',
    filter: {
      conditions: [
        {
          type: 'dueDate',
          operator: 'anyOf',
          value: ['isOverdue', 'isDueThisWeek'],
        },
      ],
      operator: 'AND',
    },
  },
  // "Who has what" links its last row here: tasks nobody has taken yet.
  unassigned: {
    name: 'Unassigned',
    filter: {
      conditions: [{ type: 'assignee', operator: 'is', value: 'unassigned' }],
      operator: 'AND',
    },
  },
  'high-priority': {
    name: 'High Priority',
    filter: {
      conditions: [{ type: 'priority', operator: 'is', value: [1, 2] }],
      operator: 'AND',
    },
  },
  'no-due-date': {
    name: 'No Due Date',
    filter: {
      conditions: [{ type: 'dueDate', operator: 'hasNoDueDate', value: null }],
      operator: 'AND',
    },
  },
}

// Home links carry their own scope instead of inheriting the list's last filters.
for (const scope of ['mine', 'everyone']) {
  INSIGHT_FILTER_DEFS[`home-overdue-${scope}`] = {
    name: 'Overdue',
    filter: homeOverdueFilter(scope),
  }
}

// Most urgent first. `label` is a translation key.
const SHORTCUTS = [
  {
    color: 'danger',
    icon: WatchLater,
    id: 'overdue-everyone',
    label: 'common:home.triage.overdue',
  },
  {
    icon: EventNote,
    id: 'due-today-everyone',
    label: 'common:home.triage.dueToday',
  },
  {
    icon: HourglassEmpty,
    id: 'pending-approval',
    label: 'common:home.triage.needsReview',
  },
  { icon: TrendingUp, id: 'due-this-week', label: 'insights.dueThisWeek' },
  { icon: PriorityHigh, id: 'high-priority', label: 'insights.highPriority' },
  { icon: EventBusy, id: 'no-due-date', label: 'common:home.triage.unplanned' },
]

/**
 * One-tap filters for the list. Each count comes from the very filter the row
 * applies, so it always matches what opens. Empty ones are left out.
 */
const SmartInsightsCard = ({
  chores,
  currentUserId,
  isFilterActive,
  onToggleFilter,
}) => {
  const { t } = useTranslation(['chores', 'common'])

  const shortcuts = useMemo(
    () =>
      SHORTCUTS.map(shortcut => {
        const { filter } = INSIGHT_FILTER_DEFS[shortcut.id]
        return {
          ...shortcut,
          count: applyFilter(chores, filter, { userId: currentUserId }).length,
          filter,
        }
      }).filter(({ count }) => count > 0),
    [chores, currentUserId],
  )

  if (shortcuts.length === 0) return null

  return (
    <Section title={t('insights.title')}>
      <Box component='ul' sx={{ m: 0, p: 0 }}>
        {shortcuts.map(({ color, count, filter, icon: Icon, id, label }) => (
          <PanelRow
            key={id}
            leading={<Icon />}
            primary={t(label)}
            selected={isFilterActive(filter)}
            trailing={<PanelCount color={color}>{count}</PanelCount>}
            onClick={() => onToggleFilter(filter, { id, name: t(label) })}
          />
        ))}
      </Box>
    </Section>
  )
}

export default SmartInsightsCard
