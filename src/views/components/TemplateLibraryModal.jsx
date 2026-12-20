import {
  Add,
  ArrowBack,
  ArrowForward,
  Check,
  Clear,
  ExpandMore,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  Input,
  Option,
  Select,
  Stack,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import NumberInput from '../../components/common/NumberInput'
import {
  capabilityTaskIndexes,
  isTemplateCategory,
  templateCapabilities,
  templateImportText,
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import BulkTaskImportModal from './BulkTaskImportModal'
import TemplateBrowser from './TemplateBrowser'
import TemplateFlowSteps from './TemplateFlowSteps'

const repeatUnits = ['day', 'week', 'month', 'year']

// Collapsed to a single button by default; opening it reveals and focuses the
// title field. Custom tasks are this-session-only: they ride along to the
// next step but never touch the template data, so a fresh key per template
// resets this form instead of carrying state across templates.
function AddCustomTaskForm({ onAdd }) {
  const { t } = useTranslation('chores')
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [count, setCount] = useState(1)
  const [unit, setUnit] = useState('month')
  const titleRef = useRef(null)

  const close = () => {
    setOpen(false)
    setTitle('')
    setCount(1)
    setUnit('month')
  }
  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({
      title: trimmed,
      repeat: `every ${count} ${unit}${count === 1 ? '' : 's'}`,
    })
    setTitle('')
    setCount(1)
    setUnit('month')
    titleRef.current?.focus()
  }

  if (!open) {
    return (
      <Button
        size='sm'
        variant='plain'
        startDecorator={<Add />}
        sx={{ alignSelf: 'flex-start' }}
        onClick={() => setOpen(true)}
      >
        {t('templateLibrary.addCustomTask')}
      </Button>
    )
  }

  return (
    <Stack spacing={1}>
      <Input
        slotProps={{
          input: {
            ref: titleRef,
            'aria-label': t('templateLibrary.customTaskPlaceholder'),
          },
        }}
        value={title}
        onChange={event => setTitle(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            submit()
          } else if (event.key === 'Escape') {
            close()
          }
        }}
        placeholder={t('templateLibrary.customTaskPlaceholder')}
        size='sm'
        autoFocus
      />
      <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
        <Typography level='body-sm' sx={{ flexShrink: 0 }}>
          {t('templateLibrary.every')}
        </Typography>
        <NumberInput
          value={count}
          min={1}
          onValueChange={value => {
            if (Number.isSafeInteger(value) && value >= 1) setCount(value)
          }}
          slotProps={{
            input: {
              'aria-label': t('templateLibrary.intervalFor', {
                name: title || t('templateLibrary.addCustomTask'),
              }),
            },
          }}
          size='sm'
          sx={{ width: 80, flexShrink: 0 }}
        />
        <Select
          size='sm'
          aria-label={t('templateLibrary.unitFor', {
            name: title || t('templateLibrary.addCustomTask'),
          })}
          value={unit}
          onChange={(_, value) => {
            if (value) setUnit(value)
          }}
          sx={{ flex: 1, minWidth: 0 }}
        >
          {repeatUnits.map(value => (
            <Option key={value} value={value}>
              {t(`templateLibrary.units.${value}`, { count })}
            </Option>
          ))}
        </Select>
      </Stack>
      <Stack direction='row' spacing={1}>
        <Button
          size='sm'
          variant='solid'
          startDecorator={<Add />}
          disabled={!title.trim()}
          onClick={submit}
        >
          {t('templateLibrary.confirmAddCustomTask')}
        </Button>
        <Button size='sm' variant='plain' color='neutral' onClick={close}>
          {t('templateLibrary.cancel')}
        </Button>
      </Stack>
    </Stack>
  )
}
AddCustomTaskForm.propTypes = { onAdd: PropTypes.func.isRequired }

