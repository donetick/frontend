import {
  Add,
  Check,
  Close,
  ExpandMore,
  WorkspacePremium,
} from '@mui/icons-material'
import {
  Box,
  Button,
  IconButton,
  ListItemButton,
  ListItemContent,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MOTION } from '../constants/motion'
import { useLocalization } from '../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../contexts/PaywallContext'
import { TIME_UNITS } from '../utils/DurationUtils'
import {
  isFreeReminderTemplate,
  sanitizeRemindersForPlan,
} from '../utils/entitlements'
import {
  DEFAULT_REMINDERS_KEY,
  getDefaultReminders,
  normalizeReminder,
} from '../utils/ReminderDefaults'
import {
  isSameReminder,
  reminderDate,
  reminderMinutes,
  tidyReminders,
} from '../utils/Reminders'
import { describeReminderOffset } from '../utils/ReminderText'
import { Reveal, Stepper } from '../views/ChoreEdit/detail/sheets/FormParts'
import Pills from '../views/ChoreEdit/detail/sheets/Pills'
import { splitDueDate } from '../views/components/DueDatePickerModal'

const MAX_AMOUNT = 999
const CUSTOM = 'custom'

const SUGGESTIONS = [
  { unit: 'm', value: 0 },
  { unit: 'm', value: -30 },
  { unit: 'h', value: -1 },
  { unit: 'd', value: -1 },
  { unit: 'd', value: 1 },
]

// Where a custom one starts, so it is never one that is already there.
const getCustomStart = reminders => {
  let days = 2
  while (reminders.some(item => reminderMinutes(item) === -days * 24 * 60)) {
    days += 1
  }
  return { unit: 'd', value: -days }
}

const isSameList = (a, b) =>
  a.length === b.length &&
  a.every((item, index) => isSameReminder(item, b[index]))

/** How long before or after, for a reminder that isn't one of the usual. */
const OffsetFields = ({ isRepeated, onChange, reminder }) => {
  const { t } = useTranslation('chores')
  const amountId = useId()
  const amount = Math.abs(reminder.value)
  const direction = reminder.value < 0 ? 'before' : 'after'
  const change = (nextAmount, nextDirection, unit = reminder.unit) => {
    // Zero would be when it's due, which has its own button.
    const size = Math.min(MAX_AMOUNT, Math.max(1, nextAmount))
    onChange({ unit, value: nextDirection === 'before' ? -size : size })
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1,
        pb: 1.5,
        pt: 0.5,
        px: 1,
      }}
    >
      <Typography
        id={amountId}
        sx={{
          clip: 'rect(0 0 0 0)',
          height: 1,
          overflow: 'hidden',
          position: 'absolute',
          width: 1,
        }}
      >
        {t('taskPage.reminders.howLong')}
      </Typography>
      <Stepper
        labelId={amountId}
        lessLabel={t('taskPage.repeat.form.less')}
        max={MAX_AMOUNT}
        min={1}
        moreLabel={t('taskPage.repeat.form.more')}
        value={amount}
        onChange={value => change(value, direction)}
      />
      <Select
        color='neutral'
        value={reminder.unit}
        variant='soft'
        onChange={(_, unit) => unit && change(amount, direction, unit)}
        slotProps={{ button: { 'aria-label': t('repeat.unitPlaceholder') } }}
        sx={{
          borderRadius: 'md',
          boxShadow: 'none',
          minHeight: 44,
          minWidth: 112,
        }}
      >
        {TIME_UNITS.map(({ value }) => (
          <Option key={value} value={value} sx={{ minHeight: 44 }}>
            {t(`taskPage.reminders.units.${value}`, { count: amount })}
          </Option>
        ))}
      </Select>
      <Box sx={{ alignItems: 'center', display: 'flex', minHeight: 44 }}>
        <Pills
          aria-label={t('taskPage.reminders.direction')}
          options={['before', 'after'].map(value => ({
            label: t(`notificationTemplate.timing.${value}`),
            value,
          }))}
          value={direction}
          onChange={next => change(amount, next)}
        />
      </Box>
      {isRepeated && (
        <Typography
          level='body-sm'
          role='status'
          sx={{ color: 'text.secondary', width: '100%' }}
        >
          {t('notificationTemplate.errDuplicate')}
        </Typography>
      )}
    </Box>
  )
}

