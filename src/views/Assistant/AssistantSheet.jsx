import {
  AddCommentOutlined,
  ArrowDownwardRounded,
  AutoAwesome,
  Close,
  ErrorOutlineRounded,
  Replay,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Drawer,
  IconButton,
  Sheet,
  Tooltip,
  Typography,
} from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import PropTypes from 'prop-types'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { ASSISTANT_STATUS_KEY } from '../../queries/AssistantQueries'
import { voiceInputService } from '../../service/VoiceInputService'
import { assistantApply, assistantChat } from '../../utils/Fetcher'
import {
  applyActionBatches,
  APPROVAL_MODE,
  autoApprovalIds,
  isPendingAction,
  loadApprovalMode,
  saveApprovalMode,
  withDependencies,
} from './assistantActions'
import AssistantComposer from './AssistantComposer'
import AssistantMessage from './AssistantMessage'
import AssistantProgress from './AssistantProgress'
import AssistantSuggestions from './AssistantSuggestions'
import { enterSx, OVERLAY_Z, prefersReducedMotion } from './assistantUi'

const CONVERSATION_KEY = 'assistantConversation'

// Everything a change can touch. `chore` also covers ['chore', id].
const INVALIDATE_KEYS = [['chores'], ['chore'], ['labels'], ['projects']]

const placeholderFor = mode =>
  mode === 'capture'
    ? 'capturePlaceholder'
    : mode === 'away'
      ? 'awayPlaceholder'
      : 'placeholder'

let idCounter = 0
const nextId = () => `m${Date.now()}-${idCounter++}`

const loadConversation = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CONVERSATION_KEY))
    if (!saved || !Array.isArray(saved.messages)) return null
    return {
      ...saved,
      messages: saved.messages.map(message => ({
        ...message,
        actions: message.actions?.map(action => ({ ...action, busy: false })),
      })),
    }
  } catch {
    return null
  }
}

const getInitialApprovalMode = () => {
  try {
    return loadApprovalMode(localStorage)
  } catch {
    return APPROVAL_MODE.REVIEW
  }
}

const describeError = (error, t) => {
  switch (error?.status) {
    case 402:
      return { kind: 'plus' }
    case 429:
      return { kind: 'limit', message: t('assistant.errors.limit') }
    case 502:
    case 503:
      return {
        kind: 'unavailable',
        message: t('assistant.errors.unavailable'),
      }
    default:
      return { kind: 'generic', message: t('assistant.errors.generic') }
  }
}

