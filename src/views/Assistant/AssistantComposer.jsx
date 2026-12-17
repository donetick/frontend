import {
  ArrowUpwardRounded,
  MicNone,
  ShieldOutlined,
  Stop,
  TaskAltOutlined,
} from '@mui/icons-material'
import {
  Box,
  Chip,
  ChipDelete,
  IconButton,
  Option,
  Select,
  Sheet,
  Textarea,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import { APPROVAL_MODE } from './assistantActions'
import { CHIPS, OVERLAY_Z } from './assistantUi'

const APPROVAL_OPTIONS = [
  { value: APPROVAL_MODE.REVIEW, key: 'review' },
  { value: APPROVAL_MODE.TRUSTED, key: 'trusted' },
  { value: APPROVAL_MODE.AUTO, key: 'auto' },
]

/**
 * The message box: what the next message is about (a task, a mode), the
 * text, and the controls that apply to it (approval mode, voice, send).
 */
const AssistantComposer = forwardRef(
  (
    {
      approvalMode,
      busy,
      focusChoreIds,
      focusLabel,
      input,
      listening,
      mode,
      onApprovalChange: changeApprovalMode,
      onClearFocus: clearFocus,
      onClearMode: clearMode,
      onInputChange: setInput,
      onKeyDown,
      onSend,
      onToggleVoice: toggleVoice,
      placeholderKey,
      showUsage,
      usageLeft,
      voiceReady,
    },
    inputRef,
  ) => {
    const { t } = useTranslation('common')
    const send = onSend
    const contextChips = [
      focusChoreIds.length > 0 && {
        key: 'focus',
        icon: <TaskAltOutlined />,
        label: focusLabel
          ? t('assistant.context.about', { name: focusLabel })
          : t('assistant.context.aboutTask'),
        onDelete: clearFocus,
      },
      mode !== 'chat' &&
        CHIPS.some(chip => chip.mode === mode) && {
          key: 'mode',
          icon: (() => {
            const Icon = CHIPS.find(chip => chip.mode === mode).icon
            return <Icon />
          })(),
          label: t(`assistant.chips.${mode}`),
          onDelete: clearMode,
        },
    ].filter(Boolean)

    const autoMode = approvalMode === APPROVAL_MODE.AUTO
    const approvalSelect = (
      <Select
        size='sm'
        variant='plain'
        color='neutral'
        value={approvalMode}
        disabled={busy}
        startDecorator={
          <ShieldOutlined
            aria-hidden='true'
            sx={{
              color: autoMode ? 'warning.500' : undefined,
              fontSize: 16,
            }}
          />
        }
        renderValue={option =>
          t(
            `assistant.approval.${APPROVAL_OPTIONS.find(o => o.value === option?.value)?.key ?? 'review'}.short`,
          )
        }
        onChange={(_, value) => changeApprovalMode(value)}
        slotProps={{
          button: {
            'aria-label': `${t('assistant.approval.label')}: ${t(
              `assistant.approval.${APPROVAL_OPTIONS.find(o => o.value === approvalMode).key}.label`,
            )}`,
          },
          listbox: {
            placement: 'top-start',
            sx: {
              // Joy sizes the menu to its longest line; wrap the help text
              // instead of running off a phone screen.
              maxWidth: 'min(320px, calc(100vw - 32px))',
              minWidth: 'min(320px, calc(100vw - 32px))',
              zIndex: OVERLAY_Z,
            },
          },
        }}
        sx={{
          fontSize: 'sm',
          fontWeight: 'md',
          gap: 0.5,
          minHeight: 36,
          px: 1,
          '& .MuiSelect-indicator': { ml: 0 },
        }}
      >
        {APPROVAL_OPTIONS.map(option => (
          <Option
            key={option.value}
            value={option.value}
            label={t(`assistant.approval.${option.key}.short`)}
            sx={{ alignItems: 'flex-start', py: 1 }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography level='title-sm'>
                {t(`assistant.approval.${option.key}.label`)}
              </Typography>
              <Typography
                level='body-xs'
                textColor='text.tertiary'
                sx={{ whiteSpace: 'normal' }}
              >
                {t(`assistant.approval.${option.key}.help`)}
              </Typography>
            </Box>
          </Option>
        ))}
      </Select>
    )

    const canSend = !busy && input.trim().length > 0
    return (
      <Box
        className='safe-area-bottom'
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          px: 1.5,
          pb: 1.5,
        }}
      >
        {autoMode && (
          <Typography
            level='body-xs'
            textColor='text.secondary'
            startDecorator={<ShieldOutlined sx={{ color: 'warning.500' }} />}
            sx={{ px: 0.5 }}
          >
            {t('assistant.approval.auto.notice')}
          </Typography>
        )}
        <Sheet
          variant='outlined'
          sx={{
            bgcolor: 'background.surface',
            borderRadius: '20px',
            boxShadow: 'xs',
            display: 'flex',
            flexDirection: 'column',
            transition: 'border-color 150ms, box-shadow 150ms',
            '&:focus-within': {
              borderColor: 'primary.outlinedBorder',
              boxShadow: '0 0 0 3px var(--joy-palette-primary-softBg)',
            },
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          }}
        >
          {contextChips.length > 0 && (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 0.5,
                px: 1.25,
                pt: 1.25,
              }}
            >
              {contextChips.map(chip => (
                <Chip
                  key={chip.key}
                  size='sm'
                  variant='soft'
                  color='neutral'
                  startDecorator={chip.icon}
                  endDecorator={
                    <ChipDelete
                      disabled={busy}
                      onDelete={chip.onDelete}
                      aria-label={t('assistant.context.remove', {
                        name: chip.label,
                      })}
                    />
                  }
                  sx={{ maxWidth: '100%' }}
                >
                  <Box
                    component='span'
                    sx={{
                      display: 'block',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {chip.label}
                  </Box>
                </Chip>
              ))}
            </Box>
          )}
          <Textarea
            variant='plain'
            slotProps={{
              textarea: {
                ref: inputRef,
                'aria-label': t('assistant.inputLabel'),
              },
            }}
            minRows={1}
            maxRows={6}
            value={input}
            disabled={busy}
            onChange={event => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t(`assistant.${placeholderKey}`)}
            sx={{
              bgcolor: 'transparent',
              boxShadow: 'none',
              fontSize: 'md',
              px: 1.75,
              pt: 1.25,
              pb: 0.5,
              '--Textarea-focusedThickness': '0px',
            }}
          />
          <Box
            sx={{
              alignItems: 'center',
              display: 'flex',
              gap: 0.5,
              pb: 0.75,
              pl: 0.75,
              pr: 0.75,
            }}
          >
            {approvalSelect}
            <Box sx={{ flex: 1 }} />
            {showUsage && (
              <Typography
                level='body-xs'
                color={usageLeft === 0 ? 'warning' : 'neutral'}
                sx={{ fontVariantNumeric: 'tabular-nums', px: 0.5 }}
              >
                {t('assistant.usageLeft', { count: usageLeft })}
              </Typography>
            )}
            {voiceReady && (
              <IconButton
                size='sm'
                variant={listening ? 'soft' : 'plain'}
                color={listening ? 'danger' : 'neutral'}
                disabled={busy}
                onClick={toggleVoice}
                aria-pressed={listening}
                aria-label={
                  listening ? t('assistant.stopVoice') : t('assistant.voice')
                }
                sx={{ borderRadius: '50%' }}
              >
                {listening ? <Stop /> : <MicNone />}
              </IconButton>
            )}
            <IconButton
              size='sm'
              variant='solid'
              color='primary'
              disabled={!canSend}
              onClick={() => send(input)}
              aria-label={t('assistant.send')}
              sx={{
                borderRadius: '50%',
                transition: 'transform 150ms cubic-bezier(.2,.8,.2,1)',
                '&:active': { transform: 'scale(0.94)' },
                '@media (prefers-reduced-motion: reduce)': {
                  transition: 'none',
                  '&:active': { transform: 'none' },
                },
              }}
            >
              <ArrowUpwardRounded />
            </IconButton>
          </Box>
        </Sheet>
      </Box>
    )
  },
)

AssistantComposer.displayName = 'AssistantComposer'

AssistantComposer.propTypes = {
  approvalMode: PropTypes.oneOf(Object.values(APPROVAL_MODE)).isRequired,
  busy: PropTypes.bool.isRequired,
  focusChoreIds: PropTypes.array.isRequired,
  focusLabel: PropTypes.string,
  input: PropTypes.string.isRequired,
  listening: PropTypes.bool,
  mode: PropTypes.string.isRequired,
  onApprovalChange: PropTypes.func.isRequired,
  onClearFocus: PropTypes.func.isRequired,
  onClearMode: PropTypes.func.isRequired,
  onInputChange: PropTypes.func.isRequired,
  onKeyDown: PropTypes.func.isRequired,
  onSend: PropTypes.func.isRequired,
  onToggleVoice: PropTypes.func.isRequired,
  placeholderKey: PropTypes.string.isRequired,
  showUsage: PropTypes.bool,
  usageLeft: PropTypes.number,
  voiceReady: PropTypes.bool,
}

export default AssistantComposer
