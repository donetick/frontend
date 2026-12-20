import { useTranslation } from 'react-i18next'

import SettingsLayout from './SettingsLayout'

// The layout lists this section's child pages; there is nothing to add to them.
const IntegrationsSettings = () => {
  const { t } = useTranslation('settings')
  return <SettingsLayout title={t('overview.sections.integrations.title')} />
}
export default IntegrationsSettings
