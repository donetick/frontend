import {
  Check,
  Close,
  FormatBold,
  FormatItalic,
  FormatListBulleted,
  FormatListNumbered,
  InsertPhotoOutlined,
  Link as LinkIcon,
  LinkOff,
} from '@mui/icons-material'
import { Box, Button, IconButton, Input } from '@mui/joy'
import Quill from 'quill'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'

const LinkBlot = Quill.import('formats/link')
const { USER } = Quill.sources

const scrollParent = node => {
  for (let el = node?.parentElement; el; el = el.parentElement) {
    if (el === document.body) return null
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el
  }
  return null
}

// How far the on-screen keyboard reaches into whatever `ref` scrolls in.
// Browsers that shrink the page for the keyboard report 0 here and need no
// correction.
const useKeyboardInset = ref => {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    // Modals already sit above the keyboard; see AppModal.
    if (!viewport || ref.current.closest('[aria-modal="true"]')) {
      return undefined
    }
    const scroller = scrollParent(ref.current)
    const update = () => {
      const bottom = scroller
        ? scroller.getBoundingClientRect().bottom
        : window.innerHeight
      const covered = bottom - viewport.height - viewport.offsetTop
      // Pinch zoom also shrinks the visual viewport; that isn't a keyboard.
      setInset(viewport.scale > 1.01 ? 0 : Math.max(0, Math.round(covered)))
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [ref])
  return inset
}

// Quill scrolls the caret into view but doesn't know the toolbar floats over
// the last lines, so the line being typed could end up behind it.
const useCaretAboveBar = (barRef, getQuill) => {
  const getQuillRef = useRef(getQuill)
  getQuillRef.current = getQuill
  useEffect(() => {
    const quill = getQuillRef.current()
    if (!quill) return undefined
    const scroller = scrollParent(barRef.current) || window
    let frame
    const reveal = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const range = quill.hasFocus() && quill.getSelection()
        // Scrolling mid-selection would fight the person dragging it.
        if (!range || range.length > 0 || !barRef.current) return
        const caret =
          quill.container.getBoundingClientRect().top +
          quill.getBounds(range.index).bottom
        const hidden = caret - barRef.current.getBoundingClientRect().top
        if (hidden > 0) scroller.scrollBy(0, hidden + 4)
      })
    }
    quill.on('editor-change', reveal)
    // The keyboard opening moves the bar without any edit.
    window.visualViewport?.addEventListener('resize', reveal)
    return () => {
      cancelAnimationFrame(frame)
      quill.off('editor-change', reveal)
      window.visualViewport?.removeEventListener('resize', reveal)
    }
  }, [barRef])
}

// The whole link around a caret, so editing it never needs a selection.
const linkRangeAt = (quill, index) => {
  for (const at of [index, index - 1]) {
    if (at < 0) continue
    const [link] = quill.scroll.descendant(LinkBlot, at)
    if (link) return { index: quill.getIndex(link), length: link.length() }
  }
  return null
}

const toHref = text =>
  /^(https?:|mailto:|tel:|sms:)/i.test(text) ? text : `https://${text}`

// Keeps the caret (and the phone keyboard) where it is when a button is tapped.
const keepFocus = event => event.preventDefault()