export default function TemplateLibraryModal({
  entryPoint = 'unknown',
  initialCategory = 'all',
  initialQuery = '',
  onClose,
}) {
  const { t } = useTranslation('chores')
  const { ResponsiveModal } = useResponsiveModal()
  const [query, setQuery] = useState(initialQuery)
  const [category, setCategory] = useState(
    isTemplateCategory(initialCategory) ? initialCategory : 'all',
  )
  const [browsingMore, setBrowsingMore] = useState(false)
  const [selected, setSelected] = useState(null)
  const [selectedTasks, setSelectedTasks] = useState([])
  const [enabled, setEnabled] = useState([])
  const [customTasks, setCustomTasks] = useState([])
  const [importText, setImportText] = useState(null)
  // The row to put people back on when they return from a preview.
  const [openedFrom, setOpenedFrom] = useState(null)
  const contentRef = useRef(null)
  const selectionId = selected?.id
  useEffect(() => {
    // TemplateBrowser restores its own position when coming back to it.
    if (!selectionId && openedFrom) return
    contentRef.current?.focus({ preventScroll: true })
    contentRef.current?.scrollIntoView({ block: 'start' })
  }, [selectionId, importText, openedFrom])
  // Which surface sent people here is the whole question behind the library's
  // placement, so it is recorded once per opening and carried onto the
  // selection and hand-off events for a per-entry-point funnel.
  useEffect(() => {
    track('template_library_opened', { entry_point: entryPoint })
  }, [entryPoint])
  const capabilities = selected ? templateCapabilities(selected) : []
  const visible = selected ? visibleTaskIndexes(selected, enabled) : []
  const allSelected =
    visible.length > 0 && visible.every(index => selectedTasks.includes(index))
  const openTemplate = (template, rowKey) => {
    setOpenedFrom(rowKey)
    setSelected(template)
    setEnabled([])
    setSelectedTasks(visibleTaskIndexes(template))
    setCustomTasks([])
    track('template_selected', {
      entry_point: entryPoint,
      template_id: template.id,
      category: template.category,
    })
  }
  const addCustomTask = task => {
    setCustomTasks(previous => [...previous, task])
  }
  const removeCustomTask = index => {
    setCustomTasks(previous => previous.filter((_, i) => i !== index))
  }
  // Enabling a capability adds its tasks pre-checked; disabling withdraws them
  // so a hidden task can never be carried into the import.
  const toggleCapability = capability => {
    const indexes = capabilityTaskIndexes(selected, capability)
    const on = !enabled.includes(capability)
    setEnabled(
      on ? [...enabled, capability] : enabled.filter(id => id !== capability),
    )
    setSelectedTasks(previous =>
      on
        ? [...previous, ...indexes.filter(index => !previous.includes(index))]
        : previous.filter(index => !indexes.includes(index)),
    )
  }
  if (importText) {
    return (
      <BulkTaskImportModal
        initialTemplate={importText}
        templateTitle={selected.name}
        onBack={() => setImportText(null)}
        onClose={onClose}
        onImportComplete={count =>
          track('template_import_completed', {
            entry_point: entryPoint,
            template_id: selected.id,
            task_count: count,
          })
        }
      />
    )
  }

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      size={selected ? 'lg' : 'xl'}
      fullWidth
      mobilePresentation='fullscreen'
      title={selected?.name ?? t('templateLibrary.title')}
      footer={
        selected ? (
          <Stack
            direction='row'
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Button
              variant='outlined'
              color='neutral'
              startDecorator={<ArrowBack />}
              aria-label={t('templateLibrary.back')}
              onClick={() => setSelected(null)}
              sx={{ minHeight: 44 }}
            >
              {t('common:back')}
            </Button>
            <Button
              disabled={!selectedTasks.length && !customTasks.length}
              sx={{ minHeight: 44 }}
              endDecorator={<ArrowForward />}
              onClick={() => {
                track('template_import_started', {
                  entry_point: entryPoint,
                  template_id: selected.id,
                  task_count: selectedTasks.length + customTasks.length,
                  custom_task_count: customTasks.length,
                })
                setImportText(
                  templateImportText(selected, selectedTasks, customTasks),
                )
              }}
            >
              {t('templateLibrary.continue')}
            </Button>
          </Stack>
        ) : undefined
      }
    >
      <Stack
        ref={contentRef}
        tabIndex={-1}
        spacing={2}
        sx={{ outline: 'none' }}
      >
        {selected ? (
          <>
            <TemplateFlowSteps active={0} />
            <Typography level='body-sm' textColor='text.secondary'>
              {selected.description}
            </Typography>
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
                  {capabilities.map(capability => (
                    <Chip
                      key={capability.id}
                      variant={
                        enabled.includes(capability.id) ? 'soft' : 'outlined'
                      }
                      color={
                        enabled.includes(capability.id) ? 'primary' : 'neutral'
                      }
                      startDecorator={
                        enabled.includes(capability.id) ? <Check /> : <Add />
                      }
                      title={capability.description}
                      sx={{ minHeight: 44, whiteSpace: 'normal' }}
                      onClick={() => toggleCapability(capability.id)}
                      slotProps={{
                        action: {
                          'aria-pressed': enabled.includes(capability.id),
                        },
                      }}
                    >
                      {capability.label}
                    </Chip>
                  ))}
                </Box>
              </Box>
            )}
            <Stack
              direction='row'
              sx={{ justifyContent: 'space-between', alignItems: 'center' }}
            >
              <Typography level='body-sm' aria-live='polite'>
                {t('templateLibrary.selectedCount', {
                  count: selectedTasks.length + customTasks.length,
                })}
              </Typography>
              <Button
                size='sm'
                variant='plain'
                sx={{ minHeight: 44 }}
                onClick={() => setSelectedTasks(allSelected ? [] : visible)}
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
                borderBlock: '1px solid',
                borderColor: 'divider',
                '& > li + li': {
                  borderTop: '1px solid',
                  borderColor: 'divider',
                },
              }}
            >
              {visible.map(index => {
                const task = selected.document.tasks[index]
                return (
                  <Box component='li' key={index}>
                    {/* The cadence stays outside the label so the checkbox's
                        accessible name is just the task title. */}
                    <Stack
                      direction='row'
                      spacing={1}
                      sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        position: 'relative',
                        minHeight: 44,
                        py: 0.75,
                      }}
                    >
                      <Checkbox
                        overlay
                        size='sm'
                        label={templateTaskTitle(task)}
                        slotProps={{
                          input: {
                            'aria-describedby': `template-repeat-${index}`,
                          },
                        }}
                        checked={selectedTasks.includes(index)}
                        onChange={event =>
                          setSelectedTasks(previous =>
                            event.target.checked
                              ? [...previous, index]
                              : previous.filter(value => value !== index),
                          )
                        }
                        sx={{ fontWeight: 500, minWidth: 0 }}
                      />
                      <Typography
                        level='body-xs'
                        id={`template-repeat-${index}`}
                        textColor='text.secondary'
                        sx={{
                          textAlign: 'end',
                          flexShrink: 0,
                          maxWidth: '40%',
                        }}
                      >
                        {task.repeat}
                      </Typography>
                    </Stack>
                    {task.subtasks?.length > 0 && (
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
                            'details[open] > & svg': {
                              transform: 'rotate(180deg)',
                            },
                          }}
                        >
                          {t('templateLibrary.subtaskCount', {
                            count: task.subtasks.length,
                          })}
                        </Typography>
                        <Box component='ul' sx={{ mt: 0, mb: 1, ps: 2.5 }}>
                          {task.subtasks.map(title => (
                            <Typography
                              component='li'
                              level='body-sm'
                              key={title}
                            >
                              {title}
                            </Typography>
                          ))}
                        </Box>
                      </Box>
                    )}
                  </Box>
                )
              })}
              {customTasks.map((task, index) => (
                <Box component='li' key={`custom-${index}`}>
                  <Stack
                    direction='row'
                    spacing={1}
                    sx={{
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 44,
                    }}
                  >
                    <Typography
                      level='body-sm'
                      sx={{
                        fontWeight: 500,
                        minWidth: 0,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {task.title}
                    </Typography>
                    <Stack
                      direction='row'
                      spacing={0.5}
                      sx={{
                        alignItems: 'center',
                        flexShrink: 0,
                        maxWidth: '50%',
                      }}
                    >
                      <Typography level='body-xs' textColor='text.secondary'>
                        {task.repeat}
                      </Typography>
                      <IconButton
                        size='sm'
                        variant='plain'
                        color='neutral'
                        aria-label={t('templateLibrary.removeCustomTask', {
                          title: task.title,
                        })}
                        onClick={() => removeCustomTask(index)}
                      >
                        <Clear />
                      </IconButton>
                    </Stack>
                  </Stack>
                </Box>
              ))}
            </Box>
            <AddCustomTaskForm key={selected.id} onAdd={addCustomTask} />
            <Typography level='body-xs' textColor='text.tertiary'>
              {t('templateLibrary.scheduleNote')}
            </Typography>
          </>
        ) : (
          <TemplateBrowser
            browsingMore={browsingMore}
            category={category}
            entryPoint={entryPoint}
            query={query}
            returnTo={openedFrom}
            onCategoryChange={setCategory}
            onQueryChange={setQuery}
            onSelect={openTemplate}
            onToggleBrowse={() => setBrowsingMore(value => !value)}
          />
        )}
      </Stack>
    </ResponsiveModal>
  )
}

TemplateLibraryModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  entryPoint: PropTypes.string,
  initialQuery: PropTypes.string,
  initialCategory: PropTypes.string,
}
