import { Close } from '@mui/icons-material'
import { Button } from '@mui/joy'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

const GAP = 4

/** Whether a tapped word is what it was taken for, right below that word. */
const MatchAction = ({ containerRef, match, onClick, onKeyDown, word }) => {
  const { t } = useTranslation('chores')
  const buttonRef = useRef(null)
  const { isIgnored, start, type } = match
  const label = t(`addTask.match.${isIgnored ? 'use' : 'dismiss'}.${type}`)

  useLayoutEffect(() => {
    const container = containerRef.current
    const button = buttonRef.current
    // Measured, so these are physical positions in both directions.
    const place = () => {
      const lines = container
        .querySelector(`[data-start="${start}"]`)
        ?.getClientRects()
      if (!lines?.length) return
      const line = lines[lines.length - 1]
      const box = container.getBoundingClientRect()
      const isRtl = getComputedStyle(container).direction === 'rtl'
      const left = isRtl ? line.right - button.offsetWidth : line.left
      const room = box.width - button.offsetWidth
      button.style.left = `${Math.max(0, Math.min(left - box.left, room))}px`
      button.style.top = `${line.bottom - box.top + GAP}px`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(container)
    return () => observer.disconnect()
  }, [containerRef, label, start])

  return (
    <Button
      ref={buttonRef}
      className='match-action'
      size='sm'
      variant='outlined'
      color='neutral'
      aria-label={`${label}: ${word}`}
      startDecorator={isIgnored ? undefined : <Close />}
      onClick={onClick}
      onKeyDown={onKeyDown}
      // Keeps the focus in the title, and with it the phone's keyboard.
      onMouseDown={event => event.preventDefault()}
      sx={{
        '--Button-gap': '6px',
        '--Icon-fontSize': '18px',
        bgcolor: 'background.popup',
        boxShadow: 'sm',
        color: 'text.primary',
        minHeight: { xs: 44, sm: 36 },
        position: 'absolute',
        whiteSpace: 'nowrap',
        zIndex: 2,
        '@media (pointer: coarse)': { minHeight: 44 },
      }}
    >
      {label}
    </Button>
  )
}

export default MatchAction
