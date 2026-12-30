import {
  AllInclusive,
  CalendarMonth,
  CheckCircleOutline,
  EventAvailable,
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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LinkTypeIcon } from '../../../components/common/ExternalLinkChip'
import { useLocalization } from '../../../contexts/LocalizationContext'
import { canPlan } from '../../../utils/CatchUp'
import { formatDueDate } from '../../../utils/ChoreCardHelpers'
import { openExternalLink } from '../../../utils/ExternalLinks'
import { resolvePhotoURL } from '../../../utils/Helpers'
import { hasAdaptiveReminder } from '../../../utils/Reminders'
import { describeTaskReminders } from '../../../utils/ReminderText'
import { isOverdue } from '../../../utils/TaskDates'
import {
  getLastCompletion,
  getNextAssigneeId,
  getTaskKind,
  getUsualPaceDays,
  TASK_KIND,
} from '../../../utils/TaskDetail'
import CatchUpSheet from '../../Chores/components/CatchUpSheet'
import { describeAdaptive } from './describeAdaptive'
import { describeBounds } from './describeBounds'
import { describeCompletion } from './describeCompletion'
import { describeRepeat } from './describeRepeat'
import { useTriggerText } from './describeTrigger'
import DetailRow from './DetailRow'
import ReminderDelivery from './ReminderDelivery'
import { SHEET } from './TaskSheets'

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
  adaptivePattern,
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
  const [planning, setPlanning] = useState(null)
  const { t } = useTranslation('chores')
  const { fmt, language, timeFormat } = useLocalization()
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
    const due = formatDueDate(chore.plannedFor ?? chore.nextDueDate, timeFormat)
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
              : chore.plannedFor
                ? t('catchUp.planned', { date: due })
                : due
        }
        secondary={[
          chore.plannedFor &&
            t('catchUp.original', {
              date: formatDueDate(chore.nextDueDate, timeFormat),
            }),
          !canEdit &&
            chore.isActive !== false &&
            t('taskPage.who.askToReschedule'),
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
    const adaptive = chore.frequencyType === 'adaptive'
    const learned =
      adaptive &&
      describeAdaptive(adaptivePattern, chore.nextDueDate, t, { fmt, language })
    const bounds = [
      describeBounds(chore, t, language),
      chore.isRolling && t('taskPage.repeat.afterDone'),
    ]
      .filter(Boolean)
      .join(' · ')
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
        secondary: adaptive ? (
          <>
            <div>{learned?.summary || t('taskPage.repeat.hints.adaptive')}</div>
            {learned?.evidence && <div>{learned.evidence}</div>}
            {learned?.suggestion && (
              <div style={{ textWrap: 'pretty' }}>{learned.suggestion}</div>
            )}
            {bounds}
          </>
        ) : (
          bounds
        ),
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
    chore.nextDueDate && chore.notification
      ? describeTaskReminders(chore, t)
      : null

  const project =
    showProject && chore.projectId === chore.project?.id ? chore.project : null

  const completion = describeCompletion(chore, t)
  const thingActions =
    chore.completionActions?.length > 0
      ? t('taskEditor.thingActions', { count: chore.completionActions.length })
      : null

  return (
    <Box component='ul' sx={{ m: 0, p: 0 }}>
      {kind === TASK_KIND.ALWAYS
        ? [renderLastDone(), renderRepeat(), renderWho()]
        : [renderWhen(), renderRepeat(), renderWho(), renderLastDone()]}
      {canEdit && chore.id && canPlan(chore) && (
        <DetailRow
          icon={<EventAvailable />}
          primary={chore.plannedFor ? t('catchUp.edit') : t('catchUp.plan')}
          onClick={() => setPlanning(chore)}
        />
      )}
      {planning && (
        <CatchUpSheet tasks={[planning]} onClose={() => setPlanning(null)} />
      )}
      {reminderText && (
        <DetailRow
          icon={<NotificationsNone />}
          primary={reminderText}
          secondary={
            <ReminderDelivery
              adaptive={hasAdaptiveReminder(chore)}
              assignedTo={chore.assignedTo}
              templates={templates}
            />
          }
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
      {(completion || thingActions) && (
        <DetailRow
          icon={chore.points > 0 ? <Toll /> : <CheckCircleOutline />}
          primary={completion || thingActions}
          secondary={completion ? thingActions : t('taskPage.completion.title')}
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
