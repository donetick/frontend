import {
  Box,
  Checkbox,
  FormControl,
  FormHelperText,
  List,
  ListItem,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useUserProfile } from '../../queries/UserQueries'
import { fromRepeatForm, toRepeatForm } from '../../utils/CustomRepeat'
import { isPlusAccount } from '../../utils/Helpers'
import { isCustomFrequency } from '../../utils/TaskDraft'
import RepeatForm from './detail/sheets/RepeatForm'
import ThingTriggerSection from './ThingTriggerSection'

const FREQUENCY_TYPES_RADIOS = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'adaptive',
  'always',
  'custom',
]

const FREQUENCY_TYPE_WITH_MESSAGE = ['adaptive', 'custom', 'always']

// Every group of pills in this section reads as one control, so they all share
// the same label treatment and the same gap between rows.
const SectionLabel = ({ children }) => (
  <Typography level='title-sm' sx={{ mb: 1 }}>
    {children}
  </Typography>
)

const pillListSx = {
  '--List-gap': '8px',
  '--ListItem-radius': '20px',
  p: 0,
}

const GROUP_GAP = 2

const defaultAnchor = () => ({
  time: moment(`${moment().format('YYYY-MM-DD')}T18:00`).format(),
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
})

const CustomSection = ({
  frequency,
  frequencyMetadata,
  frequencyType,
  onFrequencyMetadataUpdate,
  onFrequencyTypeUpdate,
  onFrequencyUpdate,
}) => {
  const [form, setForm] = useState(() =>
    toRepeatForm({ frequency, frequencyMetadata, frequencyType }),
  )
  return (
    <RepeatForm
      form={form}
      onChange={next => {
        setForm(next)
        const anchor = defaultAnchor()
        const repeat = fromRepeatForm(next, anchor)
        onFrequencyUpdate(repeat.frequency)
        // "Every 1 week" stays custom while it is being put together here.
        const isCustom = isCustomFrequency(repeat.frequencyType)
        onFrequencyTypeUpdate(isCustom ? repeat.frequencyType : 'interval')
        onFrequencyMetadataUpdate(
          isCustom ? repeat.frequencyMetadata : { ...anchor, unit: next.unit },
        )
      }}
    />
  )
}

const RepeatSection = ({
  OnTriggerValidate,
  allUserThings,
  frequency,
  frequencyError,
  frequencyMetadata,
  frequencyType,
  isAttemptToSave,
  onFrequencyMetadataUpdate,
  onFrequencyTypeUpdate,
  onFrequencyUpdate,
  onTriggerUpdate,
  selectedThing,
  viewOnly = false,
}) => {
  const { data: userProfile } = useUserProfile({ enabled: !viewOnly })
  const { showPaywall } = usePaywall()
  const { t } = useTranslation('chores')

  const isRepeating = !['once', 'no_repeat', 'trigger', 'always'].includes(
    frequencyType,
  )
  const isCustom = isCustomFrequency(frequencyType)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
      <FormControl>
        <SectionLabel>{t('repeat.picker.scheduleType')}</SectionLabel>
        <Select
          size='sm'
          aria-label={t('repeat.picker.scheduleType')}
          value={
            ['once', 'no_repeat'].includes(frequencyType)
              ? 'once'
              : frequencyType === 'trigger'
                ? 'trigger'
                : frequencyType === 'always'
                  ? 'always'
                  : 'repeat'
          }
          onChange={(_, mode) => {
            if (!mode) return
            if (mode === 'trigger' && !isPlusAccount(userProfile)) {
              showPaywall(PAYWALL_REASON.THING_TRIGGERS)
              return
            }
            onFrequencyTypeUpdate(mode === 'repeat' ? 'daily' : mode)
            if (mode !== 'trigger') onTriggerUpdate(null)
          }}
        >
          <Option value='once'>{t('taskEditor.oneTimeTask')}</Option>
          <Option value='repeat'>{t('taskEditor.repeatingTask')}</Option>
          <Option value='trigger'>{t('taskEditor.triggeredByAThing')}</Option>
          {frequencyType === 'always' && (
            <Option value='always'>{t('taskEditor.alwaysAvailable')}</Option>
          )}
        </Select>
      </FormControl>

      {isRepeating && (
        <>
          <Box>
            <SectionLabel>{t('repeat.picker.frequency')}</SectionLabel>
            <List orientation='horizontal' wrap sx={pillListSx}>
              {FREQUENCY_TYPES_RADIOS.map(item => (
                <ListItem key={item}>
                  <Checkbox
                    checked={
                      item === frequencyType || (item === 'custom' && isCustom)
                    }
                    onClick={() => {
                      if (item === 'custom') {
                        onFrequencyTypeUpdate('interval')
                        onFrequencyUpdate(1)
                        onFrequencyMetadataUpdate({
                          unit: 'days',
                          time: frequencyMetadata?.time
                            ? frequencyMetadata?.time
                            : moment(
                                moment(new Date()).format('YYYY-MM-DD') +
                                  'T' +
                                  '18:00',
                              ).format(),
                          timezone:
                            Intl.DateTimeFormat().resolvedOptions().timeZone,
                        })

                        return
                      }
                      onFrequencyTypeUpdate(item)
                    }}
                    overlay
                    disableIcon
                    variant='soft'
                    label={t(`repeat.freqType.${item}`)}
                  />
                </ListItem>
              ))}
            </List>
          </Box>

          {FREQUENCY_TYPE_WITH_MESSAGE.includes(frequencyType) && (
            <Typography level='body-sm' sx={{ color: 'text.tertiary' }}>
              {t(`repeat.freqMessage.${frequencyType}`)}
            </Typography>
          )}

          {isCustom && (
            <CustomSection
              frequency={frequency}
              frequencyMetadata={frequencyMetadata}
              frequencyType={frequencyType}
              onFrequencyMetadataUpdate={onFrequencyMetadataUpdate}
              onFrequencyTypeUpdate={onFrequencyTypeUpdate}
              onFrequencyUpdate={onFrequencyUpdate}
            />
          )}

          {frequencyError && (
            <FormControl error>
              <FormHelperText>{frequencyError}</FormHelperText>
            </FormControl>
          )}
        </>
      )}

      {frequencyType === 'trigger' && (
        <ThingTriggerSection
          things={allUserThings}
          onTriggerUpdate={onTriggerUpdate}
          onValidate={OnTriggerValidate}
          isAttemptToSave={isAttemptToSave}
          selected={selectedThing}
        />
      )}
    </Box>
  )
}

export default RepeatSection