// Save and Cancel show only with `onSave`; inside a form, the form has its own.
const RichTextToolbar = ({
  formats,
  getQuill,
  onCancel,
  onPickImage,
  onSave,
  saving = false,
  uploading,
}) => {
  const { t } = useTranslation('chores')
  const barRef = useRef(null)
  const keyboardInset = useKeyboardInset(barRef)
  useCaretAboveBar(barRef, getQuill)
  const isCompact = useResponsiveQuery('compact')
  // { range, text, existing } while a link is being typed.
  const [link, setLink] = useState(null)

  const toggle = (name, value = true) => {
    const quill = getQuill()
    quill.focus()
    quill.format(name, formats[name] === value ? false : value, USER)
  }

  const openLink = () => {
    const quill = getQuill()
    const selected = quill.getSelection(true)
    const range =
      (selected.length === 0 && linkRangeAt(quill, selected.index)) || selected
    const href = quill.getFormat(range).link
    const existing = typeof href === 'string'
    setLink({ existing, range, text: existing ? href : '' })
  }

  const closeLink = () => {
    const { range } = link
    setLink(null)
    getQuill().setSelection(range.index, range.length)
  }

  const removeLink = () => {
    const { index, length } = link.range
    getQuill().formatText(index, length, 'link', false, USER)
    closeLink()
  }

  const applyLink = () => {
    const text = link.text.trim()
    if (!text) {
      if (link.existing) removeLink()
      else closeLink()
      return
    }
    const quill = getQuill()
    const { index, length } = link.range
    setLink(null)
    if (length > 0) {
      quill.formatText(index, length, 'link', toHref(text), USER)
      quill.setSelection(index + length, 0)
    } else {
      quill.insertText(index, text, 'link', toHref(text), USER)
      quill.setSelection(index + text.length, 0)
    }
  }

  const tools = [
    {
      key: 'bold',
      icon: <FormatBold />,
      active: Boolean(formats.bold),
      onClick: () => toggle('bold'),
    },
    {
      key: 'italic',
      icon: <FormatItalic />,
      active: Boolean(formats.italic),
      onClick: () => toggle('italic'),
    },
    {
      key: 'bulletList',
      icon: <FormatListBulleted />,
      active: formats.list === 'bullet',
      onClick: () => toggle('list', 'bullet'),
    },
    {
      key: 'numberedList',
      icon: <FormatListNumbered />,
      active: formats.list === 'ordered',
      onClick: () => toggle('list', 'ordered'),
    },
    {
      key: 'link',
      icon: <LinkIcon />,
      active: Boolean(formats.link),
      onClick: openLink,
    },
    {
      key: 'image',
      icon: <InsertPhotoOutlined />,
      loading: uploading,
      onClick: onPickImage,
    },
  ]

  return (
    <Box
      ref={barRef}
      sx={{
        bgcolor: onSave ? 'background.body' : 'background.surface',
        // Stays reachable under a long text: above the keyboard on phones,
        // above the pinned task actions elsewhere.
        bottom: onSave
          ? `max(${keyboardInset}px, var(--bottom-action-bar-height, 0px))`
          : keyboardInset,
        display: 'flex',
        flexWrap: isCompact ? 'nowrap' : 'wrap',
        gap: 0.5,
        mt: 1,
        position: 'sticky',
        py: 0.5,
        zIndex: 1,
      }}
    >
      {link ? (
        <Box sx={{ display: 'flex', flex: 1, gap: 0.5, minWidth: 0 }}>
          <Input
            autoFocus
            size='sm'
            type='url'
            value={link.text}
            placeholder={t('richText.linkPlaceholder')}
            slotProps={{
              input: {
                'aria-label': t('richText.link'),
                autoCapitalize: 'off',
              },
            }}
            onChange={event => setLink({ ...link, text: event.target.value })}
            onKeyDown={event => {
              if (event.key !== 'Enter' && event.key !== 'Escape') return
              event.preventDefault()
              event.stopPropagation()
              if (event.key === 'Enter') applyLink()
              else closeLink()
            }}
            // 16px keeps iOS from zooming in on focus.
            sx={{ flex: 1, fontSize: 16, minWidth: 0 }}
          />
          {link.existing && (
            <IconButton
              size='sm'
              aria-label={t('richText.removeLink')}
              title={t('richText.removeLink')}
              onClick={removeLink}
            >
              <LinkOff />
            </IconButton>
          )}
          <Button size='sm' variant='plain' color='neutral' onClick={closeLink}>
            {t('common:cancel')}
          </Button>
          <Button size='sm' variant='soft' onClick={applyLink}>
            {t('common:apply')}
          </Button>
        </Box>
      ) : (
        <>
          <Box
            role='group'
            aria-label={t('richText.formatting')}
            sx={{
              display: 'flex',
              flex: `0 1 ${tools.length * 36}px`,
              minWidth: 0,
              ml: -0.5,
            }}
          >
            {tools.map(({ active, icon, key, loading, onClick }) => (
              <IconButton
                key={key}
                size='sm'
                variant={active ? 'soft' : 'plain'}
                color={active ? 'primary' : 'neutral'}
                aria-label={t(`richText.${key}`)}
                aria-pressed={active}
                title={t(`richText.${key}`)}
                disabled={saving}
                loading={loading}
                onMouseDown={keepFocus}
                onClick={onClick}
                sx={{
                  '--IconButton-size': '36px',
                  flex: '0 1 36px',
                  minHeight: 40,
                  minWidth: 0,
                }}
              >
                {icon}
              </IconButton>
            ))}
          </Box>
          {onSave && isCompact && (
            // Words don't fit next to the tools on a phone, least of all
            // translated ones.
            <Box sx={{ display: 'flex', flexShrink: 0, gap: 0.5, ml: 'auto' }}>
              <IconButton
                size='sm'
                aria-label={t('common:cancel')}
                title={t('common:cancel')}
                disabled={saving}
                onClick={onCancel}
                sx={{ '--IconButton-size': '36px', minHeight: 40 }}
              >
                <Close />
              </IconButton>
              <IconButton
                size='sm'
                variant='solid'
                color='primary'
                aria-label={t('common:save')}
                title={t('common:save')}
                disabled={uploading}
                loading={saving}
                onClick={onSave}
                sx={{ '--IconButton-size': '36px', minHeight: 40 }}
              >
                <Check />
              </IconButton>
            </Box>
          )}
          {onSave && !isCompact && (
            <Box sx={{ display: 'flex', ml: 'auto' }}>
              <Button
                size='sm'
                variant='plain'
                color='neutral'
                disabled={saving}
                onClick={onCancel}
              >
                {t('common:cancel')}
              </Button>
              <Button
                size='sm'
                disabled={uploading}
                loading={saving}
                onClick={onSave}
              >
                {t('common:save')}
              </Button>
            </Box>
          )}
        </>
      )}
    </Box>
  )
}

export default RichTextToolbar