/** One reminder: what it is, when that will be, and a way to take it off. */
const ReminderRow = ({
  arrives,
  isOpen,
  isRepeated,
  onChange,
  onRemove,
  onToggle,
  reminder,
}) => {
  const { t } = useTranslation('chores')
  const editorId = useId()
  const rowRef = useRef(null)
  const canEdit = reminder.value !== 0
  const label = describeReminderOffset(reminder, t)

  // A new one can start below the end of the sheet. Wait for it to unfold.
  useEffect(() => {
    if (!isOpen) return undefined
    const timer = setTimeout(
      () => rowRef.current?.scrollIntoView({ block: 'nearest' }),
      MOTION.modal,
    )
    return () => clearTimeout(timer)
  }, [isOpen])

  const text = (
    <ListItemContent>
      <Typography level='body-md' sx={{ color: 'text.primary' }}>
        {label}
      </Typography>
      {arrives && (
        <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
          {arrives}
        </Typography>
      )}
    </ListItemContent>
  )

  return (
    <Box component='li' ref={rowRef} sx={{ listStyle: 'none' }}>
      <Box sx={{ alignItems: 'center', display: 'flex' }}>
        {canEdit ? (
          <ListItemButton
            aria-controls={editorId}
            aria-expanded={isOpen}
            onClick={onToggle}
            sx={{
              border: 0,
              borderRadius: 'md',
              flex: 1,
              minHeight: 52,
              minWidth: 0,
              px: 1,
            }}
          >
            {text}
            <ExpandMore
              sx={{
                color: 'text.tertiary',
                transform: isOpen ? 'rotate(180deg)' : 'none',
                transition: `transform ${MOTION.popup}ms ${MOTION.easeOut}`,
                '@media (prefers-reduced-motion: reduce)': {
                  transition: 'none',
                },
              }}
            />
          </ListItemButton>
        ) : (
          <Box
            sx={{
              alignItems: 'center',
              display: 'flex',
              flex: 1,
              minHeight: 52,
              minWidth: 0,
              px: 1,
            }}
          >
            {text}
          </Box>
        )}
        <IconButton
          aria-label={t('taskPage.reminders.remove', { reminder: label })}
          color='neutral'
          size='sm'
          variant='plain'
          onClick={onRemove}
          sx={{ minHeight: 44, minWidth: 44 }}
        >
          <Close />
        </IconButton>
      </Box>
      {canEdit && (
        <Box id={editorId}>
          <Reveal open={isOpen}>
            <OffsetFields
              isRepeated={isRepeated}
              reminder={reminder}
              onChange={onChange}
            />
          </Reveal>
        </Box>
      )}
    </Box>
  )
}

/**
 * The reminders of a task. The usual ones are a tap to add and a tap to take
 * off. Below them is what that comes to, with the moment each one arrives when
 * `dueDate` is given; any that aren't for the due date itself open to change.
 * `onChange` gets them as `{ notifications }`, in order and without repeats.
 */
