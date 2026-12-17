import {
  AutoAwesome,
  Close,
  MicNone,
  Replay,
  Send,
  Stop,
} from '@mui/icons-material'
import {
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  Sheet,
  Switch,
  Textarea,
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
import AssistantActionCard from './AssistantActionCard'
import AssistantMarkdown from './AssistantMarkdown'

const CONVERSATION_KEY = 'assistantConversation'
const TRUSTED_KEY = 'assistantTrusted'

// Everything a change can touch. `chore` also covers ['chore', id].
const INVALIDATE_KEYS = [['chores'], ['chore'], ['labels'], ['projects']]

const CHIPS = [
  { key: 'capture', mode: 'capture' },
  { key: 'catchup', mode: 'catchup', send: true },
  { key: 'organize', mode: 'organize', send: true },
  { key: 'balance', mode: 'balance', send: true },
  { key: 'plan', mode: 'plan', send: true },
  { key: 'review', mode: 'review', send: true },
  { key: 'away', mode: 'away' },
]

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

const loadTrusted = () => {
  try {
    return localStorage.getItem(TRUSTED_KEY) === 'true'
  } catch {
    return false
  }
}

// An action and everything it needs, in the order the server proposed them.
const withDependencies = (actions, ids) => {
  const wanted = new Set()
  const visit = id => {
    if (wanted.has(id)) return
    const action = actions.find(a => a.id === id)
    if (!action) return
    wanted.add(id)
    ;(action.dependsOn ?? []).forEach(visit)
  }
  ids.forEach(visit)
  return actions.filter(
    action => wanted.has(action.id) && action.status !== 'applied',
  )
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
  const [input, setInput] = useState('')
  const [placeholderKey, setPlaceholderKey] = useState('placeholder')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [trusted, setTrusted] = useState(loadTrusted)
  const [voiceReady, setVoiceReady] = useState(false)
  const [listening, setListening] = useState(false)
  const [plusRequired, setPlusRequired] = useState(false)

  const inputRef = useRef(null)
  const scrollRef = useRef(null)
  const handledRequest = useRef(null)

  const showUpsell = plusRequired || (status?.enabled && status?.plus === false)

  useEffect(() => {
    try {
      sessionStorage.setItem(
        CONVERSATION_KEY,
        JSON.stringify({ messages, mode, focusChoreIds }),
      )
    } catch {
      /* Storage can be unavailable (private mode); the chat still works. */
    }
  }, [messages, mode, focusChoreIds])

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
    if (!open || !request || handledRequest.current === request.nonce) return
    handledRequest.current = request.nonce
    const { autoSend, focusChoreIds: focus, mode: nextMode, prefill } = request
    if (autoSend && nextMode && !loading) {
      // Start from a clean conversation so the preset is not tacked onto
      // an unrelated chat.
      setFocusChoreIds([])
      setError(null)
      sessionStorage.removeItem(CONVERSATION_KEY)
      const text = t(`assistant.presets.${nextMode}`)
      setInput('')
      setMode(nextMode)
      setPlaceholderKey('placeholder')
      const history = [{ id: nextId(), role: 'user', text }]
      setMessages(history)
      runChat(history, nextMode)
      return
    }
    if (focus?.length) {
      setMessages([])
      setFocusChoreIds(focus)
      setMode('chat')
      setError(null)
    }
    if (nextMode) setMode(nextMode)
    if (prefill !== undefined || focus?.length) setInput(prefill ?? '')
    setPlaceholderKey(
      nextMode === 'capture'
        ? 'capturePlaceholder'
        : nextMode === 'away'
          ? 'awayPlaceholder'
          : 'placeholder',
    )
    focusInput()
  }, [open, request, focusInput])
    // Runs once per request (nonce-guarded); loading/runChat/t are read fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request, focusInput])
  useEffect(() => {
    if (!open) voiceInputService.stop().catch(() => {})
  }, [open])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loading, error, open])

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

  const runChat = async (history, chatMode) => {
    setLoading(true)
    setError(null)

    // Tell the model what the user did with earlier proposals.
    const context = history
      .flatMap(message => message.actions ?? [])
      .filter(
        action =>
          !action.reported &&
          (action.status === 'applied' || action.status === 'dismissed'),
      )
    const contextLines = context.map(action =>
      t(
        action.status === 'applied'
          ? 'assistant.actions.appliedContext'
          : 'assistant.actions.dismissedContext',
        { summary: action.summary },
      ),
    )
    const payload = history.map(({ role, text }) => ({ role, text }))
    if (contextLines.length) {
      const last = payload[payload.length - 1]
      payload[payload.length - 1] = {
        ...last,
        text: `${last.text}\n${contextLines.join('\n')}`,
      }
      const reportedIds = new Set(context.map(action => action.id))
      setMessages(prev =>
        prev.map(message => ({
          ...message,
          actions: message.actions?.map(action =>
            reportedIds.has(action.id) ? { ...action, reported: true } : action,
          ),
        })),
      )
    }

    try {
      const data = await assistantChat({
        messages: payload,
        mode: chatMode,
        trusted,
        focusChoreIds,
      })
      const res = data?.res ?? data
      const actions = (res?.actions ?? []).map(action => ({
        ...action,
        status: action.status ?? 'proposed',
      }))
      setMessages(prev => [
        ...prev,
        { id: nextId(), role: 'assistant', text: res?.reply ?? '', actions },
      ])
      // Trusted mode may already have applied things server-side.
      if (actions.some(action => action.status === 'applied')) invalidateData()
    } catch (caught) {
      handleError(caught)
    } finally {
      setLoading(false)
      queryClient.invalidateQueries({ queryKey: ASSISTANT_STATUS_KEY })
    }
  }

  const send = (text, modeOverride) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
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
    if (loading || messages[messages.length - 1]?.role !== 'user') return
    runChat(messages, mode)
  }

  const handleChip = chip => {
    if (chip.send) {
      send(t(`assistant.presets.${chip.key}`), chip.mode)
      return
    }
    setMode(chip.mode)
    setPlaceholderKey(
      chip.mode === 'capture' ? 'capturePlaceholder' : 'awayPlaceholder',
    )
    if (chip.key === 'away') setInput(t('assistant.presets.away') + ' ')
    focusInput()
  }

  const newChat = () => {
    setMessages([])
    setMode('chat')
    setFocusChoreIds([])
    setInput('')
    setError(null)
    setPlaceholderKey('placeholder')
    sessionStorage.removeItem(CONVERSATION_KEY)
    focusInput()
  }

  const applyActions = async (messageId, ids) => {
    const message = messages.find(m => m.id === messageId)
    if (!message?.actions) return
    const batch = withDependencies(message.actions, ids)
    if (!batch.length) return
    const batchIds = new Set(batch.map(action => action.id))
    patchActions(messageId, action =>
      batchIds.has(action.id) ? { busy: true } : null,
    )
    // Ids created by actions of this message applied earlier, so a later
    // action can still use what they made ("$p1").
    const refs = Object.fromEntries(
      message.actions
        .filter(action => action.status === 'applied' && action.createdId)
        .map(action => [action.id, action.createdId]),
    )
    try {
      const data = await assistantApply({
        actions: batch.map(({ args, id, tool }) => ({ id, tool, args })),
        refs,
      })
      const results = new Map(
        (data?.res?.results ?? []).map(result => [result.id, result]),
      )
      patchActions(messageId, action => {
        if (!batchIds.has(action.id)) return null
        const result = results.get(action.id)
        if (result?.ok) {
          return {
            busy: false,
            status: 'applied',
            error: '',
            createdId: result.createdId,
            undo: result.undo ?? [],
          }
        }
        return {
          busy: false,
          status: 'failed',
          error: result?.error || t('assistant.errors.generic'),
        }
      })
      if ([...results.values()].some(result => result.ok)) invalidateData()
    } catch (caught) {
      const described = handleError(caught)
      patchActions(messageId, action =>
        batchIds.has(action.id)
          ? {
              busy: false,
              status: 'failed',
              error: described.message ?? caught?.message,
            }
          : null,
      )
    }
  }

  const undoAction = async (messageId, action) => {
    patchActions(messageId, a => (a.id === action.id ? { busy: true } : null))
    try {
      const data = await assistantApply({ actions: action.undo, undo: true })
      const results = data?.res?.results ?? []
      const ok = results.length > 0 && results.every(result => result.ok)
      patchActions(messageId, a =>
        a.id === action.id
          ? { busy: false, status: ok ? 'undone' : 'applied' }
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
    }
  }

  const dismissAction = (messageId, actionId) =>
    patchActions(messageId, action =>
      action.id === actionId ? { status: 'dismissed' } : null,
    )

  const toggleTrusted = checked => {
    setTrusted(checked)
    try {
      localStorage.setItem(TRUSTED_KEY, String(checked))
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

  const renderMessage = message => {
    const isUser = message.role === 'user'
    const actions = message.actions ?? []
    const pending = actions.filter(
      a => a.status === 'proposed' || a.status === 'failed',
    )
    return (
      <Box
        key={message.id}
        sx={{
          alignItems: isUser ? 'flex-end' : 'stretch',
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
        }}
      >
        {(isUser || message.text) && (
          <Sheet
            variant={isUser ? 'solid' : 'soft'}
            color={isUser ? 'primary' : 'neutral'}
            sx={{
              alignSelf: isUser ? 'flex-end' : 'flex-start',
              borderRadius: 'lg',
              maxWidth: '92%',
              px: 1.5,
              py: 1,
            }}
          >
            {isUser ? (
              <Typography
                level='body-md'
                sx={{
                  color: 'inherit',
                  overflowWrap: 'anywhere',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {message.text}
              </Typography>
            ) : (
              <AssistantMarkdown text={message.text} />
            )}
          </Sheet>
        )}
        {actions.map(action => (
          <AssistantActionCard
            key={action.id}
            action={action}
            hasDependencies={action.dependsOn?.length > 0}
            onApply={() => applyActions(message.id, [action.id])}
            onDismiss={() => dismissAction(message.id, action.id)}
            onUndo={() => undoAction(message.id, action)}
          />
        ))}
        {actions.filter(a => a.status === 'proposed').length > 1 && (
          <Button
            size='sm'
            variant='soft'
            sx={{ alignSelf: 'flex-start' }}
            onClick={() =>
              applyActions(
                message.id,
                pending.map(a => a.id),
              )
            }
          >
            {t('assistant.actions.applyAll')}
          </Button>
        )}
      </Box>
    )
  }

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
      <Typography level='title-lg'>
        {t('assistant.errors.upsellTitle')}
      </Typography>
      <Typography level='body-md' textColor='text.tertiary'>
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
        '--Drawer-horizontalSize': 'min(100vw, 440px)',
        '--Drawer-verticalSize': '92dvh',
        zIndex: 'calc(var(--joy-zIndex-popup) + 5)',
        '& .MuiDrawer-content': {
          bgcolor: 'background.body',
          borderTopLeftRadius: isMobile ? 16 : 0,
          borderTopRightRadius: isMobile ? 16 : 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      <Box
        sx={{
          alignItems: 'center',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          gap: 1,
          px: 2,
          py: 1,
          pt: isMobile ? 1 : 'calc(var(--safe-area-inset-top, 0px) + 8px)',
        }}
      >
        <AutoAwesome color='primary' />
        <Typography level='title-md' sx={{ flex: 1 }}>
          {t('assistant.title')}
        </Typography>
        {messages.length > 0 && !showUpsell && (
          <Button size='sm' variant='plain' color='neutral' onClick={newChat}>
            {t('assistant.newChat')}
          </Button>
        )}
        <IconButton
          size='sm'
          variant='plain'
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
          <Box
            ref={scrollRef}
            sx={{
              display: 'flex',
              flex: 1,
              flexDirection: 'column',
              gap: 1.5,
              minHeight: 0,
              overflowY: 'auto',
              p: 2,
            }}
          >
            {messages.length === 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box>
                  <Typography level='title-lg'>
                    {t('assistant.emptyTitle')}
                  </Typography>
                  <Typography level='body-sm' textColor='text.tertiary'>
                    {t('assistant.emptyBody')}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {CHIPS.map(chip => (
                    <Button
                      key={chip.key}
                      size='sm'
                      variant='outlined'
                      color='neutral'
                      onClick={() => handleChip(chip)}
                      sx={{ borderRadius: '999px' }}
                    >
                      {t(`assistant.chips.${chip.key}`)}
                    </Button>
                  ))}
                </Box>
              </Box>
            )}

            {messages.map(renderMessage)}

            {loading && (
              <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
                <CircularProgress size='sm' />
                <Typography level='body-sm' textColor='text.tertiary'>
                  {t('assistant.thinking')}
                </Typography>
              </Box>
            )}

            {error?.message && (
              <Sheet
                variant='soft'
                color='danger'
                sx={{
                  alignItems: 'center',
                  borderRadius: 'md',
                  display: 'flex',
                  gap: 1,
                  p: 1.25,
                }}
                role='alert'
              >
                <Typography level='body-sm' sx={{ flex: 1 }}>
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

          <Box
            className='safe-area-bottom'
            sx={{
              borderTop: '1px solid',
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
              p: 1.5,
            }}
          >
            <Box sx={{ alignItems: 'flex-start', display: 'flex', gap: 1 }}>
              <Switch
                size='sm'
                checked={trusted}
                onChange={event => toggleTrusted(event.target.checked)}
                slotProps={{
                  input: { 'aria-label': t('assistant.trusted.label') },
                }}
                sx={{ mt: 0.25 }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography level='title-sm'>
                  {t('assistant.trusted.label')}
                </Typography>
                <Typography level='body-xs' textColor='text.tertiary'>
                  {t('assistant.trusted.help')}
                </Typography>
              </Box>
            </Box>
            <Textarea
              slotProps={{ textarea: { ref: inputRef } }}
              minRows={1}
              maxRows={5}
              value={input}
              disabled={loading}
              onChange={event => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t(`assistant.${placeholderKey}`)}
              endDecorator={
                <Box sx={{ display: 'flex', gap: 0.5, ml: 'auto' }}>
                  {voiceReady && (
                    <IconButton
                      size='sm'
                      variant={listening ? 'solid' : 'plain'}
                      color={listening ? 'danger' : 'neutral'}
                      onClick={toggleVoice}
                      aria-label={
                        listening
                          ? t('assistant.stopVoice')
                          : t('assistant.voice')
                      }
                    >
                      {listening ? <Stop /> : <MicNone />}
                    </IconButton>
                  )}
                  <IconButton
                    size='sm'
                    variant='solid'
                    color='primary'
                    disabled={loading || !input.trim()}
                    onClick={() => send(input)}
                    aria-label={t('assistant.send')}
                  >
                    <Send />
                  </IconButton>
                </Box>
              }
              sx={{ alignItems: 'flex-end' }}
            />
            {status?.dailyLimit > 0 && (
              <Typography level='body-xs' textColor='text.tertiary'>
                {t('assistant.usage', {
                  used: status.usedToday ?? 0,
                  limit: status.dailyLimit,
                })}
              </Typography>
            )}
          </Box>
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
