import { useTranslation } from 'react-i18next'

import { usePageShortcutScope } from '../contexts/KeyboardShortcutScopeContext'
import { usePageShortcuts } from '../hooks/usePageShortcuts'
import { useShortcutTips } from '../hooks/useShortcutTips'
import { useNotification } from '../service/NotificationProvider'

/**
 * Cmd/Ctrl+Z does what the newest Undo button on screen does. With none, or
 * while typing, it stays the browser's own undo.
 */
const UndoShortcut = () => {
  const { t } = useTranslation('common')
  const { notifications, removeNotification } = useNotification()
  const isActive = usePageShortcutScope()
  const undoable = notifications.findLast(
    notification => notification.undoAction && !notification.leaving,
  )

  usePageShortcuts((event, withCommand) => {
    if (!undoable || !withCommand || event.altKey || event.shiftKey) return
    if (event.key.toLowerCase() !== 'z') return
    event.preventDefault()
    undoable.undoAction()
    removeNotification(undoable.id)
  })
  useShortcutTips(
    () => [{ label: t('notification.undo'), shortcut: 'Z' }],
    isActive && Boolean(undoable),
  )

  return null
}

export default UndoShortcut
