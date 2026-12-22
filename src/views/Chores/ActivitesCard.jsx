import { Avatar, Box, Button, Typography } from '@mui/joy'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useChores, useChoresHistory } from '../../queries/ChoreQueries'
import { useCircleMembers } from '../../queries/UserQueries'
import { ChoreHistoryStatus } from '../../utils/Chores'
import { stripHtml } from '../../utils/Helpers'
import Section from '../ChoreEdit/detail/Section'
import { HISTORY_STATUS } from '../History/historyStatus'
import PanelRow from './components/PanelRow'

const LIMIT = 6
// Same window as Home, so the two share one request.
const HISTORY_DAYS = 7

const happenedAt = entry =>
  entry.performedAt || entry.updatedAt || entry.createdAt

/** The last few things anyone did. The full log is one tap away. */
const ActivitiesCard = () => {
  const { t } = useTranslation(['chores', 'history'])
  const { fmt } = useLocalization()
  const navigate = useNavigate()
  // Archived too: a one-time task is archived the moment it is done.
  const { data: choresData } = useChores(true)
  const { data: history } = useChoresHistory(HISTORY_DAYS, true)
  const { data: membersData } = useCircleMembers()

  const entries = useMemo(
    () =>
      [...(history || [])]
        .sort((a, b) => new Date(happenedAt(b)) - new Date(happenedAt(a)))
        .slice(0, LIMIT)
        .map(entry => ({
          ...entry,
          chore: choresData?.res?.find(chore => chore.id === entry.choreId),
          note: stripHtml(entry.notes).trim(),
          person: membersData?.res?.find(
            member => member.userId === entry.completedBy,
          ),
        })),
    [choresData?.res, history, membersData?.res],
  )

  // Names come from the task list; without it every row would be "Unknown".
  if (entries.length === 0 || !choresData) return null

  return (
    <Section
      title={t('activity.title')}
      aside={
        <Button
          size='sm'
          variant='plain'
          onClick={() => navigate('/activities')}
          sx={{ mx: -1, px: 1 }}
        >
          {t('choreView.seeAll')}
        </Button>
      }
    >
      <Box component='ol' sx={{ m: 0, p: 0 }}>
        {entries.map(entry => {
          const {
            color,
            icon: Icon,
            label,
          } = HISTORY_STATUS[entry.status] ||
          HISTORY_STATUS[ChoreHistoryStatus.COMPLETED]

          return (
            <PanelRow
              key={entry.id}
              leading={
                <Avatar
                  color={color}
                  variant='soft'
                  sx={{ height: 24, width: 24 }}
                >
                  <Icon sx={{ fontSize: 14 }} />
                </Avatar>
              }
              primary={entry.chore?.name || t('activitiesCard.unknownChore')}
              secondary={[
                t(`history:status.${label}`),
                entry.person?.displayName || entry.person?.name,
                fmt.relative(happenedAt(entry)),
              ]
                .filter(Boolean)
                .join(' · ')}
              onClick={
                entry.chore
                  ? () => navigate(`/chores/${entry.choreId}`)
                  : undefined
              }
            >
              {entry.note && (
                <Typography
                  level='body-xs'
                  sx={{
                    color: 'text.secondary',
                    display: '-webkit-box',
                    mt: 0.25,
                    overflow: 'hidden',
                    overflowWrap: 'anywhere',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: 2,
                  }}
                >
                  “{entry.note}”
                </Typography>
              )}
            </PanelRow>
          )
        })}
      </Box>
    </Section>
  )
}

export default ActivitiesCard
