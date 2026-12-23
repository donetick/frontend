import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Add, Close, DragIndicator } from '@mui/icons-material'
import { Avatar, Box, Button, Chip, IconButton, Typography } from '@mui/joy'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import {
  getNextInRotation,
  reconcileRotationOrder,
  rotateToCurrent,
} from '../../utils/AssignmentRotation'
import { resolvePhotoURL } from '../../utils/Helpers'
import AwayChip from '../Away/AwayChip'

// Not a real userId, so it can never collide with one; marks where the
// selected rotation ends and the unselected pool begins in the combined
// sortable list.
const DIVIDER_ID = '__assignee_roster_divider__'

const PersonAvatar = ({ person, size = 26 }) => (
  <Avatar
    src={resolvePhotoURL(person?.image) || undefined}
    alt=''
    color='primary'
    sx={{ width: size, height: size, fontSize: 12, flexShrink: 0 }}
  >
    {person?.displayName?.charAt(0).toUpperCase()}
  </Avatar>
)

const RosterRow = ({
  badge,
  draggable,
  id,
  name,
  onAdd,
  onPick,
  onRemove,
  person,
}) => {
  const { t } = useTranslation('chores')
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id, disabled: !draggable })
  const onTap = onAdd || onPick

  return (
    <Box
      component='li'
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        px: 0.5,
        minHeight: 44,
        borderBottom: '1px solid',
        borderColor: 'divider',
        '&:last-child': { borderBottom: 0 },
        bgcolor: isDragging
          ? 'background.level1'
          : badge === 'now'
            ? 'primary.softBg'
            : onAdd
              ? 'background.level1'
              : 'background.surface',
        position: 'relative',
        zIndex: isDragging ? 1 : undefined,
      }}
    >
      {draggable && (
        <IconButton
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          aria-label={t('assignmentRotation.drag', { name })}
          size='sm'
          sx={{ touchAction: 'none', cursor: 'grab' }}
        >
          <DragIndicator fontSize='small' />
        </IconButton>
      )}
      <Box
        component={onTap ? 'button' : 'div'}
        type={onTap ? 'button' : undefined}
        onClick={onTap}
        aria-label={
          onAdd
            ? t('assignmentRotation.add', { name })
            : onPick
              ? t('assignmentRotation.makeCurrent', { name })
              : undefined
        }
        aria-pressed={onPick ? badge === 'now' : undefined}
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          py: 0.75,
          px: draggable ? 0 : 1,
          border: 0,
          bgcolor: 'transparent',
          color: 'inherit',
          font: 'inherit',
          textAlign: 'start',
          borderRadius: 'sm',
          cursor: onTap ? 'pointer' : 'default',
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'focusVisible',
          },
        }}
      >
        <PersonAvatar person={person} />
        <Typography
          level='body-md'
          sx={{ flex: 1, overflowWrap: 'anywhere', minWidth: 0 }}
        >
          {name}
        </Typography>
        <AwayChip userId={person?.userId} />
        {badge && (
          <Chip
            size='sm'
            variant={badge === 'now' ? 'solid' : 'soft'}
            color={badge === 'now' ? 'primary' : 'neutral'}
          >
            {t(`assignmentRotation.badge.${badge}`)}
          </Chip>
        )}
      </Box>
      <IconButton
        size='sm'
        variant='plain'
        color='neutral'
        aria-label={
          onAdd ? undefined : t('assignmentRotation.remove', { name })
        }
        // The rest of the row already adds them.
        aria-hidden={onAdd ? true : undefined}
        tabIndex={onAdd ? -1 : undefined}
        onClick={onAdd || onRemove}
      >
        {onAdd ? <Add fontSize='small' /> : <Close fontSize='small' />}
      </IconButton>
    </Box>
  )
}

/**
 * One control for who can be assigned, who has it now, and (for Round robin)
 * the rotation order. Selected people are listed as rows at the top; everyone
 * else sits below a divider and joins with a tap anywhere on their row.
 *
 * The caller only mounts this for sharing a task between several people —
 * picking "Anyone" or a single fixed person is handled above it, so this
 * component doesn't need to know about either.
 */
