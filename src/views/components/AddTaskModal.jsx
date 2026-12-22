import {
  DocumentScanner,
  FolderOpen,
  KeyboardArrowDown,
  Mic,
  PhotoLibrary,
} from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import ActionMenu from '../../components/common/ActionMenu'
import KeyboardShortcutHint from '../../components/common/KeyboardShortcutHint'
import ModalActions from '../../components/common/ModalActions'
import { useModalShortcutScope } from '../../contexts/KeyboardShortcutScopeContext'
import { usePaywall } from '../../contexts/PaywallContext'
import { useQuickAddModalRegistration } from '../../contexts/QuickAddModalContext'
import { useDocumentScanner } from '../../hooks/useDocumentScanner'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { useShortcutTips } from '../../hooks/useShortcutTips'
import { useCreateChore } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { localAIService } from '../../service/LocalAIService'
import { useNotification } from '../../service/NotificationProvider'
import {
  fileToDataUrl,
  sharedItemToFile,
} from '../../service/ShareTargetService'
import { voiceInputService } from '../../service/VoiceInputService'
import LABEL_COLORS from '../../utils/Colors'
import { CreateLabel } from '../../utils/Fetcher'
import { imageSourceToFile } from '../../utils/FileConvert'
import { isPlusAccount } from '../../utils/Helpers'
import {
  readNewTaskDefaults,
  readSelectedProjectId,
} from '../../utils/NewTaskDefaults'
import { filterMembersForProject } from '../../utils/ProjectAccess'
import { getIconComponent } from '../../utils/ProjectIcons'
import {
  applyParsedText,
  photoDueDay,
  voiceOverrideFields,
} from '../../utils/QuickAddDraft'
import {
  getDefaultReminders,
  withDefaultReminders,
} from '../../utils/ReminderDefaults'
import {
  dueDateFields,
  namedSubTasks,
  newTask,
  toTaskRequest,
} from '../../utils/TaskDraft'
import { generateUUID } from '../../utils/UUID'
import DraftDescription from '../ChoreEdit/detail/DraftDescription'
import TaskFiles from '../ChoreEdit/detail/TaskFiles'
import TaskSheets, { SHEET } from '../ChoreEdit/detail/TaskSheets'
import TaskSubTasks from '../ChoreEdit/detail/TaskSubTasks'
import { useTaskDraft } from '../ChoreEdit/detail/useTaskDraft'
import { useTaskFiles } from '../ChoreEdit/detail/useTaskFiles'
import { useLabels } from '../Labels/LabelQueries'
import { useProjects, useProjectSections } from '../Projects/ProjectQueries'
import { highlightText, keepHighlights } from './quickAdd/highlightText'
import PhotoAnalysis from './quickAdd/PhotoAnalysis'
import QuickAddChips from './quickAdd/QuickAddChips'
import ScanPanel from './ScanToTask/ScanPanel'
import { extractTaskFromImage } from './ScanToTask/useScanToTask'
import SmartTaskTitleInput from './SmartTaskTitleInput'
import { buildChorePayload, parseVoiceTask } from './VoiceToTask/parseVoiceTask'
import VoicePanel from './VoiceToTask/VoicePanel'

// Options for the title's trigger characters.
const PRIORITY_SUGGESTIONS = {
  value: 'id',
  display: 'name',
  options: [
    { id: '1', name: 'P1' },
    { id: '2', name: 'P2' },
    { id: '3', name: 'P3' },
    { id: '4', name: 'P4' },
  ],
}

const POINTS_SUGGESTIONS = {
  value: 'id',
  display: 'name',
  options: [
    { id: '1', name: '1 point' },
    { id: '5', name: '5 points' },
    { id: '10', name: '10 points' },
    { id: '25', name: '25 points' },
    { id: '50', name: '50 points' },
    { id: '100', name: '100 points' },
  ],
}

// Reading the text (chrono especially) is too heavy for every keystroke.
// Anything that uses the draft reads the latest text first.
const READ_DELAY_MS = 150

const NOTICE_MS = 5000

const NO_ANALYSIS = {
  attachment: null,
  hasAttachment: false,
  source: null,
  status: 'idle',
  suggestion: null,
}

const endOfDay = date => moment(date).endOf('day').milliseconds(0)

