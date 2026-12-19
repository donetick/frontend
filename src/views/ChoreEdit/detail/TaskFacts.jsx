import {
  AllInclusive,
  CalendarMonth,
  CheckCircleOutline,
  EventBusy,
  Group,
  History,
  Repeat,
  Toll,
  Webhook,
} from '@mui/icons-material'
import { Avatar, Box } from '@mui/joy'
import { useQuery } from '@tanstack/react-query'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import { LinkTypeIcon } from '../../../components/common/ExternalLinkChip'
import { useLocalization } from '../../../contexts/LocalizationContext'
import {
  formatDueDate,
  getRecurrentChipText,
} from '../../../utils/ChoreCardHelpers'
import { openExternalLink } from '../../../utils/ExternalLinks'
import { GetThings } from '../../../utils/Fetcher'
import { resolvePhotoURL } from '../../../utils/Helpers'
import { isOverdue } from '../../../utils/TaskDates'
import {
  getNextAssigneeId,
  getTaskKind,
  getUsualPaceDays,
  TASK_KIND,
} from '../../../utils/TaskDetail'
import DetailRow from './DetailRow'

const useTriggerText = chore => {
  const { t } = useTranslation('chores')
  const trigger = chore.thingChore
  const { data: things } = useQuery({
    queryKey: ['things', 'triggerNames'],
    enabled: Boolean(trigger?.thingId),
    queryFn: async () => {
      const response = await GetThings()
      if (!response?.ok) throw new Error('Failed to fetch things')
      return (await response.json()).res || []
    },
  })
  const thing = things?.find(item => item.id === trigger?.thingId)
  if (!thing) return null
  // Text and boolean Things save no condition; they simply match the state.
  return t(`taskEditor.conditionSummary.${trigger.condition || 'eq'}`, {
    name: thing.name,
    value: trigger.triggerState,
  })
}

/**
 * The answers to "when, who, and when last". Which rows appear, and which one
 * leads, depends on the kind of task: an always-available task has no due date
 * to show, and a one-time task has no repeat or past to talk about.
 */
