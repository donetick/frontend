import { useCallback, useRef } from 'react'

// The nav, capture bar and selection toolbar can coexist during route
// transitions. Reserve the largest occupied inset, including safe-area padding.
const controls = new Map()

function publish() {
  const root = document.documentElement.style
  if (controls.size) {
    root.setProperty(
      '--bottom-controls-inset',
      `${Math.max(...controls.values())}px`,
    )
  } else {
    root.removeProperty('--bottom-controls-inset')
  }
}

export function useBottomControlRef(forwardRef) {
  const cleanup = useRef(null)
  return useCallback(
    node => {
      cleanup.current?.()
      cleanup.current = null
      forwardRef?.(node)
      if (!node) return

      const measure = () => {
        // Scroll animations move the bar with a transform. Use its resting
        // position so the toast stays still and clears the returning controls.
        const bottom = parseFloat(getComputedStyle(node).bottom) || 0
        const inset = node.offsetHeight ? node.offsetHeight + bottom : 0
        if (controls.get(node) === inset) return
        controls.set(node, inset)
        publish()
      }
      const observer = new ResizeObserver(measure)
      observer.observe(node)
      window.addEventListener('resize', measure)
      measure()
      cleanup.current = () => {
        observer.disconnect()
        window.removeEventListener('resize', measure)
        controls.delete(node)
        publish()
      }
    },
    [forwardRef],
  )
}
