import CloseRounded from '@mui/icons-material/CloseRounded'
import { Box, IconButton } from '@mui/joy'
import PropTypes from 'prop-types'
import {
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  UNSAFE_LocationContext as LocationContext,
  useLocation,
  useNavigate,
  useOutlet,
} from 'react-router-dom'

import {
  ShortcutPane,
  usePageShortcutScope,
} from '../contexts/KeyboardShortcutScopeContext'
import { useNavBarTitleContext } from '../contexts/NavBarTitleContext'
import { PageActionsRegion } from '../contexts/PageActionsRegionContext'
import { TaskSidePaneContext } from '../contexts/TaskSidePaneContext'
import { usePageShortcuts } from '../hooks/usePageShortcuts'
import { useResponsiveQuery } from '../hooks/useResponsiveQuery'
import { useShortcutTips } from '../hooks/useShortcutTips'
import { ONBOARDING_ROUTES } from '../utils/Onboarding'
import { selectAllIn } from '../utils/textSelection'
import PageTransition from './animations/PageTransition'
import KeyboardShortcutHint from './common/KeyboardShortcutHint'
import ResizableTaskPane from './ResizableTaskPane'

const isTaskRoute = pathname =>
  /^\/chores\/(?:create|\d+(?:\/(?:edit|history|timer))?)\/?$/.test(pathname)

// Screens opened from a task, such as its history.
const getParentTaskPath = pathname =>
  pathname.match(/^(\/chores\/\d+)\/(?:history|timer)\/?$/)?.[1]

const isListRoute = pathname =>
  /^\/(?:home|today|upcoming|chores|my\/chores|archived|search|projects(?:\/[^/]+)?|labels(?:\/[^/]+)?|filters(?:\/[^/]+)?)\/?$/.test(
    pathname,
  )

// Paints the pane before rendering the task, so a slow device answers the tap
// right away. Only on open: switching tasks keeps this mounted.
const PaneContent = ({ children }) => {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      startTransition(() => setReady(true)),
    )
    return () => cancelAnimationFrame(frame)
  }, [])
  // The pane stretches its last child, so hold that place until then.
  return ready ? children : <Box />
}

PaneContent.propTypes = { children: PropTypes.node }

// The pane's close button with the keys that work on any task in it. Inside the
// pane's shortcut scope, so its hint also shows that the pane has the keyboard.
const PaneClose = ({ getPage, onClose }) => {
  const { t } = useTranslation()
  const showHints = usePageShortcuts((event, withCommand) => {
    if (event.altKey || event.shiftKey) return
    if (event.key === 'Escape' && !withCommand) {
      event.preventDefault()
      onClose()
    } else if (withCommand && event.key.toLowerCase() === 'a') {
      // The browser's own Select All would highlight the list too.
      const page = getPage()
      if (!page) return
      event.preventDefault()
      selectAllIn(page)
    }
  })
  useShortcutTips(
    () => [
      { label: t('shortcutTips.closeTask'), shortcut: 'Esc', withCmd: false },
    ],
    usePageShortcutScope(),
  )
  return (
    <Box sx={{ position: 'relative' }}>
      <IconButton
        aria-keyshortcuts='Escape'
        aria-label={t('common:close', { defaultValue: 'Close' })}
        onClick={onClose}
      >
        <CloseRounded />
      </IconButton>
      <KeyboardShortcutHint
        aria-hidden
        show={showHints}
        shortcut='Esc'
        withCmd={false}
        sx={{
          // Just short of the usual -8, which would touch the window's corner.
          insetInlineEnd: -4,
          pointerEvents: 'none',
          position: 'absolute',
          top: -5,
          zIndex: 1,
        }}
      />
    </Box>
  )
}

PaneClose.propTypes = {
  getPage: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
}

