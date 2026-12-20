import CloseRounded from '@mui/icons-material/CloseRounded'
import { Box, IconButton } from '@mui/joy'
import PropTypes from 'prop-types'
import { startTransition, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  UNSAFE_LocationContext as LocationContext,
  useLocation,
  useNavigate,
  useOutlet,
} from 'react-router-dom'

import { useNavBarTitleContext } from '../contexts/NavBarTitleContext'
import { PageActionsRegion } from '../contexts/PageActionsRegionContext'
import { TaskSidePaneContext } from '../contexts/TaskSidePaneContext'
import { useResponsiveQuery } from '../hooks/useResponsiveQuery'
import PageTransition from './animations/PageTransition'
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

// Retain the actual routed element (including its route context), not a second
// copy of the list. Its filters, scroll position and local state survive.
export default function TaskRouteLayout() {
  const location = useLocation()
  const locationContext = useContext(LocationContext)
  const outlet = useOutlet()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const large = useResponsiveQuery('largeUp')
  const desktopNav = useResponsiveQuery('desktopNav')
  const { getPageActionsTargetRef } = useNavBarTitleContext()
  const [snapshot, setSnapshot] = useState(null)
  const [previousLocation, setPreviousLocation] = useState(null)
  // The task page a history or timer screen was opened from. Opened straight
  // from the list there is none, and closing returns to the list.
  const [parentTask, setParentTask] = useState(null)

  if (previousLocation !== location) {
    setPreviousLocation(location)
    const parentPath = getParentTaskPath(location.pathname)
    if (!parentPath) {
      setParentTask(null)
    } else if (previousLocation?.pathname.replace(/\/$/, '') === parentPath) {
      setParentTask(previousLocation)
    } else if (parentTask?.pathname.replace(/\/$/, '') !== parentPath) {
      setParentTask(null)
    }
    if (isListRoute(location.pathname)) {
      setSnapshot({ outlet, locationContext, location })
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
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <LocationContext.Provider
            value={split ? snapshot.locationContext : locationContext}
          >
            <PageTransition disabled={split || keepsOwnTransition}>
              {split ? snapshot.outlet : outlet}
            </PageTransition>
          </LocationContext.Provider>
        </Box>
        {split && (
          <ResizableTaskPane>
            <Box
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
              <IconButton
                aria-label={t('common:close', { defaultValue: 'Close' })}
                onClick={() =>
                  parentTask
                    ? // Replaced, so Back doesn't reopen what was just closed.
                      navigate(parentTask, { replace: true })
                    : navigate(snapshot.location)
                }
              >
                <CloseRounded />
              </IconButton>
            </Box>
            {/* Its own region, so the task's header and actions stay in the
                pane instead of joining the list's header on the left. */}
            <PaneContent>
              <PageActionsRegion name='task-pane'>{outlet}</PageActionsRegion>
            </PaneContent>
          </ResizableTaskPane>
        )}
      </Box>
    </TaskSidePaneContext.Provider>
  )
}
