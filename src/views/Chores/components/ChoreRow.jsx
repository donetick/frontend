import PropTypes from 'prop-types'
import { memo } from 'react'

import { getChorePermissions } from '../../../utils/ChoreAccess'
import ArchivedChoreCard from '../ArchivedChoreCard'
import ChoreCard from '../ChoreCard'
import CompactChoreCard from '../CompactChoreCard'
import ChoreSwipeableItem from './ChoreSwipeableItem'
import {
  getArchivedLeadingActions,
  getArchivedTrailingActions,
  getChoreLeadingActions,
  getChoreTrailingActions,
} from './ChoreSwipeActions'
import LazyChoreRow from './LazyChoreRow'

// Typical rendered heights, so the scrollbar is about right before rows build.
const COMPACT_ROW_HEIGHT = 62
const CARD_ROW_HEIGHT = 110

/**
 * One task in a list: the card, its swipe trays and its permissions. Memoized,
 * so every prop has to keep its identity while its row has nothing new to show.
 */
const ChoreRow = ({
  chore,
  isArchived,
  isMultiSelectMode,
  isSelected,
  members,
  // Only here to re-render the row as relative dates and completion windows
  // move on; the cards read the clock themselves.
  minuteTick: _minuteTick,
  navigate,
  onAction,
  onChipClick,
  onLongPress,
  onModifierClick,
  onOpen,
  // The task's own menu, or the bulk one while selecting
  onOpenActionMenu,
  onToggleSelection,
  pendingCommands,
  showActions,
  showDivider,
  t,
  userId,
  usesCompactCard,
  // Injected by SwipeableList into its direct children.
  ...listProps
}) => {
  const renderCard = permissions => {
    const selectionProps = {
      isMultiSelectMode,
      isSelected,
      onSelectionToggle: () => onToggleSelection(chore.id),
    }
    if (isArchived) {
      return (
        <ArchivedChoreCard
          chore={chore}
          performers={members}
          {...selectionProps}
        />
      )
    }
    const cardProps = {
      ...selectionProps,
      chore,
      onAction,
      onChipClick,
      onOpenActionMenu,
      pendingCommands,
      performers: members,
      permissions,
      showActions,
    }
    return usesCompactCard ? (
      <CompactChoreCard {...cardProps} showDivider={showDivider} />
    ) : (
      <ChoreCard {...cardProps} />
    )
  }

  const renderRow = rowProps => {
    const permissions = getChorePermissions(chore, userId, members)
    const actionArgs = {
      chore,
      handleChoreAction: onAction,
      isMultiSelectMode,
      navigate,
      permissions,
      showActions,
      t,
      usesCompactCard,
    }
    return (
      <ChoreSwipeableItem
        {...rowProps}
        leadingActions={
          isArchived
            ? getArchivedLeadingActions(actionArgs)
            : getChoreLeadingActions(actionArgs)
        }
        trailingActions={
          isArchived
            ? getArchivedTrailingActions(actionArgs)
            : getChoreTrailingActions(actionArgs)
        }
        onClick={() => onOpen(chore.id)}
        longPressEnabled={Boolean(onLongPress)}
        onLongPress={() => onLongPress?.(chore.id)}
        onModifierClick={
          onModifierClick && (isRange => onModifierClick(chore.id, isRange))
        }
        onOpenContextMenu={
          showActions && !isArchived && onOpenActionMenu
            ? anchor => onOpenActionMenu(anchor, chore)
            : undefined
        }
      >
        {renderCard(permissions)}
      </ChoreSwipeableItem>
    )
  }

  return (
    <LazyChoreRow
      {...listProps}
      estimatedHeight={
        isArchived || usesCompactCard ? COMPACT_ROW_HEIGHT : CARD_ROW_HEIGHT
      }
      renderRow={renderRow}
    />
  )
}

ChoreRow.propTypes = {
  chore: PropTypes.object.isRequired,
  isArchived: PropTypes.bool,
  isMultiSelectMode: PropTypes.bool,
  isSelected: PropTypes.bool,
  members: PropTypes.array.isRequired,
  minuteTick: PropTypes.number,
  navigate: PropTypes.func.isRequired,
  onAction: PropTypes.func.isRequired,
  onChipClick: PropTypes.func,
  onLongPress: PropTypes.func,
  onModifierClick: PropTypes.func,
  onOpen: PropTypes.func.isRequired,
  onOpenActionMenu: PropTypes.func,
  onToggleSelection: PropTypes.func.isRequired,
  pendingCommands: PropTypes.array,
  showActions: PropTypes.bool,
  showDivider: PropTypes.bool,
  t: PropTypes.func.isRequired,
  usesCompactCard: PropTypes.bool,
  userId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
}

// SwipeableList hands its children a new `resetState` on every render and an
// index-based `id` that shifts when a task is removed. The item reads both only
// as it mounts, so a change in either is no reason to render again.
const MOUNT_ONLY_PROPS = new Set(['id', 'resetState'])

const areRowPropsEqual = (previous, next) => {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)])
  for (const key of keys) {
    if (!MOUNT_ONLY_PROPS.has(key) && !Object.is(previous[key], next[key])) {
      return false
    }
  }
  return true
}

export default memo(ChoreRow, areRowPropsEqual)