// Retain the actual routed element (including its route context), not a second
// copy of the list. Its filters, scroll position and local state survive.
export default function TaskRouteLayout() {
  const location = useLocation()
  const locationContext = useContext(LocationContext)
  const outlet = useOutlet()
  const navigate = useNavigate()
  const large = useResponsiveQuery('largeUp')
  const desktopNav = useResponsiveQuery('desktopNav')
  const { getPageActionsTargetRef } = useNavBarTitleContext()
  const [snapshot, setSnapshot] = useState(null)
  const [previous, setPrevious] = useState(null)
  const previousLocation = previous?.location
  // The task page a history or timer screen was opened from. Opened straight
  // from the list there is none, and closing returns to the list.
  const [parentTask, setParentTask] = useState(null)
  // Which side of the split view page shortcuts go to: the one last clicked or
  // tabbed into. Opening a task moves them to the task.
  const [activePane, setActivePane] = useState('task')
  const paneHeader = useRef(null)
  const getPanePage = useCallback(
    () => paneHeader.current?.nextElementSibling,
    [],
  )
  // Focus events are not used: menus and dialogs also return focus on closing,
  // which would hand the keyboard back to the list just as a task opens.
  const activateOnUse = pane => ({
    onKeyUpCapture: event => {
      if (event.key === 'Tab') setActivePane(pane)
    },
    onPointerDownCapture: () => setActivePane(pane),
  })

  if (previousLocation !== location) {
    const index = window.history.state?.idx
    setPrevious({ location, index })
    if (isTaskRoute(location.pathname)) setActivePane('task')
    const parentPath = getParentTaskPath(location.pathname)
    if (!parentPath) {
      setParentTask(null)
    } else if (previousLocation?.pathname.replace(/\/$/, '') === parentPath) {
      setParentTask(previous)
    } else if (
      parentTask?.location.pathname.replace(/\/$/, '') !== parentPath
    ) {
      setParentTask(null)
    }
    if (isListRoute(location.pathname)) {
      setSnapshot({ outlet, locationContext, location, index })
    } else if (!isTaskRoute(location.pathname)) {
      setSnapshot(null)
    }
  }

  const split = large && isTaskRoute(location.pathname) && Boolean(snapshot)
  // Settings keeps its sidebar on desktop and reveals only its content pane,
  // so choosing a section doesn't replay the transition over the sidebar too.
  const keepsOwnTransition =
    desktopNav && /^\/settings(?:\/|$)/.test(location.pathname)

  return (
    <TaskSidePaneContext.Provider value={split}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', minWidth: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0 }} {...activateOnUse('list')}>
          <LocationContext.Provider
            value={split ? snapshot.locationContext : locationContext}
          >
            <PageTransition
              disabled={split || keepsOwnTransition}
              hasOwnEntrance={ONBOARDING_ROUTES.includes(location.pathname)}
            >
              {/* Always here, so opening the pane doesn't remount the list. */}
              <ShortcutPane active={!split || activePane === 'list'}>
                {split ? snapshot.outlet : outlet}
              </ShortcutPane>
            </PageTransition>
          </LocationContext.Provider>
        </Box>
        {split && (
          <ResizableTaskPane {...activateOnUse('task')}>
            <Box
              ref={paneHeader}
              sx={{
                alignItems: 'center',
                display: 'flex',
                gap: 0.5,
                justifyContent: 'flex-end',
                p: 1,
              }}
            >
              {/* The task's own actions (edit, more) sit beside the close
                  button; PageHeader steps aside in the pane. */}
              <Box
                ref={getPageActionsTargetRef('desktop', 'task-pane')}
                sx={{ alignItems: 'center', display: 'flex', gap: 0.5 }}
              />
              <ShortcutPane active={activePane === 'task'}>
                <PaneClose
                  getPage={getPanePage}
                  onClose={() => {
                    // Return to the retained entry (including its search state).
                    // Pushing the list again makes Back reopen the closed pane.
                    const target = parentTask ?? snapshot
                    const delta = target.index - window.history.state?.idx
                    if (delta < 0) navigate(delta)
                    else
                      navigate(target.location, {
                        replace: true,
                        state: target.location.state,
                      })
                  }}
                />
              </ShortcutPane>
            </Box>
            {/* Its own region, so the task's header and actions stay in the
                pane instead of joining the list's header on the left. */}
            <PaneContent>
              <ShortcutPane active={activePane === 'task'}>
                <PageActionsRegion name='task-pane'>{outlet}</PageActionsRegion>
              </ShortcutPane>
            </PaneContent>
          </ResizableTaskPane>
        )}
      </Box>
    </TaskSidePaneContext.Provider>
  )
}
