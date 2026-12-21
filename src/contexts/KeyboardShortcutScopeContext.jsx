import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'

// Three priority tiers for keyboard shortcuts, highest first. A shortcut
// picks a tier by calling the matching hook; every hook returns the same
// thing — whether *this* listener's shortcuts should run right now — so call
// sites all look the same regardless of tier:
//
//   const isActive = useXShortcutScope(...)
//   useEffect(() => {
//     const handleKeyDown = event => {
//       if (!isActive) return
//       if (event.repeat) return
//       ...
//     }
//     ...
//   }, [isActive, ...])
//
// - Modal  (useModalShortcutScope):  modals, drawers, the command palette.
//   Exclusive — only the topmost open one is active. Use for anything that
//   visually covers the page and should own the keyboard while open.
// - Page   (usePageShortcutScope):   the current route's own shortcuts (list
//   navigation, bulk actions, "open the add-task modal", ...). Active
//   whenever no Modal-tier scope is open. The desktop split view mounts two
//   pages at once (list + task pane); each sits in a ShortcutPane, and only
//   the pane in use is active, so pages still don't check for each other.
// - Global (useGlobalShortcutScope): always active, everywhere, regardless
//   of what page or modal is open (e.g. Cmd+K search). Reach for this only
//   when the shortcut is genuinely meant to work no matter what — it's the
//   one tier that bypasses scoping, so prefer Page or Modal by default.
//
// Only Modal needs real state (the stack below); Page and Global are thin,
// self-documenting wrappers so a shortcut's tier is visible at its call site
// instead of being an implicit "well, it just didn't check anything."
const KeyboardShortcutScopeContext = createContext(null)
const ShortcutPaneContext = createContext(true)

// Wraps one of several pages shown side by side. Page-tier shortcuts inside it
// stay silent unless `active`.
export const ShortcutPane = ({ active, children }) => (
  <ShortcutPaneContext.Provider value={active}>
    {children}
  </ShortcutPaneContext.Provider>
)

export const KeyboardShortcutScopeProvider = ({ children }) => {
  const [stack, setStack] = useState([])

  const push = useCallback(id => {
    setStack(prev => (prev.includes(id) ? prev : [...prev, id]))
  }, [])

  const pop = useCallback(id => {
    setStack(prev => prev.filter(entry => entry !== id))
  }, [])

  // Dialogs without shortcuts of their own. Kept apart from the stack so a
  // dialog never outranks the feature modal that renders it.
  const [dialogs, setDialogs] = useState(0)
  const holdPage = useCallback(() => {
    setDialogs(count => count + 1)
    return () => setDialogs(count => count - 1)
  }, [])

  const value = useMemo(
    () => ({ dialogs, holdPage, pop, push, stack }),
    [dialogs, holdPage, pop, push, stack],
  )

  return (
    <KeyboardShortcutScopeContext.Provider value={value}>
      {children}
    </KeyboardShortcutScopeContext.Provider>
  )
}

const useScopeStack = () => {
  const ctx = useContext(KeyboardShortcutScopeContext)
  if (!ctx) {
    throw new Error(
      'useModalShortcutScope/usePageShortcutScope must be used within a KeyboardShortcutScopeProvider',
    )
  }
  return ctx
}

// Modal tier. Claims exclusive ownership of keyboard shortcuts while `active`
// is true (e.g. a modal's isOpen prop). Returns whether this claim is
// currently the topmost one on the stack — the only claimant whose shortcuts
// should run. Nested scopes (a modal opened from within another modal, or a
// command palette opened from inside a drawer) stack correctly: the newest
// one wins, and the previous owner resumes once it unmounts/closes.
export const useModalShortcutScope = active => {
  const id = useId()
  const { pop, push, stack } = useScopeStack()

  useEffect(() => {
    if (!active) return undefined
    push(id)
    return () => pop(id)
  }, [active, id, push, pop])

  return active && stack[stack.length - 1] === id
}

// Silences page shortcuts while a dialog is open. AppModal calls this for every
// modal; one with shortcuts of its own also uses useModalShortcutScope. Works
// outside the provider too, where there are no pages to silence.
export const useHoldPageShortcuts = open => {
  const holdPage = useContext(KeyboardShortcutScopeContext)?.holdPage
  useEffect(() => (open && holdPage ? holdPage() : undefined), [holdPage, open])
}

// Page tier. True whenever no dialog is open, no Modal-tier scope currently owns the keyboard and
// the page's pane, if it is in one, is the pane in use.
// Page-level shortcuts (list navigation, bulk actions, opening a modal in
// the first place, ...) should gate on this instead of each hardcoding a
// check like `if (someModalOpen) return` for every modal that happens to
// exist today.
export const usePageShortcutScope = () => {
  const { dialogs, stack } = useScopeStack()
  const isPaneActive = useContext(ShortcutPaneContext)
  return isPaneActive && dialogs === 0 && stack.length === 0
}

// Global tier. Always active — bypasses scoping entirely. Exists so a
// deliberately-global shortcut says so explicitly at its call site, the same
// shape as the other two tiers, rather than silently omitting any check.
export const useGlobalShortcutScope = () => true
