import { Switch } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import {
  QUICK_ADD_FIELDS,
  saveQuickAddMoreFields,
  useQuickAddMoreFields,
} from '../../utils/QuickAddFieldsPreference'
import SettingsLayout from './SettingsLayout'
import SettingsRow, { SettingsRows } from './SettingsRow'
import SettingsSection from './SettingsSection'

const QuickAddSettings = () => {
  const { t } = useTranslation('settings')
  const moreFields = useQuickAddMoreFields()

  return (
    <SettingsLayout title={t('layout.quickAddSettings.title')}>
      {/* Off does not remove a field, and the switch alone cannot say so. */}
      <SettingsSection
        title={t('layout.quickAddSettings.fieldsTitle')}
        description={t('layout.quickAddSettings.helper')}
      >
        <SettingsRows flush>
          {QUICK_ADD_FIELDS.map(field => {
            const inMore = moreFields.includes(field.id)
            return (
              <SettingsRow
                key={field.id}
                id={`quick-add-${field.id}`}
                title={t(field.labelKey)}
              >
                <Switch
                  checked={!inMore}
                  onChange={event => {
                    const showInQuickAdd = event.target.checked
                    saveQuickAddMoreFields(
                      showInQuickAdd
                        ? moreFields.filter(id => id !== field.id)
                        : [...moreFields, field.id],
                    )
                  }}
                  color={!inMore ? 'primary' : 'neutral'}
                  slotProps={{
                    input: { 'aria-labelledby': `quick-add-${field.id}` },
                  }}
                />
              </SettingsRow>
            )
          })}
        </SettingsRows>
      </SettingsSection>
    </SettingsLayout>
  )
}

export default QuickAddSettings
