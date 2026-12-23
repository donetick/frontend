import { Add, Close } from '@mui/icons-material'
import {
  Box,
  Button,
  IconButton,
  Input,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../components/common/NumberInput'
import Pills from './detail/sheets/Pills'
import { useThings } from './detail/useThings'

const MAX_ACTIONS = 20

const fieldSx = { borderRadius: 'md', boxShadow: 'none', minHeight: 44 }

const isValidAction = (action, things) => {
  const thing = things?.find(item => item.id === action.thingId)
  if (!thing || !['set', 'add'].includes(action.operation)) return false
  if (action.operation === 'add' && thing.type !== 'number') return false
  if (thing.type === 'number') return /^[+-]?\d+$/.test(action.value)
  if (thing.type === 'boolean') return ['true', 'false'].includes(action.value)
  return thing.type === 'text'
}

/** Where a change starts when its Thing is picked. Numbers usually count up. */
const startingAction = thing => ({
  operation: thing.type === 'number' ? 'add' : 'set',
  thingId: thing.id,
  value: { boolean: 'true', number: '1' }[thing.type] ?? '',
})

/** What happens to the Thing, asked the way its type calls for. */
const ActionValue = ({ action, onChange, thing }) => {
  const { t } = useTranslation('chores')

  if (thing.type === 'boolean') {
    return (
      <Pills
        aria-label={t('taskEditor.action')}
        options={['true', 'false'].map(value => ({
          label: t(
            `taskPage.completion.${value === 'true' ? 'turnOn' : 'turnOff'}`,
          ),
          value,
        }))}
        value={action.value}
        onChange={value => onChange({ value })}
      />
    )
  }
  if (thing.type === 'text') {
    return (
      <Input
        aria-label={t('taskPage.completion.setTo')}
        placeholder={t('taskPage.completion.setTo')}
        value={action.value}
        variant='soft'
        onChange={event => onChange({ value: event.target.value })}
        sx={fieldSx}
      />
    )
  }

  // Taking away is saved as adding a negative amount. A lone minus stands for
  // one that is still to be filled in.
  const takesAway = action.operation === 'add' && action.value.startsWith('-')
  const mode = takesAway ? 'subtract' : action.operation
  const amount = takesAway ? action.value.slice(1) : action.value
  const change = (nextMode, nextAmount) =>
    onChange({
      operation: nextMode === 'set' ? 'set' : 'add',
      value:
        nextMode === 'set'
          ? nextAmount
          : `${nextMode === 'subtract' ? '-' : ''}${nextAmount.replace(/^[+-]/, '')}`,
    })
  return (
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Select
        color='neutral'
        value={mode}
        variant='soft'
        onChange={(_, next) => next && change(next, amount)}
        slotProps={{ button: { 'aria-label': t('taskEditor.action') } }}
        sx={{ ...fieldSx, flex: 1, minWidth: 0 }}
      >
        {['add', 'subtract', 'set'].map(value => (
          <Option key={value} value={value} sx={{ minHeight: 44 }}>
            {t(`taskPage.completion.${value === 'set' ? 'setTo' : value}`)}
          </Option>
        ))}
      </Select>
      <NumberInput
        allowEmpty
        emptyValue=''
        min={mode === 'set' ? undefined : 0}
        selectOnFocus
        slotProps={{
          input: {
            'aria-label': t(
              mode === 'set' ? 'taskEditor.value' : 'taskEditor.amount',
            ),
          },
        }}
        value={amount}
        variant='soft'
        onValueChange={value => change(mode, String(value))}
        sx={{ ...fieldSx, width: 104 }}
      />
    </Box>
  )
}

/** Things a finished task changes. */
export default function CompletionActionsSection({
  actions,
  onChange,
  onValidate,
}) {
  const { t } = useTranslation('chores')
  const { data: things, isError } = useThings({ fresh: true })

  useEffect(() => {
    onValidate(actions.every(action => isValidAction(action, things)))
  }, [actions, things, onValidate])

  const update = (index, changes) =>
    onChange(
      actions.map((action, i) =>
        i === index ? { ...action, ...changes } : action,
      ),
    )

  return (
    <Box>
      <Typography level='body-md' sx={{ color: 'text.primary' }}>
        {t('taskPage.completion.things')}
      </Typography>
      <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 1 }}>
        {t('taskPage.completion.thingsHint')}
      </Typography>
      {!things && isError && (
        <Typography level='body-sm' color='danger' role='alert'>
          {t('taskEditor.unableToLoadThingsReloadToTry')}
        </Typography>
      )}
      {things?.length === 0 && (
        <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
          {t('taskEditor.createAThingOnTheThingsPage')}
        </Typography>
      )}
      {actions.map((action, index) => {
        const thing = things?.find(item => item.id === action.thingId)
        const name = thing?.name ?? t('taskEditor.thing')
        return (
          <Box
            key={index}
            role='group'
            aria-label={name}
            sx={{
              display: 'grid',
              gap: 1,
              gridTemplateColumns: 'minmax(0, 1fr) 44px',
              py: 1.5,
              '& + &': { borderTop: '1px solid', borderColor: 'divider' },
            }}
          >
            <Select
              color='neutral'
              placeholder={t('taskEditor.selectAThing')}
              value={thing ? thing.id : null}
              variant='soft'
              onChange={(_, id) => {
                const picked = things?.find(item => item.id === id)
                if (picked && id !== action.thingId) {
                  update(index, startingAction(picked))
                }
              }}
              slotProps={{ button: { 'aria-label': t('taskEditor.thing') } }}
              sx={fieldSx}
            >
              {things?.map(item => (
                <Option key={item.id} value={item.id} sx={{ minHeight: 44 }}>
                  {item.name}
                </Option>
              ))}
            </Select>
            <IconButton
              aria-label={t('taskPage.completion.removeThing', { name })}
              color='neutral'
              size='sm'
              variant='plain'
              onClick={() => onChange(actions.filter((_, i) => i !== index))}
              sx={{ minHeight: 44, minWidth: 44 }}
            >
              <Close />
            </IconButton>
            {thing && (
              <ActionValue
                action={action}
                thing={thing}
                onChange={changes => update(index, changes)}
              />
            )}
            {things && !isValidAction(action, things) && (
              <Typography
                level='body-sm'
                role='status'
                sx={{ color: 'text.secondary', gridColumn: '1 / -1' }}
              >
                {t('taskEditor.selectAThingAndEnterAValid')}
              </Typography>
            )}
          </Box>
        )
      })}
      {things?.length > 0 && (
        <Button
          color='neutral'
          disabled={actions.length >= MAX_ACTIONS}
          startDecorator={<Add />}
          variant='soft'
          onClick={() =>
            onChange([...actions, { operation: 'set', thingId: 0, value: '' }])
          }
          sx={{ minHeight: 44, mt: actions.length > 0 ? 0.5 : 0 }}
        >
          {t('taskEditor.changeAThing')}
        </Button>
      )}
    </Box>
  )
}
