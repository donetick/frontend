import { Box, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../../../components/common/NumberInput'
import FormSheet from './FormSheet'
import Pills from './Pills'

const PRESETS = [1, 3, 12, 24]
const MAX_HOURS = 24 * 31

/** How long before its due date a task can be marked done. */
const AvailabilitySheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [hours, setHours] = useState(
    task.completionWindow > 0 ? task.completionWindow : PRESETS[0],
  )
  const save = completionWindow => {
    onClose()
    onSave({ completionWindow })
  }

  return (
    <FormSheet
      title={t('taskPage.availability.title')}
      onClose={onClose}
      onDone={() => save(hours)}
      tertiary={
        task.completionWindow > 0
          ? {
              label: t('taskPage.availability.anyTime'),
              onClick: () => save(null),
            }
          : undefined
      }
    >
      <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 2 }}>
        {t('taskPage.availability.hint')}
      </Typography>
      <Pills
        aria-label={t('taskPage.availability.title')}
        value={hours}
        options={PRESETS.map(count => ({
          label: t('taskPage.availability.hours', { count }),
          value: count,
        }))}
        onChange={setHours}
      />
      <Box sx={{ alignItems: 'center', display: 'flex', gap: 1, mt: 2 }}>
        <NumberInput
          aria-label={t('taskPage.availability.title')}
          min={1}
          max={MAX_HOURS}
          selectOnFocus
          value={hours}
          onValueChange={setHours}
          sx={{ width: 88 }}
        />
        <Typography level='body-md'>
          {t('taskPage.availability.unit', { count: hours })}
        </Typography>
      </Box>
    </FormSheet>
  )
}

export default AvailabilitySheet
