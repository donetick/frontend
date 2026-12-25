import { Checklist } from '@mui/icons-material'
import { Box, Button, Container, FormHelperText, Textarea } from '@mui/joy'
import { useContext, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useBlocker,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'

import EmptyState from '../../components/common/EmptyState'
import KeyboardShortcutHint from '../../components/common/KeyboardShortcutHint'
import PageHeader from '../../components/PageHeader'
import { viewportMedia } from '../../constants/responsive'
import { usePageShortcutScope } from '../../contexts/KeyboardShortcutScopeContext'
import { usePaywall } from '../../contexts/PaywallContext'
import { TaskSidePaneContext } from '../../contexts/TaskSidePaneContext'
import { useShortcutTips } from '../../hooks/useShortcutTips'
import { useChore, useCreateChore } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { isKeyClaimed, isTextField } from '../../utils/keyboardTarget'
import {
  readNewTaskDefaults,
  readSelectedProjectId,
  saveNewTaskDefaults,
} from '../../utils/NewTaskDefaults'
import { getSafeBottom } from '../../utils/SafeAreaUtils'
import {
  copyTask,
  namedSubTasks,
  newTask,
  toTaskRequest,
} from '../../utils/TaskDraft'
import { generateUUID } from '../../utils/UUID'
import LoadingComponent from '../components/Loading'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import { useProjects } from '../Projects/ProjectQueries'
import ActionBar, { ACTION_BAR_CLEARANCE } from './detail/ActionBar'
import DraftDescription from './detail/DraftDescription'
import TaskAddOptions from './detail/TaskAddOptions'
import TaskChips from './detail/TaskChips'
import TaskFacts from './detail/TaskFacts'
import TaskFiles from './detail/TaskFiles'
import TaskSheets from './detail/TaskSheets'
import TaskSubTasks from './detail/TaskSubTasks'
import { useTaskDraft } from './detail/useTaskDraft'
import { useTaskFiles } from './detail/useTaskFiles'

/**
 * A new task, laid out like the page it will become. Nothing is saved until
 * Create, so every change just updates the draft. `started` is a draft begun in
 * Quick Add: `{ attachments, draftId, source, task }`.
 */
const TaskDraftForm = ({
  initial: initialTask,
  isCopy,
  performers,
  projects,
  started,
  userId,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const navigate = useNavigate()
  const { isPlanKnown, isPlus } = usePaywall()
  const { showError, showSuccess } = useNotification()
  const createChore = useCreateChore()
  const isShortcutActive = usePageShortcutScope()
  const isInPane = useContext(TaskSidePaneContext)
  // Files already uploaded in Quick Add are stored under its draft id.
  const [draftId] = useState(() => started?.draftId || generateUUID())
  // Later refetches must not change what counts as edited. Coming from Quick
  // Add this is still the blank task, so leaving warns about what was typed.
  const [initial] = useState(initialTask)
  const { latest, save, task } = useTaskDraft(started?.task || initial)
  const [attachments, setAttachments] = useState(started?.attachments || [])
  const [sheet, setSheet] = useState(null)
  const [nameMissing, setNameMissing] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [defaults, setDefaults] = useState(readNewTaskDefaults)
  const nameRef = useRef(null)
  const flushSubTask = useRef(null)
  const done = useRef(false)

  const files = useTaskFiles({
    draftId,
    onAdded: file => setAttachments(previous => [...previous, file]),
    onRemoved: file =>
      setAttachments(previous =>
        previous.filter(item => item.file_path !== file.file_path),
      ),
  })

  const isDirty = () =>
    !done.current &&
    (attachments.length > 0 ||
      JSON.stringify(latest.current) !== JSON.stringify(initial))
  const isDirtyRef = useRef(isDirty)
  isDirtyRef.current = isDirty

  useEffect(() => {
    const protect = event => {
      if (!isDirtyRef.current()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [])
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirtyRef.current() &&
      // Quick Add opened over this page can hand over a draft that replaces it.
      (currentLocation.pathname !== nextLocation.pathname ||
        Boolean(nextLocation.state?.draft)),
  )

  const create = async () => {
    if (createChore.isPending || files.uploading) return
    flushSubTask.current?.()
    const draft = latest.current
    if (!draft.name.trim()) {
      setNameMissing(true)
      nameRef.current?.focus()
      return
    }
    try {
      const created = await createChore.mutateAsync({
        ...toTaskRequest(
          {
            ...draft,
            name: draft.name.trim(),
            subTasks: namedSubTasks(draft.subTasks),
          },
          { isPlus: isPlus || !isPlanKnown },
        ),
        draftId,
        source: isCopy ? 'clone' : started?.source || 'full_page',
      })
      done.current = true
      const openTask = () => navigate(`/chores/${created.id}`)
      showSuccess(
        created?._pendingCreate || created?.res?._pendingCreate
          ? {
              title: t('choreEdit.savedOfflineTitle'),
              message: t('choreEdit.savedOfflineMessage'),
            }
          : {
              action: { label: t('addTask.open'), onClick: openTask },
              message: t('taskPage.create.created'),
            },
      )
      // Going back must not bring up a draft that is now a task.
      navigate('/chores', { replace: Boolean(started) })
    } catch (error) {
      showError({
        title: t('choreEdit.saveFailedTitle'),
        message: error?.isServerMessage
          ? error.message
          : t('choreEdit.saveFailedMessage'),
      })
    }
  }

  const cancel = () => navigate('/chores')
  const actions = useRef({})
  actions.current = { cancel, create }
  useShortcutTips(
    () => [
      { label: t('choreEdit.create'), shortcut: 'Enter' },
      // In the side pane, the pane lists its own Esc.
      !isInPane && {
        label: t('common:cancel'),
        shortcut: 'Esc',
        withCmd: false,
      },
    ],
    isShortcutActive,
  )
  useEffect(() => {
    const handleKeyDown = event => {
      if (!isShortcutActive || event.repeat) return
      if (event.key === 'Escape') {
        if (event.isComposing || event.defaultPrevented) return
        // The first Esc only leaves the field being typed in.
        if (isTextField(event.target)) event.target.blur()
        else if (!isKeyClaimed(event)) actions.current.cancel()
        return
      }
      if (!event.ctrlKey && !event.metaKey) return
      setShowShortcuts(true)
      if (event.key === 'Enter') {
        event.preventDefault()
        actions.current.create()
      }
    }
    const handleKeyUp = event => {
      if (['Control', 'Meta'].includes(event.key)) setShowShortcuts(false)
    }
    // Switching windows with Cmd/Ctrl held never sends its keyup here.
    const hideHints = () => setShowShortcuts(false)
    window.addEventListener('blur', hideHints)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('blur', hideHints)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [isShortcutActive])

  // Offered only once this task differs from what new tasks start with.
  const assignment = task.assignees.map(person => ({ userId: person.userId }))
  const standard = newTask({ defaults, userId })
  const sameIds = (a, b) =>
    JSON.stringify(a.map(person => person.userId)) ===
    JSON.stringify(b.map(person => person.userId))
  const privacyIsOwn = !task.project?.isPrivate
  const canSaveDefault =
    !isCopy &&
    (!sameIds(assignment, standard.assignees) ||
      (privacyIsOwn && Boolean(task.isPrivate) !== standard.isPrivate))
  const saveDefault = () => {
    const next = {
      anyone: assignment.length === 0,
      assignees: assignment,
      isPrivate: privacyIsOwn ? Boolean(task.isPrivate) : defaults.isPrivate,
    }
    saveNewTaskDefaults(next)
    setDefaults(next)
    showSuccess({ message: t('taskPage.create.defaultSaved') })
  }

  return (
    <Container
      maxWidth='sm'
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflowX: 'clip',
        width: '100%',
        [viewportMedia.mobile]: { pb: getSafeBottom(ACTION_BAR_CLEARANCE) },
      }}
    >
      <PageHeader />

      <Box component='header' sx={{ mb: 1, mt: 1 }}>
        <Textarea
          autoFocus
          variant='plain'
          error={nameMissing}
          maxRows={6}
          placeholder={t('taskEditor.whatNeedsToBeDone')}
          value={task.name}
          onChange={event => {
            setNameMissing(false)
            save({ name: event.target.value.replace(/\n/g, ' ') })
          }}
          onKeyDown={event => {
            if (
              event.key === 'Enter' &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              event.target.blur()
            }
          }}
          slotProps={{
            textarea: {
              'aria-label': t('taskEditor.taskName2'),
              'aria-required': true,
              enterKeyHint: 'done',
              ref: nameRef,
            },
          }}
          // Reads as the heading it becomes, with EditableTitle's bleed and tint.
          sx={{
            '--Textarea-focusedThickness': '0px',
            '--Textarea-minHeight': '0px',
            '--Textarea-paddingBlock': '4px',
            '--Textarea-paddingInline': '8px',
            '--Textarea-placeholderColor': 'var(--joy-palette-text-tertiary)',
            '--Textarea-placeholderOpacity': 1,
            bgcolor: 'transparent',
            mx: -1,
            my: -0.5,
            typography: 'h3',
            '&:focus-within': { bgcolor: 'background.level1' },
            '@media (hover: hover)': {
              '&:hover': { bgcolor: 'background.level1' },
            },
          }}
        />
        {nameMissing && (
          <FormHelperText role='alert' sx={{ color: 'danger.plainColor' }}>
            {t('choreView.titleRequired')}
          </FormHelperText>
        )}
        <TaskChips canEdit task={task} onOpen={setSheet} />
      </Box>

      <TaskFacts
        canEdit
        chore={task}
        currentUserId={userId}
        performers={performers}
        showProject
        onOpen={setSheet}
      />

      <Box component='section' sx={{ mt: 2 }}>
        <DraftDescription
          draftId={draftId}
          value={task.description}
          onChange={description => save({ description })}
        />
      </Box>

      <TaskSubTasks
        canEdit
        flushRef={flushSubTask}
        subTasks={task.subTasks || []}
        onSave={save}
      />

      <TaskFiles attachments={attachments} canEdit onRemove={files.remove} />

      <TaskAddOptions
        files={files}
        canAddProject={projects.length > 0}
        task={task}
        onOpen={setSheet}
      />

      {canSaveDefault && (
        <Button
          variant='plain'
          color='neutral'
          onClick={saveDefault}
          sx={{
            alignSelf: 'flex-start',
            fontWeight: 'md',
            minHeight: 44,
            mt: 1,
            mx: -1,
            px: 1,
          }}
        >
          {t('taskPage.create.useDefault')}
        </Button>
      )}

      <ActionBar>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            size='lg'
            variant='plain'
            color='neutral'
            disabled={createChore.isPending}
            onClick={cancel}
          >
            {t('common:cancel')}
          </Button>
          <Button
            size='lg'
            loading={createChore.isPending}
            disabled={files.uploading}
            onClick={create}
            sx={{ flex: 1 }}
          >
            {t('choreEdit.create')}
            <KeyboardShortcutHint
              corner
              shortcut='Enter'
              show={showShortcuts}
            />
          </Button>
        </Box>
      </ActionBar>

      <TaskSheets
        currentUserId={userId}
        performers={performers}
        projects={projects}
        sheet={sheet}
        task={task}
        onClose={() => setSheet(null)}
        onInvite={() => {
          setSheet(null)
          navigate('/settings/circle')
        }}
        onSave={save}
      />
      <ConfirmationModal
        config={{
          cancelText: t('taskEditor.keepEditing'),
          color: 'danger',
          confirmText: t('taskEditor.discardConfirm'),
          isOpen: blocker.state === 'blocked',
          message: t('taskEditor.discardMessage'),
          onClose: confirmed =>
            confirmed ? blocker.proceed() : blocker.reset(),
          title: t('taskEditor.discardTitle'),
        }}
      />
    </Container>
  )
}

/**
 * `/chores/create`, or `?from=<id>` to start from a copy of a task. Quick Add
 * hands over its draft in the location state.
 */
const CreateTask = () => {
  const { t } = useTranslation('chores')
  const [searchParams] = useSearchParams()
  const started = useLocation().state?.draft
  const sourceId = searchParams.get('from')
  const source = useChore(sourceId)
  const { data: userProfile } = useUserProfile()
  const { data: members, isLoading: membersLoading } = useCircleMembers()
  const { data: projects = [], isLoading: projectsLoading } = useProjects()

  if (sourceId && source.isError) {
    return (
      <Container maxWidth='sm'>
        <EmptyState
          variant='error'
          fullHeight
          icon={<Checklist />}
          title={t('choreView.notFoundTitle')}
          description={t('taskPage.create.copyFailed')}
          primaryAction={{ label: t('archived.backToTasks'), to: '/chores' }}
        />
      </Container>
    )
  }
  if (
    !userProfile?.id ||
    membersLoading ||
    projectsLoading ||
    // The list's copy of a task lacks its description and steps.
    (sourceId && (!source.data || source.isPlaceholderData))
  ) {
    return <LoadingComponent />
  }

  const projectId = started ? started.task.projectId : readSelectedProjectId()
  const initial = sourceId
    ? copyTask(
        source.data.res,
        t('taskPage.create.copyOf', { name: source.data.res.name }),
      )
    : newTask({
        defaults: readNewTaskDefaults(),
        project: projects.find(project => project.id === projectId),
        userId: userProfile.id,
      })

  return (
    <TaskDraftForm
      initial={initial}
      isCopy={Boolean(sourceId)}
      performers={members?.res || []}
      projects={projects}
      started={started}
      userId={userProfile.id}
    />
  )
}

// Opening this page from itself keeps the path; a new key starts it blank.
const CreateTaskRoute = () => {
  const location = useLocation()
  return <CreateTask key={location.key} />
}

export default CreateTaskRoute
