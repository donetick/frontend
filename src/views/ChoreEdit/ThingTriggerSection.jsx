import { Widgets } from '@mui/icons-material'
import {
  Autocomplete,
  Box,
  Button,
  FormControl,
  Input,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import NumberInput from '../../components/common/NumberInput'

const hasValue = value => value !== null && value !== undefined && value !== ''

const isValidTrigger = (thing, condition, triggerState) => {
  const newErrors = {}
  if (!thing || !hasValue(triggerState)) {
    newErrors.thing = 'Please select a thing and trigger state'
    return false
  }
  if (thing.type === 'boolean') {
    if (['true', 'false'].includes(triggerState)) {
      return true
    } else {
      newErrors.type = 'Boolean type does not require a condition'
      return false
    }
  }
  if (thing.type === 'number') {
    if (isNaN(triggerState)) {
      newErrors.triggerState = 'Trigger state must be a number'
      return false
    }
    if (['eq', 'neq', 'gt', 'gte', 'lt', 'lte'].includes(condition)) {
      return true
    }
  }
  if (thing.type === 'text') {
    if (typeof triggerState === 'string') {
      return true
    }
  }
  newErrors.triggerState = 'Trigger state must be a number'

  return false
}

const ThingTriggerSection = ({
  isAttepmtingToSave,
  onTriggerUpdate,
  onValidate,
  selected,
  things,
}) => {
  const { t } = useTranslation('chores')
  const [selectedThing, setSelectedThing] = useState(null)
  const [thingSearch, setThingSearch] = useState('')
  const [condition, setCondition] = useState(null)
  const [triggerState, setTriggerState] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (selected) {
      setSelectedThing(
        things?.find(t => t.id === (selected.thingId ?? selected.thingID)),
      )
      setCondition(selected.condition)
      setTriggerState(selected.triggerState)
    }
  }, [things])

  useEffect(() => {
    setThingSearch(selectedThing?.name || '')
  }, [selectedThing])

  useEffect(() => {
    if (selectedThing && hasValue(triggerState)) {
      onTriggerUpdate({
        thing: selectedThing,
        condition: condition,
        triggerState: String(triggerState),
      })
    }
    if (isValidTrigger(selectedThing, condition, triggerState)) {
      onValidate(true)
    } else {
      onValidate(false)
    }
  }, [selectedThing, condition, triggerState])

  return (
    <Box>
      {things?.length === 0 ? (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            flexWrap: 'wrap',
          }}
        >
          <Typography level='body-sm'>
            {t('taskEditor.createAThingToUseItAs')}
          </Typography>
          <Button
            startDecorator={<Widgets />}
            size='sm'
            variant='soft'
            onClick={() => navigate('/things')}
          >
            {t('thing.goToThings')}
          </Button>
        </Box>
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr)',
                sm: 'repeat(2, minmax(0, 1fr))',
              },
              gap: 2,
              alignItems: 'start',
            }}
          >
            <FormControl error={isAttepmtingToSave && !selectedThing}>
              <Typography level='title-sm' sx={{ mb: 1 }}>
                {t('taskEditor.thing')}
              </Typography>
              <Autocomplete
                aria-label={t('taskEditor.triggerThing')}
                options={things}
                value={selectedThing}
                inputValue={thingSearch}
                onInputChange={(_, value, reason) =>
                  setThingSearch(
                    reason === 'input' ? value : selectedThing?.name || '',
                  )
                }
                onChange={(_, value) => {
                  setSelectedThing(value)
                  if (value?.type === 'number' && !condition) setCondition('eq')
                }}
                getOptionLabel={option => option.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                placeholder={t('taskEditor.selectAThing')}
              />
            </FormControl>
            {selectedThing?.type === 'boolean' && (
              <FormControl>
                <Typography level='title-sm' sx={{ mb: 1 }}>
                  {t('taskEditor.becomes')}
                </Typography>
                <Select
                  aria-label={t('taskEditor.triggerState')}
                  value={triggerState}
                  onChange={(_, value) => setTriggerState(value)}
                >
                  <Option value='true'>{t('thing.boolTrue')}</Option>
                  <Option value='false'>{t('thing.boolFalse')}</Option>
                </Select>
              </FormControl>
            )}
            {selectedThing?.type === 'text' && (
              <FormControl>
                <Typography level='title-sm' sx={{ mb: 1 }}>
                  {t('taskEditor.matchesText')}
                </Typography>
                <Input
                  aria-label={t('taskEditor.triggerText')}
                  value={triggerState || ''}
                  onChange={e => setTriggerState(e.target.value)}
                />
              </FormControl>
            )}
            {selectedThing?.type === 'number' && (
              <FormControl>
                <Typography level='title-sm' sx={{ mb: 1 }}>
                  {t('taskEditor.condition')}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, minWidth: 0 }}>
                  <Select
                    aria-label={t('taskEditor.triggerCondition')}
                    value={condition}
                    onChange={(_, value) => setCondition(value)}
                    sx={{ flex: 1 }}
                  >
                    {[
                      { name: t('thing.conditions.eq'), value: 'eq' },
                      { name: t('thing.conditions.neq'), value: 'neq' },
                      { name: t('thing.conditions.gt'), value: 'gt' },
                      { name: t('thing.conditions.gte'), value: 'gte' },
                      { name: t('thing.conditions.lt'), value: 'lt' },
                      { name: t('thing.conditions.lte'), value: 'lte' },
                    ].map(item => (
                      <Option key={item.value} value={item.value}>
                        {item.name}
                      </Option>
                    ))}
                  </Select>
                  <NumberInput
                    aria-label={t('taskEditor.triggerValue')}
                    value={triggerState}
                    allowEmpty
                    integer={false}
                    onValueChange={setTriggerState}
                    sx={{ width: 88 }}
                  />
                </Box>
              </FormControl>
            )}
          </Box>
          <Typography
            level='body-sm'
            textColor='text.tertiary'
            sx={{ mt: 1.5 }}
          >
            {t('taskEditor.theTaskBecomesDueWhenThisCondition')}
          </Typography>
        </>
      )}
    </Box>
  )
}

export default ThingTriggerSection
