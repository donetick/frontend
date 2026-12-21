import { useEffect, useRef, useState } from 'react'

import { usePageShortcutScope } from '../contexts/KeyboardShortcutScopeContext'
import { isKeyClaimed } from '../utils/keyboardTarget'

/**
 * Page shortcuts that leave typing, menus and dialogs alone. `onKeyDown` gets
 * the event and whether Cmd/Ctrl is held. Returns whether to show the page's
 * shortcut hints: while Cmd/Ctrl is held and the page has the keyboard.
 */
export const usePageShortcuts = onKeyDown => {
  const isActive = usePageShortcutScope()
  const [isHeld, setIsHeld] = useState(false)
  const handler = useRef(onKeyDown)
  useEffect(() => {
    handler.current = onKeyDown
  })

  useEffect(() => {
    if (!isActive) return undefined
    const handleKeyDown = event => {
      const withCommand = event.metaKey || event.ctrlKey
      if (withCommand) setIsHeld(true)
      if (event.repeat || event.isComposing || isKeyClaimed(event)) return
      handler.current(event, withCommand)
    }
    const handleKeyUp = event => {
      if (!event.metaKey && !event.ctrlKey) setIsHeld(false)
    }
    // Switching windows with Cmd/Ctrl held never sends its keyup here.
    const release = () => setIsHeld(false)
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', release)
    return () => {
      release()
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [isActive])

  return isActive && isHeld
}
