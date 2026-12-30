import { useTranslation } from 'react-i18next'

import SettingsLayout from './SettingsLayout'
import { SettingsSubpages } from './SettingsLinks'

const IntegrationsSettings = () => {
  const { t } = useTranslation('settings')
  return (
    <SettingsLayout title={t('overview.sections.integrations.title')}>
      <SettingsSubpages parent='integrations' />
    </SettingsLayout>
  )
}
export default IntegrationsSettings
