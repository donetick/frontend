import {
  Numbers,
  RadioButtonChecked,
  RadioButtonUnchecked,
  Search,
  TextFields,
  ToggleOn,
  Widgets,
} from '@mui/icons-material'
import {
  Box,
  Input,
  List,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import EmptyState from '../../components/common/EmptyState'
import NumberInput from '../../components/common/NumberInput'
import { MOTION } from '../../constants/motion'
import { startingTrigger, THING_CONDITIONS } from '../../utils/ThingTrigger'
import { Reveal } from './detail/sheets/FormParts'
import Pills from './detail/sheets/Pills'

// More than this is quicker to search than to scan.
const SEARCH_FROM = 8

const ICONS = {
  boolean: <ToggleOn />,
  number: <Numbers />,
  text: <TextFields />,
}

const fieldSx = { borderRadius: 'md', boxShadow: 'none', minHeight: 44 }

/** The value to wait for, asked the way the Thing's type calls for. */
const TriggerValue = ({ onChange, thing, trigger }) => {
  const { t } = useTranslation('chores')
  const change = fields => onChange({ ...trigger, ...fields })

  if (thing.type === 'boolean') {
    return (
      <Pills
        aria-label={t('taskPage.trigger.turns')}
        options={['true', 'false'].map(value => ({
          label: t(
            `taskPage.trigger.${value === 'true' ? 'turnsOn' : 'turnsOff'}`,
          ),
          value,
        }))}
        value={trigger.triggerState}
        onChange={triggerState => change({ triggerState })}
      />
    )
  }
  if (thing.type === 'text') {
    return (
      <Input
        aria-label={t('taskPage.trigger.text')}
        placeholder={t('taskPage.trigger.text')}
        value={trigger.triggerState ?? ''}
        variant='soft'
        onChange={event => change({ triggerState: event.target.value })}
        sx={fieldSx}
      />
    )
  }
  return (
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Select
        color='neutral'
        value={trigger.condition || 'eq'}
        variant='soft'
        onChange={(_, condition) => condition && change({ condition })}
        slotProps={{
          button: { 'aria-label': t('taskEditor.triggerCondition') },
        }}
        sx={{ ...fieldSx, flex: 1, minWidth: 0 }}
      >
        {THING_CONDITIONS.map(value => (
          <Option key={value} value={value} sx={{ minHeight: 44 }}>
            {t(`taskPage.trigger.conditions.${value}`)}
          </Option>
        ))}
      </Select>
      <NumberInput
        allowEmpty
        emptyValue=''
        placeholder='0'
        selectOnFocus
        slotProps={{ input: { 'aria-label': t('taskEditor.triggerValue') } }}
        value={trigger.triggerState}
        variant='soft'
        // The API takes the state as text, whatever the Thing's type.
        onValueChange={value => change({ triggerState: String(value) })}
        sx={{ ...fieldSx, width: 104 }}
      />
    </Box>
  )
}

/** A Thing with its value now, which opens to ask what to wait for. */
const ThingRow = ({ isSelected, onChange, thing, trigger }) => {
  const { t } = useTranslation('chores')
  const editorId = useId()
  const rowRef = useRef(null)

  // It can open below the end of the sheet. Wait for it to unfold.
  useEffect(() => {
    if (!isSelected) return undefined
    const timer = setTimeout(
      () => rowRef.current?.scrollIntoView({ block: 'nearest' }),
      MOTION.modal,
    )
    return () => clearTimeout(timer)
  }, [isSelected])

  const state =
    thing.type === 'boolean'
      ? t(`thing.${thing.state === 'true' ? 'boolTrue' : 'boolFalse'}`)
      : thing.state

  return (
    <Box component='li' ref={rowRef} sx={{ listStyle: 'none' }}>
      <ListItemButton
        aria-controls={editorId}
        aria-pressed={isSelected}
        onClick={() => !isSelected && onChange(startingTrigger(thing))}
        sx={{ minHeight: 52 }}
      >
        <ListItemDecorator>
          {ICONS[thing.type] ?? <Widgets />}
        </ListItemDecorator>
        <ListItemContent sx={{ minWidth: 0 }}>
          <Typography noWrap level='body-md' sx={{ color: 'text.primary' }}>
            {thing.name}
          </Typography>
          {state !== '' && state != null && (
            <Typography noWrap level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('taskPage.trigger.now', { value: state })}
            </Typography>
          )}
        </ListItemContent>
        {isSelected ? (
          <RadioButtonChecked color='primary' fontSize='small' />
        ) : (
          <RadioButtonUnchecked
            fontSize='small'
            sx={{ color: 'text.tertiary' }}
          />
        )}
      </ListItemButton>
      <Box id={editorId}>
        <Reveal open={isSelected}>
          {/* In line with the name above it. */}
          <Box sx={{ pb: 1.5, pl: 6.5, pr: 1.5, pt: 0.5 }}>
            {isSelected && (
              <TriggerValue
                thing={thing}
                trigger={trigger}
                onChange={onChange}
              />
            )}
          </Box>
        </Reveal>
      </Box>
    </Box>
  )
}

/**
 * Which Thing makes a task due, and at what value. `value` is the task's
 * `thingChore`, or null; `onChange` gets the whole next one, finished or not.
 * See `isValidTrigger`.
 */
const ThingTriggerSection = ({ onChange, things = [], value }) => {
  const { t } = useTranslation('chores')
  const [search, setSearch] = useState('')

  if (things.length === 0) {
    return (
      <EmptyState
        icon={<Widgets />}
        title={t('taskPage.trigger.emptyTitle')}
        description={t('taskPage.trigger.emptyDescription')}
        primaryAction={{
          label: t('thing.goToThings'),
          to: '/things',
        }}
        size='sm'
      />
    )
  }

  const term = search.trim().toLowerCase()
  const shown = things.filter(
    thing =>
      // The chosen one stays, so a search can't hide what will be saved.
      thing.id === value?.thingId || thing.name.toLowerCase().includes(term),
  )

  return (
    <Box>
      {things.length >= SEARCH_FROM && (
        <Input
          aria-label={t('taskPage.trigger.search')}
          placeholder={t('taskPage.trigger.search')}
          startDecorator={<Search />}
          value={search}
          variant='soft'
          onChange={event => setSearch(event.target.value)}
          sx={{ ...fieldSx, mb: 1 }}
        />
      )}
      <List
        aria-label={t('taskEditor.triggerThing')}
        sx={{ '--ListItem-radius': '8px', mx: -1, p: 0 }}
      >
        {shown.map(thing => (
          <ThingRow
            key={thing.id}
            isSelected={thing.id === value?.thingId}
            thing={thing}
            trigger={value}
            onChange={onChange}
          />
        ))}
      </List>
      {shown.length === 0 && (
        <Typography level='body-sm' sx={{ color: 'text.secondary', py: 1 }}>
          {t('taskPage.trigger.noMatch', { term: search.trim() })}
        </Typography>
      )}
    </Box>
  )
}

export default ThingTriggerSection