const QuickAddForm = ({
  initialDueDate,
  initialMode,
  initialSectionId,
  initialShare,
  initialText,
  labels,
  lockedProjectId,
  members,
  onChoreUpdate,
  onClose,
  projects,
  userProfile,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { ResponsiveModal } = useResponsiveModal()
  const { isPlanKnown, isPlus: hasPlus } = usePaywall()
  // Until the plan is known the server decides.
  const isPlus = hasPlus || !isPlanKnown
  const { showError, showSuccess } = useNotification()
  const createChore = useCreateChore()
  const { isNativeScanner } = useDocumentScanner()
  // Claims the keyboard while open so background listeners stay out of the
  // way — see KeyboardShortcutScopeContext.
  const isShortcutActive = useModalShortcutScope(true)
  useQuickAddModalRegistration(true)
  const userId = userProfile.id

  // Opened from a board column: the project is fixed, the section is not.
  const isBoardColumn = lockedProjectId != null
  const blankTask = projectId => {
    const task = {
      ...newTask({
        defaults: readNewTaskDefaults(),
        project: projects.find(({ id }) => id === projectId),
        userId,
      }),
      ...(isBoardColumn && { sectionId: initialSectionId ?? null }),
    }
    // Opened from a day on the calendar: the task starts on that day.
    if (!initialDueDate) return task
    return {
      ...task,
      ...withDefaultReminders(
        task,
        dueDateFields(task, endOfDay(initialDueDate).toDate()),
        { isPlus },
      ),
    }
  }
  const { latest, replace, save, task } = useTaskDraft(() =>
    blankTask(lockedProjectId ?? readSelectedProjectId()),
  )
  const { data: sections = [] } = useProjectSections(
    isBoardColumn ? lockedProjectId : null,
  )
  const project = projects.find(({ id }) => id === task.projectId)
  const ProjectIcon = project
    ? getIconComponent(project.icon || 'FolderOpen')
    : FolderOpen

  const [draftId, setDraftId] = useState(generateUUID)
  const [attachments, setAttachments] = useState([])
  const files = useTaskFiles({
    draftId,
    onAdded: file => setAttachments(previous => [...previous, file]),
    onRemoved: file =>
      setAttachments(previous =>
        previous.filter(item => item.file_path !== file.file_path),
      ),
  })

  const [text, setText] = useState(initialText)
  // Lags behind `text` while typing, see READ_DELAY_MS.
  const [highlighted, setHighlighted] = useState({ parts: [], text: '' })
  const [sheet, setSheet] = useState(null)
  const descriptionRef = useRef(null)
  const [showSubTasks, setShowSubTasks] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showVoice, setShowVoice] = useState(false)
  const [voiceAvailable, setVoiceAvailable] = useState(false)
  // The panels report what they are doing, so the footer can hold their action.
  const [voice, setVoice] = useState({ isListening: false, segments: [] })
  const [creatingVoiceTasks, setCreatingVoiceTasks] = useState(false)
  const [voiceReminders] = useState(getDefaultReminders)
  // null when closed, else { autoCapture, photoUrl }.
  const [scan, setScan] = useState(null)
  const [scanState, setScanState] = useState({
    phase: 'idle',
    primaryAction: null,
  })
  const [aiAvailable, setAiAvailable] = useState(false)
  const [analysis, setAnalysis] = useState(NO_ANALYSIS)
  const [removingPhoto, setRemovingPhoto] = useState(false)

  const titleRef = useRef(null)
  const photoInputRef = useRef(null)
  const subTaskInputRef = useRef(null)
  const flushSubTask = useRef(null)
  // What the text has set so far, see applyParsedText.
  const applied = useRef({})
  const seenHighlights = useRef(new Set())
  // How the task was captured, for analytics.
  const source = useRef('quick_add')
  // Photos are read in the background and can finish after being dismissed, or
  // after the next task was started. Only the latest run may report back.
  const analysisRun = useRef(0)

  useEffect(() => {
    localAIService.isAvailable().then(setAiAvailable)
    voiceInputService.isSupported().then(setVoiceAvailable)
  }, [])

  // Only people who can see the project can be assigned to its tasks.
  const people = useMemo(
    () => filterMembersForProject(members, project),
    [members, project],
  )

  const readText = value => {
    const context = { isPlus, labels, project }
    const parsed = parseVoiceTask(value, {
      members: people,
      userLabels: labels,
    })
    const next = applyParsedText(
      latest.current,
      parsed,
      applied.current,
      context,
    )
    applied.current = next.applied
    replace(next.task)
    const { keys, parts } = highlightText(
      value,
      parsed.highlights,
      seenHighlights.current,
    )
    seenHighlights.current = keys
    setHighlighted({ parts, text: value })
    return context
  }

  /** Puts text in the title and reads it right away. */
  const fillText = value => {
    setText(value)
    return readText(value)
  }

  const handlers = useRef({})
  useEffect(() => {
    const timer = setTimeout(
      () => handlers.current.readText(text),
      READ_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [text, labels, people])

  const setDueDay = date =>
    save(current =>
      withDefaultReminders(
        current,
        dueDateFields(current, endOfDay(date).toDate()),
        { isPlus },
      ),
    )

  const fillFromPhoto = ({ description, dueDate, taskName }) => {
    if (taskName) fillText(taskName)
    if (description) save({ description })
    // Photos give a day, never a time.
    const dueDay = photoDueDay(dueDate)
    if (dueDay) setDueDay(dueDay)
  }

  /** Fills the form from a photo unless that would replace something. */
  const fillEmptyForm = found => {
    const { description, nextDueDate } = latest.current
    if (text.trim() || description || nextDueDate) return false
    fillFromPhoto(found)
    return true
  }

  const dismissAnalysis = useCallback(() => {
    analysisRun.current += 1
    setAnalysis(NO_ANALYSIS)
  }, [])

  /** Reads a photo while the form stays usable; `upload` is its attachment. */
  const analyzePhoto = ({ photo, source: from, upload }) => {
    const run = ++analysisRun.current
    const update = change => {
      if (analysisRun.current !== run) return
      setAnalysis(current => ({ ...current, ...change }))
    }
    setAnalysis({
      ...NO_ANALYSIS,
      hasAttachment: Boolean(upload),
      source: from,
      status: 'processing',
    })
    upload?.then(attachment =>
      update({
        attachment: attachment ?? null,
        hasAttachment: Boolean(attachment),
      }),
    )
    const read = async () => {
      try {
        const url = photo instanceof File ? await fileToDataUrl(photo) : photo
        const result = await extractTaskFromImage(url)
        const found = result.status === 'found'
        // Scanning asks for the details, so there is nothing to confirm. A
        // shared photo, or a form already in use, only gets a suggestion.
        if (
          found &&
          from === 'scan' &&
          analysisRun.current === run &&
          handlers.current.fillEmptyForm(result.task)
        ) {
          dismissAnalysis()
          return
        }
        update({
          status: found ? 'found' : 'empty',
          suggestion: found ? result.task : null,
        })
      } catch (error) {
        console.error('[TaskImage] failed to analyze image:', error)
        update({ status: 'error', suggestion: null })
      }
    }
    void read()
  }

  // Nothing to decide in these, so they leave on their own.
  useEffect(() => {
    if (!['empty', 'error'].includes(analysis.status)) return undefined
    const timer = setTimeout(dismissAnalysis, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [analysis.status, dismissAnalysis])

  const applyAnalysis = async removePhoto => {
    const { attachment, source: from, suggestion } = analysis
    if (removePhoto && attachment) {
      setRemovingPhoto(true)
      await files.remove(attachment)
      setRemovingPhoto(false)
    }
    fillFromPhoto(suggestion)
    source.current = from
    dismissAnalysis()
  }

  const uploadPhoto = async photo => {
    const file = await imageSourceToFile(photo, `scan-${Date.now()}.jpg`)
    return file ? files.upload(file) : undefined
  }

  // Text and files shared from another app.
  const applyShare = async share => {
    source.current = 'share'
    const items = share.items || []
    const textItem = items.find(item => item.type === 'text/plain')
    const body = textItem?.url || textItem?.title || ''
    const subject =
      textItem?.title && textItem.title !== body ? textItem.title : null
    // A shared file's title is only its filename, so it doesn't name the task.
    if (subject || body) fillText(subject || body)
    if (subject && body) save({ description: body })

    let analyzing = false
    for (const item of items) {
      const usable =
        item.url ||
        (item.type === 'text/plain' && (item.description || item.title))
      if (!usable) continue
      try {
        const file = await sharedItemToFile(item)
        if (!file) continue
        const upload = files.upload(file)
        if (
          !analyzing &&
          file.type.startsWith('image/') &&
          (await localAIService.isAvailable())
        ) {
          analyzing = true
          analyzePhoto({ photo: file, source: 'share', upload })
        }
        await upload
      } catch (error) {
        console.error('[ShareTarget] failed to import shared file:', error)
      }
    }
  }

  const appliedShare = useRef(false)
  useEffect(() => {
    if (!initialShare || appliedShare.current) return
    appliedShare.current = true
    void handlers.current.applyShare(initialShare)
  }, [initialShare])

  // Widgets open straight into a panel. Availability resolves late; where it
  // never does, this stays a text form.
  const openedInitialMode = useRef(false)
  useEffect(() => {
    if (openedInitialMode.current) return
    if (initialMode === 'voice' && voiceAvailable) {
      openedInitialMode.current = true
      setShowVoice(true)
    } else if (initialMode === 'scan' && aiAvailable) {
      openedInitialMode.current = true
      setScan({ autoCapture: true, photoUrl: null })
    }
  }, [initialMode, voiceAvailable, aiAvailable])

  const startNext = () => {
    replace(blankTask(latest.current.projectId))
    if (isBoardColumn) save({ sectionId: task.sectionId })
    applied.current = {}
    seenHighlights.current = new Set()
    source.current = 'quick_add'
    setText('')
    setHighlighted({ parts: [], text: '' })
    setAttachments([])
    setDraftId(generateUUID())
    setShowSubTasks(false)
    dismissAnalysis()
    titleRef.current?.focus()
  }

  /** The draft as it stands, including anything still being typed. */
  const finishDraft = () => {
    readText(text)
    flushSubTask.current?.()
    return {
      attachments,
      draftId,
      // Finishing a typed task on the full page counts as the full page.
      source: source.current === 'quick_add' ? undefined : source.current,
      task: latest.current,
    }
  }

  const openDraft = draft => navigate('/chores/create', { state: { draft } })

  const openFullPage = () => {
    if (files.uploading) return
    const draft = finishDraft()
    onClose()
    openDraft(draft)
  }

  // Doesn't wait for the server, so the next task can be typed right away.
  const submit = async (andContinue = false) => {
    // Creating the task adopts the files stored so far; later ones are lost.
    if (files.uploading) return
    const draft = finishDraft()
    if (!draft.task.name) return
    const request = {
      ...toTaskRequest(
        { ...draft.task, subTasks: namedSubTasks(draft.task.subTasks) },
        { isPlus },
      ),
      draftId,
      source: source.current,
      status: 0,
    }
    const creating = createChore.mutateAsync(request)
    if (andContinue) startNext()
    else onClose()

    try {
      const created = await creating
      onChoreUpdate(created)
      // While adding several, the emptied form says enough.
      if (andContinue) return
      showSuccess(
        created._pendingCreate
          ? {
              message: t('choreEdit.savedOfflineMessage'),
              title: t('choreEdit.savedOfflineTitle'),
            }
          : {
              action: {
                label: t('addTask.open'),
                onClick: () => navigate(`/chores/${created.id}`),
              },
              message: t('taskPage.create.created'),
            },
      )
    } catch (error) {
      // The form is gone by now; the draft isn't.
      showError({
        action: {
          label: t('addTask.open'),
          onClick: () => openDraft(draft),
        },
        message: error?.isServerMessage
          ? error.message
          : t('choreEdit.saveFailedMessage'),
        title: t('choreEdit.saveFailedTitle'),
      })
    }
  }

  // Several tasks were already reviewed as cards, so they are created as is.
  const createVoiceTasks = async parsedTasks => {
    setCreatingVoiceTasks(true)
    for (const parsed of parsedTasks) {
      const chore = buildChorePayload(parsed, {
        notificationTemplates: voiceReminders,
        projectId: task.projectId ?? 'default',
        sectionId: task.sectionId,
        userProfile,
      })
      try {
        const created = await createChore.mutateAsync({
          ...chore,
          source: 'voice',
        })
        onChoreUpdate(
          created._pendingCreate
            ? created
            : { ...created, nextDueDate: chore.dueDate },
        )
      } catch (error) {
        console.error('Error creating voice task:', error)
      }
    }
    onClose()
  }

  // One spoken task lands in the form, to look over before creating it.
  const confirmVoice = () => {
    const { segments } = voice
    if (segments.length === 1) {
      const [{ overrides = {}, text: spoken }] = segments
      setShowVoice(false)
      source.current = 'voice'
      const context = fillText(spoken)
      save(current => voiceOverrideFields(current, overrides, context))
      return
    }
    const context = {
      currentUserId: userId,
      members: people,
      userLabels: labels,
    }
    void createVoiceTasks(
      segments.map(segment => ({
        ...parseVoiceTask(segment.text, context),
        ...segment.overrides,
      })),
    )
  }

  const openSubTasks = () => {
    setShowSubTasks(true)
    // Already open, it only needs the focus.
    subTaskInputRef.current?.focus()
  }
  handlers.current = {
    applyShare,
    fillEmptyForm,
    openSubTasks,
    readText,
    setDueDay,
    submit,
    // A sheet on top has its own keys.
    active: isShortcutActive && !sheet && !showVoice && !scan,
    hasDueDate: Boolean(task.nextDueDate),
  }
  useShortcutTips(
    () => [
      { label: t('addTask.create'), shortcut: 'Enter' },
      { label: t('shortcutTips.description'), shortcut: 'E' },
      { label: t('shortcutTips.addSubtask'), shortcut: 'J' },
      !task.nextDueDate && {
        label: t('shortcutTips.dueTomorrow'),
        shortcut: 'B',
      },
    ],
    handlers.current.active,
  )
  useEffect(() => {
    const handleKeyDown = event => {
      const { active, hasDueDate, openSubTasks, setDueDay, submit } =
        handlers.current
      if (!active || event.repeat) return
      if (!event.ctrlKey && !event.metaKey) return
      setShowShortcuts(true)
      const key = event.key.toLowerCase()
      const run = {
        b: () => !hasDueDate && setDueDay(moment().add(1, 'day')),
        e: () => descriptionRef.current?.focus(),
        enter: () => submit(),
        j: openSubTasks,
      }[key]
      if (!run) return
      event.preventDefault()
      setShowShortcuts(false)
      run()
    }
    const handleKeyUp = event => {
      if (['Control', 'Meta'].includes(event.key)) setShowShortcuts(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  const suggestions = useMemo(
    () => ({
      '#': {
        creatable: true,
        display: 'name',
        onCreate: name => {
          const others = LABEL_COLORS.slice(1)
          const { value: color } =
            others[Math.floor(Math.random() * others.length)]
          CreateLabel({ color, name })
            .then(() => queryClient.invalidateQueries({ queryKey: ['labels'] }))
            .catch(error => console.error('Error creating label:', error))
        },
        options: labels,
        value: 'id',
      },
      '!': PRIORITY_SUGGESTIONS,
      '@': {
        display: 'displayName',
        options: [
          { displayName: t('addTask.anyone'), userId: 'anyone' },
          ...people,
        ],
        value: 'userId',
      },
      '*': POINTS_SUGGESTIONS,
    }),
    [labels, people, queryClient, t],
  )

  const showForm = !showVoice && !scan
  const canScan = isNativeScanner && aiAvailable
  const openScan = () => setScan({ autoCapture: true, photoUrl: null })
  const selectPhoto = () => photoInputRef.current?.click()
  // Other ways to start a task, offered until something is typed.
  const captureActions =
    showForm && !text
      ? [
          canScan && {
            icon: <PhotoLibrary />,
            key: 'photo',
            label: t('smartInput.selectPhoto'),
            onClick: selectPhoto,
          },
          canScan && {
            icon: <DocumentScanner />,
            key: 'scan',
            label: t('smartInput.scanToCreateTask'),
            onClick: openScan,
          },
          voiceAvailable && {
            icon: <Mic />,
            key: 'voice',
            label: t('smartInput.speakToCreateTasks'),
            onClick: () => setShowVoice(true),
          },
        ].filter(Boolean)
      : []
  const closeScan = () => {
    setScan(null)
    setScanState({ phase: 'idle', primaryAction: null })
  }

  const section = sections.find(({ id }) => id === task.sectionId)
  const boardColumn = (
    <>
      <Typography
        level='body-sm'
        startDecorator={
          <ProjectIcon sx={{ color: project?.color, fontSize: 18 }} />
        }
        noWrap
        sx={{ color: 'text.secondary', minWidth: 0 }}
      >
        {project?.name || t('addTask.defaultProject')}
      </Typography>
      {sections.length > 0 && (
        <ActionMenu
          title={t('addTask.selectSection')}
          items={sections.map(({ id, name }) => ({
            key: id,
            label: name,
            onClick: () => save({ sectionId: id }),
            selected: id === task.sectionId,
          }))}
          trigger={
            <Button
              variant='plain'
              color='neutral'
              size='sm'
              endDecorator={<KeyboardArrowDown sx={{ fontSize: 16 }} />}
              sx={{ color: 'text.secondary', fontWeight: 'normal' }}
            >
              {section?.name || t('addTask.selectSection')}
            </Button>
          }
        />
      )}
    </>
  )
  const projectButton = projects.length > 0 && (
    <Button
      variant='plain'
      color='neutral'
      size='sm'
      aria-label={`${t('choreEdit.project')}: ${project?.name || t('addTask.defaultProject')}`}
      startDecorator={
        <ProjectIcon sx={{ color: project?.color, fontSize: 18 }} />
      }
      endDecorator={<KeyboardArrowDown sx={{ fontSize: 16 }} />}
      onClick={() => setSheet(SHEET.PROJECT)}
      sx={{
        color: 'text.secondary',
        fontWeight: 'normal',
        minHeight: 44,
        minWidth: 0,
        ml: -1,
        px: 1,
      }}
    >
      {/* Long names give way to the footer's actions. */}
      <Typography noWrap textColor='inherit' sx={{ font: 'inherit' }}>
        {project?.name || t('addTask.defaultProject')}
      </Typography>
    </Button>
  )

  return (
    <>
      <ResponsiveModal
        open
        onClose={() => onClose()}
        size='md'
        aria-label={t('empty.createTask')}
        headerActions={
          captureActions.length > 0 &&
          captureActions.map(({ icon, key, label, onClick }) => (
            <IconButton
              key={key}
              variant='plain'
              color='neutral'
              aria-label={label}
              title={label}
              onClick={onClick}
            >
              {icon}
            </IconButton>
          ))
        }
        footer={
          <ModalActions>
            {showForm ? (
              <>
                <Box
                  sx={{
                    alignItems: 'center',
                    display: 'flex',
                    gap: 0.5,
                    minWidth: 0,
                    mr: 'auto',
                  }}
                >
                  {isBoardColumn ? boardColumn : projectButton}
                </Box>
                <Button
                  variant='plain'
                  color='neutral'
                  disabled={files.uploading}
                  onClick={openFullPage}
                  sx={{ flexShrink: 0, minHeight: 44, px: 1.5 }}
                >
                  {t('board.moreOptions')}
                </Button>
                <Button
                  loading={files.uploading}
                  disabled={!text.trim()}
                  onClick={() => submit()}
                  sx={{ flexShrink: 0, minHeight: 44, px: 3 }}
                >
                  {t('addTask.create')}
                  <KeyboardShortcutHint
                    corner
                    shortcut='Enter'
                    show={showShortcuts}
                  />
                </Button>
              </>
            ) : (
              <Button
                variant='outlined'
                color='neutral'
                onClick={() => onClose()}
              >
                {t('common:cancel')}
              </Button>
            )}
            {showVoice && (
              <Button
                loading={creatingVoiceTasks}
                disabled={voice.segments.length === 0 || voice.isListening}
                onClick={confirmVoice}
              >
                {voice.segments.length > 1
                  ? t('addTask.createCount', { count: voice.segments.length })
                  : t('addTask.useTask')}
              </Button>
            )}
            {scan && scanState.primaryAction && (
              <Button
                startDecorator={scanState.primaryAction.icon}
                onClick={scanState.primaryAction.onClick}
              >
                {scanState.primaryAction.label}
              </Button>
            )}
            {scan && scanState.phase === 'processing' && (
              <Button loading disabled>
                {t('addTask.processing')}
              </Button>
            )}
          </ModalActions>
        }
      >
        {showForm && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {analysis.status !== 'idle' && (
              <PhotoAnalysis
                analysis={analysis}
                removingPhoto={removingPhoto}
                onApply={applyAnalysis}
                onDismiss={dismissAnalysis}
              />
            )}
            <SmartTaskTitleInput
              autoFocus
              inputRef={titleRef}
              value={text}
              placeholder={t('taskEditor.whatNeedsToBeDone')}
              customRenderer={keepHighlights(highlighted, text)}
              suggestions={suggestions}
              onChange={setText}
              // The fast way to add several tasks in a row.
              onEnterPressed={() => submit(true)}
              onShiftEnterPressed={() => descriptionRef.current?.focus()}
            />
            <Box>
              <DraftDescription
                // The next task starts with an empty editor.
                key={draftId}
                ref={descriptionRef}
                draftId={draftId}
                value={task.description}
                onChange={description => save({ description })}
              />
            </Box>
            {(showSubTasks || task.subTasks.length > 0) && (
              <TaskSubTasks
                canEdit
                flushRef={flushSubTask}
                inputRef={subTaskInputRef}
                autoFocus={showSubTasks}
                subTasks={task.subTasks}
                onSave={save}
              />
            )}
            <TaskFiles
              attachments={attachments}
              canEdit
              onRemove={files.remove}
            />
            <QuickAddChips
              currentUserId={userId}
              files={files}
              hasSubTasks={showSubTasks}
              members={members}
              showShortcuts={showShortcuts}
              task={task}
              onAddSubTasks={openSubTasks}
              onOpen={setSheet}
              onOpenFullPage={openFullPage}
              onScan={canScan ? openScan : undefined}
              onSelectPhoto={canScan ? selectPhoto : undefined}
            />
            <input
              ref={photoInputRef}
              hidden
              type='file'
              accept='image/*'
              onChange={async event => {
                const [file] = event.target.files
                event.target.value = ''
                if (!file) return
                const photoUrl = await fileToDataUrl(file)
                setScan({ autoCapture: false, photoUrl })
              }}
            />
          </Box>
        )}

        {showVoice && (
          <VoicePanel
            userLabels={labels}
            members={people}
            userProfile={userProfile}
            defaultNotificationTemplates={voiceReminders}
            onStateChange={setVoice}
          />
        )}

        {scan && (
          <ScanPanel
            open
            autoCapture={scan.autoCapture}
            canKeepImage={isPlusAccount(userProfile)}
            initialImageUrl={scan.photoUrl}
            onClose={closeScan}
            onImageCaptured={({ image, keepImage }) => {
              source.current = 'scan'
              analyzePhoto({
                photo: image,
                source: 'scan',
                upload: keepImage ? uploadPhoto(image) : undefined,
              })
            }}
            onStateChange={setScanState}
            onTaskExtracted={({ attachmentImage, ...found }) => {
              source.current = 'scan'
              if (attachmentImage) void uploadPhoto(attachmentImage)
              fillFromPhoto(found)
            }}
          />
        )}
      </ResponsiveModal>

      <TaskSheets
        currentUserId={userId}
        performers={members}
        projects={projects}
        sheet={sheet}
        task={task}
        onClose={() => setSheet(null)}
        onSave={save}
      />
    </>
  )
}

const NONE = []

/**
 * Quick Add: one line of text that fills in the rest, with chips for what it
 * understood. Its draft has the shape the create page uses, so "More
 * options" carries on there with everything already entered.
 */
const TaskInput = ({ initialText = '', isModalOpen, ...props }) => {
  const { data: labels, isLoading: labelsLoading } = useLabels()
  const { data: members, isLoading: membersLoading } = useCircleMembers()
  const { data: projects, isLoading: projectsLoading } = useProjects()
  const { data: userProfile } = useUserProfile()

  if (
    !isModalOpen ||
    !userProfile?.id ||
    labelsLoading ||
    membersLoading ||
    projectsLoading
  ) {
    return null
  }
  return (
    <QuickAddForm
      {...props}
      initialText={initialText}
      labels={labels || NONE}
      members={members?.res || NONE}
      projects={projects || NONE}
      userProfile={userProfile}
    />
  )
}

export default TaskInput
