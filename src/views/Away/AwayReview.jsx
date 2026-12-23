import { Box, Button, Skeleton, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { awayErrorKey } from '../../queries/AwayQueries'
import { AWAY_ACTION, choiceKey, groupByOutcome } from '../../utils/Away'
import { formatDueDate } from '../../utils/ChoreCardHelpers'
import DetailRow from '../ChoreEdit/detail/DetailRow'
import Section from '../ChoreEdit/detail/Section'
import OutcomeIcon from './OutcomeIcon'

const LOADING_ROWS = 4

/** The tasks due while they are away, grouped by what will happen to them. */
const AwayReview = ({
  error,
  hiddenCount,
  isLoading,
  isOpenEnded,
  meId,
  nameOf,
  onOpen,
  onRetry,
  tasks,
  userIds,
}) => {
  const { t } = useTranslation('common')
  const { timeFormat } = useLocalization()

  if (isLoading) {
    return (
      <Box aria-hidden sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
        {Array.from({ length: LOADING_ROWS }, (_, index) => (
          <Skeleton key={index} variant='rectangular' height={44} />
        ))}
      </Box>
    )
  }
  if (error) {
    const reason = awayErrorKey(error)
    return (
      <Box sx={{ display: 'grid', gap: 1.5, justifyItems: 'start' }}>
        {/* The sheet already says it failed; add only a known reason. */}
        {reason !== 'unknown' && (
          <Typography level='body-md'>{t(`away.errors.${reason}`)}</Typography>
        )}
        <Button
          color='neutral'
          variant='soft'
          onClick={() => onRetry()}
          sx={{ minHeight: 44 }}
        >
          {t('away.settings.retry')}
        </Button>
      </Box>
    )
  }

  const isSeveral = userIds.length > 1
  const isMe = !isSeveral && userIds[0] === meId
  const title = ({ action, coverUserId }) => {
    if (action === AWAY_ACTION.COVER) {
      return coverUserId === meId
        ? t('away.review.group.coverYou')
        : t('away.review.group.cover', { name: nameOf(coverUserId) })
    }
    if (action === AWAY_ACTION.WAIT) {
      if (isMe) return t('away.review.group.wait')
      return isSeveral
        ? t('away.review.group.severalWait')
        : t('away.review.group.nameWait', { name: nameOf(userIds[0]) })
    }
    if (isMe) return t('away.review.group.keep')
    return isSeveral
      ? t('away.review.group.severalKeep')
      : t('away.review.group.nameKeep', { name: nameOf(userIds[0]) })
  }

  return (
    <Box
      sx={{
        // The first heading already has the sheet's own space above it.
        '& > section:first-of-type': { mt: 0 },
        '& ul': { m: 0, p: 0 },
      }}
    >
      {groupByOutcome(tasks).map(group => (
        <Section key={group.key} title={title(group)}>
          <Box component='ul'>
            {group.tasks.map(task => (
              <DetailRow
                key={choiceKey(task)}
                actionLabel={t('away.choice.change', { task: task.name })}
                icon={<OutcomeIcon action={group.action} />}
                primary={task.name}
                secondary={[
                  isSeveral &&
                    (task.userId === meId
                      ? t('away.you')
                      : nameOf(task.userId)),
                  formatDueDate(task.nextDueDate, timeFormat),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onClick={() => onOpen(task)}
              />
            ))}
          </Box>
        </Section>
      ))}
      {(hiddenCount > 0 || (isOpenEnded && tasks.length > 0)) && (
        <Box sx={{ mt: tasks.length > 0 ? 2 : 0 }}>
          {hiddenCount > 0 && (
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('away.review.hidden', { count: hiddenCount })}
            </Typography>
          )}
          {isOpenEnded && tasks.length > 0 && (
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('away.review.openEnded')}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  )
}

export default AwayReview
