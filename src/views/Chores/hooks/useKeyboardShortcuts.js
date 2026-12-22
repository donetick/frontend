import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePageShortcutScope } from '../../../contexts/KeyboardShortcutScopeContext'
import {
  getClickSelectionTips,
  useShortcutTips,
} from '../../../hooks/useShortcutTips'
import { isKeyClaimed, isTextField } from '../../../utils/keyboardTarget'

export const useKeyboardShortcuts = ({
  canSelectByClick,
  choreSections,
  filteredChores,
  handlers,
  isMultiSelectMode,
  openChoreSections,
  searchFilter,
  searchTerm,
  selectedChores,
}) => {
  const { t } = useTranslation('chores')
  const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false)
  // Any open modal (add-task, etc.) claims the keyboard for itself — see
  // KeyboardShortcutScopeContext. These are the page's own shortcuts, so
  // they go silent whenever something else owns it.
  const isPageShortcutActive = usePageShortcutScope()
  const hasSelection = isMultiSelectMode && selectedChores.size > 0

  useShortcutTips(
    () => [
      { label: t('multiSelect.title'), shortcut: 'S' },
      { label: t('multiToolbar.selectAll'), shortcut: 'A' },
      ...(canSelectByClick ? getClickSelectionTips(t) : []),
      ...(hasSelection
        ? [
            { label: t('multiToolbar.complete'), shortcut: 'Enter' },
            { label: t('archived.delete'), shortcut: 'Delete' },
          ]
        : [{ label: t('archived.heading'), shortcut: 'O' }]),
      (isMultiSelectMode || searchTerm?.length > 0) && {
        label: isMultiSelectMode
          ? t('multiSelect.clearOrExit')
          : t('searchBar.clearAria'),
        shortcut: 'Esc',
        withCmd: false,
      },
    ],
    isPageShortcutActive,
  )

  // Refreshed every render, so a shortcut never acts on an old search or list.
  const handleKeyDown = useRef(null)
  useEffect(() => {
    handleKeyDown.current = event => {
      if (!isPageShortcutActive) return
      // Ignore auto-repeat from a held key so e.g. Cmd+S can't toggle
      // multi-select twice from one physical press.
      if (event.repeat) return

      if (event.ctrlKey || event.metaKey) {
        setShowKeyboardShortcuts(true)
      }

      const isHoldingCmdOrCtrl = event.ctrlKey || event.metaKey

      // Cmd/Ctrl + J and K are handled globally by GlobalQuickAdd and
      // GlobalSearchContext, respectively.
      if (isHoldingCmdOrCtrl && event.key === 's') {
        event.preventDefault()
        handlers.onToggleMultiSelect()
        return
      } else if (
        isHoldingCmdOrCtrl &&
        !event.shiftKey &&
        event.key === 'a' &&
        !isTextField(document.activeElement)
      ) {
        event.preventDefault()
        if (!isMultiSelectMode) {
          handlers.onEnableMultiSelectAndSelectAll()
        } else {
          let visibleChores = []

          if (searchTerm?.length > 0 || searchFilter !== 'All') {
            visibleChores = filteredChores
            const allVisibleSelected =
              visibleChores.length > 0 &&
              visibleChores.every(chore => selectedChores.has(chore.id))

            if (allVisibleSelected) {
              handlers.onShowMessage({
                title: t('shortcuts.allSelectedTitle'),
                message: `All ${visibleChores.length} filtered task${visibleChores.length !== 1 ? 's are' : ' is'} already selected.`,
              })
            } else {
              handlers.onSelectAll()
              handlers.onShowMessage({
                title: t('shortcuts.someSelectedTitle'),
                message: `Selected ${visibleChores.length} filtered task${visibleChores.length !== 1 ? 's' : ''}.`,
              })
            }
          } else {
            const expandedChores = choreSections
              .filter((_section, index) => openChoreSections[index])
              .flatMap(section => section.content || [])

            const allExpandedSelected =
              expandedChores.length > 0 &&
              expandedChores.every(chore => selectedChores.has(chore.id))

            const allChores = choreSections.flatMap(
              section => section.content || [],
            )
            const allChoresSelected =
              allChores.length > 0 &&
              allChores.every(chore => selectedChores.has(chore.id))

            if (allChoresSelected) {
              handlers.onShowMessage({
                title: t('shortcuts.allSelectedTitle'),
                message: `All ${allChores.length} task${allChores.length !== 1 ? 's are' : ' is'} already selected (including collapsed sections).`,
              })
            } else if (allExpandedSelected) {
              handlers.onSelectAll()
              const collapsedCount = allChores.length - expandedChores.length
              handlers.onShowMessage({
                title: t('shortcuts.allSelectedAltTitle'),
                message: `Selected all ${allChores.length} tasks (including ${collapsedCount} from collapsed sections).`,
              })
            } else {
              handlers.onSelectAll()
              handlers.onShowMessage({
                title: t('shortcuts.someSelectedTitle'),
                message: `Selected ${expandedChores.length} task${expandedChores.length !== 1 ? 's' : ''} from expanded sections.`,
              })
            }
          }
        }
      }

      if (isMultiSelectMode) {
        if (event.key === 'Escape') {
          event.preventDefault()
          handlers.onClearSelection()
          return
        }

        if (
          isHoldingCmdOrCtrl &&
          event.key === 'Enter' &&
          selectedChores.size > 0
        ) {
          event.preventDefault()
          handlers.onBulkComplete()
          return
        }

        // While typing, these keys delete text.
        if (
          isHoldingCmdOrCtrl &&
          ['Backspace', 'Delete'].includes(event.key) &&
          selectedChores.size > 0 &&
          !isTextField(document.activeElement)
        ) {
          event.preventDefault()
          handlers.onBulkDelete()
          return
        }
      } else if (
        event.key === 'Escape' &&
        searchTerm?.length > 0 &&
        !isKeyClaimed(event)
      ) {
        event.preventDefault()
        handlers.onCloseSearch()
        return
      }

      if (isHoldingCmdOrCtrl && event.key === 'o') {
        event.preventDefault()
        handlers.onNavigateToArchived()
        return
      }
    }
  })

  useEffect(() => {
    const onKeyDown = event => handleKeyDown.current(event)
    const handleKeyUp = event => {
      if (!event.ctrlKey && !event.metaKey) {
        setShowKeyboardShortcuts(false)
      }
    }

    // Switching windows with Cmd/Ctrl held never sends its keyup here.
    const hideHints = () => setShowKeyboardShortcuts(false)
    window.addEventListener('blur', hideHints)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('keyup', handleKeyUp)

    return () => {
      window.removeEventListener('blur', hideHints)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  return { showKeyboardShortcuts }
}