const NotificationTemplate = ({
  dueDate,
  hasAdaptiveOption = false,
  maxNotifications = 5,
  onChange,
  value,
}) => {
  const { t } = useTranslation('chores')
  const { fmt, timeFormat } = useLocalization()
  const { isPlanKnown, isPlus, showPaywall } = usePaywall()
  const nextId = useRef(0)
  const withId = reminder => ({ ...reminder, id: nextId.current++ })
  const [items, setItems] = useState(() =>
    tidyReminders(
      Array.isArray(value?.templates)
        ? value.templates.map(normalizeReminder)
        : getDefaultReminders(),
    ).map(withId),
  )
  const [openId, setOpenId] = useState(null)
  const [defaults, setDefaults] = useState(getDefaultReminders)
  const [savedDefault, setSavedDefault] = useState(false)
  const listRef = useRef(null)

  // Ones added while subscribed are left out once the plan is known, so what
  // is shown is what can be saved.
  const canUseAll = isPlus || !isPlanKnown
  const reminders = sanitizeRemindersForPlan(items, canUseAll)
  const result = tidyReminders(reminders).map(({ unit, value: offset }) => ({
    unit,
    value: offset,
  }))
  const resultKey = JSON.stringify(result)

  useEffect(() => {
    onChange?.({ notifications: JSON.parse(resultKey) })
  }, [onChange, resultKey])

  const isFull = reminders.length >= maxNotifications
  const update = (next, nextOpenId = null) => {
    setItems(next)
    setOpenId(nextOpenId)
    setSavedDefault(false)
  }
  const find = reminder =>
    reminders.find(item => isSameReminder(item, reminder))

  const toggle = key => {
    const isCustom = key === CUSTOM
    const reminder = isCustom
      ? getCustomStart(reminders)
      : SUGGESTIONS.find(item => reminderMinutes(item) === key)
    const existing = find(reminder)
    if (existing) {
      update(tidyReminders(reminders.filter(item => item !== existing)))
      return
    }
    if (!isPlus && !isFreeReminderTemplate(reminder)) {
      showPaywall(PAYWALL_REASON.ADVANCED_REMINDERS)
      return
    }
    if (isFull) return
    const added = withId(reminder)
    update(tidyReminders([...reminders, added]), isCustom ? added.id : null)
  }

  const describeArrival = reminder => {
    if (!dueDate) return null
    const date = reminderDate(reminder, dueDate)
    const when = moment(date).format(`ddd D MMM, ${timeFormat}`)
    return date < new Date() ? t('taskPage.reminders.passed', { when }) : when
  }

  const locked = isPlanKnown && !isPlus
  const lockedIcon = locked ? <WorkspacePremium /> : undefined
  const hasNoTime = dueDate && !splitDueDate(dueDate).useCustomTime

  return (
    <Box>
      <Pills
        aria-label={t('taskPage.reminders.add')}
        options={[
          ...SUGGESTIONS.map(reminder => {
            const selected = Boolean(find(reminder))
            const isFree = isFreeReminderTemplate(reminder)
            return {
              disabled: isFull && !selected && (isFree || !locked),
              icon: selected ? <Check /> : isFree ? undefined : lockedIcon,
              label: describeReminderOffset(reminder, t),
              selected,
              value: reminderMinutes(reminder),
            }
          }),
          {
            disabled: isFull && !locked,
            icon: lockedIcon ?? <Add />,
            label: t('taskPage.reminders.custom'),
            selected: false,
            value: CUSTOM,
          },
        ]}
        onChange={toggle}
      />
      {(locked || isFull) && (
        <Typography level='body-sm' sx={{ color: 'text.secondary', mt: 1 }}>
          {locked
            ? t('taskPage.reminders.plusHint')
            : t('taskPage.reminders.limit', { count: maxNotifications })}
        </Typography>
      )}

      {reminders.length > 0 ? (
        <Box
          component='ul'
          ref={listRef}
          tabIndex={-1}
          aria-label={t('remind.title')}
          sx={{ m: 0, mt: 2, mx: -1, outline: 'none', p: 0 }}
        >
          {reminders.map(reminder => (
            <ReminderRow
              key={reminder.id}
              arrives={describeArrival(reminder)}
              isOpen={openId === reminder.id}
              isRepeated={
                openId === reminder.id &&
                reminders.some(
                  item => item !== reminder && isSameReminder(item, reminder),
                )
              }
              reminder={reminder}
              onChange={fields =>
                // Stays where it is until it's closed, not to move mid-edit.
                update(
                  reminders.map(item =>
                    item === reminder ? { ...item, ...fields } : item,
                  ),
                  reminder.id,
                )
              }
              onRemove={() => {
                update(
                  tidyReminders(reminders.filter(item => item !== reminder)),
                )
                // The button that had focus goes away with the row.
                listRef.current?.focus()
              }}
              onToggle={() => {
                const isOpen = openId === reminder.id
                setItems(tidyReminders(reminders))
                setOpenId(isOpen ? null : reminder.id)
              }}
            />
          ))}
        </Box>
      ) : (
        <Typography level='body-md' sx={{ color: 'text.secondary', mt: 2 }}>
          {t(
            hasAdaptiveOption
              ? 'taskPage.reminders.noFixed'
              : 'taskPage.reminders.none',
          )}
        </Typography>
      )}

      {hasNoTime && reminders.length > 0 && (
        <Typography level='body-sm' sx={{ color: 'text.secondary', mt: 1 }}>
          {t('taskPage.reminders.noTime', { time: fmt.time(dueDate) })}
        </Typography>
      )}

      {savedDefault ? (
        <Typography
          level='body-sm'
          role='status'
          sx={{
            alignItems: 'center',
            color: 'text.secondary',
            display: 'flex',
            minHeight: 44,
            mt: 1,
          }}
        >
          {t('taskPage.create.defaultSaved')}
        </Typography>
      ) : (
        !isSameList(
          result,
          tidyReminders(sanitizeRemindersForPlan(defaults, canUseAll)),
        ) && (
          <Button
            color='neutral'
            size='sm'
            variant='outlined'
            onClick={() => {
              localStorage.setItem(DEFAULT_REMINDERS_KEY, resultKey)
              setDefaults(result)
              setSavedDefault(true)
            }}
            sx={{ fontWeight: 'md', minHeight: 44, mt: 1.5 }}
          >
            {t(
              hasAdaptiveOption
                ? 'taskPage.reminders.rememberFixed'
                : 'notificationTemplate.rememberFuture',
            )}
          </Button>
        )
      )}
    </Box>
  )
}

export default NotificationTemplate
