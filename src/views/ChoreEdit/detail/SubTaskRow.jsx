import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Close,
  FormatIndentDecrease,
  FormatIndentIncrease,
} from '@mui/icons-material'
import { Box, Checkbox, IconButton, Tooltip, Typography } from '@mui/joy'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { useThemeSkin } from '../../../contexts/ThemeSkinContext'
import { pasteAsSingleLine, toSingleLine } from './plainText'

export const INDENT = 28
export const MAX_INDENT_LEVEL = 4

/** Lines up with the icons of the rows above it. */
export const LEADING_SX = {
  display: 'flex',
  flexShrink: 0,
  justifyContent: 'center',
  width: 28,
}

/**
 * One step on one line. The circle ticks it; its text is edited in place, and
 * only then do its other actions appear. Press and hold drags it.
 *
 * `onChange` receives the action along with the text as typed so far, so an
 * action never drops a rename that is still under way.
 */
const SubTaskRow = ({
  canEdit,
  canNest,
  canTick,
  depth,
  doneBy,
  onAddChild,
  onChange,
  onDelete,
  onNavigate,
  onRename,
  onToggle,
  step,
}) => {
  const { t } = useTranslation('chores')
  const { fmt } = useLocalization()
  const { skin } = useThemeSkin()
  const [active, setActive] = useState(false)
  const textRef = useRef(null)
  const keepFocus = useRef(false)
  const { isDragging, listeners, setNodeRef, transform, transition } =
    useSortable({ disabled: !canEdit, id: step.id })
  const done = Boolean(step.completedAt)

  // The browser owns the text while it is being edited.
  useLayoutEffect(() => {
    const node = textRef.current
    if (node !== document.activeElement) node.textContent = step.name
  }, [canEdit, step.name])

  // Changing level can move the row in the page, which drops the focus.
  useLayoutEffect(() => {
    if (!keepFocus.current) return
    keepFocus.current = false
    if (textRef.current !== document.activeElement) textRef.current.focus()
  })

  const typed = () => toSingleLine(textRef.current.textContent)

  const change = action => {
    keepFocus.current = true
    onChange(action, typed() || step.name)
  }

  const handleBlur = () => {
    const name = typed()
    textRef.current.textContent = name || step.name
    if (name && name !== step.name) onRename(name)
  }

  const handleKeyDown = event => {
    // Ctrl/Cmd+Enter creates the task.
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (event.shiftKey) {
        event.stopPropagation()
        onAddChild()
      } else if (typed()) textRef.current.blur()
      else onDelete({ refocus: true })
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      textRef.current.textContent = step.name
      textRef.current.blur()
    } else if (
      event.key === 'Backspace' &&
      textRef.current.textContent.trim() === ''
    ) {
      event.preventDefault()
      onDelete({ refocus: true })
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (event.altKey) {
        event.preventDefault()
        change(event.key === 'ArrowUp' ? 'up' : 'down')
      } else if (!event.shiftKey) {
        event.preventDefault()
        event.stopPropagation()
        onNavigate(event.key === 'ArrowUp' ? -1 : 1)
      }
    }
  }

  const actions = [
    depth > 0 && {
      icon: <FormatIndentDecrease />,
      key: 'unnest',
      label: t('subTask.moveUpLevel'),
      onClick: () => change('unnest'),
    },
    canNest && {
      icon: <FormatIndentIncrease />,
      key: 'nest',
      label: t('subTask.nest'),
      onClick: () => change('nest'),
    },
    {
      icon: <Close />,
      key: 'delete',
      label: t('subTask.delete'),
      // A keyboard press leaves no pointer to continue with.
      onClick: event => onDelete({ refocus: event.detail === 0 }),
    },
  ].filter(Boolean)

  return (
    <Box
      component='li'
      ref={setNodeRef}
      {...(canEdit && listeners)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(false)
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      sx={{
        alignItems: 'flex-start',
        display: 'flex',
        gap: 1.5,
        listStyle: 'none',
        minHeight: 44,
        position: 'relative',
        paddingInlineStart: `${Math.min(depth, MAX_INDENT_LEVEL) * INDENT}px`,
        // Holding a step picks it up instead of selecting its text.
        WebkitTouchCallout: 'none',
        ...(isDragging && {
          bgcolor: 'background.surface',
          borderRadius: 'md',
          boxShadow: 'md',
          zIndex: 1,
        }),
        '@media (prefers-reduced-motion: reduce)': {
          transition: 'none !important',
        },
      }}
    >
      <Box sx={{ ...LEADING_SX, pt: '11px' }}>
        <Checkbox
          checked={done}
          color={
            done ? (skin === 'default' ? 'success' : 'primary') : 'neutral'
          }
          disabled={!canTick}
          variant={done ? 'solid' : 'outlined'}
          onChange={onToggle}
          slotProps={{
            // The circle is small; the place to tap isn't.
            action: { sx: { inset: '-11px' } },
            checkbox: {
              sx: {
                borderRadius: '50%',
                ...(!done && {
                  bgcolor: 'transparent',
                  border: '2px solid',
                  borderColor: canTick ? 'neutral.500' : 'neutral.300',
                }),
              },
            },
            input: { 'aria-label': step.name },
          }}
          sx={{ '--Checkbox-size': '22px' }}
        />
      </Box>

      <Typography
        ref={textRef}
        // Editable text is selectable already, and holding it starts a drag.
        className={canEdit ? undefined : 'select-text'}
        component='div'
        level='body-md'
        {...(canEdit && {
          'aria-label': t('subTask.editTitle'),
          contentEditable: 'plaintext-only',
          enterKeyHint: 'done',
          onBlur: handleBlur,
          onFocus: () => setActive(true),
          onKeyDown: handleKeyDown,
          onPaste: pasteAsSingleLine,
          role: 'textbox',
          suppressContentEditableWarning: true,
        })}
        // Without editing there is nothing else a tap could mean.
        onClick={!canEdit && canTick ? onToggle : undefined}
        sx={{
          borderRadius: 'sm',
          color: done ? 'text.secondary' : 'text.primary',
          cursor: canEdit ? 'text' : canTick ? 'pointer' : 'default',
          flex: 1,
          lineHeight: 1.5,
          minHeight: '1lh',
          minWidth: 0,
          my: 0.5,
          outline: 'none',
          overflowWrap: 'anywhere',
          px: 1,
          py: 0.75,
          mx: -1,
          textDecoration: done ? 'line-through' : 'none',
          whiteSpace: 'pre-wrap',
          '&:focus': {
            bgcolor: 'background.level1',
            color: 'text.primary',
            textDecoration: 'none',
          },
        }}
      />

      {active ? (
        <Box sx={{ display: 'flex', flexShrink: 0 }}>
          {actions.map(({ icon, key, label, onClick }) => (
            <IconButton
              key={key}
              variant='plain'
              color='neutral'
              aria-label={label}
              title={label}
              // Keeps the caret, and the phone's keyboard, where they are.
              onMouseDown={event => event.preventDefault()}
              onClick={onClick}
              sx={{ minHeight: 44, minWidth: 40, '& svg': { fontSize: 20 } }}
            >
              {icon}
            </IconButton>
          ))}
        </Box>
      ) : (
        done &&
        doneBy && (
          <Tooltip
            title={fmt.dateTime(step.completedAt)}
            enterTouchDelay={0}
            placement='top-end'
          >
            <Typography
              level='body-sm'
              noWrap
              tabIndex={0}
              sx={{
                color: 'text.secondary',
                flexShrink: 0,
                lineHeight: '44px',
                maxWidth: '35%',
              }}
            >
              {doneBy}
            </Typography>
          </Tooltip>
        )
      )}
    </Box>
  )
}

export default SubTaskRow
