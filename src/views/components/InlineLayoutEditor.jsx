import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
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
import {
  Add,
  Check,
  DragIndicator,
  RemoveCircleOutline,
  Restore,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Dropdown,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  Sheet,
  Tooltip,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { hapticLight } from '../../utils/Haptics'

const LayoutItem = ({ item, name, onRemove, onToggle, preview }) => {
  const { t } = useTranslation('settings')
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id })
  const dragLabel = t('layout.reorderItem', { name })
  const visibilityLabel = t(
    item.enabled ? 'layout.inline.hide' : 'layout.inline.show',
    { name },
  )
  const removeLabel = t('layout.inline.remove', { name })

  return (
    <Sheet
      component='li'
      variant='outlined'
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={dragLabel}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      sx={{
        borderRadius: 'lg',
        position: 'relative',
        zIndex: isDragging ? 1 : 'auto',
        boxShadow: isDragging ? 'lg' : 'none',
        cursor: isDragging ? 'grabbing' : 'grab',
        // Holding a card picks it up, so it must not also select its text.
        userSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          bgcolor: 'background.level1',
          borderRadius: 'inherit',
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 'var(--Button-paddingInline, 1rem)',
            py: 1,
          }}
        >
          <DragIndicator sx={{ color: 'neutral.500' }} />
          <Typography component='span' level='title-sm'>
            {name}
          </Typography>
        </Box>
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5, p: 0.5 }}
          onMouseDown={event => event.stopPropagation()}
          onTouchStart={event => event.stopPropagation()}
        >
          <Tooltip title={visibilityLabel}>
            <IconButton
              aria-label={visibilityLabel}
              color='neutral'
              onClick={onToggle}
            >
              {item.enabled ? <Visibility /> : <VisibilityOff />}
            </IconButton>
          </Tooltip>
          <Tooltip title={removeLabel}>
            <IconButton
              aria-label={removeLabel}
              color='danger'
              onClick={onRemove}
            >
              <RemoveCircleOutline />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
      {item.enabled && (
        <Box sx={{ px: 1.5, pb: 1.25, pt: 0.5 }}>
          <Box
            inert=''
            sx={{
              '& > .MuiSheet-root': { maxWidth: '100%', mx: 0 },
              '& > section': { mt: 0 },
              '&:empty': { display: 'none' },
              '&:not(:empty) + *': { display: 'none' },
            }}
          >
            {preview}
          </Box>
          <Typography level='body-xs' sx={{ px: 0.5, pt: 0.75 }}>
            {t('layout.inline.noPreview')}
          </Typography>
        </Box>
      )}
    </Sheet>
  )
}

const itemType = PropTypes.shape({
  id: PropTypes.string.isRequired,
  enabled: PropTypes.bool.isRequired,
  removed: PropTypes.bool,
})

LayoutItem.propTypes = {
  item: itemType.isRequired,
  name: PropTypes.string.isRequired,
  onRemove: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  preview: PropTypes.node,
}

const InlineLayoutEditor = ({
  getName,
  items,
  onDone,
  onReset,
  onSave,
  renderPreview,
  title,
}) => {
  const { t } = useTranslation('settings')
  const addButton = useRef(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Cards fill the screen on a phone, so a swipe has to scroll the page.
    // Only a finger that holds still first picks a card up.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
  const placed = items.filter(item => !item.removed)
  const available = items.filter(item => item.removed)

  const saveOrder = ordered =>
    onSave(ordered.map((item, order) => ({ ...item, order })))

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return
    const from = placed.findIndex(item => item.id === active.id)
    const to = placed.findIndex(item => item.id === over.id)
    if (from < 0 || to < 0) return
    saveOrder([...arrayMove(placed, from, to), ...available])
  }

  return (
    <Box
      component='section'
      aria-label={title}
      // An auto column grows to fit a scrolling preview's full width, which
      // pushes the Done button off screen.
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 1.5,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Typography level='title-md'>{title}</Typography>
        <Button size='sm' startDecorator={<Check />} onClick={onDone} autoFocus>
          {t('layout.inline.done')}
        </Button>
      </Box>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={hapticLight}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={placed.map(item => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <Box
            component='ul'
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              gap: 1.25,
              listStyle: 'none',
              m: 0,
              p: 0,
            }}
          >
            {placed.map(item => (
              <LayoutItem
                key={item.id}
                item={item}
                name={getName(item)}
                preview={item.enabled ? renderPreview(item) : null}
                onToggle={() =>
                  onSave(
                    items.map(entry =>
                      entry.id === item.id
                        ? { ...entry, enabled: !entry.enabled }
                        : entry,
                    ),
                  )
                }
                onRemove={() => {
                  saveOrder([
                    ...placed.filter(entry => entry.id !== item.id),
                    ...available,
                    { ...item, removed: true, enabled: false },
                  ])
                  requestAnimationFrame(() => addButton.current?.focus())
                }}
              />
            ))}
          </Box>
        </SortableContext>
      </DndContext>
      <Dropdown>
        <MenuButton
          ref={addButton}
          size='sm'
          variant='outlined'
          color='primary'
          disabled={available.length === 0}
          startDecorator={<Add />}
          sx={{ borderStyle: 'dashed', py: 0.75 }}
        >
          {t('layout.inline.add')}
        </MenuButton>
        <Menu placement='bottom-start'>
          {available.map(item => (
            <MenuItem
              key={item.id}
              onClick={() =>
                saveOrder([
                  ...placed,
                  { ...item, enabled: true, removed: false },
                  ...available.filter(entry => entry.id !== item.id),
                ])
              }
            >
              {getName(item)}
            </MenuItem>
          ))}
        </Menu>
      </Dropdown>
      <Button
        size='sm'
        variant='plain'
        color='neutral'
        startDecorator={<Restore />}
        onClick={onReset}
        sx={{ justifySelf: 'start' }}
      >
        {t('layout.inline.reset')}
      </Button>
    </Box>
  )
}

InlineLayoutEditor.propTypes = {
  getName: PropTypes.func.isRequired,
  items: PropTypes.arrayOf(itemType).isRequired,
  onDone: PropTypes.func.isRequired,
  onReset: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  renderPreview: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
}

export default InlineLayoutEditor
