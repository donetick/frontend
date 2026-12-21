import {
  Add,
  ArrowBack,
  CalendarMonth,
  Check,
  DeleteOutline,
  ExpandMore,
  FolderOpen,
  Group,
  LabelOutlined,
  NotificationsNone,
} from '@mui/icons-material'
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  Input,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import { useLocalization } from '../../contexts/LocalizationContext'
import { usePaywall } from '../../contexts/PaywallContext'
import {
  capabilityTaskIndexes,
  templateCapabilities,
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { useTaskImportRun } from '../../hooks/useTaskImportRun'
import { formatDueDate } from '../../utils/ChoreCardHelpers'
import { sanitizeRemindersForPlan } from '../../utils/entitlements'
import { resolvePhotoURL } from '../../utils/Helpers'
import { describeReminders } from '../../utils/ReminderText'
import { DEFAULT_TIME } from '../../utils/TaskDraft'
import {
  hasNameConflict,
  isTemplateNamed,
  resolveTemplateSetup,
  scheduleTasks,
  templateTaskCount,
} from '../../utils/taskImport/templateSetup'
import { DAYS } from '../../utils/WeekdayUtils'
import DetailRow from '../ChoreEdit/detail/DetailRow'
import TaskSheets, {
  projectFields,
  SHEET,
} from '../ChoreEdit/detail/TaskSheets'
import DueDatePickerModal, {
  combineDueDate,
  splitDueDate,
} from './DueDatePickerModal'
import ImportSuccess from './ImportSuccess'
import TemplateScheduleInput from './TemplateScheduleInput'

const NEW_TASK_REPEAT = 'every month'
// Phrases are stored lowercase; "Every Monday" is how a person writes it.
// Several weekdays are shortened to fit beside the title: "Mon–Fri", "Mon, Thu".
const readable = phrase => {
  const days = DAYS.filter(day => phrase.toLowerCase().includes(day))
  if (days.length > 1 && days.length < 7) {
    const short = day => day[0].toUpperCase() + day.slice(1, 3)
    const previous = day => DAYS[(DAYS.indexOf(day) + 6) % 7]
    const starts = days.filter(day => !days.includes(previous(day)))
    // A single unbroken run, which may wrap around: Sunday to Thursday.
    if (days.length > 2 && starts.length === 1) {
      const last = DAYS[(DAYS.indexOf(starts[0]) + days.length - 1) % 7]
      return `${short(starts[0])}–${short(last)}`
    }
    return days.map(short).join(', ')
  }
  return phrase
    .replace(/^\w/, letter => letter.toUpperCase())
    .replace(/\b\w(?=[a-z]+day$)/, letter => letter.toUpperCase())
}

// One per thing the template covers. The template's own question ("Pet name",
// "Which room") is the label, so nothing here has to explain what an item is.
function TemplateNames({ input, names, onChange }) {
  const { t } = useTranslation('chores')
  const labelId = useId()
  const conflict = hasNameConflict({ names })
  return (
    <Box role='group' aria-labelledby={labelId}>
      <Typography id={labelId} level='title-sm' sx={{ mb: 0.75 }}>
        {input.label}
      </Typography>
      <Stack spacing={1}>
        {names.map((name, index) => (
          <Stack direction='row' spacing={1} key={index}>
            <Input
              value={name}
              error={conflict}
              // Only rows added by hand mount after the screen does.
              autoFocus={index > 0 && !name}
              slotProps={{
                input: {
                  'aria-label':
                    names.length > 1
                      ? `${input.label} ${index + 1}`
                      : input.label,
                },
              }}
              onChange={event =>
                onChange(
                  names.map((value, position) =>
                    position === index ? event.target.value : value,
                  ),
                )
              }
              sx={{ flex: 1, minWidth: 0, minHeight: 44 }}
            />
            {names.length > 1 && (
              <IconButton
                variant='plain'
                color='neutral'
                aria-label={t('templateLibrary.removeItem', {
                  number: index + 1,
                })}
                onClick={() =>
                  onChange(names.filter((_, position) => position !== index))
                }
              >
                <DeleteOutline />
              </IconButton>
            )}
          </Stack>
        ))}
      </Stack>
      {names.length > 1 && (
        <Typography
          level='body-sm'
          color={conflict ? 'danger' : undefined}
          aria-live='polite'
          sx={{ mt: 0.75 }}
        >
          {t(
            conflict
              ? 'templateLibrary.nameEach'
              : 'templateLibrary.instancesHint',
          )}
        </Typography>
      )}
      <Button
        size='sm'
        variant='plain'
        startDecorator={<Add />}
        sx={{ alignSelf: 'flex-start', minHeight: 44 }}
        onClick={() => onChange([...names, ''])}
      >
        {t('templateLibrary.addInstance')}
      </Button>
    </Box>
  )
}

TemplateNames.propTypes = {
  input: PropTypes.object.isRequired,
  names: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
}

// The schedule is edited where it is read, one row at a time.
function TemplateTaskRow({
  checked,
  description,
  editing,
  onCheckedChange,
  onEditingChange,
  onRemove,
  onRepeatChange,
  repeat,
  rowId,
  subtasks = [],
  title,
}) {
  const { t } = useTranslation('chores')
  const editorId = `template-schedule-${rowId}`
  return (
    <Box component='li'>
      <Stack
        direction='row'
        spacing={1}
        sx={{
          alignItems: 'center',
          position: 'relative',
          minHeight: 44,
          py: 0.5,
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {onRemove ? (
            <Typography
              level='body-sm'
              textColor='text.primary'
              sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}
            >
              {title}
            </Typography>
          ) : (
            <Checkbox
              overlay
              size='sm'
              label={title}
              checked={checked}
              onChange={event => onCheckedChange(event.target.checked)}
              sx={{ fontWeight: 500 }}
            />
          )}
          {description && (
            <Typography
              level='body-xs'
              textColor='text.secondary'
              sx={{ ps: 3.25 }}
            >
              {description}
            </Typography>
          )}
        </Box>
        <Button
          size='sm'
          variant='plain'
          color='neutral'
          aria-expanded={editing}
          aria-controls={editorId}
          aria-label={t('templateLibrary.changeSchedule', {
            name: title,
            schedule: repeat,
          })}
          endDecorator={
            <ExpandMore
              aria-hidden
              sx={{
                fontSize: 18,
                transform: editing ? 'rotate(180deg)' : undefined,
              }}
            />
          }
          onClick={() => onEditingChange(!editing)}
          // Above the checkbox overlay that makes the rest of the row a target.
          sx={{ zIndex: 1, flexShrink: 0, minHeight: 44, fontWeight: 400 }}
        >
          {readable(repeat)}
        </Button>
        {onRemove && (
          <IconButton
            size='sm'
            variant='plain'
            color='neutral'
            aria-label={t('templateLibrary.removeCustomTask', { title })}
            onClick={onRemove}
          >
            <DeleteOutline />
          </IconButton>
        )}
      </Stack>
      <Box id={editorId} hidden={!editing} sx={{ pb: 1.5 }}>
        {editing && (
          <TemplateScheduleInput
            name={title}
            value={repeat}
            onChange={onRepeatChange}
          />
        )}
      </Box>
      {subtasks.length > 0 && (
        <Box component='details' sx={{ ps: 3.25 }}>
          <Typography
            component='summary'
            level='body-xs'
            textColor='text.secondary'
            startDecorator={<ExpandMore aria-hidden />}
            sx={{
              display: 'flex',
              width: 'fit-content',
              minHeight: 44,
              cursor: 'pointer',
              '&::-webkit-details-marker': { display: 'none' },
              'details[open] > & svg': { transform: 'rotate(180deg)' },
            }}
          >
            {t('templateLibrary.subtaskCount', { count: subtasks.length })}
          </Typography>
          <Box component='ul' sx={{ mt: 0, mb: 1, ps: 2.5 }}>
            {subtasks.map(subtask => (
              <Typography component='li' level='body-sm' key={subtask}>
                {subtask}
              </Typography>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

TemplateTaskRow.propTypes = {
  checked: PropTypes.bool,
  description: PropTypes.string,
  editing: PropTypes.bool.isRequired,
  onCheckedChange: PropTypes.func,
  onEditingChange: PropTypes.func.isRequired,
  onRemove: PropTypes.func,
  onRepeatChange: PropTypes.func.isRequired,
  repeat: PropTypes.string.isRequired,
  rowId: PropTypes.string.isRequired,
  subtasks: PropTypes.arrayOf(PropTypes.string),
  title: PropTypes.string.isRequired,
}

// Only asks for a title: the new row carries the same schedule control as
// every other one.
function AddTaskForm({ onAdd }) {
  const { t } = useTranslation('chores')
  const [title, setTitle] = useState('')
  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd(trimmed)
    setTitle('')
  }
  return (
    <Input
      value={title}
      placeholder={t('templateLibrary.addCustomTask')}
      startDecorator={<Add />}
      slotProps={{
        input: { 'aria-label': t('templateLibrary.addCustomTask') },
      }}
      onChange={event => setTitle(event.target.value)}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          submit()
        }
      }}
      endDecorator={
        title.trim() ? (
          <Button size='sm' variant='soft' onClick={submit}>
            {t('templateLibrary.confirmAddCustomTask')}
          </Button>
        ) : null
      }
      sx={{ minHeight: 44 }}
    />
  )
}

AddTaskForm.propTypes = { onAdd: PropTypes.func.isRequired }

// Everything a template adds repeats, which is what the sheets need to know to
// offer turn-taking.
const defaultTarget = ({ project, userId }) => {
  const mine = {
    assignees: [{ userId }],
    assignedTo: userId,
    assignmentRotation: null,
    assignStrategy: 'keep_last_assigned',
    frequencyType: 'weekly',
    isPrivate: false,
    labelsV2: [],
    nextDueDate: null,
    notification: false,
    notificationMetadata: { templates: [] },
    projectId: null,
  }
  return project ? { ...mine, ...projectFields(mine, project) } : mine
}

/** Who, where and when to remind, as the same rows and sheets the task page uses. */
function TemplateTarget({ members, onChange, projects, target, userId }) {
  const { t } = useTranslation('chores')
  const { fmt, timeFormat } = useLocalization()
  const [sheet, setSheet] = useState(null)
  const people = members.map(member => ({
    ...member,
    displayName: member.displayName || member.username || t('assignee.unknown'),
  }))
  const findPerson = id => people.find(person => person.userId === id)
  const holder = findPerson(target.assignedTo)
  const others = target.assignees
    .filter(person => person.userId !== target.assignedTo)
    .map(person => findPerson(person.userId)?.displayName)
    .filter(Boolean)
  const project = projects.find(({ id }) => id === target.projectId)
  const reminders = target.notificationMetadata.templates
  const setFirstDue = date => {
    setSheet(null)
    onChange({ ...target, nextDueDate: date?.toISOString() ?? null })
  }
  const hasLabels = target.labelsV2.length > 0
  return (
    <>
      <Box component='ul' sx={{ m: 0, p: 0 }}>
        <DetailRow
          icon={
            holder ? (
              <Avatar
                src={resolvePhotoURL(holder.image) || undefined}
                alt=''
                sx={{ fontSize: 13, height: 28, width: 28 }}
              >
                {holder.displayName[0].toUpperCase()}
              </Avatar>
            ) : (
              <Group />
            )
          }
          primary={
            holder
              ? holder.userId === userId
                ? t('choreView.you', { name: holder.displayName })
                : holder.displayName
              : t('assignee.anyone')
          }
          secondary={
            others.length > 0
              ? t('choreView.alsoEligible', { names: others.join(', ') })
              : null
          }
          actionLabel={t('taskPage.who.change')}
          onClick={() => setSheet(SHEET.WHO)}
        />
        <DetailRow
          icon={<FolderOpen />}
          primary={project?.name ?? t('choreEdit.defaultProject')}
          actionLabel={t('choreEdit.project')}
          onClick={() => setSheet(SHEET.PROJECT)}
        />
        <DetailRow
          icon={<LabelOutlined />}
          muted={!hasLabels}
          primary={
            hasLabels
              ? target.labelsV2.map(label => label.name).join(', ')
              : t('templateLibrary.noLabels')
          }
          actionLabel={t('choreEdit.labels')}
          onClick={() => setSheet(SHEET.LABELS)}
        />
        <DetailRow
          icon={<CalendarMonth />}
          muted={!target.nextDueDate && !target.notification}
          primary={
            target.nextDueDate
              ? formatDueDate(target.nextDueDate, timeFormat)
              : target.notification
                ? t('templateLibrary.dueNextRepeat', {
                    time: fmt.time(moment(DEFAULT_TIME, 'HH:mm')),
                  })
                : t('choreView.noDueDate')
          }
          secondary={
            target.nextDueDate ? t('templateLibrary.firstDueHint') : null
          }
          actionLabel={t('templateLibrary.firstDue')}
          onClick={() => setSheet(SHEET.WHEN)}
        />
        <DetailRow
          icon={<NotificationsNone />}
          muted={!target.notification}
          primary={
            target.notification
              ? describeReminders(reminders, t)
              : t('templateLibrary.noReminders')
          }
          actionLabel={t('remind.title')}
          onClick={() => setSheet(SHEET.REMINDERS)}
        />
      </Box>
      {sheet === SHEET.WHEN && (
        <DueDatePickerModal
          open
          title={t('templateLibrary.firstDue')}
          applyLabel={t('common:done')}
          {...splitDueDate(target.nextDueDate)}
          onClose={() => setSheet(null)}
          onApply={parts => setFirstDue(combineDueDate(parts))}
          onRemove={() => setFirstDue(null)}
        />
      )}
      <TaskSheets
        currentUserId={userId}
        onClose={() => setSheet(null)}
        onSave={change =>
          onChange({
            ...target,
            ...(typeof change === 'function' ? change(target) : change),
          })
        }
        performers={people}
        projects={projects}
        // A template can go without a date, which the task's own sheet forbids.
        sheet={sheet === SHEET.WHEN ? null : sheet}
        task={target}
      />
    </>
  )
}

TemplateTarget.propTypes = {
  members: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired,
  projects: PropTypes.array.isRequired,
  target: PropTypes.object.isRequired,
  userId: PropTypes.number.isRequired,
}

/**
 * A template on one screen: what it adds, when each task repeats, and who it
 * is for. Every choice has a working default, so adding is one tap away.
 */
export default function TemplateSetup({
  entryPoint,
  footerContainer,
  initialProjectId,
  onBack,
  onBusyChange,
  onChange,
  onClose,
  onTargetChange,
  onViewTasks,
  setup,
  target: chosenTarget,
  template,
  workspace,
}) {
  const { t } = useTranslation('chores')
  const { labels, members, projects, userProfile } = workspace
  const { isPlanKnown, isPlus } = usePaywall()
  const userId = userProfile?.id
  // The initial project comes from a URL, so it only counts if this account
  // can see it.
  const target =
    chosenTarget ??
    defaultTarget({
      project: projects.find(({ id }) => String(id) === initialProjectId),
      userId,
    })
  const { busy, completed, error, queued, reset, results, run, setError } =
    useTaskImportRun({ labels, onBusyChange })
  // Fixed once creation starts, so a retry resumes exactly the same list.
  const [tasks, setTasks] = useState(null)
  const [editingRow, setEditingRow] = useState(null)
  const nextCustomId = useRef(setup.customTasks.length)

  const { customTasks, enabled, names, repeats, selected } = setup
  // Edits build on the latest setup, never on the one this render saw, so two
  // in quick succession cannot undo each other.
  const update = change =>
    onChange(latest => ({
      ...latest,
      ...(typeof change === 'function' ? change(latest) : change),
    }))
  const capabilities = templateCapabilities(template)
  const visible = visibleTaskIndexes(template, enabled)
  const allSelected = visible.every(index => selected.includes(index))
  const count = templateTaskCount(setup)

  // Turning a group on adds its tasks pre-checked; turning it off withdraws
  // them so a hidden task can never be created.
  const toggleCapability = id =>
    update(latest => {
      const indexes = capabilityTaskIndexes(template, id)
      const others = latest.selected.filter(index => !indexes.includes(index))
      return latest.enabled.includes(id)
        ? {
            enabled: latest.enabled.filter(value => value !== id),
            selected: others,
          }
        : {
            enabled: [...latest.enabled, id],
            selected: [...others, ...indexes],
          }
    })

  const reminders = target.notification
    ? sanitizeRemindersForPlan(
        target.notificationMetadata.templates,
        isPlus || !isPlanKnown,
      )
    : []

  const create = list =>
    run({
      tasks: list,
      context: {
        userId,
        projectId: target.projectId ?? 'default',
        isPrivate: target.isPrivate,
        reminders,
        who: {
          assignees: target.assignees,
          assignedTo: target.assignedTo,
          assignmentRotation: target.assignmentRotation,
          assignStrategy: target.assignStrategy,
        },
      },
      createMissing: true,
      extraLabelIds: target.labelsV2.map(label => label.id),
      onComplete: task_count =>
        track('template_import_completed', {
          entry_point: entryPoint,
          template_id: template.id,
          task_count,
        }),
    })

  const start = () => {
    const resolved = resolveTemplateSetup(template, setup)
    if (resolved.errors.length) {
      setError(resolved.errors[0].message)
      return
    }
    track('template_import_started', {
      entry_point: entryPoint,
      template_id: template.id,
      task_count: selected.length + customTasks.length,
      custom_task_count: customTasks.length,
      reminder_count: reminders.length,
    })
    const list = scheduleTasks(resolved.tasks, {
      start: target.nextDueDate,
      withDueDates: reminders.length > 0,
    })
    setTasks(list)
    create(list)
  }

  const started = busy || Object.keys(results).length > 0
  const failures = started
    ? (tasks ?? []).filter(task => results[task.key]?.ok === false)
    : []
  const done = !busy && completed > 0 && completed === tasks?.length

  const rootRef = useRef(null)
  const stage = done ? 'done' : started ? 'adding' : 'setup'
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true })
    rootRef.current?.scrollIntoView({ block: 'start' })
  }, [stage])

  const footer = content =>
    footerContainer ? createPortal(content, footerContainer) : null
  const footerRow = {
    direction: 'row',
    spacing: 1,
    sx: { justifyContent: 'space-between' },
  }

  if (done)
    return (
      <>
        <Box ref={rootRef} tabIndex={-1} sx={{ outline: 'none' }}>
          <ImportSuccess
            count={completed}
            queued={queued}
            destination={
              projects.find(({ id }) => id === target.projectId)?.name
            }
          />
        </Box>
        {footer(
          <Button
            fullWidth
            sx={{ minHeight: 44 }}
            onClick={
              onViewTasks
                ? () => onViewTasks(target.projectId ?? 'default')
                : onClose
            }
          >
            {t(
              onViewTasks
                ? 'templateLibrary.viewTasks'
                : 'templateLibrary.done',
            )}
          </Button>,
        )}
      </>
    )

  const errorAlert = error && (
    <Alert color='danger' role='alert'>
      {error}
    </Alert>
  )

  if (started)
    return (
      <>
        <Stack
          ref={rootRef}
          tabIndex={-1}
          spacing={2}
          sx={{ py: 2, outline: 'none' }}
        >
          <Stack spacing={1} role='status'>
            <LinearProgress
              determinate
              value={(completed / tasks.length) * 100}
            />
            <Typography level='body-sm'>
              {t('bulkImport.progress', { completed, count: tasks.length })}
            </Typography>
          </Stack>
          {!busy && (
            <>
              {errorAlert}
              {failures.map(task => (
                <Box key={task.key}>
                  <Typography level='title-sm'>{task.title}</Typography>
                  <Typography level='body-sm' color='danger'>
                    {results[task.key].message}
                  </Typography>
                </Box>
              ))}
              <Alert color='warning'>{t('bulkImport.retryWarning')}</Alert>
            </>
          )}
        </Stack>
        {footer(
          <Stack {...footerRow}>
            {/* Editing is only safe while nothing has been created. */}
            <Button
              variant='outlined'
              color='neutral'
              disabled={busy}
              sx={{ minHeight: 44 }}
              onClick={completed ? onClose : reset}
            >
              {t(completed ? 'common:close' : 'common:back')}
            </Button>
            <Button
              loading={busy}
              sx={{ minHeight: 44 }}
              onClick={() => create(tasks)}
            >
              {t('bulkImport.retry')}
            </Button>
          </Stack>,
        )}
      </>
    )

  const rowProps = rowId => ({
    rowId,
    editing: editingRow === rowId,
    onEditingChange: open => setEditingRow(open ? rowId : null),
  })

  return (
    <>
      <Stack ref={rootRef} tabIndex={-1} spacing={2} sx={{ outline: 'none' }}>
        <Typography level='body-sm' textColor='text.secondary'>
          {template.description}
        </Typography>
        <TemplateNames
          input={template.document.inputs[0]}
          names={names}
          onChange={next => update({ names: next })}
        />
        {isTemplateNamed(template, setup) && (
          <Checkbox
            size='sm'
            label={t('templateLibrary.itemAsLabel')}
            checked={setup.nameAsLabel}
            onChange={event => update({ nameAsLabel: event.target.checked })}
          />
        )}
        {capabilities.length > 0 && (
          <Box>
            <Typography level='title-sm' sx={{ mb: 0.5 }}>
              {t('templateLibrary.optionalTasks')}
            </Typography>
            <Box
              role='group'
              aria-label={t('templateLibrary.optionalTasks')}
              sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}
            >
              {capabilities.map(({ description, id, label }) => {
                const on = enabled.includes(id)
                return (
                  <Chip
                    key={id}
                    variant={on ? 'soft' : 'outlined'}
                    color={on ? 'primary' : 'neutral'}
                    startDecorator={on ? <Check /> : <Add />}
                    title={description}
                    sx={{ minHeight: 44, whiteSpace: 'normal' }}
                    onClick={() => toggleCapability(id)}
                    slotProps={{ action: { 'aria-pressed': on } }}
                  >
                    {label}
                  </Chip>
                )
              })}
            </Box>
          </Box>
        )}
        <Box>
          <Stack
            direction='row'
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Typography level='body-sm' aria-live='polite'>
              {t('templateLibrary.selectedCount', {
                count: selected.length + customTasks.length,
              })}
            </Typography>
            <Button
              size='sm'
              variant='plain'
              sx={{ minHeight: 44 }}
              onClick={() => update({ selected: allSelected ? [] : visible })}
            >
              {t(
                allSelected
                  ? 'templateLibrary.deselectAll'
                  : 'templateLibrary.selectAll',
              )}
            </Button>
          </Stack>
          <Box
            component='ul'
            aria-label={t('templateLibrary.steps.choose')}
            sx={{
              listStyle: 'none',
              p: 0,
              m: 0,
              mb: 1.5,
              borderBlock: '1px solid',
              borderColor: 'divider',
              '& > li + li': { borderTop: '1px solid', borderColor: 'divider' },
            }}
          >
            {visible.map(index => {
              const task = template.document.tasks[index]
              return (
                <TemplateTaskRow
                  key={index}
                  {...rowProps(`task-${index}`)}
                  title={templateTaskTitle(task)}
                  description={task.description}
                  subtasks={task.subtasks}
                  repeat={repeats[index] ?? task.repeat}
                  onRepeatChange={repeat =>
                    update(latest => ({
                      repeats: { ...latest.repeats, [index]: repeat },
                    }))
                  }
                  checked={selected.includes(index)}
                  onCheckedChange={checked =>
                    update(latest => ({
                      selected: checked
                        ? [...latest.selected, index]
                        : latest.selected.filter(value => value !== index),
                    }))
                  }
                />
              )
            })}
            {customTasks.map(task => (
              <TemplateTaskRow
                key={task.id}
                {...rowProps(task.id)}
                title={task.title}
                repeat={task.repeat}
                onRepeatChange={repeat =>
                  update(latest => ({
                    customTasks: latest.customTasks.map(value =>
                      value.id === task.id ? { ...value, repeat } : value,
                    ),
                  }))
                }
                onRemove={() =>
                  update(latest => ({
                    customTasks: latest.customTasks.filter(
                      ({ id }) => id !== task.id,
                    ),
                  }))
                }
              />
            ))}
          </Box>
          <AddTaskForm
            onAdd={title => {
              const id = `custom-${nextCustomId.current++}`
              update(latest => ({
                customTasks: [
                  ...latest.customTasks,
                  { id, title, repeat: NEW_TASK_REPEAT },
                ],
              }))
            }}
          />
        </Box>
        {workspace.failed ? (
          <Alert
            color='danger'
            endDecorator={
              <Button color='danger' variant='plain' onClick={workspace.retry}>
                {t('templateLibrary.tryAgain')}
              </Button>
            }
          >
            {t('bulkImport.loadFailed')}
          </Alert>
        ) : workspace.loading ? (
          <Typography level='body-sm' role='status'>
            {t('templateLibrary.loading')}
          </Typography>
        ) : (
          <TemplateTarget
            members={members}
            onChange={onTargetChange}
            projects={projects}
            target={target}
            userId={userId}
          />
        )}
        <Typography level='body-xs' textColor='text.tertiary'>
          {t('templateLibrary.setupNote')}
        </Typography>
        {errorAlert}
      </Stack>
      {footer(
        <Stack {...footerRow}>
          <Button
            variant='outlined'
            color='neutral'
            startDecorator={<ArrowBack />}
            aria-label={t('templateLibrary.back')}
            onClick={onBack}
            sx={{ minHeight: 44 }}
          >
            {t('common:back')}
          </Button>
          <Button
            disabled={
              !count ||
              hasNameConflict(setup) ||
              workspace.loading ||
              workspace.failed
            }
            sx={{ minHeight: 44 }}
            onClick={start}
          >
            {t('templateLibrary.createTasks', { count })}
          </Button>
        </Stack>,
      )}
    </>
  )
}

TemplateSetup.propTypes = {
  entryPoint: PropTypes.string.isRequired,
  footerContainer: PropTypes.object,
  initialProjectId: PropTypes.string,
  onBack: PropTypes.func.isRequired,
  onBusyChange: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onTargetChange: PropTypes.func.isRequired,
  onViewTasks: PropTypes.func,
  setup: PropTypes.object.isRequired,
  target: PropTypes.object,
  template: PropTypes.object.isRequired,
  workspace: PropTypes.object.isRequired,
}
