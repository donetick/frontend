import { Add, Delete } from '@mui/icons-material'
import {
  Box,
  Button,
  Card,
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  Input,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GetThings } from '../../utils/Fetcher'

const MAX_ACTIONS = 20

/** Things a finished task changes. */
export default function CompletionActionsSection({
  actions,
  onChange,
  onValidate,
}) {
  const { t } = useTranslation('chores')
  const [things, setThings] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  useEffect(() => {
    GetThings()
      .then(response => {
        if (!response.ok) throw new Error('Unable to load Things')
        return response.json()
      })
      .then(data => {
        setThings(data.res || [])
        setLoaded(true)
      })
      .catch(() => {
        setLoadError(true)
        setLoaded(true)
      })
  }, [])
  const isValid = action => {
    const thing = things.find(item => item.id === action.thingId)
    if (!thing || !['set', 'add'].includes(action.operation)) return false
    if (action.operation === 'add' && thing.type !== 'number') return false
    if (thing.type === 'number') return /^[+-]?\d+$/.test(action.value)
    if (thing.type === 'boolean')
      return ['true', 'false'].includes(action.value)
    return thing.type === 'text'
  }
  useEffect(() => {
    onValidate(
      actions.length === 0 || (loaded && !loadError && actions.every(isValid)),
    )
  }, [actions, things, loaded, loadError])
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
      {loadError && (
        <Typography color='danger'>
          {t('taskEditor.unableToLoadThingsReloadToTry')}
        </Typography>
      )}
      {loaded && !loadError && things.length === 0 && (
        <Typography level='body-sm'>
          {t('taskEditor.createAThingOnTheThingsPage')}
        </Typography>
      )}
      {actions.map((action, index) => {
        const thing = things.find(item => item.id === action.thingId)
        return (
          <Card key={index} variant='outlined' sx={{ mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <FormControl sx={{ flex: 1 }}>
                <FormLabel>{t('taskEditor.thing')}</FormLabel>
                <Select
                  value={action.thingId || null}
                  placeholder={t('taskEditor.selectAThing')}
                  onChange={(_, id) => {
                    if (id == null) return
                    const selected = things.find(item => item.id === id)
                    update(index, {
                      thingId: id,
                      operation: 'set',
                      value:
                        selected?.type === 'boolean'
                          ? 'false'
                          : selected?.type === 'number'
                            ? '0'
                            : '',
                    })
                  }}
                >
                  {things.map(item => (
                    <Option key={item.id} value={item.id}>
                      {item.name}
                    </Option>
                  ))}
                </Select>
              </FormControl>
              <IconButton
                aria-label={t('taskEditor.removeCompletionAction')}
                onClick={() => onChange(actions.filter((_, i) => i !== index))}
              >
                <Delete />
              </IconButton>
            </Box>
            <FormControl>
              <FormLabel>{t('taskEditor.action')}</FormLabel>
              <Select
                value={action.operation}
                onChange={(_, operation) => {
                  if (operation) update(index, { operation })
                }}
              >
                <Option value='set'>{t('taskEditor.setValue')}</Option>
                <Option value='add' disabled={thing?.type !== 'number'}>
                  {t('taskEditor.increaseDecrease')}
                </Option>
              </Select>
            </FormControl>
            <FormControl error={loaded && !isValid(action)}>
              <FormLabel>
                {t(
                  action.operation === 'add'
                    ? 'taskEditor.amount'
                    : 'taskEditor.value',
                )}
              </FormLabel>
              {thing?.type === 'boolean' ? (
                <Select
                  value={action.value}
                  onChange={(_, value) => update(index, { value })}
                >
                  <Option value='false'>{t('thing.boolFalse')}</Option>
                  <Option value='true'>{t('thing.boolTrue')}</Option>
                </Select>
              ) : (
                <Input
                  type={thing?.type === 'number' ? 'number' : 'text'}
                  value={action.value}
                  onChange={event =>
                    update(index, { value: event.target.value })
                  }
                />
              )}
              {action.operation === 'add' && (
                <FormHelperText>
                  {t('taskEditor.useANegativeAmountToDecreaseThe')}
                </FormHelperText>
              )}
              {loaded && !isValid(action) && (
                <FormHelperText>
                  {t('taskEditor.selectAThingAndEnterAValid')}
                </FormHelperText>
              )}
            </FormControl>
          </Card>
        )
      })}
      {loaded && !loadError && things.length > 0 && (
        <Button
          size='sm'
          variant='outlined'
          color='neutral'
          startDecorator={<Add />}
          disabled={actions.length >= MAX_ACTIONS}
          onClick={() =>
            onChange([...actions, { thingId: 0, operation: 'set', value: '' }])
          }
        >
          {t('taskEditor.changeAThing')}
        </Button>
      )}
    </Box>
  )
}
