import { useRef } from 'react'

import { MOTION } from '../../constants/motion'
import { haptic, isNativeApp } from '../../utils/Onboarding'
import { readSwipe } from '../../utils/screenSwipe'

const LOCK_PX = 10
const MAX_FOLLOW_PX = 96
// Follows the finger where there is somewhere to go, and barely gives where
// there is not.
const FOLLOW = 0.6
const RESIST = 0.15

const IGNORED =
  'input, textarea, select, [contenteditable="true"], [role="slider"]'

/**
 * Swiping between setup screens, as on the slides before them. Goes on the
 * screen's `main`, and moves the part marked as its content. Leave a handler
 * out where a screen has no way back, or where going on does more than show
 * the next one (saving, asking permission): that takes a tap.
 */
export const useScreenSwipe = ({ onBack, onForward }) => {
  const gesture = useRef(null)
  const suppressClickUntil = useRef(0)

  const settle = content => {
    if (!content?.style.transform) return
    content.style.transition = `transform ${MOTION.modal}ms ${MOTION.easeOut}`
    content.style.transform = ''
  }

  const isAvailable = (dx, isRtl) =>
    Boolean(dx < 0 !== isRtl ? onForward : onBack)

  return {
    onPointerDown: event => {
      if (!event.isPrimary || !(onBack || onForward)) return
      // On the web a mouse selects text. The onboarding preview poses as a
      // phone, where it stands in for a finger.
      if (event.pointerType === 'mouse' && (event.button || !isNativeApp()))
        return
      if (event.target.closest(IGNORED)) return
      gesture.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startedAt: event.timeStamp,
        isRtl: document.documentElement.dir === 'rtl',
        isLocked: false,
        isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        content: event.currentTarget.querySelector(
          '[data-screen-part="content"]',
        ),
      }
    },
    onPointerMove: event => {
      const start = gesture.current
      if (!start || start.id !== event.pointerId) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!start.isLocked) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < LOCK_PX) return
        // Vertical scrolling won: it never turns into a swipe afterwards.
        if (Math.abs(dy) >= Math.abs(dx)) {
          gesture.current = null
          return
        }
        start.isLocked = true
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      if (start.isStill || !start.content) return
      const pull = dx * (isAvailable(dx, start.isRtl) ? FOLLOW : RESIST)
      const x = Math.max(-MAX_FOLLOW_PX, Math.min(MAX_FOLLOW_PX, pull))
      start.content.style.transition = 'none'
      start.content.style.transform = `translateX(${x}px)`
    },
    onPointerCancel: event => {
      const start = gesture.current
      if (!start || start.id !== event.pointerId) return
      gesture.current = null
      settle(start.content)
    },
    onPointerUp: event => {
      const start = gesture.current
      if (!start || start.id !== event.pointerId) return
      gesture.current = null
      settle(start.content)
      if (!start.isLocked) return
      // A swipe that began on a button must not press it as well.
      suppressClickUntil.current = performance.now() + 400
      const direction = readSwipe({
        dx: event.clientX - start.x,
        elapsed: event.timeStamp - start.startedAt,
        isRtl: start.isRtl,
      })
      const go = { back: onBack, forward: onForward }[direction]
      if (!go) return
      haptic()
      go()
    },
    onClickCapture: event => {
      if (performance.now() >= suppressClickUntil.current) return
      event.preventDefault()
      event.stopPropagation()
    },
  }
}

/** Leaves sideways drags to the screen, and scrolling to the browser. */
export const swipeSx = { touchAction: 'pan-y pinch-zoom' }