const AssistantSheet = ({ onClose, open, request, status }) => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  const { showPaywall } = usePaywall()
  const isMobile = useResponsiveQuery('mobile')

  const [initial] = useState(loadConversation)
  const [messages, setMessages] = useState(initial?.messages ?? [])
  const [mode, setMode] = useState(initial?.mode ?? 'chat')
  const [focusChoreIds, setFocusChoreIds] = useState(
    initial?.focusChoreIds ?? [],
  )
  const [focusLabel, setFocusLabel] = useState(initial?.focusLabel ?? '')
  const [input, setInput] = useState('')
  const [placeholderKey, setPlaceholderKey] = useState('placeholder')
  const [startedAt, setStartedAt] = useState(null)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState(null)
  const [approvalMode, setApprovalMode] = useState(getInitialApprovalMode)
  const [voiceReady, setVoiceReady] = useState(false)
  const [listening, setListening] = useState(false)
  const [plusRequired, setPlusRequired] = useState(false)

  const inputRef = useRef(null)
  const scrollRef = useRef(null)
  const handledRequest = useRef(null)
  const pendingRef = useRef(null)
  const lastCountRef = useRef(0)
  const [pendingInView, setPendingInView] = useState(true)

  const loading = startedAt !== null
  const busy = loading || applying
  const showUpsell = plusRequired || (status?.enabled && status?.plus === false)

  useEffect(() => {
    try {
      sessionStorage.setItem(
        CONVERSATION_KEY,
        JSON.stringify({ messages, mode, focusChoreIds, focusLabel }),
      )
    } catch {
      /* Storage can be unavailable (private mode); the chat still works. */
    }
  }, [messages, mode, focusChoreIds, focusLabel])

  useEffect(() => {
    let alive = true
    voiceInputService
      .isSupported()
      .then(ok => alive && setVoiceReady(ok))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const focusInput = useCallback(() => {
    setTimeout(() => inputRef.current?.focus(), 200)
  }, [])

  // Each openAssistant() call carries a nonce, so reopening with the same
  // options still applies them once.
  useEffect(() => {
    if (!open || busy || !request || handledRequest.current === request.nonce)
      return
    handledRequest.current = request.nonce
    const {
      autoSend,
      focusChoreIds: focus,
      focusLabel: label,
      mode: nextMode,
      prefill,
    } = request
    if (autoSend && nextMode) {
      // Start from a clean conversation so the preset is not tacked onto
      // an unrelated chat.
      setFocusChoreIds([])
      setFocusLabel('')
      setError(null)
      sessionStorage.removeItem(CONVERSATION_KEY)
      const text = t(`assistant.presets.${nextMode}`)
      setInput('')
      setMode(nextMode)
      setPlaceholderKey('placeholder')
      const history = [{ id: nextId(), role: 'user', text }]
      setMessages(history)
      runChat(history, nextMode, [])
      return
    }
    if (focus?.length) {
      setMessages([])
      setFocusChoreIds(focus)
      setFocusLabel(label ?? '')
      setMode('chat')
      setError(null)
    }
    if (nextMode) setMode(nextMode)
    if (prefill !== undefined || focus?.length) setInput(prefill ?? '')
    setPlaceholderKey(placeholderFor(nextMode))
    focusInput()
    // Runs once per request (nonce-guarded); runChat/t are read fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy, request, focusInput])
  useEffect(() => {
    if (!open) voiceInputService.stop().catch(() => {})
  }, [open])

  // A new reply scrolls so the question that prompted it sits at the top:
  // the answer then reads from its start, not from the end of its changes.
  // Anything else (a sent message, progress, an error) shows the bottom.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const last = messages[messages.length - 1]
    const isNewReply =
      messages.length > lastCountRef.current && last?.role === 'assistant'
    lastCountRef.current = messages.length
    const prompt = isNewReply
      ? [...messages].reverse().find(message => message.role === 'user')
      : null
    const anchor =
      prompt && el.querySelector(`[data-message-id="${prompt.id}"]`)
    const top = anchor ? anchor.offsetTop - 12 : el.scrollHeight
    el.scrollTo({
      top,
      behavior: isNewReply && !prefersReducedMotion() ? 'smooth' : 'auto',
    })
  }, [messages, loading, error, open])

  const latestPendingId = [...messages]
    .reverse()
    .find(message => message.actions?.some(isPendingAction))?.id
  const pendingCount =
    messages
      .find(message => message.id === latestPendingId)
      ?.actions.filter(isPendingAction).length ?? 0

  // Point at waiting changes when they are scrolled out of view.
  useEffect(() => {
    const target = pendingRef.current
    const root = scrollRef.current
    if (!target || !root || typeof IntersectionObserver === 'undefined') {
      setPendingInView(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => setPendingInView(entry.isIntersecting),
      { root, threshold: 0.6 },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [latestPendingId, open])

  const updateMessage = useCallback((messageId, fn) => {
    setMessages(prev =>
      prev.map(message => (message.id === messageId ? fn(message) : message)),
    )
  }, [])

  const patchActions = useCallback(
    (messageId, patchFor) => {
      updateMessage(messageId, message => ({
        ...message,
        actions: message.actions?.map(action => ({
          ...action,
          ...(patchFor(action) ?? {}),
        })),
      }))
    },
    [updateMessage],
  )

  const invalidateData = useCallback(() => {
    INVALIDATE_KEYS.forEach(queryKey =>
      queryClient.invalidateQueries({ queryKey }),
    )
  }, [queryClient])

  const handleError = useCallback(
    caught => {
      const described = describeError(caught, t)
      if (described.kind === 'plus') {
        setPlusRequired(true)
        queryClient.invalidateQueries({ queryKey: ASSISTANT_STATUS_KEY })
      }
      setError(described)
      return described
    },
    [queryClient, t],
  )

  const runChat = async (history, chatMode, focus = focusChoreIds) => {
    setStartedAt(performance.now())
    setError(null)

    // Tell the model what the user did with earlier proposals.
    const context = new Set(
      history.flatMap(message =>
        (message.actions ?? []).filter(
          action =>
            !action.reported &&
            ['applied', 'dismissed', 'undone'].includes(action.status),
        ),
      ),
    )
    const contextLines = [...context].map(action =>
      t(`assistant.actions.${action.status}Context`, {
        summary: action.summary,
      }),
    )
    const payload = history.map(({ role, text }) => ({ role, text }))
    if (contextLines.length) {
      const last = payload[payload.length - 1]
      payload[payload.length - 1] = {
        ...last,
        text: `${last.text}\n${contextLines.join('\n')}`,
      }
    }

    try {
      const data = await assistantChat({
        messages: payload,
        mode: chatMode,
        trusted: approvalMode === APPROVAL_MODE.TRUSTED,
        focusChoreIds: focus,
      })
      const res = data?.res ?? data
      const actions = (res?.actions ?? []).map(action => ({
        ...action,
        status: action.status ?? 'proposed',
      }))
      const message = {
        id: nextId(),
        role: 'assistant',
        text: res?.reply ?? '',
        actions,
      }
      setMessages(prev => [
        ...prev.map(item => ({
          ...item,
          actions: item.actions?.map(action =>
            context.has(action) ? { ...action, reported: true } : action,
          ),
        })),
        message,
      ])
      // Trusted mode may already have applied things server-side.
      if (actions.some(action => action.status === 'applied')) invalidateData()
      // Apply only this new reply, never previously saved or skipped proposals.
      const ids = autoApprovalIds(approvalMode, actions)
      if (ids.length) await applyActions(message, ids)
    } catch (caught) {
      handleError(caught)
    } finally {
      setStartedAt(null)
      queryClient.invalidateQueries({ queryKey: ASSISTANT_STATUS_KEY })
    }
  }

  const send = (text, modeOverride) => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    const chatMode = modeOverride ?? mode
    setMode(chatMode)
    setInput('')
    setPlaceholderKey('placeholder')
    if (listening) voiceInputService.stop().catch(() => {})
    const history = [...messages, { id: nextId(), role: 'user', text: trimmed }]
    setMessages(history)
    runChat(history, chatMode)
  }

  const retry = () => {
    if (busy || messages[messages.length - 1]?.role !== 'user') return
    runChat(messages, mode)
  }

  const handleChip = chip => {
    if (chip.send) {
      send(t(`assistant.presets.${chip.key}`), chip.mode)
      return
    }
    setMode(chip.mode)
    setPlaceholderKey(placeholderFor(chip.mode))
    if (chip.key === 'away') setInput(t('assistant.presets.away') + ' ')
    focusInput()
  }

  const clearMode = () => {
    setMode('chat')
    setPlaceholderKey('placeholder')
    focusInput()
  }

  const clearFocus = () => {
    setFocusChoreIds([])
    setFocusLabel('')
    focusInput()
  }

  const newChat = () => {
    setMessages([])
    setMode('chat')
    setFocusChoreIds([])
    setFocusLabel('')
    setInput('')
    setError(null)
    setPlaceholderKey('placeholder')
    sessionStorage.removeItem(CONVERSATION_KEY)
    focusInput()
  }

  // `skipIds` are the changes the user left unchecked: they are dismissed so
  // the next turn tells the model they were declined.
  const applyActions = async (message, ids, skipIds = []) => {
    if (skipIds.length) {
      const skip = new Set(skipIds)
      patchActions(message.id, action =>
        skip.has(action.id) ? { status: 'dismissed', reported: false } : null,
      )
    }
    const batch = withDependencies(message.actions, ids)
    if (!batch.length) return
    const batchIds = new Set(batch.map(action => action.id))
    const remaining = new Set(batchIds)
    setApplying(true)
    setError(null)
    patchActions(message.id, action =>
      batchIds.has(action.id) ? { busy: true } : null,
    )
    try {
      await applyActionBatches(
        message.actions,
        batch,
        assistantApply,
        results => {
          patchActions(message.id, action => {
            if (!results.has(action.id)) return null
            const result = results.get(action.id)
            return result?.ok
              ? {
                  busy: false,
                  status: 'applied',
                  error: '',
                  reported: false,
                  createdId: result.createdId,
                  undo: result.undo ?? [],
                }
              : {
                  busy: false,
                  status: 'failed',
                  error: result?.error || t('assistant.errors.generic'),
                }
          })
          for (const id of results.keys()) remaining.delete(id)
        },
      )
    } catch (caught) {
      const described = handleError(caught)
      patchActions(message.id, action =>
        remaining.has(action.id)
          ? {
              busy: false,
              status: 'failed',
              error: described.message ?? caught?.message,
            }
          : null,
      )
    } finally {
      invalidateData()
      setApplying(false)
    }
  }

  const undoAction = async (messageId, action) => {
    setApplying(true)
    setError(null)
    patchActions(messageId, a => (a.id === action.id ? { busy: true } : null))
    try {
      const data = await assistantApply({ actions: action.undo, undo: true })
      const results = data?.res?.results ?? []
      const ok = results.length > 0 && results.every(result => result.ok)
      patchActions(messageId, a =>
        a.id === action.id
          ? {
              busy: false,
              ...(ok ? { status: 'undone', reported: false } : {}),
            }
          : null,
      )
      if (!ok)
        setError({
          kind: 'generic',
          message:
            results.find(r => !r.ok)?.error || t('assistant.errors.generic'),
        })
      if (results.some(result => result.ok)) invalidateData()
    } catch (caught) {
      patchActions(messageId, a =>
        a.id === action.id ? { busy: false } : null,
      )
      handleError(caught)
    } finally {
      setApplying(false)
    }
  }

  const changeApprovalMode = nextMode => {
    if (!nextMode) return
    setApprovalMode(nextMode)
    try {
      saveApprovalMode(localStorage, nextMode)
    } catch {
      /* Preference just won't persist. */
    }
  }

  const toggleVoice = async () => {
    if (listening) {
      await voiceInputService.stop()
      return
    }
    try {
      await voiceInputService.start({
        onSegment: text =>
          setInput(prev => (prev.trim() ? `${prev.trim()} ${text}` : text)),
        onStateChange: setListening,
        onError: () => setListening(false),
      })
    } catch {
      setListening(false)
    }
  }

  const onKeyDown = event => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      send(input)
    }
  }

  const usageLeft =
    status?.dailyLimit > 0
      ? Math.max(0, status.dailyLimit - (status.usedToday ?? 0))
      : null
  // The allowance only earns space once it is running low.
  const showUsage =
    usageLeft !== null &&
    usageLeft <= Math.max(3, Math.ceil(status.dailyLimit * 0.2))
  const lastAssistantWithActions = [...messages]
    .reverse()
    .find(message => message.actions?.length)?.id

  const upsell = (
    <Box
      sx={{
        alignItems: 'center',
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        gap: 1.5,
        justifyContent: 'center',
        p: 3,
        textAlign: 'center',
      }}
    >
      <AutoAwesome color='primary' sx={{ fontSize: 40 }} />
      <Typography level='title-lg' sx={{ textWrap: 'balance' }}>
        {t('assistant.errors.upsellTitle')}
      </Typography>
      <Typography
        level='body-md'
        textColor='text.secondary'
        sx={{ maxWidth: '32ch', textWrap: 'pretty' }}
      >
        {t('assistant.errors.upsellBody')}
      </Typography>
      <Button
        onClick={() => {
          onClose()
          showPaywall(PAYWALL_REASON.ASSISTANT)
        }}
      >
        {t('assistant.errors.upgrade')}
      </Button>
    </Box>
  )

  return (
    <Drawer
      open={open}
      onClose={onClose}
      anchor={isMobile ? 'bottom' : 'right'}
      size='md'
      sx={{
        '--Drawer-horizontalSize': 'min(100vw, 460px)',
        '--Drawer-verticalSize': '92dvh',
        zIndex: 'calc(var(--joy-zIndex-popup) + 5)',
        '& .MuiDrawer-content': {
          bgcolor: 'background.body',
          borderTopLeftRadius: isMobile ? 20 : 0,
          borderTopRightRadius: isMobile ? 20 : 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          gap: 1,
          minHeight: 56,
          pl: 2,
          pr: 1,
          pt: isMobile ? 0.5 : 'var(--safe-area-inset-top, 0px)',
        }}
      >
        <AutoAwesome color='primary' sx={{ fontSize: 20 }} />
        <Typography level='title-md' component='h1' sx={{ flex: 1 }}>
          {t('assistant.title')}
        </Typography>
        {messages.length > 0 && !showUpsell && (
          <Tooltip
            title={t('assistant.newChat')}
            disablePortal
            sx={{ zIndex: OVERLAY_Z }}
          >
            <IconButton
              variant='plain'
              color='neutral'
              disabled={busy}
              onClick={newChat}
              aria-label={t('assistant.newChat')}
            >
              <AddCommentOutlined />
            </IconButton>
          </Tooltip>
        )}
        <IconButton
          variant='plain'
          color='neutral'
          onClick={onClose}
          aria-label={t('assistant.close')}
        >
          <Close />
        </IconButton>
      </Box>

      {showUpsell ? (
        upsell
      ) : (
        <>
          <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>
            <Box
              ref={scrollRef}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2.5,
                height: '100%',
                // Row checkboxes stack their hit areas; keep them under the
                // floating "to review" button.
                isolation: 'isolate',
                overflowY: 'auto',
                position: 'relative',
                px: 2,
                pb: 2,
                pt: 1,
              }}
            >
              {messages.length === 0 && (
                <AssistantSuggestions disabled={busy} onPick={handleChip} />
              )}

              {messages.map(message => (
                <AssistantMessage
                  key={message.id}
                  ref={message.id === latestPendingId ? pendingRef : undefined}
                  message={message}
                  disabled={busy}
                  collapsible={message.id !== lastAssistantWithActions}
                  onApply={applyActions}
                  onUndo={undoAction}
                />
              ))}

              {open && loading && !applying && (
                <AssistantProgress
                  key={startedAt}
                  startedAt={startedAt}
                  approvalMode={approvalMode}
                />
              )}

              {error?.message && (
                <Sheet
                  variant='soft'
                  color='danger'
                  role='alert'
                  sx={{
                    ...enterSx,
                    alignItems: 'center',
                    borderRadius: 'lg',
                    display: 'flex',
                    gap: 1,
                    pl: 1.5,
                    pr: 0.75,
                    py: 0.75,
                  }}
                >
                  <ErrorOutlineRounded sx={{ fontSize: 18 }} />
                  <Typography level='body-sm' color='danger' sx={{ flex: 1 }}>
                    {error.message}
                  </Typography>
                  {messages[messages.length - 1]?.role === 'user' &&
                    error.kind !== 'limit' && (
                      <Button
                        size='sm'
                        variant='plain'
                        color='danger'
                        startDecorator={<Replay />}
                        onClick={retry}
                      >
                        {t('assistant.errors.retry')}
                      </Button>
                    )}
                </Sheet>
              )}
            </Box>
            {pendingCount > 0 && !pendingInView && (
              <Button
                size='sm'
                variant='solid'
                color='neutral'
                endDecorator={<ArrowDownwardRounded />}
                onClick={() =>
                  pendingRef.current?.scrollIntoView({
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                    block: 'end',
                  })
                }
                sx={{
                  ...enterSx,
                  borderRadius: '999px',
                  bottom: 8,
                  boxShadow: 'md',
                  insetInline: 0,
                  mx: 'auto',
                  position: 'absolute',
                  whiteSpace: 'nowrap',
                  width: 'fit-content',
                  zIndex: 1,
                }}
              >
                {t('assistant.actions.jumpToReview', { count: pendingCount })}
              </Button>
            )}
          </Box>

          <AssistantComposer
            ref={inputRef}
            approvalMode={approvalMode}
            busy={busy}
            focusChoreIds={focusChoreIds}
            focusLabel={focusLabel}
            input={input}
            listening={listening}
            mode={mode}
            onApprovalChange={changeApprovalMode}
            onClearFocus={clearFocus}
            onClearMode={clearMode}
            onInputChange={setInput}
            onKeyDown={onKeyDown}
            onSend={send}
            onToggleVoice={toggleVoice}
            placeholderKey={placeholderKey}
            showUsage={showUsage}
            usageLeft={usageLeft}
            voiceReady={voiceReady}
          />
        </>
      )}
    </Drawer>
  )
}

AssistantSheet.propTypes = {
  onClose: PropTypes.func.isRequired,
  open: PropTypes.bool.isRequired,
  request: PropTypes.object,
  status: PropTypes.object,
}

export default AssistantSheet
