import { Box, Button, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { MOTION } from '../constants/motion'
import { usePageShortcutScope } from '../contexts/KeyboardShortcutScopeContext'
import { readShortcutTips } from '../hooks/useShortcutTips'
import KeyboardShortcutHint from './common/KeyboardShortcutHint'

const HOLD_MS = 1500
const HIDDEN_KEY = 'shortcutTipsHidden'

/**
 * The shortcuts that work right now, shown while Cmd/Ctrl is held on its own
 * and gone on release. Cmd/Ctrl+/ keeps them open until closed. Idle, this is
 * one keydown listener: the timer and the other listeners exist only while the
 * panel is open or about to be.
 */
const ShortcutTips = ({ disabled = false }) => {
  const { t } = useTranslation('common')
  const [groups, setGroups] = useState(null)
  const [isPinned, setIsPinned] = useState(false)
  const panel = useRef(null)
  const close = useRef(() => {})
  const isPageActive = usePageShortcutScope()

  // What this screen can do, then what works everywhere. An open dialog lists
  // only its own.
  const getGroups = useRef(null)
  useEffect(() => {
    getGroups.current = () =>
      [
        readShortcutTips(),
        isPageActive
          ? [
              { label: t('shortcutTips.search'), shortcut: 'K' },
              {
                label: t('shortcutTips.goTo'),
                shortcut: 'K',
                withShift: true,
              },
              { label: t('shortcutTips.addTask'), shortcut: 'J' },
              {
                label: t('shortcutTips.addTaskFull'),
                shortcut: 'J',
                withShift: true,
              },
              { label: t('shortcutTips.show'), shortcut: '/' },
            ]
          : [],
      ].filter(group => group.length > 0)
  })

  useEffect(() => {
    if (disabled) return undefined
    let stopHold = null
    let unpin = null

    const cancel = () => {
      stopHold?.()
      stopHold = null
      unpin?.()
      unpin = null
      setGroups(null)
      setIsPinned(false)
    }
    close.current = cancel

    const pin = () => {
      const current = getGroups.current()
      if (current.length === 0) return
      const onPointer = event => {
        if (!panel.current?.contains(event.target)) cancel()
      }
      window.addEventListener('pointerdown', onPointer, true)
      unpin = () => window.removeEventListener('pointerdown', onPointer, true)
      setGroups(current)
      setIsPinned(true)
    }

    const startHold = () => {
      const timer = setTimeout(() => {
        const current = getGroups.current()
        if (current.length > 0) setGroups(current)
      }, HOLD_MS)
      // Cmd/Ctrl+click and Cmd/Ctrl+scroll are not a request for help.
      const onPointer = event => {
        if (!panel.current?.contains(event.target)) cancel()
      }
      const onKeyUp = event => {
        if (event.key === 'Control' || event.key === 'Meta') cancel()
      }
      window.addEventListener('keyup', onKeyUp, true)
      window.addEventListener('pointerdown', onPointer, true)
      window.addEventListener('wheel', onPointer, {
        capture: true,
        passive: true,
      })
      // Switching windows with Cmd/Ctrl held never sends its keyup here.
      window.addEventListener('blur', cancel)
      stopHold = () => {
        clearTimeout(timer)
        window.removeEventListener('keyup', onKeyUp, true)
        window.removeEventListener('pointerdown', onPointer, true)
        window.removeEventListener('wheel', onPointer, true)
        window.removeEventListener('blur', cancel)
      }
    }

    const onKeyDown = event => {
      // Shift is part of some of the listed shortcuts.
      if (event.repeat || event.key === 'Shift') return
      const withCommand = event.ctrlKey || event.metaKey
      // Shift+/ types "?", and some layouts need Shift to type "/" at all.
      if (withCommand && !event.altKey && ['/', '?'].includes(event.key)) {
        event.preventDefault()
        event.stopPropagation()
        const wasPinned = Boolean(unpin)
        cancel()
        if (!wasPinned) pin()
        return
      }
      if (unpin) {
        if (event.key === 'Escape') {
          // Closes only this, not the task or dialog behind it.
          event.preventDefault()
          event.stopPropagation()
          cancel()
        } else if (withCommand && !['Control', 'Meta'].includes(event.key)) {
          // One of the listed shortcuts: it may change what works here.
          cancel()
        }
        return
      }
      if (stopHold) {
        cancel()
        return
      }
      if (event.key !== 'Control' && event.key !== 'Meta') return
      if (event.altKey || sessionStorage.getItem(HIDDEN_KEY)) return
      startHold()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      cancel()
    }
  }, [disabled])

  // Asked for by key, so a screen reader should land on it. Closing gives the
  // focus back.
  useEffect(() => {
    if (!isPinned) return undefined
    const previous = document.activeElement
    const element = panel.current
    element?.focus({ preventScroll: true })
    return () => {
      const focused = document.activeElement
      if (
        focused === document.body ||
        focused === element ||
        element?.contains(focused)
      ) {
        previous?.focus?.({ preventScroll: true })
      }
    }
  }, [isPinned])

  if (!groups) return null

  const hideForSession = () => {
    sessionStorage.setItem(HIDDEN_KEY, '1')
    close.current()
  }

  return createPortal(
    <Sheet
      ref={panel}
      role='region'
      tabIndex={-1}
      aria-label={t('shortcutTips.title')}
      variant='outlined'
      // Keeps the focus where it was, and Ctrl+click on a Mac from opening the
      // context menu.
      onContextMenu={event => event.preventDefault()}
      onMouseDown={event => event.preventDefault()}
      sx={{
        animation: `shortcut-tips-in ${MOTION.popup}ms ${MOTION.easeOut}`,
        '@keyframes shortcut-tips-in': {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        '&:focus': { outline: 'none' },
        borderRadius: 'lg',
        bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
        boxShadow: 'lg',
        insetInline: 0,
        maxHeight: 'calc(100dvh - 120px)',
        mx: 'auto',
        overflowY: 'auto',
        p: 2,
        position: 'fixed',
        width: 'min(360px, calc(100vw - 32px))',
        zIndex: 'tooltip',
      }}
    >
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          justifyContent: 'space-between',
          mb: 1,
        }}
      >
        <Typography level='title-sm'>{t('shortcutTips.title')}</Typography>
        <Button
          size='sm'
          variant='plain'
          color='neutral'
          sx={{ color: 'text.secondary', fontWeight: 'md', mr: -1.5, my: -0.5 }}
          // On a Mac, Ctrl+click never becomes a click.
          onPointerDown={isPinned ? undefined : hideForSession}
          onClick={isPinned ? () => close.current() : hideForSession}
        >
          {isPinned ? t('close') : t('shortcutTips.hide')}
        </Button>
      </Box>
      {groups.map((tips, index) => (
        <Box
          key={index}
          component='ul'
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            ...(index > 0 && {
              borderTop: '1px solid',
              borderTopColor: 'divider',
              mt: 1,
              pt: 1,
            }),
          }}
        >
          {tips.map(({ label, ...keys }) => (
            <Box
              component='li'
              key={`${label}-${keys.shortcut}`}
              sx={{
                alignItems: 'center',
                display: 'flex',
                gap: 2,
                justifyContent: 'space-between',
                py: 0.5,
              }}
            >
              <Typography level='body-sm'>{label}</Typography>
              <KeyboardShortcutHint
                {...keys}
                sx={{
                  animation: 'none',
                  display: 'inline-flex',
                  flexShrink: 0,
                }}
              />
            </Box>
          ))}
        </Box>
      ))}
    </Sheet>,
    document.body,
  )
}

ShortcutTips.propTypes = { disabled: PropTypes.bool }

export default ShortcutTips
