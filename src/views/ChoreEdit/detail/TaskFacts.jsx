import {
  AllInclusive,
  CalendarMonth,
  CheckCircleOutline,
  EventBusy,
  FolderOpen,
  Group,
  History,
  HourglassEmpty,
  LockOutlined,
  NotificationsNone,
  Repeat,
  Toll,
  Webhook,
} from '@mui/icons-material'
import { Avatar, Box } from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import { LinkTypeIcon } from '../../../components/common/ExternalLinkChip'
import { useLocalization } from '../../../contexts/LocalizationContext'
import {
  formatDueDate,
  getRecurrentChipText,
} from '../../../utils/ChoreCardHelpers'
import { openExternalLink } from '../../../utils/ExternalLinks'
import { resolvePhotoURL } from '../../../utils/Helpers'
import { isOverdue } from '../../../utils/TaskDates'
import {
  getLastCompletion,
  getNextAssigneeId,
  getTaskKind,
  getUsualPaceDays,
  TASK_KIND,
} from '../../../utils/TaskDetail'
import { sortWeekdays } from '../../../utils/WeekdayUtils'
import DetailRow from './DetailRow'
import { SHEET } from './TaskSheets'
import { useThings } from './useThings'

const useTriggerText = chore => {
  const { t } = useTranslation('chores')
  const trigger = chore.thingChore
  const { data: things } = useThings({ enabled: Boolean(trigger?.thingId) })
  const thing = things?.find(item => item.id === trigger?.thingId)
  if (!thing) return null
  // Text and boolean Things save no condition; they simply match the state.
  return t(`taskEditor.conditionSummary.${trigger.condition || 'eq'}`, {
    name: thing.name,
    value: trigger.triggerState,
  })
}

// Reads as a sentence next to the due date, where the cards' "Tue" would not.
const describeRepeat = (chore, t) => {
  const { frequencyMetadata: metadata, frequencyType: type } = chore
  if (['daily', 'weekly', 'monthly', 'yearly', 'adaptive'].includes(type)) {
    return t(`taskPage.repeat.options.${type}`)
  }
  if (type === 'days_of_the_week' && metadata?.days?.length) {
    const days = sortWeekdays(metadata.days)
      .map(day => t(`repeat.daysShort.${day}`))
      .join(', ')
    if (metadata.weekPattern === 'week_of_month') {
      return t('taskPage.repeat.onMonthDays', {
        days,
        occurrences: (metadata.occurrences || [])
          .map(value =>
            t(
              `repeat.occurrence.${Number(value) === -1 ? 'last' : Number(value)}`,
            ),
          )
          .join(', '),
      })
    }
    if (metadata.days.length === 7) return t('taskPage.repeat.options.daily')
    if (metadata.days.length < 5) return t('taskPage.repeat.onDays', { days })
  }
  return getRecurrentChipText(chore)
}

const describeReminder = ({ unit, value }, t) => {
  const offset = Number(value)
  if (offset === 0) return t('taskPage.reminders.onDue')
  return t(`taskPage.reminders.${offset < 0 ? 'before' : 'after'}.${unit}`, {
    count: Math.abs(offset),
  })
}

/**
 * The task as a list of plain facts, one row each: when, how it repeats, who,
 * and anything else that was set. Which rows appear, and which one leads,
 * depends on the kind of task.
 *
 * With `onOpen` every row is also the way to change that fact. `canDelegate`
 * alone opens only "who". `showProject` is for new tasks, which have no action
 * menu to change it from.
 */
