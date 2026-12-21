import { History, Repeat } from '@mui/icons-material'
import { Avatar, Box, Typography } from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { ChoreHistoryStatus } from '../../utils/Chores'
import { FREE_HISTORY_DAYS } from '../../utils/entitlements'
import { resolvePhotoURL } from '../../utils/Helpers'
import {
  getLastCompletion,
  getRecentActivity,
  getUsualDelayDays,
  getUsualPaceDays,
} from '../../utils/TaskDetail'
import DetailRow from '../ChoreEdit/detail/DetailRow'
import { HISTORY_STATUS } from './historyStatus'

const STRIP_LENGTH = 10

/**
 * The top of a task's history: when it was last done and by whom, then how it
 * usually goes. `isPartial` means older entries exist but are not in `history`.
 */
const HistorySummary = ({ history, isPartial = false, name, performers }) => {
  const { t } = useTranslation(['history', 'chores'])
  const { fmt } = useLocalization()
  const findPerson = id => performers.find(p => p.userId === id)

  const last = getLastCompletion(history)
  const lastPerson = last && findPerson(last.completedBy)
  const doneCount = history.filter(
    entry => Number(entry.status) === ChoreHistoryStatus.COMPLETED,
  ).length
  const pace = getUsualPaceDays(history)
  const delay = getUsualDelayDays(history)

  // The first one that applies leads the row; the rest go on its quiet line.
  const [habit, ...otherHabits] = [
    pace && t('summary.pace', { count: pace }),
    delay === 0 && t('summary.onTime'),
    delay > 0 && t('summary.late', { count: delay }),
    delay < 0 && t('summary.early', { count: -delay }),
    // Once is already the row above.
    doneCount > 1 &&
      (isPartial
        ? t('summary.doneRecently', {
            count: doneCount,
            days: FREE_HISTORY_DAYS,
          })
        : t('summary.done', { count: doneCount })),
  ].filter(Boolean)

  // A new date is not a time the task came up, so it gets no place here.
  const recent = getRecentActivity(
    history.filter(
      entry => Number(entry.status) !== ChoreHistoryStatus.RESCHEDULED,
    ),
    STRIP_LENGTH,
  ).reverse()
  const isDone = entry => Number(entry.status) === ChoreHistoryStatus.COMPLETED
  // The same face every time says nothing the headline didn't.
  const showStrip =
    recent.length > 1 &&
    (recent.some(entry => !isDone(entry)) ||
      new Set(recent.map(entry => entry.completedBy)).size > 1)

  return (
    <Box component='header'>
      {name && (
        <Typography
          component='h1'
          level='title-lg'
          sx={{ mb: 0.5, overflowWrap: 'anywhere' }}
        >
          {name}
        </Typography>
      )}
      <Box component='ul' sx={{ m: 0, p: 0 }}>
        <DetailRow
          icon={
            lastPerson ? (
              <Avatar
                alt=''
                src={resolvePhotoURL(lastPerson.image) || undefined}
                sx={{ fontSize: 13, height: 28, width: 28 }}
              >
                {lastPerson.displayName?.[0]?.toUpperCase()}
              </Avatar>
            ) : (
              <History />
            )
          }
          muted={!last}
          primary={
            last
              ? t('chores:choreView.lastDone', {
                  when: fmt.relative(last.performedAt),
                })
              : isPartial
                ? t('summary.notDoneRecently', { count: FREE_HISTORY_DAYS })
                : t('chores:choreView.notDoneYet')
          }
          secondary={
            last &&
            [
              lastPerson?.displayName,
              `${moment(last.performedAt).format('dddd')}, ${fmt.date(last.performedAt)}`,
            ]
              .filter(Boolean)
              .join(' · ')
          }
        />
        {habit && (
          <DetailRow
            icon={<Repeat />}
            primary={habit}
            secondary={otherHabits.join(' · ')}
          />
        )}
      </Box>

      {showStrip && (
        // Lines up with the rows' text, past their icon column.
        <Box sx={{ mt: 0.75, paddingInlineStart: 5 }}>
          <Typography
            level='body-sm'
            sx={{ color: 'text.secondary', mb: 0.75 }}
          >
            {t('summary.recent', { count: recent.length })}
          </Typography>
          {/* Oldest to newest. Done shows who did it; anything else shows what
              happened instead. */}
          <Box
            component='ol'
            sx={{ display: 'flex', gap: 0.75, listStyle: 'none', m: 0, p: 0 }}
          >
            {recent.map(entry => {
              const status =
                HISTORY_STATUS[entry.status] ||
                HISTORY_STATUS[ChoreHistoryStatus.COMPLETED]
              const person = findPerson(entry.completedBy)
              const StatusIcon = status.icon
              const label = [
                t(`status.${status.label}`),
                person?.displayName,
                fmt.date(entry.performedAt || entry.updatedAt),
              ]
                .filter(Boolean)
                .join(', ')
              const showPerson = isDone(entry) && person

              return (
                <Box
                  component='li'
                  key={entry.id}
                  title={label}
                  sx={{ flex: '0 1 24px', minWidth: 0 }}
                >
                  <Avatar
                    alt={label}
                    aria-label={label}
                    role='img'
                    color={showPerson ? 'neutral' : status.color}
                    src={
                      showPerson
                        ? resolvePhotoURL(person.image) || undefined
                        : undefined
                    }
                    variant='soft'
                    sx={{
                      aspectRatio: '1',
                      fontSize: 11,
                      height: 'auto',
                      width: '100%',
                    }}
                  >
                    {showPerson ? (
                      person.displayName?.[0]?.toUpperCase()
                    ) : (
                      <StatusIcon sx={{ fontSize: 14 }} />
                    )}
                  </Avatar>
                </Box>
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}

export default HistorySummary
