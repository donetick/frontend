import {
  Add,
  Archive,
  CalendarMonth,
  Check,
  CloudOff,
  EditCalendar,
  ExpandCircleDown,
  Person,
  PriorityHigh,
  Remove,
  SearchOff,
  Style,
} from '@mui/icons-material'
import {
  Accordion,
  AccordionDetails,
  AccordionGroup,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  IconButton,
} from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import EmptyState from '../../components/common/EmptyState'
import KeyboardShortcutHint from '../../components/common/KeyboardShortcutHint'
import PageHeader from '../../components/PageHeader'
import { useImpersonateUser } from '../../contexts/ImpersonateUserContext.jsx'
import { useNavBarTitle } from '../../contexts/NavBarTitleContext'
import {
  filterTaskTemplates,
  TEMPLATE_ENTRY_POINT,
} from '../../data/taskTemplates'
import { useFilter } from '../../hooks/useFilter'
import { useArchivedChores, useChores } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { consumePendingShare } from '../../service/ShareTargetService'
import {
  ChoreFilters,
  ChoresGrouper,
  ChoreSorter,
  filterByProject,
} from '../../utils/Chores'
import Priorities from '../../utils/Priorities'
import { activeDueDate, isOnHold, isOverdue } from '../../utils/TaskDates'
import TaskInput from '../components/AddTaskModal'
import FeedbackPrompt from '../components/FeedbackPrompt.jsx'
import LoadingComponent from '../components/Loading'
import PolicyUpdatePrompt from '../components/PolicyUpdatePrompt.jsx'
import ScrollHideFab from '../components/ScrollHideFab'
import { useLabels } from '../Labels/LabelQueries'
import AdvancedFilterBuilder from '../Modals/Inputs/AdvancedFilterBuilder'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import ProjectBoard from '../Projects/projectLayout/ProjectBoard.jsx'
import { useProjects, useProjectSections } from '../Projects/ProjectQueries.js'
import ChoreListView from './ChoreListView.jsx'
import ChoreCalendar from './components/ChoreCalendar'
import ChoreModals from './components/ChoreModals'
import ChoreToolbar from './components/ChoreToolbarPrototype'
import ChoreWeek from './components/ChoreWeek'
import {
  conditionsToSelections,
  selectionsToConditions,
} from './components/FilterBuilderContent'
import MultiSelectToolbar from './components/MultiSelectToolbar'
import { useCatchUp } from './hooks/useCatchUp'
import { useChoreActions } from './hooks/useChoreActions'
import { useChoreFilters } from './hooks/useChoreFilters'
import { useChoreModals } from './hooks/useChoreModals'
import { useChoreViewMode } from './hooks/useChoreViewMode'
import { useCustomFilters } from './hooks/useCustomFilters'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { useMultiSelect } from './hooks/useMultiSelect'
import { useProjectFilter } from './hooks/useProjectFilter'
import NotificationAccessSnackbar from './NotificationAccessSnackbar'
import Sidepanel from './Sidepanel'
import { INSIGHT_FILTER_DEFS } from './SmartInsightsCard'

// Mirrors the assignee options in the toolbar, phrased to drop into a
// sentence ("none of them are assigned to you").
// Which assignee filters describe a subset of "everyone" — the empty-state
// copy for each lives under `chores:empty.assignee.*` as a whole sentence,
// since the fragment ("assigned to you") cannot be slotted mid-sentence in
// every language.
const EMPTY_PROJECTS = []

const ASSIGNEE_FILTER_KEYS = [
  'assigned_to_me',
  'available_for_me',
  'assigned_to_others',
  'assigned_to_me_tasks',
  'created_by_me',
]

const sortChores = (a, b, sortBy, direction) => {
  const multiplier = direction === 'desc' ? -1 : 1

  // Last in either direction.
  if (isOnHold(a) !== isOnHold(b)) return isOnHold(a) ? 1 : -1

  if (sortBy === 'smart') return ChoreSorter(a, b) * multiplier

  if (sortBy === 'priority') {
    const priorityA = a.priority ?? Number.MAX_SAFE_INTEGER
    const priorityB = b.priority ?? Number.MAX_SAFE_INTEGER
    return (priorityA - priorityB) * multiplier
  }

  const dateField =
    sortBy === 'due_date'
      ? 'nextDueDate'
      : sortBy === 'created_date'
        ? 'createdAt'
        : 'updatedAt'
  const dateOf = chore =>
    dateField === 'nextDueDate'
      ? activeDueDate(chore)
      : chore[dateField] || chore[`${dateField.replace('At', '')}_at`]
  const dateA = dateOf(a)
  const dateB = dateOf(b)

  // Unscheduled/unknown dates remain at the end in either direction.
  if (!dateA && !dateB) return 0
  if (!dateA) return 1
  if (!dateB) return -1
  return (new Date(dateA).getTime() - new Date(dateB).getTime()) * multiplier
}