const TaskFacts = ({
  chore,
  currentUserId,
  history,
  links,
  onChangeAssignee,
  onChangeDueDate,
  onShowHistory,
  performers,
}) => {
  const { t } = useTranslation(['chores', 'history'])
  const { timeFormat } = useLocalization()
  const triggerText = useTriggerText(chore)
  const kind = getTaskKind(chore)
  const findPerson = id => performers.find(p => p.userId === id)

  const nameOf = id => {
    const name = findPerson(id)?.displayName
    if (!name) return null
    return id === currentUserId ? t('choreView.you', { name }) : name
  }

  const renderLastDone = () => {
    if (kind !== TASK_KIND.ALWAYS && kind !== TASK_KIND.TRIGGER) return null
    const last = history.reduce(
      (latest, entry) =>
        Number(entry.status) === 1 &&
        entry.performedAt &&
        (!latest || new Date(entry.performedAt) > new Date(latest.performedAt))
          ? entry
          : latest,
      null,
    )
    if (!last) {
      return (
        <DetailRow
          key='last-done'
          icon={<History />}
          primary={t('choreView.notDoneYet')}
        />
      )
    }
    const pace = kind === TASK_KIND.ALWAYS ? getUsualPaceDays(history) : null
    return (
      <DetailRow
        key='last-done'
        icon={<History />}
        primary={t('choreView.lastDone', {
          when: moment(last.performedAt).fromNow(),
        })}
        secondary={[
          nameOf(last.completedBy),
          pace && t('choreView.usualPace', { count: pace }),
        ]
          .filter(Boolean)
          .join(' · ')}
        actionLabel={t('choreView.viewHistory')}
        onClick={onShowHistory}
      />
    )
  }

  const renderWhen = () => {
    if (kind === TASK_KIND.ALWAYS) {
      return (
        <DetailRow
          key='when'
          icon={<AllInclusive />}
          primary={t('taskEditor.alwaysAvailable')}
          secondary={t('choreView.alwaysHint')}
        />
      )
    }

    const overdue = chore.isActive !== false && isOverdue(chore)
    const due = formatDueDate(chore.nextDueDate, timeFormat)
    if (kind === TASK_KIND.TRIGGER && !due) {
      return (
        <DetailRow
          key='when'
          icon={<Webhook />}
          primary={triggerText || t('taskEditor.triggeredByAThing')}
          secondary={triggerText ? t('taskEditor.triggeredByAThing') : null}
        />
      )
    }

    return (
      <DetailRow
        key='when'
        color={overdue ? 'danger' : undefined}
        icon={overdue ? <EventBusy /> : <CalendarMonth />}
        primary={
          !due
            ? t('choreView.noDueDate')
            : overdue
              ? t('choreView.overdueSince', { date: due })
              : due
        }
        secondary={
          <>
            {kind === TASK_KIND.REPEATING && (
              <Box sx={{ alignItems: 'center', display: 'flex', gap: 0.5 }}>
                <Repeat
                  titleAccess={t('taskEditor.repeats')}
                  sx={{ fontSize: 16 }}
                />
                {getRecurrentChipText(chore)}
              </Box>
            )}
            {kind === TASK_KIND.ONCE && t('taskEditor.oneTimeTask')}
            {kind === TASK_KIND.TRIGGER && triggerText}
            {chore.deadlineOffset > 0 && chore.nextDueDate && (
              <Box>
                {t('choreView.deadline', {
                  date: formatDueDate(
                    moment(chore.nextDueDate).add(
                      chore.deadlineOffset,
                      'seconds',
                    ),
                    timeFormat,
                  ),
                })}
              </Box>
            )}
          </>
        }
        actionLabel={t('choreView.changeDueDate')}
        onClick={onChangeDueDate}
      />
    )
  }

  const renderWho = () => {
    const assignee = findPerson(chore.assignedTo)
    const anyone = !chore.assignedTo && chore.assignStrategy === 'no_assignee'
    const others = (chore.assignees || [])
      .filter(a => a.userId !== chore.assignedTo)
      .map(a => findPerson(a.userId)?.displayName)
      .filter(Boolean)
    const next = nameOf(getNextAssigneeId(chore))

    return (
      <DetailRow
        key='who'
        icon={
          assignee ? (
            <Avatar
              src={resolvePhotoURL(assignee.image) || undefined}
              alt=''
              sx={{ fontSize: 13, height: 28, width: 28 }}
            >
              {assignee.displayName?.[0]?.toUpperCase()}
            </Avatar>
          ) : (
            <Group />
          )
        }
        primary={
          nameOf(chore.assignedTo) ||
          t(anyone ? 'choreCard.anyone' : 'taskEditor.assignMode.unassigned')
        }
        secondary={
          next
            ? t('choreView.nextUp', { name: next })
            : others.length > 0
              ? t('choreView.alsoEligible', { names: others.join(', ') })
              : null
        }
        actionLabel={t('modals.delegate')}
        onClick={onChangeAssignee}
      />
    )
  }

  const onCompletion = [
    chore.points > 0 && t('history:detail.points', { count: chore.points }),
    chore.requireApproval && t('taskEditor.approvalRequired'),
  ].filter(Boolean)

  return (
    <Box component='ul' sx={{ m: 0, p: 0 }}>
      {kind === TASK_KIND.ALWAYS
        ? [renderLastDone(), renderWhen(), renderWho()]
        : [renderWhen(), renderWho(), renderLastDone()]}
      {onCompletion.length > 0 && (
        <DetailRow
          icon={chore.points > 0 ? <Toll /> : <CheckCircleOutline />}
          primary={onCompletion.join(' · ')}
          secondary={t('taskEditor.onCompletion')}
        />
      )}
      {links.map(link => (
        <DetailRow
          key={link.href}
          icon={<LinkTypeIcon type={link.type} />}
          primary={link.label}
          onClick={() => openExternalLink(link)}
        />
      ))}
    </Box>
  )
}

export default TaskFacts
