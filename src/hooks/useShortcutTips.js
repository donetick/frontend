import { useEffect, useId, useRef } from 'react'

const sources = new Map()

/**
 * Lists a screen's shortcuts in the panel shown while Cmd/Ctrl is held (see
 * ShortcutTips). `getTips` returns `{ label, shortcut, withCmd, withShift }`
 * entries, falsy ones skipped. It only runs when the panel opens, so it can
 * reflect what works right now at no cost to normal renders.
 */
export const useShortcutTips = (getTips, isActive) => {
  const id = useId()
  const latest = useRef(getTips)
  useEffect(() => {
    latest.current = getTips
  })
  useEffect(() => {
    if (!isActive) return undefined
    sources.set(id, () => latest.current())
    return () => sources.delete(id)
  }, [id, isActive])
}

export const readShortcutTips = () =>
  [...sources.values()].flatMap(getTips => getTips()).filter(Boolean)

/** For lists of tasks that select on Cmd/Ctrl+click and Shift+click. */
export const getClickSelectionTips = t => [
  {
    label: t('chores:shortcutTips.selectOne'),
    shortcut: t('chores:shortcutTips.click'),
  },
  {
    label: t('chores:shortcutTips.selectRange'),
    shortcut: t('chores:shortcutTips.click'),
    withCmd: false,
    withShift: true,
  },
]
