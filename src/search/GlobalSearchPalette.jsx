import {
  AddRounded,
  ArchiveOutlined,
  ArrowBack,
  AutoAwesomeMotionOutlined,
  CancelRounded,
  CheckCircleOutline,
  CheckRounded,
  CloseRounded,
  DateRangeOutlined,
  ExpandLessRounded,
  ExpandMoreRounded,
  FilterAltOutlined,
  FolderOutlined,
  HistoryRounded,
  InboxOutlined,
  LabelOutlined,
  PersonOutline,
  SearchRounded,
  SettingsOutlined,
  TodayOutlined,
  TollOutlined,
  WidgetsOutlined,
} from '@mui/icons-material'
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import AppModal from '../components/common/AppModal'
import SearchInput from '../components/common/SearchInput'
import { TEMPLATE_ENTRY_POINT } from '../data/taskTemplates'
import { useKeyboardViewport } from '../hooks/useKeyboardViewport'
import {
  filterSearchDocuments,
  getSearchGroup,
  resolveSearchRecents,
} from './searchProviders'
import {
  createSearchIndex,
  groupMatches,
  searchDescription,
} from './searchRanking'
import { writeRecents } from './searchRecents'
import { useSearchDocuments } from './useSearchDocuments'

const SHORTCUTS = ['action:create', 'action:today', 'action:tasks']
const PREVIEW_SIZE = 3

const ICONS = {
  tasks: <CheckCircleOutline />,
  archivedTasks: <ArchiveOutlined />,
  history: <HistoryRounded />,
  projects: <FolderOutlined />,
  labels: <LabelOutlined />,
  people: <PersonOutline />,
  settings: <SettingsOutlined />,
  actions: <AddRounded />,
}

const buildQuickActions = t => [
  {
    id: 'action:create',
    provider: 'actions',
    title: t('search.actions.createTask'),
    keywords: 'new task chore add create',
    // Reuses the widget deep-link param so this lands on the task list with the
    // quick-add modal open, instead of the full create page.
    route: '/chores?add_task=1',
  },
  {
    id: 'action:create-label',
    provider: 'actions',
    title: t('search.actions.createLabel'),
    keywords: 'new label tag add create',
    route: '/labels?create=1',
  },
  {
    id: 'action:create-project',
    provider: 'actions',
    title: t('search.actions.createProject'),
    keywords: 'new project folder add create',
    route: '/projects?create=1',
  },
  {
    id: 'action:create-filter',
    provider: 'actions',
    title: t('search.actions.createFilter'),
    keywords: 'new filter view saved search add create',
    route: '/filters?create=1',
  },
  // Every destination in the nav drawer is reachable from here, so the palette
  // is a complete way to move around the app without opening the drawer.
  ...[
    {
      id: 'action:today',
      title: t('search.actions.viewToday'),
      keywords: 'today due my day agenda open',
      route: '/today',
      icon: <TodayOutlined />,
    },
    {
      id: 'action:upcoming',
      title: t('search.actions.viewUpcoming'),
      keywords: 'upcoming overdue week next 7 days agenda schedule open',
      route: '/upcoming',
      icon: <DateRangeOutlined />,
    },
    {
      id: 'action:tasks',
      title: t('search.actions.viewAllTasks'),
      keywords: 'tasks chores list all open',
      route: '/chores',
      icon: <InboxOutlined />,
    },
    {
      id: 'action:archived',
      title: t('search.actions.viewArchivedTasks'),
      keywords: 'archive archived tasks completed open',
      route: '/archived',
      icon: <ArchiveOutlined />,
    },
    {
      id: 'action:things',
      title: t('search.actions.viewThings'),
      keywords: 'things devices sensors trackers state open',
      route: '/things',
      icon: <WidgetsOutlined />,
    },
    {
      id: 'action:labels',
      title: t('search.actions.viewLabels'),
      keywords: 'labels tags open',
      route: '/labels',
      icon: <LabelOutlined />,
    },
    {
      id: 'action:projects',
      title: t('search.actions.viewProjects'),
      keywords: 'projects folders groups open',
      route: '/projects',
      icon: <FolderOutlined />,
    },
    {
      id: 'action:filters',
      title: t('search.actions.viewFilters'),
      keywords: 'filters saved views open',
      route: '/filters',
      icon: <FilterAltOutlined />,
    },
    {
      id: 'action:templates',
      title: t('search.actions.viewTemplates'),
      keywords: 'routines templates library ready-made import open',
      route: `/templates?from=${TEMPLATE_ENTRY_POINT.NAVIGATION}`,
      icon: <AutoAwesomeMotionOutlined />,
    },
    {
      id: 'action:activities',
      title: t('search.actions.viewActivities'),
      keywords: 'activities history timeline log open',
      route: '/activities',
      icon: <HistoryRounded />,
    },
    {
      id: 'action:points',
      title: t('search.actions.viewPoints'),
      keywords: 'points rewards score leaderboard open',
      route: '/points',
      icon: <TollOutlined />,
    },
    {
      id: 'action:settings',
      title: t('search.actions.openSettings'),
      keywords: 'settings preferences configuration open',
      route: '/settings',
      icon: <SettingsOutlined />,
    },
  ].map(action => ({
    ...action,
    provider: 'actions',
  })),
]

