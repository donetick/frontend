import {
  Add,
  ArrowBack,
  Check,
  DeleteOutline,
  ExpandMore,
} from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  Input,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import {
  capabilityTaskIndexes,
  templateCapabilities,
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { useImportAssignment } from '../../hooks/useImportAssignment'
import { useTaskImportRun } from '../../hooks/useTaskImportRun'
import {
  hasNameConflict,
  isTemplateNamed,
  resolveTemplateSetup,
  templateTaskCount,
} from '../../utils/taskImport/templateSetup'
import LabelModal from '../Modals/Inputs/LabelModal'
import ImportAssignmentFields from './ImportAssignmentFields'
import ImportDestinationFields from './ImportDestinationFields'
import ImportLabelFields from './ImportLabelFields'
import ImportSuccess from './ImportSuccess'
import TemplateScheduleInput from './TemplateScheduleInput'

const NEW_TASK_REPEAT = 'every month'
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)

// One per thing the template covers. The template's own question ("Pet name",
// "Which room") is the label, so nothing here has to explain what an item is.
function TemplateNames({ input, names, onChange }) {
  const { t } = useTranslation('chores')
  const conflict = hasNameConflict({ names })
  return (
    <FormControl error={conflict}>
      <FormLabel>{input.label}</FormLabel>
      <Stack spacing={1}>
        {names.map((name, index) => (
          <Stack direction='row' spacing={1} key={index}>
            <Input
              value={name}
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
        <FormHelperText>
          {t(
            conflict
              ? 'templateLibrary.nameEach'
              : 'templateLibrary.instancesHint',
          )}
        </FormHelperText>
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
    </FormControl>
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
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {onRemove ? (
            <Typography
              level='body-md'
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
          {capitalize(repeat)}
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

/**
 * A template on one screen: what it adds, when each task repeats, and who it
 * is for. Every choice has a working default, so adding is one tap away.
 */
export default function TemplateSetup({
  entryPoint,
  footerContainer,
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
  const { labels, members, projectId, sectionId, userProfile } = workspace
  const userId = userProfile?.id
  const { assignment, fieldProps, invalid } = useImportAssignment({
    members,
    userId,
  })
  const { busy, completed, error, queued, reset, results, run, setError } =
    useTaskImportRun({ labels, onBusyChange })
  // Fixed once creation starts, so a retry resumes exactly the same list.
  const [tasks, setTasks] = useState(null)
  const [editingRow, setEditingRow] = useState(null)
  const [addingLabel, setAddingLabel] = useState(false)
  const nextCustomId = useRef(setup.customTasks.length)

  const { customTasks, enabled, names, repeats, selected } = setup
  const update = changes => onChange({ ...setup, ...changes })
  const capabilities = templateCapabilities(template)
  const visible = visibleTaskIndexes(template, enabled)
  const allSelected = visible.every(index => selected.includes(index))
  const count = templateTaskCount(setup)

  // Turning a group on adds its tasks pre-checked; turning it off withdraws
  // them so a hidden task can never be created.
  const toggleCapability = id => {
    const indexes = capabilityTaskIndexes(template, id)
    const others = selected.filter(index => !indexes.includes(index))
    const on = !enabled.includes(id)
    update({
      enabled: on ? [...enabled, id] : enabled.filter(value => value !== id),
      selected: on ? [...others, ...indexes] : others,
    })
  }

  const create = list =>
    run({
      tasks: list,
      context: { userId, projectId, sectionId, assignment },
      createMissing: true,
      extraLabelIds: setup.labels.map(label => label.id),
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
      <Box ref={rootRef} tabIndex={-1} sx={{ outline: 'none' }}>
        <ImportSuccess
          count={completed}
          queued={queued}
          destination={workspace.destinationSummary}
        />
        {footer(
          <Button
            fullWidth
            sx={{ minHeight: 44 }}
            onClick={onViewTasks ? () => onViewTasks(projectId) : onClose}
          >
            {t(
              onViewTasks
                ? 'templateLibrary.viewTasks'
                : 'templateLibrary.done',
            )}
          </Button>,
        )}
      </Box>
    )

  const errorAlert = error && (
    <Alert color='danger' role='alert'>
      {error}
    </Alert>
  )

  if (started)
    return (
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
      </Stack>
    )

  const rowProps = rowId => ({
    rowId,
    editing: editingRow === rowId,
    onEditingChange: open => setEditingRow(open ? rowId : null),
  })

  return (
    <Stack ref={rootRef} tabIndex={-1} spacing={2} sx={{ outline: 'none' }}>
      <Typography level='body-sm' textColor='text.secondary'>
        {template.description}
      </Typography>
      <TemplateNames
        input={template.document.inputs[0]}
        names={names}
        onChange={next => update({ names: next })}
      />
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
                  update({ repeats: { ...repeats, [index]: repeat } })
                }
                checked={selected.includes(index)}
                onCheckedChange={checked =>
                  update({
                    selected: checked
                      ? [...selected, index]
                      : selected.filter(value => value !== index),
                  })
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
                update({
                  customTasks: customTasks.map(value =>
                    value.id === task.id ? { ...value, repeat } : value,
                  ),
                })
              }
              onRemove={() =>
                update({
                  customTasks: customTasks.filter(({ id }) => id !== task.id),
                })
              }
            />
          ))}
        </Box>
        <AddTaskForm
          onAdd={title => {
            const id = `custom-${nextCustomId.current++}`
            update({
              customTasks: [
                ...customTasks,
                { id, title, repeat: NEW_TASK_REPEAT },
              ],
            })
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
        <Box
          sx={{
            // Match the modal body gutters so sections span its full width.
            alignSelf: 'center',
            width: { xs: 'calc(100% + 32px)', sm: 'calc(100% + 48px)' },
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          <ImportAssignmentFields {...fieldProps} />
          <ImportDestinationFields workspace={workspace} />
          <ImportLabelFields
            itemAsLabel={setup.nameAsLabel}
            showItemAsLabel={isTemplateNamed(template, setup)}
            onItemAsLabelChange={nameAsLabel => update({ nameAsLabel })}
            labels={labels}
            selected={setup.labels}
            onChange={next => update({ labels: next })}
            onAddNew={() => setAddingLabel(true)}
          />
        </Box>
      )}
      <Typography level='body-xs' textColor='text.tertiary'>
        {t('templateLibrary.setupNote')}
      </Typography>
      {errorAlert}
      {addingLabel && (
        <LabelModal isOpen onClose={() => setAddingLabel(false)} />
      )}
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
              invalid ||
              workspace.loading ||
              workspace.failed ||
              workspace.sectionsLoading ||
              workspace.sectionsFailed
            }
            sx={{ minHeight: 44 }}
            onClick={start}
          >
            {t('templateLibrary.createTasks', { count })}
          </Button>
        </Stack>,
      )}
    </Stack>
  )
}

TemplateSetup.propTypes = {
  entryPoint: PropTypes.string.isRequired,
  footerContainer: PropTypes.object,
  onBack: PropTypes.func.isRequired,
  onBusyChange: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onViewTasks: PropTypes.func,
  setup: PropTypes.object.isRequired,
  template: PropTypes.object.isRequired,
  workspace: PropTypes.object.isRequired,
}