const AssigneeRoster = ({
  assignedTo,
  onAssignedToChange,
  onRotationChange,
  onSelectedChange,
  orderable,
  people,
  poolLabel,
  restLabel,
  rotation,
  selected,
  showNow,
}) => {
  const { t } = useTranslation('chores')
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const selectedIds = selected.map(({ userId }) => userId)
  const savedOrder = orderable
    ? reconcileRotationOrder(rotation?.order, selected)
    : selectedIds
  // Whoever has the task now is always the top row. Round robin keeps the
  // cycle intact by rotating it; other strategies have no order, so the
  // current person simply moves to the front.
  const hasCurrent = showNow && savedOrder.includes(assignedTo)
  const topRows = !hasCurrent
    ? savedOrder
    : orderable
      ? rotateToCurrent(savedOrder, assignedTo)
      : [assignedTo, ...savedOrder.filter(id => id !== assignedTo)]
  const nextId =
    orderable && assignedTo != null
      ? getNextInRotation(topRows, assignedTo)
      : null
  const findPerson = id => people.find(person => person.userId === id)
  const displayName = id =>
    findPerson(id)?.displayName || t('assignmentRotation.member', { id })
  const pool = people.filter(person => !selectedIds.includes(person.userId))
  const poolIds = pool.map(person => person.userId)
  const hasCustomOrder = orderable && Array.isArray(rotation?.order)
  const hasPool = poolIds.length > 0
  const allIds = hasPool ? [...topRows, DIVIDER_ID, ...poolIds] : topRows

  const add = userId => {
    onSelectedChange([...selected, { userId }])
    // New people join at the end of the cycle, i.e. just before whoever has
    // it now, so they don't jump the queue.
    if (orderable)
      onRotationChange({ ...rotation, order: [...topRows, userId] })
  }

  const remove = userId => {
    const next = selected.filter(a => a.userId !== userId)
    onSelectedChange(next)
    // Hand the turn to whoever was up next rather than the first in the list.
    if (userId === assignedTo && orderable && nextId != null) {
      onAssignedToChange(nextId)
    }
  }

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || active.id === DIVIDER_ID) return
    const oldIndex = allIds.indexOf(active.id)
    const overIndex = allIds.indexOf(over.id)
    if (oldIndex === -1 || overIndex === -1) return
    const reordered = arrayMove(allIds, oldIndex, overIndex)
    const dividerIndex = reordered.indexOf(DIVIDER_ID)
    const newTopIds =
      dividerIndex === -1 ? reordered : reordered.slice(0, dividerIndex)

    onSelectedChange(
      newTopIds.map(
        id => selected.find(a => a.userId === id) || { userId: id },
      ),
    )
    if (orderable || newTopIds.length > 1) {
      onRotationChange({ ...rotation, order: newTopIds })
    }
    if (
      assignedTo != null &&
      !newTopIds.includes(assignedTo) &&
      newTopIds.length > 0
    ) {
      onAssignedToChange(nextId ?? newTopIds[0])
    }
  }

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={allIds} strategy={verticalListSortingStrategy}>
          <Box
            component={orderable ? 'ol' : 'ul'}
            aria-label={t(
              orderable ? 'assignmentRotation.order' : 'taskEditor.assignTo',
            )}
            sx={{
              listStyle: 'none',
              p: 0,
              m: 0,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 'md',
              overflow: 'hidden',
            }}
          >
            {topRows.map((id, index) => (
              <Fragment key={id}>
                {showNow && index === 1 && (
                  <Box
                    component='li'
                    sx={{
                      px: 1.5,
                      py: 0.5,
                      bgcolor: 'background.level1',
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Typography level='body-xs' textColor='text.tertiary'>
                      {restLabel || t('assignmentRotation.restOfRotation')}
                    </Typography>
                  </Box>
                )}
                <RosterRow
                  id={id}
                  name={displayName(id)}
                  person={findPerson(id)}
                  draggable={orderable}
                  badge={
                    showNow && id === assignedTo
                      ? 'now'
                      : id === nextId
                        ? 'next'
                        : null
                  }
                  onPick={
                    showNow && id !== assignedTo
                      ? () => onAssignedToChange(id)
                      : undefined
                  }
                  onRemove={() => remove(id)}
                />
              </Fragment>
            ))}
            {hasPool && (
              <Box
                component='li'
                sx={{
                  px: 1.5,
                  py: 0.5,
                  bgcolor: 'background.level1',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography level='body-xs' textColor='text.tertiary'>
                  {poolLabel || t('assignmentRotation.notInRotation')}
                </Typography>
              </Box>
            )}
            {pool.map(person => (
              <RosterRow
                key={person.userId}
                id={person.userId}
                name={person.displayName}
                person={person}
                draggable={false}
                onAdd={() => add(person.userId)}
              />
            ))}
          </Box>
        </SortableContext>
      </DndContext>

      {(showNow || hasCustomOrder) && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Typography level='body-xs' textColor='text.tertiary'>
            {showNow &&
              t(
                orderable
                  ? 'assignmentRotation.rosterHintOrder'
                  : 'assignmentRotation.rosterHintNow',
              )}
          </Typography>
          {hasCustomOrder && (
            <Button
              size='sm'
              variant='plain'
              onClick={() => onRotationChange({ ...rotation, order: null })}
              sx={{ minHeight: 0, py: 0.25, flexShrink: 0 }}
            >
              {t('assignmentRotation.resetOrder')}
            </Button>
          )}
        </Box>
      )}
    </Box>
  )
}

export default AssigneeRoster