const TaskFacts = ({
  canDelegate = false,
  canEdit = false,
  chore,
  currentUserId,
  history = [],
  links = [],
  onOpen,
  onShowHistory,
  performers,
  showProject = false,
}) => {
  const { t } = useTranslation(['chores', 'history'])
  const { timeFormat } = useLocalization()
  const triggerText = useTriggerText(chore)
  const kind = getTaskKind(chore)
  const findPerson = id => performers.find(p => p.userId === id)

  const edit = sheet => (canEdit ? () => onOpen(sheet) : undefined)

  const nameOf = id => {
    const name = findPerson(id)?.displayName
    if (!name) return null
    return id === currentUserId ? t('choreView.you', { name }) : name
  }

  const last = getLastCompletion(history)
  // The other kinds get a row of their own for this, see renderLastDone.
  const lastScheduled =
    kind === TASK_KIND.REPEATING || kind === TASK_KIND.ONCE ? last : null

  const renderLastDone = () => {
    if (!onShowHistory) return null
    if (kind !== TASK_KIND.ALWAYS && kind !== TASK_KIND.TRIGGER) return null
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
    const overdue = chore.isActive !== false && isOverdue(chore)
    const due = formatDueDate(chore.nextDueDate, timeFormat)
    // Neither kind is scheduled by hand, so their repeat row says it all.
    if (kind === TASK_KIND.ALWAYS || (kind === TASK_KIND.TRIGGER && !due)) {
      return null
    }

    return (
      <DetailRow
        key='when'
        color={overdue ? 'danger' : undefined}
        icon={overdue ? <EventBusy /> : <CalendarMonth />}
        muted={!due}
        primary={
          !due
            ? t('choreView.noDueDate')
            : overdue
              ? t('choreView.overdueSince', { date: due })
              : due
        }
        secondary={[
          chore.deadlineOffset > 0 &&
            chore.nextDueDate &&
            t('choreView.deadline', {
              date: formatDueDate(
                moment(chore.nextDueDate).add(chore.deadlineOffset, 'seconds'),
                timeFormat,
              ),
            }),
          lastScheduled &&
            t('choreView.lastDoneOn', {
              date: formatDueDate(lastScheduled.performedAt, timeFormat),
            }),
        ]
          .filter(Boolean)
          .join(' · ')}
        actionLabel={t('choreView.changeDueDate')}
        onClick={edit(SHEET.WHEN)}
      />
    )
  }

  const renderRepeat = () => {
    const row = {
      [TASK_KIND.ALWAYS]: {
        icon: <AllInclusive />,
        primary: t('taskEditor.alwaysAvailable'),
        secondary: t('choreView.alwaysHint'),
      },
      [TASK_KIND.ONCE]: {
        icon: <Repeat />,
        muted: true,
        primary: t('taskPage.repeat.never'),
      },
      [TASK_KIND.REPEATING]: {
        icon: <Repeat />,
        primary: describeRepeat(chore, t),
        secondary: chore.isRolling ? t('taskPage.repeat.afterDone') : null,
      },
      [TASK_KIND.TRIGGER]: {
        icon: <Webhook />,
        primary: triggerText || t('taskEditor.triggeredByAThing'),
        secondary: triggerText ? t('taskEditor.triggeredByAThing') : null,
      },
    }[kind]
    // "Doesn't repeat" is only worth a line to someone who can change it.
    if (kind === TASK_KIND.ONCE && !canEdit) return null
    return (
      <DetailRow
        key='repeat'
        {...row}
        actionLabel={t('taskPage.repeat.change')}
        onClick={edit(SHEET.REPEAT)}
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
    // Repeating the only person who ever does it would say nothing new.
    const lastBy =
      lastScheduled &&
      (others.length > 0 || lastScheduled.completedBy !== chore.assignedTo)
        ? nameOf(lastScheduled.completedBy)
        : null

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
        secondary={[
          lastBy && t('choreView.lastBy', { name: lastBy }),
          next
            ? t('choreView.nextUp', { name: next })
            : others.length > 0 &&
              t('choreView.alsoEligible', { names: others.join(', ') }),
        ]
          .filter(Boolean)
          .join(' · ')}
        actionLabel={t('taskPage.who.change')}
        onClick={canEdit || canDelegate ? () => onOpen(SHEET.WHO) : undefined}
      />
    )
  }

  const templates = chore.notificationMetadata?.templates || []
  const reminderText =
    chore.nextDueDate && chore.notification && templates.length > 0
      ? templates.length === 1
        ? describeReminder(templates[0], t)
        : t('remind.reminder', { count: templates.length })
      : null

  const project =
    showProject && chore.projectId === chore.project?.id ? chore.project : null

  const onCompletion = [
    chore.points > 0 && t('history:detail.points', { count: chore.points }),
    chore.requireApproval && t('taskEditor.approvalRequired'),
    chore.completionActions?.length > 0 &&
      t('taskEditor.thingActions', { count: chore.completionActions.length }),
  ].filter(Boolean)

  return (
    <Box component='ul' sx={{ m: 0, p: 0 }}>
      {kind === TASK_KIND.ALWAYS
        ? [renderLastDone(), renderRepeat(), renderWho()]
        : [renderWhen(), renderRepeat(), renderWho(), renderLastDone()]}
      {reminderText && (
        <DetailRow
          icon={<NotificationsNone />}
          primary={reminderText}
          actionLabel={t('remind.title')}
          onClick={edit(SHEET.REMINDERS)}
        />
      )}
      {project && (
        <DetailRow
          icon={<FolderOpen />}
          primary={project.name}
          actionLabel={t('choreEdit.project')}
          onClick={edit(SHEET.PROJECT)}
        />
      )}
      {chore.completionWindow > 0 && chore.nextDueDate && (
        <DetailRow
          icon={<HourglassEmpty />}
          primary={t('taskPage.availability.summary', {
            count: chore.completionWindow,
          })}
          actionLabel={t('taskPage.availability.title')}
          onClick={edit(SHEET.AVAILABILITY)}
        />
      )}
      {onCompletion.length > 0 && (
        <DetailRow
          icon={chore.points > 0 ? <Toll /> : <CheckCircleOutline />}
          primary={onCompletion.join(' · ')}
          secondary={t('taskPage.completion.title')}
          actionLabel={t('taskPage.completion.title')}
          onClick={edit(SHEET.COMPLETION)}
        />
      )}
      {chore.isPrivate && (
        <DetailRow
          icon={<LockOutlined />}
          primary={t('taskPage.visibility.limited')}
          secondary={
            chore.project?.isPrivate ? t('taskPage.visibility.inherited') : null
          }
          actionLabel={t('taskPage.visibility.title')}
          onClick={
            chore.project?.isPrivate ? undefined : edit(SHEET.VISIBILITY)
          }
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
