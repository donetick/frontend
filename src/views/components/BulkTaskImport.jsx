import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  FormControl,
  FormLabel,
  LinearProgress,
  Option,
  Select,
  Stack,
  Textarea,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useImportAssignment } from '../../hooks/useImportAssignment'
import { useTaskImportRun } from '../../hooks/useTaskImportRun'
import {
  MAX_IMPORT_BYTES,
  parseTaskImportDocument,
  resolveImportLabels,
  resolveTaskImport,
} from '../../utils/taskImport/parseTaskImport'
import { describeRepeat } from '../ChoreEdit/detail/describeRepeat'
import LabelModal from '../Modals/Inputs/LabelModal'
import ImportAssignmentFields from './ImportAssignmentFields'
import ImportDestinationFields from './ImportDestinationFields'
import ImportLabelFields from './ImportLabelFields'
import ImportSuccess from './ImportSuccess'
import TemplatePersonalization from './TemplatePersonalization'

const createExampleTemplate = t => {
  const item = '{{ vacuum }}'
  return JSON.stringify(
    {
      format: 'donetick',
      version: 2,
      title: t('bulkImport.exampleText.title'),
      inputs: [{ name: 'vacuum', label: t('bulkImport.exampleText.input') }],
      labels: [item, t('bulkImport.exampleText.label')],
      tasks: [
        {
          title: t('bulkImport.exampleText.cleanFilter', { item }),
          description: t('bulkImport.exampleText.cleanDescription'),
          priority: 'P2',
          subtasks: [
            t('bulkImport.exampleText.rinse'),
            t('bulkImport.exampleText.dry'),
          ],
          repeat: 'every month',
        },
        {
          title: t('bulkImport.exampleText.changeFilter', { item }),
          repeat: 'every 6 months',
        },
        {
          title: t('bulkImport.exampleText.removeBag', { item }),
          repeat: 'every 2 weeks',
        },
      ],
    },
    null,
    2,
  )
}

const defaultValues = inputs =>
  Object.fromEntries(inputs.map(input => [input.name, input.default]))

