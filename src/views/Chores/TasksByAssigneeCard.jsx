import { PersonOff } from '@mui/icons-material'
import { Avatar, Box } from '@mui/joy'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useCircleMembers } from '../../queries/UserQueries'
import { ChoreStatus } from '../../utils/Chores'
import { applyFilter } from '../../utils/FilterEngine'
import { resolvePhotoURL } from '../../utils/Helpers'
import { isOverdue } from '../../utils/TaskDates'
import Section from '../ChoreEdit/detail/Section'
import PanelRow, { PanelCount } from './components/PanelRow'
import { INSIGHT_FILTER_DEFS } from './SmartInsightsCard'

// Up to this many tasks each, the numbers already say it.
const FEW_TASKS = 2

const countTasks = (chores, filter) => {
  const tasks = applyFilter(chores, filter)
  return {
    late: tasks.filter(
      // Done and waiting for approval is no longer late on their side.
      task => task.status !== ChoreStatus.PENDING_APPROVAL && isOverdue(task),
    ).length,
    open: tasks.length,
  }
}

/** Open tasks as a length on the scale all people share, the late part red. */
const LoadBar = ({ late, max, open }) => (
  <Box
    aria-hidden
    sx={{
      bgcolor: 'neutral.400',
      borderRadius: 2,
      display: 'flex',
      height: 4,
      overflow: 'hidden',
      width: `${(open / max) * 100}%`,
    }}
  >
    <Box sx={{ bgcolor: 'danger.solidBg', width: `${(late / open) * 100}%` }} />
  </Box>
)

/**
 * Who is carrying what. Each row filters the list to that person, and tasks
 * nobody has yet get a row of their own. Sorted by name, not by count: this is
 * not a ranking.
 */
const TasksByAssigneeCard = ({
  chores,
  currentUserId,
  isFilterActive,
  onToggleFilter,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const { data: membersData } = useCircleMembers()

  const rows = useMemo(() => {
    const members = membersData?.res || []
    // On your own, everything is yours and the list already says so.
    if (members.length < 2) return []

    const people = members
      .map(member => {
        const name = member.displayName || member.name || ''
        return {
          filter: {
            conditions: [
              { type: 'assignee', operator: 'is', value: member.userId },
            ],
            operator: 'AND',
          },
          // Same id as the links from Home.
          id: `assignedTo:${member.userId}`,
          image: member.image,
          isMe: member.userId === currentUserId,
          name,
        }
      })
      .sort((a, b) => b.isMe - a.isMe || a.name.localeCompare(b.name))

    return [
      ...people,
      { filter: INSIGHT_FILTER_DEFS.unassigned.filter, id: 'unassigned' },
    ]
      .map(row => ({ ...row, ...countTasks(chores, row.filter) }))
      .filter(row => row.open > 0)
  }, [chores, currentUserId, membersData?.res])

  // With one row there is nothing to compare, as when viewing as one person.
  if (rows.length < 2) return null

  // Tasks nobody has are not part of how the load is shared.
  const people = rows.filter(row => row.name !== undefined)
  const max = Math.max(0, ...people.map(row => row.open))
  const showBars = people.length > 1 && max > FEW_TASKS

  return (
    <Section title={t('assigneeCard.title')}>
      <Box component='ul' sx={{ m: 0, p: 0 }}>
        {rows.map(({ filter, id, image, isMe, late, name, open }) => {
          const label = name ?? t('taskEditor.assignMode.unassigned')
          return (
            <PanelRow
              key={id}
              footer={
                showBars &&
                name !== undefined && (
                  <LoadBar late={late} max={max} open={open} />
                )
              }
              leading={
                name === undefined ? (
                  <PersonOff />
                ) : (
                  <Avatar
                    alt=''
                    src={resolvePhotoURL(image) || undefined}
                    sx={{ fontSize: 13, height: 28, width: 28 }}
                  >
                    {name[0]?.toUpperCase()}
                  </Avatar>
                )
              }
              primary={isMe ? t('choreView.you', { name }) : label}
              selected={isFilterActive(filter)}
              trailing={
                <>
                  {late > 0 && (
                    <PanelCount color='danger'>
                      {t('common:home.circle.late', { count: late })}
                    </PanelCount>
                  )}
                  <PanelCount>
                    {t('common:home.circle.open', { count: open })}
                  </PanelCount>
                </>
              }
              onClick={() => onToggleFilter(filter, { id, name: label })}
            />
          )
        })}
      </Box>
    </Section>
  )
}

export default TasksByAssigneeCard
