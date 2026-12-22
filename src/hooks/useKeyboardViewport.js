import { useEffect, useState } from 'react'

const NONE = { bottom: 0, top: 0 }

const read = () => {
  const viewport = window.visualViewport
  // Pinch zoom also shrinks the visual viewport; that isn't a keyboard.
  if (!viewport || viewport.scale > 1.01) return NONE
  const top = Math.max(0, Math.round(viewport.offsetTop))
  const bottom = Math.max(
    0,
    Math.round(window.innerHeight - viewport.height - viewport.offsetTop),
  )
  return bottom || top ? { bottom, top } : NONE
}

/**
 * How much of the page is out of sight while the on-screen keyboard is open:
 * `bottom` is under the keyboard, `top` is what the browser panned away.
 * Both stay 0 in browsers that shrink the page for the keyboard.
 */
export const useKeyboardViewport = enabled => {
  const [hidden, setHidden] = useState(NONE)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!enabled || !viewport) return undefined
    const update = () =>
      setHidden(prev => {
        const next = read()
        return prev.bottom === next.bottom && prev.top === next.top
          ? prev
          : next
      })
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      setHidden(NONE)
    }
  }, [enabled])
  return hidden
}