export default function BulkTaskImport({
  footerContainer,
  onBusyChange,
  onClose,
  workspace,
}) {
  const { t } = useTranslation('chores')
  const { fmt } = useLocalization()
  const {
    destinationSummary,
    labels,
    members,
    projectId,
    sectionId,
    userProfile,
  } = workspace
  const configurationPending =
    workspace.sectionsLoading || workspace.sectionsFailed
  const [format, setFormat] = useState('template')
  const [text, setText] = useState('')
  const [template, setTemplate] = useState(null)
  const [instances, setInstances] = useState([{}])
  const [review, setReview] = useState(null)
  const [createMissing, setCreateMissing] = useState(false)
  const {
    assignment,
    fieldProps,
    invalid: assignmentInvalid,
    nameOf,
    summary: assignmentSummary,
  } = useImportAssignment({ members, userId: userProfile?.id })
  const { busy, completed, error, queued, reset, results, run, setError } =
    useTaskImportRun({ labels, onBusyChange })
  const stageRef = useRef(null)
  const fileInput = useRef(null)
  const [labelMap, setLabelMap] = useState({})
  const [selectedLabels, setSelectedLabels] = useState([])
  const [addLabelModalOpen, setAddLabelModalOpen] = useState(false)
  const footer = content =>
    footerContainer ? createPortal(content, footerContainer) : content
  const inputs = template?.inputs ?? []
  // Instances only exist for templates that declare inputs; everything else
  // resolves as a single unparameterised set.
  const collecting = Boolean(template) && !review && inputs.length > 0
  const grouped = inputs.length > 0 && instances.length > 1
  let resolution = { missing: [], resolved: new Map() }
  let labelError = ''
  if (review) {
    try {
      resolution = resolveImportLabels(review.tasks, labels)
    } catch (cause) {
      labelError = cause.message
    }
  }

  const setName = instance => {
    const value = String(instances[instance]?.[inputs[0]?.name] ?? '').trim()
    return value || t('bulkImport.set', { number: instance + 1 })
  }

  const readTemplate = () => {
    const parsed = parseTaskImportDocument(text, { format })
    setTemplate(parsed)
    reset()
    setLabelMap({})
    if (parsed.errors.length || !parsed.inputs.length) {
      setInstances([{}])
      setReview(resolveTaskImport(parsed))
      return
    }
    setInstances([defaultValues(parsed.inputs)])
    setReview(null)
  }

  const missingInputs = inputs.some(
    input =>
      input.required &&
      instances.some(values => !String(values[input.name] ?? '').trim()),
  )

  const preview = () => {
    if (missingInputs || assignmentInvalid || configurationPending) return
    setReview(resolveTaskImport(template, { instances }))
    reset()
    setLabelMap({})
  }

  const setValue = (instance, name, value) =>
    setInstances(previous =>
      previous.map((values, index) =>
        index === instance ? { ...values, [name]: value } : values,
      ),
    )

  const readFile = async event => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (file.size > MAX_IMPORT_BYTES)
        throw new Error(t('bulkImport.tooLarge'))
      setText(await file.text())
      setTemplate(null)
      setReview(null)
      setError('')
    } catch (cause) {
      setError(cause.message)
    }
    event.target.value = ''
  }

  const importTasks = () => {
    if (assignmentInvalid || configurationPending) return
    run({
      tasks: review.tasks,
      context: { userId: userProfile?.id, projectId, sectionId, assignment },
      createMissing,
      extraLabelIds: selectedLabels.map(label => label.id),
      labelMap,
    })
  }

  const issueText = issue => {
    // Only name the set when more than one exists; a plain import reads better
    // without it.
    const set =
      grouped && issue.instance !== null ? setName(issue.instance) : null
    if (set && issue.row)
      return t('bulkImport.setRowError', {
        set,
        row: issue.row,
        message: issue.message,
      })
    if (set) return t('bulkImport.setError', { set, message: issue.message })
    if (issue.row)
      return t('bulkImport.rowError', {
        row: issue.row,
        message: issue.message,
      })
    return issue.message
  }

  const allDone =
    review?.tasks.length > 0 && completed === review.tasks.length && !busy
  const stage = allDone
    ? 'done'
    : review
      ? 'review'
      : template
        ? 'personalize'
        : 'source'
  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true })
    stageRef.current?.scrollIntoView({ block: 'start' })
  }, [stage])

  if (allDone) {
    return (
      <Box ref={stageRef} tabIndex={-1} sx={{ outline: 'none' }}>
        <ImportSuccess
          count={completed}
          queued={queued}
          destination={destinationSummary}
        />
        {footer(
          <Button fullWidth onClick={onClose}>
            {t('templateLibrary.done')}
          </Button>,
        )}
      </Box>
    )
  }

  const locked = busy || completed > 0
  const settings = (
    <>
      <ImportDestinationFields
        workspace={workspace}
        disabled={locked}
        defaultOpen
      />
      <ImportAssignmentFields {...fieldProps} disabled={locked} />
      <ImportLabelFields
        disabled={locked}
        labels={labels}
        selected={selectedLabels}
        onChange={setSelectedLabels}
        onAddNew={() => setAddLabelModalOpen(true)}
      />
    </>
  )

  return (
    <>
      <Stack
        ref={stageRef}
        tabIndex={-1}
        spacing={2.5}
        sx={{ outline: 'none' }}
      >
        <Typography level='body-sm'>{t('bulkImport.hint')}</Typography>
        {!template && (
          <>
            <Select
              value={format}
              onChange={(_, value) => setFormat(value)}
              aria-label={t('bulkImport.format')}
            >
              <Option value='template'>{t('bulkImport.template')}</Option>
              <Option value='lines'>{t('bulkImport.lines')}</Option>
            </Select>
            <Textarea
              minRows={10}
              maxRows={18}
              value={text}
              onChange={event => setText(event.target.value)}
              placeholder={
                format === 'template'
                  ? createExampleTemplate(t)
                  : t('bulkImport.linesExample')
              }
              slotProps={{ textarea: { 'aria-label': t('bulkImport.input') } }}
            />
            <input
              hidden
              ref={fileInput}
              type='file'
              accept='.json,.txt,text/plain,application/json'
              onChange={readFile}
            />
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button
                variant='outlined'
                onClick={() => fileInput.current?.click()}
              >
                {t('bulkImport.upload')}
              </Button>
              <Button
                variant='plain'
                onClick={() => {
                  setFormat('template')
                  setText(createExampleTemplate(t))
                }}
              >
                {t('bulkImport.example')}
              </Button>
              <Button onClick={readTemplate} disabled={!text.trim()}>
                {t('bulkImport.continue')}
              </Button>
            </Box>
          </>
        )}
        {error && <Alert color='danger'>{error}</Alert>}
        {collecting && (
          <>
            <TemplatePersonalization
              instances={instances}
              template={template}
              onInstancesChange={setInstances}
              onValueChange={setValue}
            >
              {settings}
            </TemplatePersonalization>
            <Button
              variant='plain'
              onClick={() => {
                setTemplate(null)
                setReview(null)
              }}
            >
              {t('bulkImport.edit')}
            </Button>
            {footer(
              <Stack
                direction='row'
                spacing={1}
                sx={{ justifyContent: 'space-between' }}
              >
                <Button
                  variant='outlined'
                  color='neutral'
                  onClick={onClose}
                  sx={{ minHeight: 44 }}
                >
                  {t('common:cancel')}
                </Button>
                <Button
                  onClick={preview}
                  disabled={
                    missingInputs || assignmentInvalid || configurationPending
                  }
                  sx={{ minHeight: 44 }}
                >
                  {t('bulkImport.preview')}
                </Button>
              </Stack>,
            )}
          </>
        )}
        {review && (
          <>
            {review.errors.map((issue, index) => (
              <Alert color='danger' key={index}>
                {issueText(issue)}
              </Alert>
            ))}
            {labelError && <Alert color='danger'>{labelError}</Alert>}
            {!inputs.length && !completed && settings}
            <Card variant='soft' sx={{ gap: 1 }}>
              {destinationSummary && (
                <Box>
                  <Typography level='body-xs'>
                    {t('templateLibrary.destination')}
                  </Typography>
                  <Typography level='title-sm'>{destinationSummary}</Typography>
                </Box>
              )}
              <Box>
                <Typography level='body-xs'>
                  {t('bulkImport.assignmentTitle')}
                </Typography>
                <Typography level='title-sm'>{assignmentSummary}</Typography>
                {!assignment.anyone && assignment.userIds.length > 1 && (
                  <Typography level='body-sm'>
                    {t(`advancedOptions.strategy.${assignment.strategy}`)} ·{' '}
                    {t('templateLibrary.startsWith', {
                      name: nameOf(assignment.assignedTo),
                    })}
                  </Typography>
                )}
              </Box>
              {selectedLabels.length > 0 && (
                <Box>
                  <Typography level='body-xs'>
                    {t('bulkImport.labelsTitle')}
                  </Typography>
                  <Typography level='title-sm'>
                    {selectedLabels.map(label => label.name).join(', ')}
                  </Typography>
                </Box>
              )}
            </Card>
            <Typography level='title-md'>
              {t('templateLibrary.reviewCount', { count: review.tasks.length })}
            </Typography>
            <Typography level='body-xs' textColor='text.tertiary'>
              {t('bulkImport.defaults')}
            </Typography>
            {resolution.missing.length > 0 && (
              <>
                <Checkbox
                  label={t('bulkImport.createLabels')}
                  checked={createMissing}
                  disabled={locked}
                  onChange={event => setCreateMissing(event.target.checked)}
                />
                {resolution.missing.map(name => (
                  <FormControl key={name}>
                    <FormLabel>{name}</FormLabel>
                    <Select
                      value={labelMap[name] || ''}
                      placeholder={
                        createMissing
                          ? t('bulkImport.willCreate')
                          : t('bulkImport.mapLabel')
                      }
                      disabled={locked}
                      onChange={(_, value) =>
                        setLabelMap(previous => ({
                          ...previous,
                          [name]: value,
                        }))
                      }
                    >
                      <Option value=''>{t('bulkImport.unmapped')}</Option>
                      <Option value='skip'>{t('bulkImport.skipLabel')}</Option>
                      {labels.map(label => (
                        <Option key={label.id} value={String(label.id)}>
                          {label.name}
                        </Option>
                      ))}
                    </Select>
                  </FormControl>
                ))}
              </>
            )}
            <Stack spacing={1}>
              {review.tasks.map((task, index) => (
                <Box key={task.key}>
                  {grouped &&
                    review.tasks[index - 1]?.instance !== task.instance && (
                      <Typography level='title-sm' sx={{ mt: 1, mb: 0.5 }}>
                        {setName(task.instance)}
                      </Typography>
                    )}
                  <Box
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 'sm',
                      p: 1.5,
                    }}
                  >
                    <Typography level='title-sm' dir='auto'>
                      {task.title}
                    </Typography>
                    {task.description && (
                      <Typography
                        level='body-sm'
                        sx={{ whiteSpace: 'pre-wrap' }}
                      >
                        {task.description}
                      </Typography>
                    )}
                    <Typography level='body-sm'>
                      {[
                        task.priority > 0 && `P${task.priority}`,
                        task.repeat && describeRepeat(task.repeat, t),
                        task.dueDate && fmt.dateTime(task.dueDate),
                        task.labels.join(', '),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Typography>
                    {task.subtasks.length > 0 && (
                      <Box component='ul' sx={{ my: 1, pl: 3 }}>
                        {task.subtasks.map((title, position) => (
                          <Typography
                            component='li'
                            level='body-sm'
                            key={position}
                          >
                            {title}
                          </Typography>
                        ))}
                      </Box>
                    )}
                    {results[task.key] && (
                      <Typography
                        level='body-sm'
                        color={results[task.key].ok ? 'success' : 'danger'}
                      >
                        {results[task.key].ok
                          ? t(
                              results[task.key].queued
                                ? 'bulkImport.queued'
                                : 'bulkImport.created',
                            )
                          : results[task.key].message}
                      </Typography>
                    )}
                  </Box>
                </Box>
              ))}
            </Stack>
            {Object.values(results).some(result => !result.ok) && (
              <Alert color='warning'>{t('bulkImport.retryWarning')}</Alert>
            )}
            {(busy || Object.keys(results).length > 0) && (
              <Stack spacing={1} role='status'>
                <LinearProgress
                  determinate
                  value={
                    review.tasks.length
                      ? (completed / review.tasks.length) * 100
                      : 0
                  }
                />
                <Typography level='body-sm'>
                  {t('bulkImport.progress', {
                    completed,
                    count: review.tasks.length,
                  })}
                </Typography>
              </Stack>
            )}
            {footer(
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  justifyContent: 'space-between',
                }}
              >
                {!completed && (
                  <Button
                    variant='outlined'
                    color='neutral'
                    disabled={busy}
                    sx={{ minHeight: 44 }}
                    onClick={() => {
                      setReview(null)
                      if (!inputs.length) setTemplate(null)
                      reset()
                    }}
                  >
                    {t(
                      inputs.length
                        ? 'bulkImport.editValues'
                        : 'bulkImport.edit',
                    )}
                  </Button>
                )}
                <Button
                  loading={busy}
                  sx={{ minHeight: 44 }}
                  disabled={
                    !userProfile?.id ||
                    assignmentInvalid ||
                    configurationPending ||
                    review.errors.length > 0 ||
                    Boolean(labelError) ||
                    !review.tasks.length ||
                    completed === review.tasks.length ||
                    (!createMissing &&
                      resolution.missing.some(name => !labelMap[name]))
                  }
                  onClick={importTasks}
                >
                  {Object.keys(results).length
                    ? t('bulkImport.retry')
                    : t('bulkImport.import')}
                </Button>
              </Box>,
            )}
          </>
        )}
        {!template && (
          <Button variant='plain' disabled={busy} onClick={onClose}>
            {t('common:close')}
          </Button>
        )}
      </Stack>
      {addLabelModalOpen && (
        <LabelModal
          isOpen={addLabelModalOpen}
          onClose={() => setAddLabelModalOpen(false)}
        />
      )}
    </>
  )
}

BulkTaskImport.propTypes = {
  footerContainer: PropTypes.object,
  onBusyChange: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  workspace: PropTypes.object.isRequired,
}