// Typing "/" as the first character switches the palette into navigation mode,
// borrowing the slash-menu reflex from Notion and Slack. The sigil itself is
// stripped from the visible query so the mode reads as state (the chip in the
// input) rather than as syntax the person has to keep typing around.
const MODE_SIGIL = '/'

const parseMode = value => {
  const text = typeof value === 'string' ? value : ''
  return text.startsWith(MODE_SIGIL)
    ? { mode: 'actions', term: text.slice(MODE_SIGIL.length).trimStart() }
    : { mode: null, term: text }
}

const Highlight = ({ query, text }) => {
  if (!text || !query.trim()) return text || null
  const words = query.trim().split(/\s+/).filter(Boolean)
  const escaped = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!escaped.length) return text
  const pattern = new RegExp(`(${escaped.join('|')})`, 'ig')
  const isMatch = new RegExp(`^(${escaped.join('|')})$`, 'i')
  return String(text)
    .split(pattern)
    .map((part, index) =>
      isMatch.test(part) ? (
        <Box
          component='mark'
          key={index}
          sx={{ bgcolor: 'transparent', color: 'inherit', fontWeight: 'xl' }}
        >
          {part}
        </Box>
      ) : (
        part
      ),
    )
}

const SearchContainer = ({ children, onClose, presentation }) => {
  const { t } = useTranslation()

  const keyboard = useKeyboardViewport(presentation === 'page')
  if (presentation === 'page') {
    return (
      <Box
        component='main'
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100dvh',
          pt: keyboard.top
            ? `${keyboard.top}px`
            : 'var(--safe-area-inset-top, 0px)',
          pb: keyboard.bottom
            ? `${keyboard.bottom}px`
            : 'var(--safe-area-inset-bottom, 0px)',
          minHeight: 0,
          overflow: 'hidden',
          bgcolor: 'background.body',
        }}
      >
        {children}
      </Box>
    )
  }

  return (
    <AppModal
      open
      onClose={onClose}
      disableRestoreFocus
      showCloseButton={false}
      aria-label={t('search.title')}
      size='lg'
      maxHeight='min(720px, calc(100dvh - 48px))'
      sx={{
        position: 'absolute',
        top: 'clamp(24px, calc((100dvh - 720px) / 2), 14dvh)',
      }}
      contentSx={{
        px: 0,
        pb: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {children}
    </AppModal>
  )
}

const buildRows = ({
  actions,
  expanded,
  isLoading,
  mode,
  recentItems,
  results,
  t,
  term,
}) => {
  const rows = []
  const addGroup = (group, items, limit = false) => {
    const open = expanded.includes(group)
    const preview = limit && items.length > PREVIEW_SIZE
    const shown = preview && !open ? items.slice(0, PREVIEW_SIZE) : items
    shown.forEach((item, index) =>
      rows.push({ item, heading: index === 0 ? group : null }),
    )
    if (preview)
      rows.push({
        item: {
          id: 'expand:' + group,
          expand: group,
          title: open
            ? t('search.showLess')
            : t('search.showAll', { count: items.length }),
          icon: open ? <ExpandLessRounded /> : <ExpandMoreRounded />,
        },
      })
  }
  if (!results) {
    if (mode) addGroup('actions', actions)
    else {
      addGroup('recent', recentItems)
      addGroup(
        'shortcuts',
        actions.filter(action => SHORTCUTS.includes(action.id)),
      )
    }
  } else if (mode) {
    addGroup(
      'actions',
      results.top ? [results.top, ...results.matches] : results.matches,
    )
  } else if (!isLoading) {
    if (results.top) addGroup('top', [results.top])
    const groups = groupMatches(results.matches, getSearchGroup)
    for (const [group, items] of groups) addGroup(group, items, true)
    if (!results.count) {
      rows.push({
        item: {
          id: 'action:create-named',
          provider: 'actions',
          title: t('search.createNamed', { query: term }),
          route: '/chores?add_task=1',
          state: { newTaskText: term },
        },
      })
    } else if (results.canFilterTasks) {
      rows.push({
        item: {
          id: 'action:filter-tasks',
          provider: 'actions',
          icon: <FilterAltOutlined />,
          title: t('search.actions.filterTasks', { query: term }),
          route: '/chores?search=' + encodeURIComponent(term),
        },
      })
    }
  }
  return rows
}

const GlobalSearchPalette = ({
  initialQuery,
  onClose,
  onSelect,
  presentation = 'modal',
  saved,
}) => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { documents, isLoading, recents, scope } = useSearchDocuments()
  const page = presentation === 'page'
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const listId = useId()
  const [query, setQuery] = useState(
    () => saved?.query ?? parseMode(initialQuery).term,
  )
  const [mode, setMode] = useState(
    () => saved?.mode ?? parseMode(initialQuery).mode,
  )
  const [showArchived, setShowArchived] = useState(saved?.showArchived ?? false)
  const [expanded, setExpanded] = useState(saved?.expanded ?? [])
  const [cleared, setCleared] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(
    saved?.selectedIndex ?? (page ? -1 : 0),
  )
  const restoreScroll = useRef(saved?.scrollTop)
  const term = query.trim()
  const actions = useMemo(() => buildQuickActions(t), [t])
  const visible = useMemo(
    () => filterSearchDocuments(documents, showArchived),
    [documents, showArchived],
  )
  const search = useMemo(
    () => createSearchIndex(mode ? actions : [...visible, ...actions]),
    [actions, mode, visible],
  )
  const results = useMemo(() => (term ? search(term) : null), [term, search])
  const recentItems = useMemo(
    () => (cleared ? [] : resolveSearchRecents(recents, visible)),
    [cleared, recents, visible],
  )
  const rows = useMemo(
    () =>
      buildRows({
        actions,
        expanded,
        isLoading,
        mode,
        recentItems,
        results,
        t,
        term,
      }),
    [actions, expanded, isLoading, mode, recentItems, results, t, term],
  )
  const active = rows[selectedIndex]?.item
  useLayoutEffect(() => {
    if (isLoading || restoreScroll.current === undefined) return
    listRef.current.scrollTop = restoreScroll.current
    restoreScroll.current = undefined
  }, [isLoading])

  const resetSelection = () => {
    restoreScroll.current = undefined
    setSelectedIndex(page ? -1 : 0)
    setExpanded([])
    listRef.current.scrollTop = 0
  }
  const changeQuery = value => {
    resetSelection()
    if (!value) setShowArchived(false)
    if (mode) setQuery(value)
    else {
      const parsed = parseMode(value)
      setQuery(parsed.term)
      setMode(parsed.mode)
    }
  }
  const exitMode = () => {
    setMode(null)
    resetSelection()
    inputRef.current.focus()
  }

  const select = (item, index) => {
    if (item.expand) {
      setExpanded(old =>
        old.includes(item.expand)
          ? old.filter(group => group !== item.expand)
          : [...old, item.expand],
      )
      setSelectedIndex(
        page
          ? -1
          : rows.findIndex(
              row =>
                getSearchGroup(row.item) === item.expand &&
                row.heading === item.expand,
            ),
      )
      inputRef.current.focus({ preventScroll: true })
      return
    }
    if (item.provider !== 'actions') {
      writeRecents(scope, [
        item.id,
        ...(cleared ? [] : recents.filter(id => id !== item.id)),
      ])
    }
    onSelect({
      scope,
      query,
      mode,
      showArchived,
      expanded,
      selectedIndex: page ? -1 : index,
      scrollTop: listRef.current.scrollTop,
    })
    navigate(item.route, { state: { fromSearch: true, ...item.state } })
  }
  const onInputKeyDown = event => {
    if (event.nativeEvent.isComposing || event.target !== inputRef.current)
      return
    if (event.key === 'Backspace' && mode && !query) {
      event.preventDefault()
      exitMode()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!rows.length) return
      const next = Math.max(
        0,
        Math.min(
          rows.length - 1,
          selectedIndex + (event.key === 'ArrowDown' ? 1 : -1),
        ),
      )
      setSelectedIndex(next)
      document
        .getElementById(listId + '-' + next)
        ?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && rows.length) {
      event.preventDefault()
      const index = active ? selectedIndex : 0
      select(rows[index].item, index)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }
  const showScope = Boolean(term && !mode)
  const empty = results?.count === 0 && !isLoading
  return (
    <SearchContainer onClose={onClose} presentation={presentation}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          p: 1.5,
          pl: page ? 0.75 : 2,
          pr: page ? 1.5 : 1,
        }}
      >
        {page && (
          <IconButton
            onClick={onClose}
            aria-label={t('backFromSearch')}
            sx={{ minWidth: 44, minHeight: 44 }}
          >
            <ArrowBack className='rtl-flip' />
          </IconButton>
        )}
        <SearchInput
          autoFocus
          slotProps={{
            input: {
              ref: inputRef,
              role: 'combobox',
              'aria-label': t('search.inputAriaLabel'),
              'aria-expanded': true,
              'aria-controls': listId,
              'aria-autocomplete': 'list',
              'aria-activedescendant': active
                ? listId + '-' + selectedIndex
                : undefined,
              autoComplete: 'off',
              enterKeyHint: 'search',
            },
          }}
          value={query}
          onChange={event => changeQuery(event.target.value)}
          onKeyDown={onInputKeyDown}
          placeholder={
            mode
              ? t('search.modes.actions.placeholder')
              : t('search.placeholder')
          }
          startDecorator={
            mode ? (
              <Button
                variant='soft'
                size='sm'
                color='neutral'
                aria-label={t('search.exitMode')}
                endDecorator={<CloseRounded />}
                sx={{ minHeight: 44 }}
                onClick={exitMode}
              >
                {t('search.modes.actions.label')}
              </Button>
            ) : (
              <SearchRounded />
            )
          }
          endDecorator={
            <>
              {isLoading && <CircularProgress size='sm' />}
              {query && (
                <IconButton
                  variant='plain'
                  aria-label={t('search.clearQuery')}
                  sx={{ minWidth: 44, minHeight: 44 }}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => {
                    changeQuery('')
                    inputRef.current.focus()
                  }}
                >
                  <CancelRounded />
                </IconButton>
              )}
            </>
          }
          sx={{
            minHeight: 48,
            fontSize: 'md',
            borderRadius: 'lg',
            flex: 1,
            minWidth: 0,
            pr: 0.75,
          }}
        />
        {!page && (
          <IconButton aria-label={t('closeDialog')} onClick={onClose}>
            <CloseRounded />
          </IconButton>
        )}
      </Box>
      <Divider />
      <Box
        ref={listRef}
        sx={{
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          flex: 1,
          minHeight: 0,
          px: 1,
          py: 0.75,
        }}
      >
        {empty && (
          <Box role='status' sx={{ px: 2, py: 3, textAlign: 'center' }}>
            <InboxOutlined
              sx={{ fontSize: 30, color: 'text.tertiary', mb: 1 }}
            />
            <Typography level='title-md'>
              {t(mode ? 'search.empty.noAction' : 'search.empty.title')}
            </Typography>
            {mode && (
              <Typography level='body-sm'>
                {t('search.empty.actionsSubtitle')}
              </Typography>
            )}
          </Box>
        )}
        {!term && !mode && recentItems.length > 0 && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              px: 1.5,
            }}
          >
            <Typography
              level='body-xs'
              sx={{
                color: 'text.tertiary',
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                fontWeight: 'lg',
              }}
            >
              {t('search.recent')}
            </Typography>
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              aria-label={t('search.clearRecentLabel')}
              sx={{ minHeight: 44 }}
              onClick={() => {
                writeRecents(scope, [])
                setCleared(true)
                resetSelection()
                inputRef.current.focus()
              }}
            >
              {t('search.clearRecent')}
            </Button>
          </Box>
        )}
        <Box
          id={listId}
          role='listbox'
          aria-label={t('search.title')}
          aria-busy={isLoading}
        >
          {rows.map(({ heading, item }, index) => {
            const group = getSearchGroup(item)
            const title =
              heading && heading !== 'recent'
                ? t('search.groups.' + heading)
                : null
            const description = searchDescription(item, term)
            const subtitle = item.isArchived
              ? [t('search.archived'), description].filter(Boolean).join(' · ')
              : description
            const selected = selectedIndex === index
            return (
              <Box key={item.id} role='presentation'>
                {title && (
                  <Typography
                    level='body-xs'
                    role='presentation'
                    sx={{
                      textTransform: 'uppercase',
                      letterSpacing: '0.07em',
                      fontWeight: 'lg',
                      color: 'text.tertiary',
                      px: 1.5,
                      pt: index ? 1.75 : 0.75,
                      pb: 0.5,
                    }}
                  >
                    {title}
                  </Typography>
                )}
                <Box
                  id={listId + '-' + index}
                  role='option'
                  aria-selected={selected}
                  onMouseMove={page ? undefined : () => setSelectedIndex(index)}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => select(item, index)}
                  sx={{
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 1.5,
                    py: 1,
                    minHeight: subtitle ? 58 : 46,
                    borderRadius: 'md',
                    bgcolor: selected ? 'neutral.softBg' : undefined,
                    '@media (hover: hover)': {
                      '&:hover': { bgcolor: 'neutral.softHoverBg' },
                    },
                    '& svg': { fontSize: 20 },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      color: item.color || 'text.secondary',
                    }}
                  >
                    {item.icon || ICONS[group]}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography level={item.expand ? 'body-sm' : 'title-sm'}>
                      <Highlight query={term} text={item.title} />
                    </Typography>
                    {subtitle && (
                      <Typography
                        level='body-sm'
                        sx={{
                          color: 'text.secondary',
                          mt: 0.125,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        <Highlight query={term} text={subtitle} />
                      </Typography>
                    )}
                    {group === 'history' && item.subtitle && (
                      <Typography
                        level='body-xs'
                        sx={{ color: 'text.tertiary', mt: 0.25 }}
                      >
                        {item.subtitle}
                      </Typography>
                    )}
                  </Box>
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
      {(showScope || !page) && (
        <>
          <Divider />
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1.5,
              px: 2,
              py: showScope ? 0.5 : 1.5,
            }}
          >
            {!page && (
              <>
                <Typography level='body-xs'>
                  ↑↓ {t('search.footer.navigate')}
                </Typography>
                <Typography level='body-xs'>
                  ↵ {t('search.footer.open')}
                </Typography>
                {!term && !mode && (
                  <Typography level='body-xs'>
                    {t('search.footer.slashHint')}
                  </Typography>
                )}
                {results && (
                  <Typography level='body-xs' role='status'>
                    {t(
                      mode
                        ? 'search.footer.results'
                        : 'search.footer.deviceResults',
                      { count: results.count },
                    )}
                  </Typography>
                )}
              </>
            )}
            {showScope && (
              <>
                {page && !empty && (
                  <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                    {t('search.deviceNote')}
                  </Typography>
                )}
                <Button
                  aria-pressed={showArchived}
                  size='sm'
                  color='neutral'
                  variant={showArchived ? 'soft' : 'plain'}
                  startDecorator={
                    showArchived ? <CheckRounded /> : <ArchiveOutlined />
                  }
                  sx={{ minHeight: 44, marginInlineStart: 'auto' }}
                  onClick={() => {
                    resetSelection()
                    setShowArchived(!showArchived)
                    inputRef.current.focus()
                  }}
                >
                  {showArchived
                    ? t('search.archivesOn')
                    : t('search.empty.searchArchived')}
                </Button>
              </>
            )}
          </Box>
        </>
      )}
    </SearchContainer>
  )
}

SearchContainer.propTypes = {
  children: PropTypes.node.isRequired,
  onClose: PropTypes.func.isRequired,
  presentation: PropTypes.oneOf(['modal', 'page']).isRequired,
}

Highlight.propTypes = {
  query: PropTypes.string.isRequired,
  text: PropTypes.string,
}

GlobalSearchPalette.propTypes = {
  initialQuery: PropTypes.string,
  saved: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  presentation: PropTypes.oneOf(['modal', 'page']),
}

export default GlobalSearchPalette
