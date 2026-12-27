import {
  Add,
  ArrowBack,
  CalendarMonth,
  Check,
  DeleteOutline,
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
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { useTaskImportRun } from '../../hooks/useTaskImportRun'
import { formatDueDate } from '../../utils/ChoreCardHelpers'
import { sanitizeRemindersForPlan } from '../../utils/entitlements'
import { resolvePhotoURL } from '../../utils/Helpers'
import { filterMembersForProject } from '../../utils/ProjectAccess'
import { describeReminders } from '../../utils/ReminderText'
import { defaultSeason } from '../../utils/RepeatBounds'
import { applyTaskRules } from '../../utils/TaskDraft'
import { templateAssignments } from '../../utils/taskImport/templateAssignment'
import { changeSeason } from '../../utils/taskImport/templateSeason'
import {
  hasNameConflict,
  isTemplateNamed,
  prepareTemplateSetup,
  templateRows,
  templateTaskCount,
} from '../../utils/taskImport/templateSetup'
import { generateUUID } from '../../utils/UUID'
import DetailRow from '../ChoreEdit/detail/DetailRow'
import ChoiceSheet from '../ChoreEdit/detail/sheets/ChoiceSheet'
import SeasonFields from '../ChoreEdit/detail/sheets/SeasonFields'
import TaskSheets, {
  projectFields,
  SHEET,
} from '../ChoreEdit/detail/TaskSheets'
import DueDatePickerModal, {
  combineDueDate,
  splitDueDate,
} from './DueDatePickerModal'
import ImportSuccess from './ImportSuccess'
import TemplateRotation from './TemplateRotation'
import { TemplateDays } from './TemplateScheduleInput'
import TemplateTaskRow from './TemplateTaskRow'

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

// Only asks for a title: the new row carries the same schedule control as
// every other one.
function AddTaskForm({ rows, update }) {
  const { t } = useTranslation('chores')
  const [title, setTitle] = useState('')
  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    const id = `custom-${generateUUID()}`
    // Prefer a regular chore over a once-a-year opening or closing job.
    const source =
      rows.find(row => row.checked && row.timing === 'during') ??
      rows.find(row => row.checked) ??
      rows[0]
    update(latest => ({
      times: { ...latest.times, [id]: source.time },
      customTasks: [
        ...latest.customTasks,
        { id, title: trimmed, repeat: source.task.repeat },
      ],
    }))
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

AddTaskForm.propTypes = {
  rows: PropTypes.array.isRequired,
  update: PropTypes.func.isRequired,
}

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

function RoutineSeason({ setup, template, update }) {
  const season = setup.season ?? setup.savedSeason ?? defaultSeason(setup.start)
  return (
    <Box>
      <SeasonFields
        someOfYear={Boolean(setup.season)}
        season={season}
        change={change =>
          update(latest =>
            changeSeason(
              template,
              latest,
              change.season ?? (change.someOfYear ? season : null),
            ),
          )
        }
      />
    </Box>
  )
}

RoutineSeason.propTypes = {
  template: PropTypes.object.isRequired,
  setup: PropTypes.object.isRequired,
  update: PropTypes.func.isRequired,
}

function RoutineStart({ hasReminders, setup, update }) {
  const { t } = useTranslation('chores')
  const { timeFormat } = useLocalization()
  const [picker, setPicker] = useState(null)
  const { start, withDueDates } = setup
  const mode = start
    ? 'custom'
    : withDueDates || hasReminders || setup.season
      ? 'suggested'
      : 'none'
  const options = [
    {
      value: 'suggested',
      label: t('templateLibrary.suggested'),
      description: t('templateLibrary.suggestedHint'),
    },
    {
      key: 'custom',
      selected: Boolean(start),
      label: t('templateLibrary.chooseStart'),
      description: t('templateLibrary.firstDueHint'),
      onClick: () => setPicker('date'),
    },
    {
      value: 'none',
      label: t('choreView.noDueDate'),
      disabled: hasReminders || Boolean(setup.season),
      description: setup.season
        ? t('templateLibrary.seasonNeedsDate')
        : hasReminders
          ? t('templateLibrary.reminderNeedsDate')
          : t('templateLibrary.noDateHint'),
    },
  ]
  return (
    <>
      <Box component='ul' sx={{ m: 0, p: 0 }}>
        <DetailRow
          icon={<CalendarMonth />}
          primary={
            start
              ? formatDueDate(start, timeFormat)
              : options.find(option => option.value === mode).label
          }
          secondary={
            mode === 'none'
              ? t('templateLibrary.noDateHint')
              : t('templateLibrary.scheduleHint')
          }
          actionLabel={t('templateLibrary.firstDue')}
          onClick={() => setPicker('options')}
        />
      </Box>
      {picker === 'options' && (
        <ChoiceSheet
          title={t('templateLibrary.firstDue')}
          value={mode}
          onClose={() => setPicker(null)}
          options={options}
          onSelect={next =>
            update({
              start: null,
              ...(start && { times: {} }),
              withDueDates: next === 'suggested',
            })
          }
        />
      )}
      {picker === 'date' && (
        <DueDatePickerModal
          open
          title={t('templateLibrary.chooseStart')}
          applyLabel={t('common:done')}
          {...splitDueDate(start)}
          onClose={() => setPicker(null)}
          onApply={parts => {
            const date = combineDueDate(parts)
            if (date)
              update({
                start: date.toISOString(),
                times: {},
                withDueDates: true,
              })
            setPicker(null)
          }}
        />
      )}
    </>
  )
}
RoutineStart.propTypes = {
  setup: PropTypes.object.isRequired,
  update: PropTypes.func.isRequired,
  hasReminders: PropTypes.bool.isRequired,
}

/** Who, where and when to remind, as the same rows and sheets the task page uses. */
function TemplateTarget({
  members,
  onChange,
  projects,
  split,
  target,
  userId,
}) {
  const { t } = useTranslation('chores')
  const [sheet, setSheet] = useState(null)
  const people = members.map(member => ({
    ...member,
    displayName: member.displayName || member.username || t('assignee.unknown'),
  }))
  const findPerson = id => people.find(person => person.userId === id)
  const holder = !split && findPerson(target.assignedTo)
  const others = target.assignees
    .filter(person => split || person.userId !== target.assignedTo)
    .map(person => findPerson(person.userId)?.displayName)
    .filter(Boolean)
  const project = projects.find(({ id }) => id === target.projectId)
  const reminders = target.notificationMetadata.templates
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
              : split
                ? t('taskPage.who.several')
                : t('assignee.anyone')
          }
          secondary={
            split
              ? others.join(', ')
              : others.length > 0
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
        sheet={sheet}
        task={target}
      />
    </>
  )
}

TemplateTarget.propTypes = {
  split: PropTypes.bool.isRequired,
  members: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired,
  projects: PropTypes.array.isRequired,
  target: PropTypes.object.isRequired,
  userId: PropTypes.number.isRequired,
}

function OptionalGroups({ capabilities, enabled, toggleCapability }) {
  const { t } = useTranslation('chores')
  return (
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
  )
}
OptionalGroups.propTypes = {
  capabilities: PropTypes.array.isRequired,
  enabled: PropTypes.array.isRequired,
  toggleCapability: PropTypes.func.isRequired,
}

/**
 * A template on one screen: what it adds, when each task repeats, and who it
 * is for. Every choice has a working default, so adding is one tap away.
 */
export default function TemplateSetup({
  entryPoint,
  footerContainer,
  initialProjectId,
  onAddAnother,
  onBack,
  onBusyChange,
  onChange,
  onClose,
  onViewTasks,
  setup,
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
    setup.target ??
    defaultTarget({
      project: projects.find(({ id }) => String(id) === initialProjectId),
      userId,
    })
  const { busy, completed, error, queued, reset, results, run, setError } =
    useTaskImportRun({ labels, onBusyChange })
  // Fixed once creation starts, so a retry resumes exactly the same list.
  const [tasks, setTasks] = useState(null)
  const [editingRow, setEditingRow] = useState(null)

  const { customTasks, enabled, names, selected } = setup
  // Edits build on the latest setup, never on the one this render saw, so two
  // in quick succession cannot undo each other.
  const update = change =>
    onChange(latest => ({
      ...latest,
      ...(typeof change === 'function' ? change(latest) : change),
    }))
  const capabilities = templateCapabilities(template)
  const visible = visibleTaskIndexes(template, enabled, setup.season)
  const allSelected = visible.every(index => selected.includes(index))
  const count = templateTaskCount(setup)
  const rows = templateRows(template, setup)
  const assignments = templateAssignments(rows, target, setup.spread)
  const project = projects.find(item => item.id === target.projectId)
  const eligible = filterMembersForProject(members, project).map(person => ({
    ...person,
    displayName: person.displayName || person.username || t('assignee.unknown'),
  }))
  const takingTurns =
    target.assignStrategy === 'round_robin' && target.assignees.length > 1
  const onTargetChange = next => update({ target: applyTaskRules(next) })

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
        who: task => assignments.get(task.rowId),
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
    const resolved = prepareTemplateSetup(template, setup, { reminders })
    if (resolved.errors.length) {
      setError(
        resolved.errors[0].code
          ? t('taskPage.bounds.errSeason')
          : resolved.errors[0].message,
      )
      return
    }
    track('template_import_started', {
      entry_point: entryPoint,
      template_id: template.id,
      task_count: selected.length + customTasks.length,
      custom_task_count: customTasks.length,
      reminder_count: reminders.length,
    })
    setTasks(resolved.tasks)
    create(resolved.tasks)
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
          <Stack {...footerRow}>
            <Button
              variant='outlined'
              color='neutral'
              sx={{ minHeight: 44 }}
              onClick={onAddAnother}
            >
              {t('templateLibrary.addAnother')}
            </Button>
            <Button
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
            </Button>
          </Stack>,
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

  // All named copies use the same dates. Only expand one for preview.
  const preview = prepareTemplateSetup(
    template,
    { ...setup, names: [names[0]] },
    { reminders },
  )
  const firstDue = new Map(
    preview.tasks.map(task => [task.rowId, task.dueDate]),
  )
  return (
    <>
      <Stack ref={rootRef} tabIndex={-1} spacing={2} sx={{ outline: 'none' }}>
        <Typography level='body-sm' textColor='text.secondary'>
          {template.description}
        </Typography>
        <RoutineStart
          setup={setup}
          update={update}
          hasReminders={reminders.length > 0}
        />
        {template.seasonal && (
          <RoutineSeason template={template} setup={setup} update={update} />
        )}
        {template.week && (
          <Box>
            <Typography level='title-sm' sx={{ mb: 0.5 }}>
              {template.week.label}
            </Typography>
            <TemplateDays
              label={template.week.label}
              days={setup.days}
              onChange={days => update({ days })}
            />
          </Box>
        )}
        {(template.rotation || takingTurns) &&
          eligible.length > 1 &&
          userId &&
          !workspace.failed &&
          !workspace.loading && (
            <TemplateRotation
              target={target}
              onChange={onTargetChange}
              people={eligible}
              userId={userId}
              canSplit={assignments.size > 1}
              spread={setup.spread}
              onSpread={spread => update({ spread })}
            />
          )}
        {capabilities.length > 0 && (
          <OptionalGroups
            capabilities={capabilities}
            enabled={enabled}
            toggleCapability={toggleCapability}
          />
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
              color='neutral'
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
            {rows.map(({ checked, id, index, task, time, timing }) => {
              const custom = index === undefined
              return (
                <TemplateTaskRow
                  key={id}
                  rowId={id}
                  firstAssignee={
                    takingTurns
                      ? eligible.find(
                          person =>
                            person.userId === assignments.get(id)?.assignedTo,
                        )?.displayName
                      : undefined
                  }
                  editing={editingRow === id}
                  onEditingChange={open => setEditingRow(open ? id : null)}
                  title={task.title}
                  description={task.description}
                  subtasks={task.subtasks}
                  steps={template.document.tasks[index]?.subtasks}
                  onStepsChange={subtasks =>
                    update(latest => ({
                      subtasks: { ...latest.subtasks, [index]: subtasks },
                    }))
                  }
                  repeat={task.repeat}
                  dueDate={firstDue.get(id)}
                  time={time}
                  timing={timing}
                  seasonError={preview.errors.some(error => error.rowId === id)}
                  onTimingChange={next =>
                    update(latest => ({
                      timings: { ...latest.timings, [id]: next },
                    }))
                  }
                  onTimeChange={next =>
                    update(latest => ({
                      times: { ...latest.times, [id]: next },
                    }))
                  }
                  onRepeatChange={repeat =>
                    custom
                      ? update(latest => ({
                          customTasks: latest.customTasks.map(value =>
                            value.id === id ? { ...value, repeat } : value,
                          ),
                        }))
                      : update(latest => ({
                          repeats: { ...latest.repeats, [index]: repeat },
                        }))
                  }
                  checked={checked}
                  onCheckedChange={next =>
                    update(latest => ({
                      selected: next
                        ? [...latest.selected, index]
                        : latest.selected.filter(value => value !== index),
                    }))
                  }
                  onRemove={
                    custom
                      ? () =>
                          update(latest => ({
                            customTasks: latest.customTasks.filter(
                              value => value.id !== id,
                            ),
                          }))
                      : undefined
                  }
                />
              )
            })}
          </Box>
          <AddTaskForm rows={rows} update={update} />
        </Box>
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
            split={takingTurns && setup.spread && assignments.size > 1}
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
              preview.errors.some(error => error.code === 'errSeason') ||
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
  onAddAnother: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onBusyChange: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onViewTasks: PropTypes.func,
  setup: PropTypes.object.isRequired,
  template: PropTypes.object.isRequired,
  workspace: PropTypes.object.isRequired,
}
