import { useLayoutEffect, useRef } from 'react'

import { MOTION } from '../../constants/motion'

/**
 * Lets the rows of a short list slide to their new places when one is added or
 * removed. Goes on the element whose children are the rows. New rows are left
 * to bring their own entrance.
 */
export const useListMotion = () => {
  const list = useRef(null)
  const places = useRef(new WeakMap())
  const running = useRef(new WeakMap())

  useLayoutEffect(() => {
    const node = list.current
    if (!node) return
    const isReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    for (const row of node.children) {
      const top = row.offsetTop - node.offsetTop
      const previous = places.current.get(row)
      places.current.set(row, top)
      if (previous === undefined || previous === top || isReduced) continue

      // Interrupted: carry on from where the row is, not from where it was
      // heading.
      const current = running.current.get(row)
      const shift =
        current?.playState === 'running'
          ? new DOMMatrix(getComputedStyle(row).transform).m42
          : 0
      current?.cancel()
      running.current.set(
        row,
        row.animate(
          [
            { transform: `translateY(${previous - top + shift}px)` },
            { transform: 'none' },
          ],
          { duration: MOTION.modal, easing: MOTION.easeOut },
        ),
      )
    }
  })

  return list
}
