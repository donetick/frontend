import '../../Projects/projectLayout/ProjectBoard.css'

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { Add } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import ChoreActionMenu from '../../components/ChoreActionMenu'
import { TaskCard } from '../../Projects/projectLayout/ProjectBoard'
import { dayKey, relativeDayName, shortDate } from './calendarUtils'

const COLUMN_MIN = 240
const NO_SECTIONS = []

const DraggableTask = ({ chore, ...cardProps }) => {
  const { attributes, isDragging, listeners, setActivatorNodeRef, setNodeRef } =
    useDraggable({
      id: `task:${chore.id}`,
      data: { chore },
      disabled: cardProps.isMultiSelectMode,
    })
  return (
    <Box ref={setNodeRef} sx={{ display: 'flex', flexDirection: 'column' }}>
      <TaskCard
        chore={chore}
        displayMode='board'
        dragAttributes={attributes}
        dragListeners={listeners}
        isDragging={isDragging}
        sections={NO_SECTIONS}
        setActivatorNodeRef={setActivatorNodeRef}
        {...cardProps}
      />
    </Box>
  )
}

DraggableTask.propTypes = {
  chore: PropTypes.object.isRequired,
  isMultiSelectMode: PropTypes.bool,
}

const Column = ({
  children,
  count,
  dropId,
  isToday,
  label,
  sublabel,
  tone,
}) => {
  // Only days still ahead take drops; the overdue column and past days don't.
  const { isOver, setNodeRef } = useDroppable({
    id: dropId || `locked:${sublabel || label}`,
    data: { day: dropId },
    disabled: !dropId,
  })
  return (
    <Box
      ref={setNodeRef}
      component='section'
      aria-label={sublabel ? `${label}, ${sublabel}` : label}
      data-today={isToday || undefined}
      sx={{
        borderRadius: 'md',
        display: 'flex',
        flex: `1 0 ${COLUMN_MIN}px`,
        flexDirection: 'column',
        maxWidth: 360,
        minHeight: 240,
        minWidth: COLUMN_MIN,
        mx: -0.75,
        px: 0.75,
        pb: 1,
        transition: 'background-color 120ms ease-out',
        bgcolor: isOver ? 'primary.softBg' : 'transparent',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <Box
        sx={{
          alignItems: 'baseline',
          borderBottom: isToday ? '2px solid' : '1px solid',
          borderColor: isToday ? 'primary.plainColor' : 'divider',
          display: 'flex',
          gap: 1,
          mb: 1,
          // Today's thicker rule must not push its tasks down a pixel.
          pb: isToday ? '7px' : 1,
          pt: 1,
        }}
      >
        <Typography
          component='h3'
          level='title-sm'
          textColor={tone}
          sx={{ textTransform: 'capitalize' }}
        >
          {label}
        </Typography>
        {sublabel && (
          <Typography level='body-sm' textColor='text.tertiary'>
            {sublabel}
          </Typography>
        )}
        {count > 0 && (
          <Typography
            level='body-xs'
            textColor='text.tertiary'
            sx={{ fontVariantNumeric: 'tabular-nums', ms: 'auto' }}
          >
            {count}
          </Typography>
        )}
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {children}
      </Box>
    </Box>
  )
}

Column.propTypes = {
  children: PropTypes.node,
  count: PropTypes.number,
  dropId: PropTypes.string,
  isToday: PropTypes.bool,
  label: PropTypes.string.isRequired,
  sublabel: PropTypes.string,
  tone: PropTypes.string,
}

/**
 * The week as a planner (wide screens): one column per day, side by side,
 * with the same cards as the project board. Dragging a card to another day
 * moves its due date there, keeping its time of day.
 */
const WeekBoard = ({
  choresByDay,
  days,
  handleChoreAction,
  handleLabelFiltering,
  isMultiSelectMode,
  membersData,
  onAddTask,
  onMoveTask,
  overdue,
  selectedChores,
  today,
  toggleChoreSelection,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const rowRef = useRef(null)
  const weekKey = dayKey(days[0])
  const [dragging, setDragging] = useState(null)
  const [actionMenu, setActionMenu] = useState(null)
  const openActionMenu = useCallback(
    (anchorEl, chore) => setActionMenu({ anchorEl, chore }),
    [],
  )
  const closeActionMenu = useCallback(() => setActionMenu(null), [])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  // When the week doesn't fit, start at today rather than at a day that has
  // already gone. Physical deltas keep this right in RTL too.
  useEffect(() => {
    const row = rowRef.current
    const target = row?.querySelector('[data-today]')
    if (!row || !target) return
    const rowBox = row.getBoundingClientRect()
    const box = target.getBoundingClientRect()
    if (box.left >= rowBox.left && box.right <= rowBox.right) return
    const rtl = getComputedStyle(row).direction === 'rtl'
    row.scrollBy({
      left: rtl ? box.right - rowBox.right : box.left - rowBox.left,
    })
  }, [weekKey])

  const handleDragStart = ({ active }) => {
    closeActionMenu()
    const rect = active.rect.current?.initial
    setDragging({
      chore: active.data.current?.chore,
      size: rect ? { width: rect.width, height: rect.height } : undefined,
    })
  }

  const handleDragEnd = ({ active, over }) => {
    setDragging(null)
    const chore = active.data.current?.chore
    const target = over?.data.current?.day
    if (!chore || !target || dayKey(chore.nextDueDate) === target) return
    onMoveTask(chore, target)
  }

  const renderCards = tasks =>
    tasks.map(chore => (
      <DraggableTask
        key={chore.id}
        chore={chore}
        isMultiSelectMode={isMultiSelectMode}
        isSelected={selectedChores.has(chore.id)}
        membersData={membersData}
        onAction={handleChoreAction}
        onChipClick={handleLabelFiltering}
        onOpenActionMenu={openActionMenu}
        onSelectionToggle={() => toggleChoreSelection(chore.id)}
      />
    ))

  return (
    <>
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragCancel={() => setDragging(null)}
        onDragEnd={handleDragEnd}
      >
        <Box
          ref={rowRef}
          sx={{
            display: 'flex',
            gap: 2.5,
            overflowX: 'auto',
            pb: 2,
            px: 0.75,
            scrollPaddingInline: 8,
            scrollSnapType: 'x proximity',
            '& > section': { scrollSnapAlign: 'start' },
          }}
        >
          {overdue.length > 0 && (
            <Column
              count={overdue.length}
              label={t('common:agenda.overdue')}
              tone='danger.plainColor'
            >
              {renderCards(overdue)}
            </Column>
          )}

          {days.map(day => {
            const key = dayKey(day)
            const tasks = choresByDay.get(key) || []
            const isToday = day.isSame(today, 'day')
            const isPast = day.isBefore(today, 'day')
            const relative = relativeDayName(day, today, t)
            return (
              <Column
                key={key}
                count={tasks.length}
                dropId={isPast ? undefined : key}
                isToday={isToday}
                label={relative || day.format('dddd')}
                sublabel={shortDate(day)}
                tone={
                  isPast && tasks.length > 0
                    ? 'danger.plainColor'
                    : isToday
                      ? 'primary.plainColor'
                      : isPast
                        ? 'text.tertiary'
                        : 'text.primary'
                }
              >
                {renderCards(tasks)}
                {/* A task can't be planned for a day that's already over. */}
                {onAddTask && !isPast && (
                  <Button
                    size='sm'
                    variant='plain'
                    color='neutral'
                    startDecorator={<Add />}
                    aria-label={t('calendarView.addTaskOn', {
                      day: day.format('dddd, LL'),
                    })}
                    onClick={() => onAddTask(day.toDate())}
                    sx={{
                      color: 'text.tertiary',
                      fontWeight: 'md',
                      justifyContent: 'flex-start',
                      '&:hover': { color: 'primary.plainColor' },
                    }}
                  >
                    {t('calendarView.addTaskShort')}
                  </Button>
                )}
              </Column>
            )
          })}
        </Box>

        {createPortal(
          <DragOverlay adjustScale={false} style={{ willChange: 'transform' }}>
            {dragging?.chore ? (
              <Box sx={{ ...dragging.size, '& > *': { height: '100%' } }}>
                <TaskCard
                  chore={dragging.chore}
                  displayMode='board'
                  isOverlay
                  isDragging
                  membersData={membersData}
                  sections={NO_SECTIONS}
                />
              </Box>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>

      {actionMenu && (
        <ChoreActionMenu
          chore={actionMenu.chore}
          anchorEl={actionMenu.anchorEl}
          onClose={closeActionMenu}
          onAction={handleChoreAction}
          onCompleteWithNote={() =>
            handleChoreAction('completeWithNote', actionMenu.chore)
          }
          onCompleteWithPastDate={() =>
            handleChoreAction('completeWithPastDate', actionMenu.chore)
          }
          onChangeAssignee={() =>
            handleChoreAction('changeAssignee', actionMenu.chore)
          }
          onChangeDueDate={() =>
            handleChoreAction('changeDueDate', actionMenu.chore)
          }
          onWriteNFC={() => handleChoreAction('writeNFC', actionMenu.chore)}
          onNudge={() => handleChoreAction('nudge', actionMenu.chore)}
          onDelete={() => handleChoreAction('delete', actionMenu.chore)}
        />
      )}
    </>
  )
}

WeekBoard.propTypes = {
  choresByDay: PropTypes.instanceOf(Map).isRequired,
  days: PropTypes.array.isRequired,
  handleChoreAction: PropTypes.func.isRequired,
  handleLabelFiltering: PropTypes.func,
  isMultiSelectMode: PropTypes.bool,
  membersData: PropTypes.object,
  onAddTask: PropTypes.func,
  onMoveTask: PropTypes.func.isRequired,
  overdue: PropTypes.array.isRequired,
  selectedChores: PropTypes.instanceOf(Set).isRequired,
  today: PropTypes.object.isRequired,
  toggleChoreSelection: PropTypes.func.isRequired,
}

export default WeekBoard
