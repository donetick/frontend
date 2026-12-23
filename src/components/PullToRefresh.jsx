import SyncProblemRounded from '@mui/icons-material/SyncProblemRounded'
import { Box, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

import { MOTION } from '../constants/motion'
import { hapticLight } from '../utils/Haptics'
import {
  canPullFrom,
  classifyPull,
  isRefreshableRoute,
  PULL_THRESHOLD,
  pullDistance,
} from '../utils/pullToRefresh'
import { syncNow } from '../utils/SyncNow'

const DISC_SIZE = 40
// Share of the ring drawn when armed and while spinning; a check closes it.
const RING_ARC = 0.75

// A sync can finish in a few ms; below this the spinner is just a flicker.
const MIN_SPIN_MS = 600
const DONE_HOLD_MS = 800
const FAILED_HOLD_MS = 2400

const REDUCED_MOTION = '@media (prefers-reduced-motion: reduce)'

const visuallyHidden = {
  clipPath: 'inset(50%)',
  height: 1,
  overflow: 'hidden',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: 1,
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Pull down from the top of a screen to run the same sync as "Sync Now".
 *
 * Only the indicator moves. Translating the page would re-anchor everything
 * `position: fixed` inside it, and the pull writes CSS variables rather than
 * state so a long list never re-renders under the finger.
 */
const PullToRefresh = ({ children }) => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const enabled = isRefreshableRoute(pathname)

  const containerRef = useRef(null)
  const indicatorRef = useRef(null)
  const busyRef = useRef(false)
  // idle | pulling | armed | refreshing | done | failed
  const [phase, setPhase] = useState('idle')
  const [errorText, setErrorText] = useState('')

  useEffect(() => {
    const container = containerRef.current
    if (!enabled || !container) return undefined

    let gesture = null

    const setPull = distance => {
      const style = indicatorRef.current?.style
      style?.setProperty('--pull', `${distance}px`)
      style?.setProperty(
        '--progress',
        String(Math.min(1, distance / PULL_THRESHOLD)),
      )
    }

    const refresh = async () => {
      busyRef.current = true
      setPhase('refreshing')
      setPull(PULL_THRESHOLD)

      const [result] = await Promise.all([
        syncNow(queryClient),
        wait(MIN_SPIN_MS),
      ])

      if (!result.ok)
        setErrorText(t(result.messageKey, { count: result.count }))
      setPhase(result.ok ? 'done' : 'failed')
      await wait(result.ok ? DONE_HOLD_MS : FAILED_HOLD_MS)

      // Keep the result on the disc until it has finished leaving.
      setPull(0)
      await wait(MOTION.modal)
      setPhase('idle')
      busyRef.current = false
    }

    const release = () => {
      if (gesture?.pulling) {
        setPull(0)
        setPhase('idle')
      }
      gesture = null
    }

    const handleStart = event => {
      // A second finger turns it into a pinch.
      if (event.touches.length > 1) {
        release()
        return
      }
      gesture = null
      if (busyRef.current || window.scrollY > 0) return
      if (!canPullFrom(event.target, container)) return
      const { clientX, clientY } = event.touches[0]
      gesture = {
        armed: false,
        pulling: false,
        startedAt: performance.now(),
        x: clientX,
        y: clientY,
      }
    }

    const handleMove = event => {
      if (!gesture) return
      const { clientX, clientY } = event.touches[0]
      const dy = clientY - gesture.y

      if (!gesture.pulling) {
        const verdict = classifyPull({
          dx: clientX - gesture.x,
          dy,
          elapsed: performance.now() - gesture.startedAt,
        })
        // Not cancelable means the browser is already scrolling.
        if (verdict === 'ignore' || !event.cancelable) {
          gesture = null
          return
        }
        event.preventDefault()
        if (verdict === 'wait') return
        gesture.pulling = true
        setPhase('pulling')
      }

      if (event.cancelable) event.preventDefault()
      const distance = pullDistance(dy)
      setPull(distance)

      const armed = distance >= PULL_THRESHOLD
      if (armed !== gesture.armed) {
        gesture.armed = armed
        setPhase(armed ? 'armed' : 'pulling')
        if (armed) hapticLight()
      }
    }

    const handleEnd = () => {
      if (!gesture?.armed) {
        release()
        return
      }
      gesture = null
      refresh()
    }

    // Stops the mobile browser's own pull-to-reload from firing on top.
    const root = document.documentElement
    root.style.overscrollBehaviorY = 'contain'

    document.addEventListener('touchstart', handleStart, { passive: true })
    document.addEventListener('touchmove', handleMove, { passive: false })
    document.addEventListener('touchend', handleEnd)
    document.addEventListener('touchcancel', release)

    return () => {
      release()
      root.style.overscrollBehaviorY = ''
      document.removeEventListener('touchstart', handleStart)
      document.removeEventListener('touchmove', handleMove)
      document.removeEventListener('touchend', handleEnd)
      document.removeEventListener('touchcancel', release)
    }
  }, [enabled, queryClient, t])

  const dragging = phase === 'pulling' || phase === 'armed'
  const refreshing = phase === 'refreshing'
  const done = phase === 'done'
  const failed = phase === 'failed'

  return (
    <div ref={containerRef}>
      {children}
      <Box
        ref={indicatorRef}
        data-phase={phase}
        data-testid='pull-to-refresh'
        sx={{
          display: 'flex',
          insetInline: 0,
          justifyContent: 'center',
          opacity: 'calc(var(--progress, 0) * 2)',
          pointerEvents: 'none',
          position: 'fixed',
          // Slides out from behind the header, or from the screen edge where
          // there is none.
          top: 'max(var(--app-header-offset, 0px), var(--safe-area-inset-top, 0px))',
          transform: `translateY(calc(var(--pull, 0px) - ${DISC_SIZE + 4}px))`,
          transition: dragging
            ? 'none'
            : `transform ${MOTION.modal}ms ${MOTION.easeOut}, opacity ${MOTION.modal}ms ${MOTION.easeOut}`,
          zIndex: 'calc(var(--joy-zIndex-popup) - 1)',
          [REDUCED_MOTION]: { transition: 'none' },
        }}
      >
        <Box
          sx={{
            alignItems: 'center',
            bgcolor: 'background.surface',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: DISC_SIZE / 2,
            boxShadow: 'md',
            display: 'flex',
            gap: 1,
            height: DISC_SIZE,
            justifyContent: 'center',
            maxWidth: 'calc(100vw - 32px)',
            minWidth: DISC_SIZE,
            px: failed ? 1.5 : 0,
          }}
        >
          {failed ? (
            <>
              <SyncProblemRounded
                sx={{ color: 'warning.500', flexShrink: 0, fontSize: 20 }}
              />
              <Typography aria-hidden='true' level='body-sm' noWrap>
                {errorText}
              </Typography>
            </>
          ) : (
            <Box
              aria-hidden='true'
              component='svg'
              viewBox='0 0 24 24'
              sx={{
                color: done
                  ? 'success.500'
                  : phase === 'armed' || refreshing
                    ? 'primary.500'
                    : 'text.tertiary',
                fill: 'none',
                height: 24,
                stroke: 'currentColor',
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                strokeWidth: 2.25,
                transition: `color ${MOTION.popup}ms ${MOTION.easeOut}`,
                width: 24,
                ...(refreshing && {
                  animation: 'spin 800ms linear infinite',
                  // Still needs to read as working, just without the turning.
                  [REDUCED_MOTION]: {
                    '@keyframes pullPulse': { '50%': { opacity: 0.4 } },
                    animation: 'pullPulse 1.6s ease-in-out infinite',
                  },
                }),
              }}
            >
              <Box
                component='circle'
                cx='12'
                cy='12'
                pathLength='1'
                r='9'
                sx={{
                  strokeDasharray: done
                    ? '1 1'
                    : `calc(var(--progress, 0) * ${RING_ARC}) 1`,
                  transform: 'rotate(-90deg)',
                  transformOrigin: 'center',
                  transition: dragging
                    ? 'none'
                    : `stroke-dasharray ${MOTION.modal}ms ${MOTION.easeOut}`,
                  [REDUCED_MOTION]: { transition: 'none' },
                }}
              />
              {done && (
                <Box
                  component='path'
                  d='M8 12.4l2.8 2.8L16 9.6'
                  pathLength='1'
                  sx={{
                    '@keyframes pullCheck': {
                      from: { strokeDashoffset: 1 },
                      to: { strokeDashoffset: 0 },
                    },
                    animation: `pullCheck ${MOTION.modal}ms ${MOTION.easeOut} 80ms backwards`,
                    strokeDasharray: 1,
                    [REDUCED_MOTION]: { animation: 'none' },
                  }}
                />
              )}
            </Box>
          )}
        </Box>
        <Box role='status' sx={visuallyHidden}>
          {refreshing && t('sync.syncing')}
          {done && t('sync.allSynced')}
          {failed && errorText}
        </Box>
      </Box>
    </div>
  )
}

PullToRefresh.propTypes = { children: PropTypes.node }

export default PullToRefresh