const MyChores = () => {
  const {
    data: userProfile,
    error: userProfileError,
    isLoading: isUserProfileLoading,
  } = useUserProfile()
  const { t } = useTranslation('chores')
  const { showError, showSuccess, showUndo, showWarning } = useNotification()
  const queryClient = useQueryClient()
  const { impersonatedUser } = useImpersonateUser()
  const Navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { state: navigationState } = useLocation()
  const { data: userLabels = [] } = useLabels()
  const { data: projects = EMPTY_PROJECTS, isLoading: projectsLoading } =
    useProjects()
  const {
    data: choresData,
    error: choresErrorDetails,
    isError: choresError,
    isLoading: choresLoading,
    refetch: refetchChores,
  } = useChores(false)
  const { data: membersData } = useCircleMembers()
  const processedChores = useMemo(() => {
    let sortedChores = [...(choresData?.res || [])].sort(ChoreSorter)

    if (impersonatedUser) {
      sortedChores = sortedChores.filter(
        chore =>
          chore.assignedTo === impersonatedUser.userId ||
          chore.assignees?.some(a => a.userId === impersonatedUser.userId) ||
          chore.isPrivate === false,
      )
    }

    return sortedChores
  }, [choresData?.res, impersonatedUser])
  const [chores, setChores] = useState(processedChores)
  const [addTaskModalOpen, setAddTaskModalOpen] = useState(false)
  // 'voice' | 'scan' | null — set by the quick-capture widget deep links
  const [addTaskInitialMode, setAddTaskInitialMode] = useState(null)
  // Set when the modal was opened from a day on the calendar.
  const [addTaskDueDate, setAddTaskDueDate] = useState(null)
  // { projectId, sectionId } when the modal was opened from a board column's
  // own "add task" button — locks the project and preselects the section
  // instead of showing the usual project switcher.
  const [addTaskSectionContext, setAddTaskSectionContext] = useState(null)
  const [initialShare, setInitialShare] = useState(null)
  const searchInputRef = useRef(null)
  const [selectedChoreSection, setSelectedChoreSection] = useState(
    localStorage.getItem('selectedChoreSection') || 'default',
  )
  const [choreSortBy, setChoreSortBy] = useState(
    () => localStorage.getItem('choreSortBy') || 'smart',
  )
  const [choreSortDirection, setChoreSortDirection] = useState(
    () => localStorage.getItem('choreSortDirection') || 'asc',
  )
  const [openChoreSections, setOpenChoreSections] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('openChoreSections')) || {}
    } catch {
      return {}
    }
  })
  // Last `filterId` we saw in the URL, so the URL → filter-state effect can tell
  // a real URL change from its own write-back.
  const lastUrlFilterIdRef = useRef(null)
  // While an incoming deep link is being applied, the existing temp filter is
  // stale for one render. Keep its URL-sync effect from writing that old value
  // back over the new deep link and causing the two filters to oscillate.
  const applyingUrlFilterIdRef = useRef(null)
  const openSectionsInitializedRef = useRef(
    localStorage.getItem('openChoreSections') !== null,
  )
  const [confirmModelConfig, setConfirmModelConfig] = useState({})

  const { projectsWithDefault, selectedProject, setSelectedProjectWithCache } =
    useProjectFilter(projects, !projectsLoading)

  const {
    nonProjectFilteredChores,
    projectFilteredChores,
    searchFilteredChores,
    searchTerm,
    selectedChoreFilter,
    setSearchTerm,
    setSelectedChoreFilterWithCache,
  } = useChoreFilters({
    chores,
    selectedProject,
    impersonatedUser,
    userProfile,
  })

  const {
    bulkMenuAnchor,
    clearSelection,
    closeBulkMenu,
    enterMultiSelectWithChore,
    getSelectedChoresData,
    getSelectionSummary,
    isMultiSelectMode,
    openBulkMenu,
    selectAllVisibleChores,
    selectChoreByClick,
    selectedChores,
    toggleChoreSelection,
    toggleMultiSelectMode,
    toggleSectionSelection,
  } = useMultiSelect()

  const { activeModal, closeModal, modalChore, modalData, openModal } =
    useChoreModals()

  const {
    activeFilter,
    activeFilterId,
    applyCustomFilter,
    applyTempFilter,
    clearActiveFilter,
    clearTempFilter,
    createFilterFromCurrentState,
    deleteFilter,
    filteredChores: customFilteredChores,
    hasFilterApplied,
    pinFilter,
    saveFilter,
    savedFilters,
    tempFilter,
    tempFilterMeta,
    updateFilter,
  } = useCustomFilters(
    searchParams.get('filterId')?.startsWith('home-')
      ? chores
      : nonProjectFilteredChores,
    membersData?.res,
    userLabels,
    projectsWithDefault,
    impersonatedUser?.userId,
  )

  // Filters can retain the last selected project underneath, but their
  // display preference belongs to the shared, non-project scope.
  const isCustomProjectSelected = Boolean(
    selectedProject &&
    selectedProject.id !== 'default' &&
    !activeFilterId &&
    !tempFilter,
  )
  const { toggleViewMode, viewMode } = useChoreViewMode(
    isCustomProjectSelected ? selectedProject.id : null,
  )
  // Only the calendar and week have a selected day. Starting with one
  // elsewhere made the reset effect below re-render the whole list right
  // after it mounted.
  const isDateView = viewMode === 'calendar' || viewMode === 'week'
  const isProjectWorkflowView =
    viewMode === 'board' || viewMode === 'project-list'
  const isListView = !isDateView && !isProjectWorkflowView
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() =>
    isDateView ? new Date() : null,
  )
  const { data: multiSelectSections = [] } = useProjectSections(
    isCustomProjectSelected ? selectedProject.id : null,
  )

  const handleProjectSelect = useCallback(
    project => {
      setSelectedProjectWithCache(project)
      clearActiveFilter()
    },
    [clearActiveFilter, setSelectedProjectWithCache],
  )

  const hasCustomProjects = projectsWithDefault.some(
    project => project.id !== 'default',
  )
  const isDefaultProject = !selectedProject || selectedProject.id === 'default'
  const handleSavedFilterSelect = useCallback(
    filter => {
      setSearchTerm('')
      setSelectedChoreFilterWithCache('anyone')
      if (filter.conditions?.some(condition => condition.type === 'project')) {
        setSelectedProjectWithCache(null)
      }
      applyCustomFilter(filter.id)
      setSearchParams(
        params => {
          params.delete('filter')
          params.delete('filter_id')
          params.set('filterId', String(filter.id))
          return params
        },
        { replace: true },
      )
    },
    [
      applyCustomFilter,
      setSearchParams,
      setSearchTerm,
      setSelectedChoreFilterWithCache,
      setSelectedProjectWithCache,
    ],
  )

  const handleLabelSelect = useCallback(
    label => {
      clearActiveFilter()
      setSearchTerm('')
      applyTempFilter(
        {
          conditions: [{ type: 'label', operator: 'is', value: [label.id] }],
          operator: 'AND',
        },
        { name: label.name },
      )
    },
    [applyTempFilter, clearActiveFilter, setSearchTerm],
  )

  const choreViewTitle = tempFilter
    ? tempFilterMeta?.name || t('common:navigation.filters')
    : activeFilterId
      ? activeFilter?.name || t('common:navigation.filters')
      : !isDefaultProject
        ? selectedProject.name
        : hasCustomProjects
          ? t('toolbar.defaultProject')
          : t('common:navigation.allTasks')
  const projectSelector = useMemo(
    () =>
      hasCustomProjects && !activeFilterId && !tempFilter
        ? {
            items: projectsWithDefault,
            onSelect: handleProjectSelect,
            selectedId: isDefaultProject ? 'default' : selectedProject.id,
            type: 'project',
          }
        : null,
    [
      activeFilterId,
      handleProjectSelect,
      hasCustomProjects,
      isDefaultProject,
      projectsWithDefault,
      selectedProject?.id,
      tempFilter,
    ],
  )
  const labelSelector = useMemo(() => {
    const conditions = tempFilter?.conditions || []
    const condition = conditions.length === 1 ? conditions[0] : null
    const values = Array.isArray(condition?.value)
      ? condition.value
      : condition?.value != null
        ? [condition.value]
        : []
    if (condition?.type !== 'label' || values.length !== 1) return null

    return {
      items: userLabels || [],
      onSelect: handleLabelSelect,
      selectedId: values[0],
      type: 'label',
    }
  }, [handleLabelSelect, tempFilter?.conditions, userLabels])
  const filterSelector = useMemo(
    () =>
      activeFilterId && savedFilters.length > 0
        ? {
            items: savedFilters,
            onSelect: handleSavedFilterSelect,
            selectedId: activeFilterId,
            type: 'filter',
          }
        : null,
    [activeFilterId, handleSavedFilterSelect, savedFilters],
  )
  useNavBarTitle(
    choreViewTitle,
    filterSelector || labelSelector || projectSelector,
  )

  const [showAdvancedFilterBuilder, setShowAdvancedFilterBuilder] =
    useState(false)
  const [editingFilter, setEditingFilter] = useState(null)

  const quickFilterDefs = useMemo(
    () => [
      {
        id: 'status',
        label: t('chores:group.dueDate'),
        type: 'single-select',
        icon: <CalendarMonth />,
        options: [
          {
            value: 'Overdue',
            label: t('chores:group.overdue'),
            color: 'danger',
          },
          {
            value: 'Due today',
            label: t('chores:group.dueToday'),
            color: 'warning',
          },
          { value: 'Due in week', label: t('chores:group.dueThisWeek') },
          { value: 'Due Later', label: t('chores:group.dueLater') },
          { value: 'No Due Date', label: t('chores:group.noDueDate') },
          {
            value: 'Pending Approval',
            label: t('chores:group.pendingApproval'),
          },
        ],
        filterFn: (item, value) => {
          const now = new Date()
          const due = activeDueDate(item)
          const d = due ? new Date(due) : null
          switch (value) {
            case 'Overdue':
              return d !== null && d < now
            case 'Due today':
              return d !== null && d.toDateString() === now.toDateString()
            case 'Due in week':
              return (
                d !== null &&
                d < new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) &&
                d > now
              )
            case 'Due Later':
              return (
                d !== null && d > new Date(now.getTime() + 24 * 60 * 60 * 1000)
              )
            case 'No Due Date':
              return item.nextDueDate === null
            case 'Pending Approval':
              return item.status === 3
            default:
              return true
          }
        },
      },
      {
        id: 'priority',
        label: t('chores:priority'),
        type: 'multi-select',
        icon: <PriorityHigh />,
        options: Priorities.map(p => ({
          value: p.value,
          label: p.name,
          color: p.color || 'neutral',
          icon: p.icon,
        })),
        filterFn: (item, values) => values.includes(item.priority ?? 0),
      },
      ...(userLabels?.length > 0
        ? [
            {
              id: 'label',
              label: t('chores:labels.label'),
              type: 'multi-select',
              icon: <Style />,
              options: userLabels.map(l => ({
                value: l.id,
                label: l.name,
                icon: (
                  <Box
                    component='span'
                    sx={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: l.color || '#90a4ae',
                      flexShrink: 0,
                    }}
                  />
                ),
              })),
              filterFn: (item, values) =>
                item.labelsV2?.some(l => values.includes(l.id)) ?? false,
            },
          ]
        : []),
    ],
    [userLabels],
  )

  const {
    clearAll: clearQuickFilters,
    filteredData: quickFilteredChores,
    hasActiveFilters: hasQuickFilters,
    setFilter: setQuickFilter,
  } = useFilter(projectFilteredChores, quickFilterDefs, 'chores.quickFilters')

  const choreSections = useMemo(() => {
    if (!chores.length || !userProfile?.id) {
      return []
    }

    // Determine which chores to group based on active filter type
    let choresToGroup = chores
    if (tempFilter || activeFilterId) {
      // Advanced/custom filter active
      choresToGroup = customFilteredChores
    } else if (hasQuickFilters) {
      // Quick filter active (Due date, Priority, Labels)
      choresToGroup = quickFilteredChores
    } else if (!selectedProject || selectedProject.id === 'default') {
      // No project selected or default project: only show tasks without a projectId
      choresToGroup = chores.filter(chore => !chore.projectId)
    } else {
      // Specific project: use the existing filter function
      choresToGroup = filterByProject(chores, selectedProject.id)
    }

    const sections = ChoresGrouper(
      selectedChoreSection,
      choresToGroup,
      ChoreFilters(impersonatedUser?.userId || userProfile?.id)[
        selectedChoreFilter
      ],
      choreSortDirection,
    )

    return sections.map(section => ({
      ...section,
      content: [...section.content].sort((a, b) =>
        sortChores(a, b, choreSortBy, choreSortDirection),
      ),
    }))
  }, [
    chores,
    quickFilteredChores,
    customFilteredChores,
    tempFilter,
    activeFilterId,
    hasQuickFilters,
    selectedChoreSection,
    selectedChoreFilter,
    choreSortBy,
    choreSortDirection,
    selectedProject,
    impersonatedUser?.userId,
    userProfile?.id,
    t, // the section names
  ])

  useEffect(() => {
    if (userProfile?.id && choresData?.res) {
      // Section state is managed by its own effect.
      setChores(processedChores)
    }
  }, [
    choresData?.res,
    processedChores, // Added to ensure local state syncs when query data updates
    userProfile,
    impersonatedUser?.userId,
  ])

  useEffect(() => {
    if (openSectionsInitializedRef.current || choreSections.length === 0) return

    openSectionsInitializedRef.current = true
    const openSections = choreSections.reduce((acc, _section, index) => {
      acc[index] = true
      return acc
    }, {})
    setOpenChoreSections(openSections)
  }, [choreSections])

  // A global-search result can hand a query back to the task list as a scoped filter.
  useEffect(() => {
    const query = searchParams.get('search')
    if (query !== null) {
      setSearchTerm(query.toLowerCase())
      setSelectedCalendarDate(null)
      clearActiveFilter()
      clearQuickFilters()
    }
    // The setters above are intentionally applied only when URL search params change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Read and apply project from URL parameters
  useEffect(() => {
    if (!projects.length) return

    const projectIdFromUrl = searchParams.get('project')

    if (projectIdFromUrl && projectIdFromUrl !== String(selectedProject?.id)) {
      const project = projectsWithDefault.find(
        p => String(p.id) === projectIdFromUrl,
      )
      if (project) {
        setSelectedProjectWithCache(project)
      }
    }
  }, [
    searchParams,
    projects,
    projectsWithDefault,
    selectedProject,
    setSelectedProjectWithCache,
  ])

  // Widget deep links (donetick://chores/add[?mode=scan|voice] →
  // /chores?add_task=1[&mode=…]): open the quick-add modal once, in the
  // requested capture mode, and strip the params so back/refresh doesn't
  // re-trigger it.
  useEffect(() => {
    if (searchParams.get('add_task') === '1') {
      const mode = searchParams.get('mode')
      // Search passes the draft through router state so the text stays out of the URL.
      if (typeof navigationState?.newTaskText === 'string') {
        setAddTaskSectionContext({ text: navigationState.newTaskText })
      }
      setAddTaskInitialMode(mode === 'voice' || mode === 'scan' ? mode : null)
      setAddTaskModalOpen(true)
      const params = new URLSearchParams(searchParams)
      params.delete('add_task')
      params.delete('mode')
      setSearchParams(params, { replace: true })
    }
  }, [navigationState, searchParams, setSearchParams])

  // Native share targets persist their payload before navigating here. Consume
  // it once so refresh/back cannot reopen an already handled share.
  useEffect(() => {
    if (searchParams.get('share_task') !== '1') return

    const share = consumePendingShare()
    if (share) {
      setInitialShare(share)
      setAddTaskInitialMode(null)
      setAddTaskModalOpen(true)
    }

    const params = new URLSearchParams(searchParams)
    params.delete('share_task')
    setSearchParams(params, { replace: true })
  }, [searchParams, setSearchParams])

  // Read and apply filters from URL parameters
  useEffect(() => {
    // Check for filterId (camelCase) or filter_id (snake_case) for advanced filters
    const rawFilterId =
      searchParams.get('filterId') || searchParams.get('filter_id')
    // Parse as number since filter IDs from the API are numeric
    const filterId = rawFilterId ? Number(rawFilterId) || rawFilterId : null

    const oldFilter = searchParams.get('filter')

    // This effect restores state from the URL; the effect below pushes state
    // back into the URL. Only act when the URL itself actually changed —
    // otherwise switching insights (state changes first, URL a tick later)
    // makes the two effects fight and flip between the old and new insight.
    const previousUrlFilterId = lastUrlFilterIdRef.current
    const urlFilterIdChanged = previousUrlFilterId !== rawFilterId
    lastUrlFilterIdRef.current = rawFilterId

    // Restore smart insight temp filter from URL (e.g. on page reload)
    // Insight IDs are strings (e.g. 'overdue'), saved filter IDs are numeric
    if (
      filterId &&
      INSIGHT_FILTER_DEFS[filterId] &&
      urlFilterIdChanged &&
      tempFilterMeta?.id !== filterId
    ) {
      const def = INSIGHT_FILTER_DEFS[filterId]
      applyingUrlFilterIdRef.current = rawFilterId
      applyTempFilter(def.filter, { id: filterId, name: def.name })
      return
    }

    // Deep link from a member's avatar/search result (e.g. filterId=assignedTo:42)
    // — the assignee condition already exists in FilterEngine, so this just
    // wires a member id straight into a temp filter, the same way an insight does.
    if (
      typeof filterId === 'string' &&
      filterId.startsWith('assignedTo:') &&
      urlFilterIdChanged &&
      tempFilterMeta?.id !== filterId
    ) {
      const memberId = filterId.slice('assignedTo:'.length)
      const member = (membersData?.res || []).find(
        m => String(m.userId) === String(memberId),
      )
      const memberName = member?.displayName || member?.name || member?.username
      applyingUrlFilterIdRef.current = rawFilterId
      applyTempFilter(
        {
          conditions: [
            {
              type: 'assignee',
              operator: 'is',
              // Match the type FilterBuilderContent's chip selection compares
              // against (`m.userId`, usually a number) — the raw URL slice is
              // always a string, and Array.includes is strict-equality.
              value: member ? member.userId : memberId,
            },
          ],
          operator: 'AND',
        },
        {
          id: filterId,
          name: memberName ? `Assigned to ${memberName}` : 'Assigned to',
          icon: <Person sx={{ fontSize: '2rem', color: 'primary.main' }} />,
        },
      )
      return
    }

    // If filterId was removed from the URL while this view was mounted, clear
    // the filter. On first mount the URL is simply bare (e.g. after coming back
    // from a task) and the persisted filter should be kept.
    if (!filterId && !oldFilter && activeFilterId && previousUrlFilterId) {
      clearActiveFilter()
      return
    }

    if (!chores.length || !savedFilters.length) return

    // Handle advanced filter parameter
    if (filterId && !activeFilterId) {
      const filter = savedFilters.find(f => f.id === filterId)
      if (filter) {
        applyCustomFilter(filterId)
        return
      }
    }

    // Handle legacy filter parameter (e.g., filter=unplanned)
    if (oldFilter && !hasQuickFilters && !activeFilterId) {
      const filterMap = {
        unplanned: 'No Due Date',
        overdue: 'Overdue',
        today: 'Due today',
        week: 'Due in week',
        later: 'Due Later',
        pending: 'Pending Approval',
      }

      const filterName = filterMap[oldFilter.toLowerCase()]
      if (filterName) {
        setQuickFilter('status', filterName)
        setSelectedCalendarDate(null)
      }
    }
  }, [
    searchParams,
    chores,
    hasQuickFilters,
    activeFilterId,
    savedFilters,
    membersData,
    applyCustomFilter,
    applyTempFilter,
    clearActiveFilter,
    selectedProject,
    projectFilteredChores,
    setQuickFilter,
    setSelectedCalendarDate,
  ])

  // Sync tempFilterMeta (smart insight) → URL using filterId param
  // Insight IDs are strings (e.g. 'overdue') so they don't conflict with numeric saved filter IDs
  useEffect(() => {
    const insightId = tempFilterMeta?.id
    const params = new URLSearchParams(searchParams)
    const currentFilterId = params.get('filterId')

    // URL → state takes one render. During that render `tempFilterMeta` still
    // describes the previously selected person/insight; writing it to the URL
    // would undo the incoming widget deep link. Once state catches up, release
    // the guard so normal in-app filter changes can keep syncing to the URL.
    if (applyingUrlFilterIdRef.current === currentFilterId) {
      if (insightId === currentFilterId) {
        applyingUrlFilterIdRef.current = null
      }
      return
    }

    if (insightId && currentFilterId !== insightId) {
      params.delete('filter_id')
      params.delete('filter')
      params.set('filterId', insightId)
      Navigate(
        { pathname: '/chores', search: params.toString() },
        { replace: true },
      )
    } else if (
      !insightId &&
      currentFilterId &&
      INSIGHT_FILTER_DEFS[currentFilterId]
    ) {
      // Only clear filterId if it was set by an insight (not a numeric saved filter)
      params.delete('filterId')
      Navigate(
        { pathname: '/chores', search: params.toString() },
        { replace: true },
      )
    }
  }, [tempFilterMeta?.id, searchParams])

  const {
    handleAssigneeChange,
    handleBulkArchive,
    handleBulkAssignee,
    handleBulkComplete,
    handleBulkDelete,
    handleBulkDueDate,
    handleBulkLabels,
    handleBulkMoveToProject,
    handleBulkMoveToSection,
    handleBulkPriority,
    handleBulkSkip,
    handleChangeDueDate,
    handleChoreAction,
    handleCompleteWithNote,
    handleCompleteWithPastDate,
    handleNudge,
  } = useChoreActions({
    chores,
    setChores,
    userProfile,
    impersonatedUser,
    showSuccess,
    showError,
    showWarning,
    showUndo,
    refetchChores,
    setConfirmModelConfig,
    openModal,
    closeModal,
    modalChore,
    getSelectedChoresData,
    clearSelection,
  })

  const getFilteredChores = useMemo(() => {
    if (activeFilterId || tempFilter) {
      return customFilteredChores
    }

    if (searchTerm?.length > 0) {
      return searchFilteredChores
    }

    const baseChores = hasQuickFilters
      ? quickFilteredChores
      : projectFilteredChores

    return baseChores
  }, [
    activeFilterId,
    tempFilter,
    customFilteredChores,
    hasQuickFilters,
    quickFilteredChores,
    projectFilteredChores,
    searchFilteredChores,
    searchTerm,
  ])

  // Drives the bulk-edit sheet's controls (current value per field, which
  // labels are on all vs some). Only worth computing while selecting.
  const selectionSummary = useMemo(
    () => (isMultiSelectMode ? getSelectionSummary(chores) : null),
    [isMultiSelectMode, getSelectionSummary, chores],
  )

  const { showKeyboardShortcuts } = useKeyboardShortcuts({
    isMultiSelectMode,
    selectedChores,
    searchTerm,
    searchFilter:
      hasQuickFilters || searchTerm?.length > 0 ? 'filtered' : 'All',
    filteredChores: getFilteredChores,
    choreSections,
    openChoreSections,
    handlers: {
      onFocusSearch: () => searchInputRef.current?.focus(),
      onCloseSearch: () => handleSearchClose(),
      onToggleMultiSelect: toggleMultiSelectMode,
      onEnableMultiSelectAndSelectAll: () => {
        toggleMultiSelectMode()
        setTimeout(() => {
          selectAllVisibleChores(null, choreSections, openChoreSections)
        }, 0)
      },
      onSelectAll: () =>
        selectAllVisibleChores(null, choreSections, openChoreSections),
      onClearSelection: clearSelection,
      onBulkComplete: handleBulkComplete,
      onBulkDelete: handleBulkDelete,
      onNavigateToArchived: () => Navigate('/archived'),
      onShowMessage: showSuccess,
    },
  })

  // Clicking a label / priority chip on a task card feeds the advanced filter
  // (as a temp filter) rather than the legacy quick filters. Clicking the same
  // chip again removes that value, so chips toggle.
  const handleLabelFiltering = chipClicked => {
    const type = chipClicked.label ? 'label' : 'priority'
    const value = chipClicked.label
      ? chipClicked.label.id
      : chipClicked.priority
    if (value === undefined || value === null) return

    const selections = conditionsToSelections(tempFilter?.conditions)
    const currentValues = selections[type].values || []
    const isActive = currentValues.some(v => String(v) === String(value))
    selections[type] = {
      operator: selections[type].operator || 'is',
      values: isActive
        ? currentValues.filter(v => String(v) !== String(value))
        : [...currentValues, value],
    }

    const conditions = selectionsToConditions(selections)

    clearQuickFilters()
    setSelectedCalendarDate(null)

    if (conditions.length === 0) {
      clearTempFilter()
      clearActiveFilter()
      return
    }

    const chipName = chipClicked.label
      ? chipClicked.label.name
      : `P${chipClicked.priority}`
    applyTempFilter(
      { conditions, operator: 'AND' },
      // Keep whatever the temp filter was already labelled as (e.g. an
      // in-progress saved-filter edit); only name it when starting fresh.
      tempFilterMeta ?? { name: chipName },
    )
  }

  // Helper to update URL with filter parameters
  const updateFilterUrl = (filterType, filterValue) => {
    const params = new URLSearchParams(searchParams)

    // Clear existing filter params
    params.delete('filter')
    params.delete('filterId')
    params.delete('filter_id')

    // Set new filter param (use filterId for advanced filters)
    if (filterType && filterValue) {
      params.set(filterType, filterValue)
    }

    // Always navigate with params (preserves project param)
    Navigate(
      { pathname: '/chores', search: params.toString() },
      { replace: true },
    )
  }

  const clearTempFilterAndUrl = () => {
    clearTempFilter()
    updateFilterUrl(null, null)
  }

  const handleSearchChange = e => {
    clearActiveFilter()
    if (hasQuickFilters) {
      clearQuickFilters()
    }
    const search = e.target.value
    if (search === '') {
      setSearchTerm('')
      setSelectedCalendarDate(null)
      return
    }

    const term = search.toLowerCase()
    setSearchTerm(term)
    // Clear selected calendar date when search changes
    setSelectedCalendarDate(null)
  }
  const handleSearchClose = () => {
    setSearchTerm('')
    setSelectedCalendarDate(null)
    if (searchParams.has('search')) {
      const params = new URLSearchParams(searchParams)
      params.delete('search')
      setSearchParams(params, { replace: true })
    }
  }

  const setSelectedChoreSectionWithCache = value => {
    setSelectedChoreSection(value)
    localStorage.setItem('selectedChoreSection', value)
  }

  const setChoreSortByWithCache = value => {
    setChoreSortBy(value)
    localStorage.setItem('choreSortBy', value)
  }

  const setChoreSortDirectionWithCache = value => {
    setChoreSortDirection(value)
    localStorage.setItem('choreSortDirection', value)
  }

  const setOpenChoreSectionsWithCache = value => {
    setOpenChoreSections(value)
    localStorage.setItem('openChoreSections', JSON.stringify(value))
  }

  useEffect(() => {
    if (!isDateView) setSelectedCalendarDate(null)
    // The calendar and week have no search box, so a leftover term would hide tasks
    // with no way to see why.
    else setSearchTerm('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode])

  // The assignee filter ("Mine", "Available to me", ...) is applied inside
  // ChoresGrouper, not in projectFilteredChores, so it can hide every task
  // while the unfiltered list still looks full. It narrows like any other.
  const hasAssigneeNarrowing =
    ASSIGNEE_FILTER_KEYS.includes(selectedChoreFilter)
  const hasAssigneeFilter = Boolean(
    selectedChoreFilter && selectedChoreFilter !== 'anyone',
  )

  // "Narrowed" means the user actively cut the list down (search, quick
  // filters, a saved filter, the assignee filter). Picking a project is not
  // narrowing: an empty project is an empty place, not a filtered-away result.
  const isNarrowed = Boolean(
    searchTerm?.length > 0 ||
    hasQuickFilters ||
    activeFilterId ||
    hasAssigneeFilter,
  )
  // The archive is circle-wide, so the way in sits under the plain list only,
  // not under a search, a filter or a single project.
  const showArchivedLink =
    isListView && !isNarrowed && !isCustomProjectSelected && !isMultiSelectMode
  const { data: archivedChores } = useArchivedChores({
    enabled: showArchivedLink,
  })
  // Worth its own wording: the assignee filter is the one narrowing that is
  // easy to forget you left on, so name it rather than saying "filters".
  const isAssigneeOnlyNarrowing = Boolean(
    hasAssigneeNarrowing &&
    !searchTerm?.length &&
    !hasQuickFilters &&
    !activeFilterId,
  )

  // Seeding the template search with the project name only helps when the
  // library has something to show for it; otherwise the link would open
  // straight onto an empty result, so it falls back to the unfiltered library.
  const projectTemplateQuery = useMemo(() => {
    const name = isCustomProjectSelected ? selectedProject?.name?.trim() : ''
    if (!name) return ''
    return filterTaskTemplates(name).length > 0 ? name : ''
  }, [isCustomProjectSelected, selectedProject?.name])

  // What the list actually renders. Sections are the source of truth outside
  // of search, since they are the only place the assignee filter is applied.
  const visibleChoreCount = useMemo(
    () =>
      choreSections.reduce(
        (total, section) => total + (section.content?.length || 0),
        0,
      ),
    [choreSections],
  )

  // ChoresGrouper can put a task in more than one calculated label section.
  // A workflow view must render each task once, so de-duplicate the visible
  // section contents while preserving their current order.
  const boardChores = useMemo(() => {
    const source =
      searchTerm?.length > 0
        ? getFilteredChores
        : choreSections.flatMap(section => section.content || [])
    return [...new Map(source.map(chore => [String(chore.id), chore])).values()]
  }, [choreSections, getFilteredChores, searchTerm])

  const overdueGroup =
    isListView &&
    !searchTerm &&
    choreSections.find(section => section.isOverdueGroup)
  // Other groupings can list a task more than once. Use the same unique
  // results as the board, or the calendar's own filtered tasks in date views.
  const catchUpSource = isDateView ? getFilteredChores : boardChores
  const catchUp = useCatchUp({
    chores,
    disabled: isMultiSelectMode,
    members: membersData?.res,
    overdue: overdueGroup
      ? overdueGroup.content
      : catchUpSource.filter(task => isOverdue(task)),
    userId: userProfile?.id,
  })

  const clearNarrowing = () => {
    clearQuickFilters()
    setSearchTerm('')
    clearActiveFilter()
    setSelectedChoreFilterWithCache('anyone')
    updateFilterUrl(null, null)
  }

  const appendChore = (prev, newChore) => {
    let newChores = [...prev, newChore]

    if (impersonatedUser) {
      newChores = newChores.filter(
        chore => chore.assignedTo === impersonatedUser.userId,
      )
    }

    return newChores
  }

  // Uses functional setState so back-to-back calls (e.g. creating several
  // voice-captured tasks in a row) each build on the latest state instead of
  // a closure snapshot taken before earlier calls landed.
  const updateChores = newChore => {
    setChores(prev => appendChore(prev, newChore))
    clearQuickFilters()
  }

  // Both date views list a day's tasks as compact rows. Shift+click ranges run
  // over `rangeChores`, which may cover more days.
  const renderDateViewTasks = (dayChores, rangeChores = dayChores) => (
    <ChoreListView
      chores={dayChores}
      viewMode='compact'
      showDividers
      membersData={membersData}
      handleLabelFiltering={handleLabelFiltering}
      handleChoreAction={handleChoreAction}
      isMultiSelectMode={isMultiSelectMode}
      selectedChores={selectedChores}
      toggleChoreSelection={toggleChoreSelection}
      onOpenBulkMenu={openBulkMenu}
      onLongPressChore={enterMultiSelectWithChore}
      onModifierClickChore={(choreId, isRange) =>
        selectChoreByClick(choreId, isRange, rangeChores)
      }
    />
  )

  // The auth flow owns signed-out navigation, including logout cleanup.
  if (!localStorage.getItem('token')) return null

  // Only failed essential queries without cached data need an error screen.
  if ((choresError && !choresData) || (userProfileError && !userProfile)) {
    return (
      <Container maxWidth='md'>
        <EmptyState
          variant='error'
          fullHeight
          icon={<CloudOff />}
          title={t('chores:empty.errorTitle')}
          description={
            choresErrorDetails?.message || t('chores:empty.errorDescription')
          }
          primaryAction={{
            label: t('chores:empty.errorAction'),
            onClick: () => {
              refetchChores()
              queryClient.invalidateQueries({ queryKey: ['userProfile'] })
            },
          }}
        />
      </Container>
    )
  }

  // Secondary metadata must not hide an already usable task list.
  if (isUserProfileLoading || choresLoading) {
    return (
      <>
        <LoadingComponent />
      </>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
      }}
    >
      <Container
        maxWidth={
          viewMode === 'board' && isCustomProjectSelected
            ? false
            : // The week's day columns need the room; phones are unaffected.
              viewMode === 'week'
              ? 'xl'
              : 'md'
        }
        sx={{ px: 1, pt: { xs: 1, md: 3 }, minWidth: 0 }}
      >
        <PageHeader />

        <ChoreToolbar
          enableBoard={isCustomProjectSelected}
          members={membersData?.res || []}
          labels={userLabels || []}
          projects={projectsWithDefault}
          tempFilter={tempFilter}
          tempFilterMeta={tempFilterMeta}
          applyTempFilter={applyTempFilter}
          clearTempFilter={clearTempFilterAndUrl}
          saveFilter={saveFilter}
          updateFilter={updateFilter}
          onFilterSaved={name =>
            showSuccess({
              title: t('chores:list.filterSaved'),
            })
          }
          onClearAllFilters={() => {
            clearQuickFilters()
            clearActiveFilter()
            setSelectedChoreFilterWithCache('anyone')
            setSelectedProjectWithCache(
              projectsWithDefault.find(p => p.id === 'default') || null,
            )
            updateFilterUrl(null, null)
          }}
          resultCount={getFilteredChores.length}
          totalCount={
            hasQuickFilters || hasFilterApplied
              ? projectFilteredChores.length
              : undefined
          }
          selectedProject={selectedProject}
          onProjectSelect={handleProjectSelect}
          selectedAssigneeFilter={selectedChoreFilter}
          onAssigneeFilterChange={filter => {
            setSelectedChoreFilterWithCache(filter)
            if (activeFilterId) {
              clearActiveFilter()
              updateFilterUrl(null, null)
            }
          }}
          savedFilters={savedFilters}
          activeFilterId={activeFilterId}
          onSavedFilterClick={filterId => {
            if (activeFilterId === filterId) {
              clearActiveFilter()
              updateFilterUrl(null, null)
            } else {
              clearQuickFilters()
              setSearchTerm('')
              if (selectedChoreFilter !== 'anyone') {
                setSelectedChoreFilterWithCache('anyone')
              }
              const filter = savedFilters.find(f => f.id === filterId)
              if (filter?.conditions?.some(c => c.type === 'project')) {
                setSelectedProjectWithCache(null)
              }
              applyCustomFilter(filterId)
              updateFilterUrl('filterId', filterId)
            }
          }}
          onSavedFilterEdit={filter => {
            setEditingFilter(filter)
            setShowAdvancedFilterBuilder(true)
          }}
          onSavedFilterDelete={deleteFilter}
          onSavedFilterPin={pinFilter}
          selectedGroupBy={selectedChoreSection}
          onGroupBySelect={value => {
            setSelectedChoreSectionWithCache(value)
            clearQuickFilters()
          }}
          selectedSort={choreSortBy}
          onSortChange={setChoreSortByWithCache}
          sortDirection={choreSortDirection}
          onSortDirectionChange={setChoreSortDirectionWithCache}
          viewMode={viewMode}
          onToggleViewMode={toggleViewMode}
          isMultiSelectMode={isMultiSelectMode}
          onToggleMultiSelect={toggleMultiSelectMode}
          searchTerm={searchTerm}
          onSearchChange={handleSearchChange}
          onSearchClose={handleSearchClose}
          searchInputRef={searchInputRef}
          showKeyboardShortcuts={showKeyboardShortcuts}
        />

        {!overdueGroup && catchUp.action && (
          <Box
            sx={{ display: 'flex', justifyContent: 'flex-end', mx: 1, my: 1.5 }}
          >
            {catchUp.action}
          </Box>
        )}
        {catchUp.sheet}
        <MultiSelectToolbar
          isVisible={isMultiSelectMode}
          menuAnchor={bulkMenuAnchor}
          onMenuClose={closeBulkMenu}
          selectedCount={selectedChores.size}
          onSelectAll={() =>
            selectAllVisibleChores(
              isProjectWorkflowView
                ? boardChores
                : searchTerm?.length > 0 || hasQuickFilters || activeFilterId
                  ? getFilteredChores
                  : null,
              choreSections,
              openChoreSections,
            )
          }
          onClear={clearSelection}
          onComplete={handleBulkComplete}
          onSkip={handleBulkSkip}
          onArchive={handleBulkArchive}
          onDelete={handleBulkDelete}
          onMoveToProject={handleBulkMoveToProject}
          onMoveToSection={
            isProjectWorkflowView ? handleBulkMoveToSection : undefined
          }
          onSetDueDate={handleBulkDueDate}
          onSetAssignee={handleBulkAssignee}
          onSetPriority={handleBulkPriority}
          onToggleLabel={handleBulkLabels}
          selectionSummary={selectionSummary}
          members={membersData?.res || []}
          labels={userLabels || []}
          projects={projects}
          sections={isProjectWorkflowView ? multiSelectSections : []}
          showKeyboardShortcuts={showKeyboardShortcuts}
          selectAllDisabled={
            isProjectWorkflowView
              ? selectedChores.size === boardChores.length
              : searchTerm?.length > 0 || hasQuickFilters
                ? selectedChores.size === getFilteredChores.length
                : selectedChores.size ===
                  choreSections.flatMap(s => s.content || []).length
          }
        />

        {/* Empty state. Three different situations, three different messages:
            nothing created yet, nothing left after narrowing, or an empty
            project. Only the middle one is about filters.
            The trigger is what the list actually renders, not the pre-filter
            count, so a view emptied purely by the assignee filter still
            explains itself instead of showing a blank page. */}
        {(searchTerm?.length > 0
          ? getFilteredChores.length === 0
          : visibleChoreCount === 0) &&
          // Boards remain useful when empty because users can still manage columns.
          isListView &&
          (chores.length === 0 ? (
            <EmptyState
              variant='empty'
              fullHeight
              icon={<EditCalendar />}
              title={t('chores:empty.noTasksTitle')}
              description={t('chores:empty.noTasksDescription')}
              primaryAction={{
                label: t('chores:empty.createTask'),
                startDecorator: <Add />,
                onClick: () => setAddTaskModalOpen(true),
              }}
              // An empty workspace is where a ready-made set of tasks is worth
              // most, so this replaces the old "More options" link to the full
              // create page: that was the same action with more fields, not a
              // different way in.
              secondaryAction={{
                label: t('chores:empty.browseTemplates'),
                to: `/templates?from=${TEMPLATE_ENTRY_POINT.EMPTY_STATE}`,
              }}
            />
          ) : isNarrowed &&
            (searchTerm?.length > 0 ||
              activeFilterId ||
              projectFilteredChores.length > 0) ? (
            <EmptyState
              variant='no-results'
              fullHeight
              icon={<SearchOff />}
              title={t('chores:empty.noMatchTitle')}
              description={
                searchTerm?.length > 0
                  ? t('chores:empty.noMatchSearch', { term: searchTerm })
                  : isAssigneeOnlyNarrowing
                    ? t(`chores:empty.assignee.${selectedChoreFilter}`)
                    : t('chores:empty.noMatchFilters')
              }
              primaryAction={{
                label:
                  searchTerm?.length > 0
                    ? t('chores:empty.clearSearch')
                    : isAssigneeOnlyNarrowing
                      ? t('chores:empty.showEveryone')
                      : t('chores:empty.clearFilters'),
                onClick: clearNarrowing,
              }}
            />
          ) : isCustomProjectSelected ? (
            <EmptyState
              variant='empty'
              fullHeight
              icon={<EditCalendar />}
              title={t('chores:empty.projectTitle', {
                name: selectedProject.name,
              })}
              description={t('chores:empty.projectDescription')}
              primaryAction={{
                label: t('chores:empty.addTaskHere'),
                startDecorator: <Add />,
                onClick: () => setAddTaskModalOpen(true),
              }}
              // Someone who just made a project called "Car" and found it
              // empty is the strongest intent signal the app gets, so the
              // project name seeds the search — but only when it actually
              // matches something, since landing on "no results" is a worse
              // start than the full library. This takes the slot that led
              // back out to unfiled tasks — the project switcher already does
              // that, and leaving is the weaker thing to offer here.
              secondaryAction={{
                label: t('chores:empty.browseTemplates'),
                to:
                  `/templates?from=${TEMPLATE_ENTRY_POINT.PROJECT_EMPTY_STATE}` +
                  `&project=${encodeURIComponent(selectedProject.id)}` +
                  (projectTemplateQuery
                    ? `&q=${encodeURIComponent(projectTemplateQuery)}`
                    : ''),
              }}
            />
          ) : (
            <EmptyState
              variant='empty'
              fullHeight
              icon={<EditCalendar />}
              title={t('chores:empty.noProjectTitle')}
              description={t('chores:empty.noProjectDescription')}
              primaryAction={{
                label: t('chores:empty.createTask'),
                startDecorator: <Add />,
                onClick: () => setAddTaskModalOpen(true),
              }}
            />
          ))}
        {searchTerm?.length > 0 && isListView && (
          <ChoreListView
            chores={getFilteredChores}
            viewMode={viewMode}
            membersData={membersData}
            handleLabelFiltering={handleLabelFiltering}
            handleChoreAction={handleChoreAction}
            isMultiSelectMode={isMultiSelectMode}
            selectedChores={selectedChores}
            toggleChoreSelection={toggleChoreSelection}
            onOpenBulkMenu={openBulkMenu}
            onLongPressChore={enterMultiSelectWithChore}
            onModifierClickChore={selectChoreByClick}
          />
        )}
        {isProjectWorkflowView && isCustomProjectSelected && (
          <ProjectBoard
            chores={boardChores}
            projectId={selectedProject.id}
            displayMode={viewMode === 'project-list' ? 'list' : 'board'}
            membersData={membersData}
            handleChoreAction={handleChoreAction}
            handleLabelFiltering={handleLabelFiltering}
            isMultiSelectMode={isMultiSelectMode}
            selectedChores={selectedChores}
            toggleChoreSelection={toggleChoreSelection}
            onOpenBulkMenu={openBulkMenu}
            toggleSectionSelection={toggleSectionSelection}
            onModifierClickChore={selectChoreByClick}
            onLongPressChore={enterMultiSelectWithChore}
            onTaskCreated={updateChores}
            userLabels={userLabels || []}
            onAddTask={(sectionId, text) => {
              setAddTaskSectionContext({
                projectId: selectedProject.id,
                sectionId,
                text,
              })
              setAddTaskModalOpen(true)
            }}
          />
        )}
        {viewMode === 'calendar' && (
          <ChoreCalendar
            chores={getFilteredChores}
            selectedDate={selectedCalendarDate}
            onSelectDate={setSelectedCalendarDate}
            onAddTask={date => {
              setAddTaskDueDate(date)
              setAddTaskModalOpen(true)
            }}
            renderTasks={renderDateViewTasks}
          />
        )}
        {viewMode === 'week' && (
          <ChoreWeek
            chores={getFilteredChores}
            selectedDate={selectedCalendarDate}
            onSelectDate={setSelectedCalendarDate}
            onAddTask={date => {
              setAddTaskDueDate(date)
              setAddTaskModalOpen(true)
            }}
            renderTasks={renderDateViewTasks}
            membersData={membersData}
            handleChoreAction={handleChoreAction}
            handleLabelFiltering={handleLabelFiltering}
            isMultiSelectMode={isMultiSelectMode}
            selectedChores={selectedChores}
            toggleChoreSelection={toggleChoreSelection}
            onOpenBulkMenu={openBulkMenu}
            onModifierClickChore={selectChoreByClick}
          />
        )}
        {searchTerm.length === 0 && isListView && (
          <AccordionGroup transition='0.2s ease' disableDivider>
            {choreSections.map((section, index) => {
              if (section.content.length === 0) return null
              return (
                <Accordion
                  key={section.name + index}
                  sx={{
                    my: 0,
                    px: 0,
                  }}
                  expanded={Boolean(openChoreSections[index])}
                >
                  <Divider orientation='horizontal'>
                    {(() => {
                      const sectionSelectedCount = section.content.filter(
                        chore => selectedChores.has(chore.id),
                      ).length
                      const allSelected =
                        sectionSelectedCount === section.content.length
                      const partiallySelected =
                        sectionSelectedCount > 0 && !allSelected
                      return (
                        <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
                          {/* Its own zone rather than nested inside the chip
                              below — a checkbox inside a clickable chip is two
                              interactive targets fighting over one tap.
                              Butted flush against the chip (shared background,
                              opposite corner radii) so the pair still reads as
                              a single pill. */}
                          {isMultiSelectMode && (
                            <Box
                              role='checkbox'
                              aria-checked={
                                allSelected
                                  ? 'true'
                                  : partiallySelected
                                    ? 'mixed'
                                    : 'false'
                              }
                              tabIndex={0}
                              onClick={() =>
                                toggleSectionSelection(section.content)
                              }
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  toggleSectionSelection(section.content)
                                }
                              }}
                              title={t('archived.selectSectionTitle')}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 30,
                                cursor: 'pointer',
                                borderRadius: '999px 0 0 999px',
                                bgcolor:
                                  allSelected || partiallySelected
                                    ? 'primary.solidBg'
                                    : 'neutral.softBg',
                                color:
                                  allSelected || partiallySelected
                                    ? 'primary.solidColor'
                                    : 'transparent',
                                '&:hover': {
                                  bgcolor:
                                    allSelected || partiallySelected
                                      ? 'primary.solidHoverBg'
                                      : 'neutral.softHoverBg',
                                },
                              }}
                            >
                              {allSelected ? (
                                <Check sx={{ fontSize: 16 }} />
                              ) : (
                                <Remove sx={{ fontSize: 16 }} />
                              )}
                            </Box>
                          )}
                          <Chip
                            variant='soft'
                            color='neutral'
                            size='md'
                            onClick={() => {
                              if (openChoreSections[index]) {
                                const newOpenChoreSections = {
                                  ...openChoreSections,
                                }
                                delete newOpenChoreSections[index]
                                setOpenChoreSectionsWithCache(
                                  newOpenChoreSections,
                                )
                              } else {
                                setOpenChoreSectionsWithCache({
                                  ...openChoreSections,
                                  [index]: true,
                                })
                              }
                            }}
                            sx={{
                              borderRadius: isMultiSelectMode
                                ? '0 999px 999px 0'
                                : undefined,
                            }}
                            endDecorator={
                              openChoreSections[index] ? (
                                <ExpandCircleDown
                                  color='primary'
                                  sx={{ transform: 'rotate(180deg)' }}
                                />
                              ) : (
                                <ExpandCircleDown color='primary' />
                              )
                            }
                            startDecorator={
                              <Chip color='primary' size='sm' variant='soft'>
                                {section?.content?.length}
                              </Chip>
                            }
                          >
                            {section.isOnHold
                              ? t('common:away.onHold')
                              : section.name}
                          </Chip>
                          {section.isOverdueGroup && catchUp.action && (
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                ml: 2,
                              }}
                            >
                              {catchUp.action}
                            </Box>
                          )}
                        </Box>
                      )
                    })()}
                  </Divider>
                  <AccordionDetails
                    sx={{
                      px: 0,
                      flexDirection: 'column',
                      ['& > *']: {
                        px: 0,
                      },
                    }}
                  >
                    {openChoreSections[index] && (
                      <ChoreListView
                        chores={section.content}
                        viewMode={viewMode}
                        membersData={membersData}
                        handleLabelFiltering={handleLabelFiltering}
                        handleChoreAction={handleChoreAction}
                        isMultiSelectMode={isMultiSelectMode}
                        selectedChores={selectedChores}
                        toggleChoreSelection={toggleChoreSelection}
                        onOpenBulkMenu={openBulkMenu}
                        onLongPressChore={enterMultiSelectWithChore}
                        onModifierClickChore={(choreId, isRange) =>
                          // A range can run across the open sections.
                          selectChoreByClick(
                            choreId,
                            isRange,
                            choreSections
                              .filter((_section, i) => openChoreSections[i])
                              .flatMap(({ content }) => content),
                          )
                        }
                      />
                    )}
                  </AccordionDetails>
                </Accordion>
              )
            })}
          </AccordionGroup>
        )}
        {showArchivedLink && archivedChores?.length > 0 && (
          <Box
            sx={{ display: 'flex', justifyContent: 'center', mt: 2, mb: 10 }}
          >
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              startDecorator={<Archive />}
              onClick={() => Navigate('/archived')}
            >
              {t('archived.heading')}
            </Button>
          </Box>
        )}
        {/* The selection bar lives in this same bottom slot, so the add button
            steps aside for it rather than stacking on top of it: while you are
            picking tasks, creating one is not the action you want. */}
        <ScrollHideFab sx={{ display: isMultiSelectMode ? 'none' : undefined }}>
          <IconButton
            data-testid='open-add-task-modal'
            color='primary'
            variant='solid'
            sx={{
              borderRadius: '50%',
              width: 50,
              height: 50,
              zIndex: 101,
              position: 'relative',
            }}
            onClick={() => setAddTaskModalOpen(true)}
            aria-label={t('common:home.capture.add')}
            title={t('common:home.capture.add')}
          >
            <Add />
            <KeyboardShortcutHint
              corner
              show={showKeyboardShortcuts}
              shortcut='J'
              sx={{ insetInlineEnd: 0, top: -4 }}
            />
          </IconButton>
        </ScrollHideFab>
        <NotificationAccessSnackbar
          hasDueTask={Boolean(
            choresData?.res?.some(chore => Boolean(chore.nextDueDate)),
          )}
        />
        <PolicyUpdatePrompt />
        <FeedbackPrompt />
        {addTaskModalOpen && (
          <TaskInput
            key={initialShare?.id || 'quick-add'}
            onChoreUpdate={updateChores}
            isModalOpen={addTaskModalOpen}
            initialMode={addTaskInitialMode}
            initialDueDate={addTaskDueDate}
            lockedProjectId={addTaskSectionContext?.projectId}
            initialSectionId={addTaskSectionContext?.sectionId}
            initialText={addTaskSectionContext?.text}
            initialShare={initialShare}
            onClose={forceRefresh => {
              setAddTaskModalOpen(false)
              setAddTaskInitialMode(null)
              setAddTaskDueDate(null)
              setInitialShare(null)
              setAddTaskSectionContext(null)

              if (forceRefresh) {
                refetchChores()
              }
            }}
          />
        )}
      </Container>

      <Sidepanel
        chores={customFilteredChores}
        allChores={chores}
        performers={membersData?.res || []}
        applyTempFilter={applyTempFilter}
        clearTempFilter={clearTempFilterAndUrl}
        tempFilter={tempFilter}
      />

      {/* Confirmation Modal for bulk operations */}
      {confirmModelConfig?.isOpen && (
        <ConfirmationModal config={confirmModelConfig} />
      )}

      <ChoreModals
        activeModal={activeModal}
        modalChore={modalChore}
        membersData={membersData}
        onChangeDueDate={handleChangeDueDate}
        onCompleteWithPastDate={handleCompleteWithPastDate}
        onAssigneeChange={handleAssigneeChange}
        onCompleteWithNote={handleCompleteWithNote}
        onNudge={handleNudge}
        onClose={closeModal}
      />

      {/* Advanced Filter Builder */}
      <AdvancedFilterBuilder
        isOpen={showAdvancedFilterBuilder}
        onClose={() => {
          setShowAdvancedFilterBuilder(false)
          setEditingFilter(null)
        }}
        onSave={filter => {
          if (filter.id) {
            // Update existing filter
            updateFilter(filter.id, {
              name: filter.name,
              description: filter.description,
              color: filter.color,
              conditions: filter.conditions,
              operator: filter.operator,
            })
            showSuccess({
              title: t('chores:list.filterUpdated'),
            })
          } else {
            // Create new filter — the mutation re-checks the plan allowance,
            // so only announce it once it actually saved.
            saveFilter(filter)
              .then(() => {
                showSuccess({
                  title: t('chores:list.advancedFilterCreated'),
                })
              })
              .catch(() => {})
          }
          setShowAdvancedFilterBuilder(false)
          setEditingFilter(null)
        }}
        members={membersData?.res || []}
        labels={userLabels || []}
        projects={projectsWithDefault}
        allChores={searchFilteredChores}
        userProfile={userProfile}
        editingFilter={editingFilter}
      />
    </div>
  )
}

export default MyChores
