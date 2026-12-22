import '@meauxt/react-swipeable-list/dist/styles.css'

import { SwipeableList, Type as ListType } from '@meauxt/react-swipeable-list'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useImpersonateUser } from '../../contexts/ImpersonateUserContext'
import { useMinuteTick } from '../../hooks/useMinuteTick'
import { usePendingCommandsMap } from '../../hooks/usePendingCommands'
import { useStableCallback } from '../../hooks/useStableCallback'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import ChoreActionMenu from '../components/ChoreActionMenu'
import ChoreRow from './components/ChoreRow'
import { SWIPE_COMMIT_THRESHOLD } from './components/ChoreSwipeableItem'

// Shared so rows don't see a new array while members are loading
const NO_MEMBERS = []

const ChoreListView = ({
  chores,
  handleChoreAction,
  handleLabelFiltering,
  isArchived = false,
  isMultiSelectMode = false,
  membersData,
  onLongPressChore,
  // Cmd/Ctrl or Shift+click: (choreId, isRange, chores in this list)
  onModifierClickChore,
  // Right-click while selecting: (anchor, chore)
  onOpenBulkMenu,
  selectedChores,
  showActions = true,
  // Compact rows only: a line between tasks, but not after the last one
  showDividers = false,
  toggleChoreSelection,
  userProfile,
  viewMode,
}) => {
  const { impersonatedUser } = useImpersonateUser()
  // Permissions must not depend on callers remembering to pass the profile —
  // a missing userId reads as "no permission" and replaces every swipe tray
  // with the restriction button. Props stay as an override for views that
  // already have the data loaded.
  const { data: fetchedProfile } = useUserProfile()
  const { data: fetchedMembers } = useCircleMembers()
  const { data: pendingCommands } = usePendingCommandsMap()
  const userId =
    impersonatedUser?.userId || userProfile?.id || fetchedProfile?.id
  const members = membersData?.res || fetchedMembers?.res || NO_MEMBERS
  const navigate = useNavigate()
  const { t } = useTranslation('chores')
  const minuteTick = useMinuteTick()

  // One action menu for the whole list rather than one per row. `chore` is kept
  // after closing so the menu can animate out with its content intact.
  const [actionMenuAnchor, setActionMenuAnchor] = useState(null)
  const [actionMenuChore, setActionMenuChore] = useState(null)
  const openActionMenu = useCallback((anchor, chore) => {
    setActionMenuChore(chore)
    setActionMenuAnchor(anchor)
  }, [])
  const closeActionMenu = useCallback(() => setActionMenuAnchor(null), [])

  // Callers rebuild their handlers on most renders. Rows get a fixed identity
  // instead, so typing in search or opening a modal leaves them alone.
  const rowNavigate = useStableCallback(navigate)
  const rowAction = useStableCallback(handleChoreAction)
  const rowChipClick = useStableCallback(handleLabelFiltering)
  const rowLongPress = useStableCallback(onLongPressChore)
  const rowModifierClick = useStableCallback((choreId, isRange) =>
    onModifierClickChore(choreId, isRange, chores),
  )
  const rowToggleSelection = useStableCallback(toggleChoreSelection)
  const rowBulkMenu = useStableCallback(onOpenBulkMenu)
  const openChore = useStableCallback(choreId => {
    if (isMultiSelectMode) {
      toggleChoreSelection(choreId)
    } else {
      navigate(`/chores/${choreId}`)
    }
  })

  return (
    <>
      {/* fullSwipe makes the leading action (complete/start) a single flick
          with no aiming. It also arms the last trailing action — delete —
          which is safe because delete opens a confirmation modal rather than
          deleting outright.

          The threshold has to clear the trailing tray's own width or the tray
          can never be fully revealed: three 76px tiles are ~58% of a
          phone-width row, so at the default 0.5 the swipe always commits
          before you can see the actions, let alone pick one. 0.8 leaves room
          to open the tray and tap, and keeps the full-swipe commit a
          deliberately long drag. */}
      <SwipeableList
        className='task-swipe-list'
        type={ListType.IOS}
        fullSwipe
        threshold={SWIPE_COMMIT_THRESHOLD}
      >
        {chores.map((chore, index) => (
          <ChoreRow
            key={chore.id}
            chore={chore}
            isArchived={isArchived}
            isMultiSelectMode={isMultiSelectMode}
            isSelected={Boolean(selectedChores?.has(chore.id))}
            members={members}
            minuteTick={minuteTick}
            navigate={rowNavigate}
            onAction={rowAction}
            onChipClick={handleLabelFiltering && rowChipClick}
            onLongPress={onLongPressChore && rowLongPress}
            onModifierClick={onModifierClickChore && rowModifierClick}
            onOpen={openChore}
            onOpenActionMenu={
              isMultiSelectMode ? onOpenBulkMenu && rowBulkMenu : openActionMenu
            }
            onToggleSelection={rowToggleSelection}
            pendingCommands={pendingCommands?.[String(chore.id)]}
            showActions={showActions}
            showDivider={showDividers ? index !== chores.length - 1 : undefined}
            t={t}
            usesCompactCard={viewMode === 'compact'}
            userId={userId}
          />
        ))}
      </SwipeableList>
      <ChoreActionMenu
        chore={actionMenuChore}
        anchorEl={actionMenuAnchor}
        onClose={closeActionMenu}
        onAction={handleChoreAction}
        onCompleteWithNote={() =>
          handleChoreAction('completeWithNote', actionMenuChore)
        }
        onCompleteWithPastDate={() =>
          handleChoreAction('completeWithPastDate', actionMenuChore)
        }
        onChangeAssignee={() =>
          handleChoreAction('changeAssignee', actionMenuChore)
        }
        onChangeDueDate={() =>
          handleChoreAction('changeDueDate', actionMenuChore)
        }
        onChangePriority={priority =>
          handleChoreAction('changePriority', actionMenuChore, { priority })
        }
        onWriteNFC={() => handleChoreAction('writeNFC', actionMenuChore)}
        onNudge={() => handleChoreAction('nudge', actionMenuChore)}
        onDelete={() => handleChoreAction('delete', actionMenuChore)}
      />
    </>
  )
}

export default ChoreListView
