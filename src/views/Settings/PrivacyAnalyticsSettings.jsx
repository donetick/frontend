import { Switch, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getConsent, initialize, setConsent } from '../../analytics'
import SettingsLayout from './SettingsLayout'
import SettingsRow, { SettingsRows } from './SettingsRow'

const TOGGLES = [
  { kind: 'analytics', labelKey: 'analyticsToggle' },
  { kind: 'crash', labelKey: 'crashToggle' },
]

const PrivacyAnalyticsSettings = () => {
  const { t } = useTranslation('settings')
  const [consent, setConsentState] = useState({
    analytics: 'disabled',
    crash: 'disabled',
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    initialize().then(() => {
      if (cancelled) return
      setConsentState({
        analytics: getConsent('analytics'),
        crash: getConsent('crash'),
      })
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleToggle = kind => async event => {
    const next = event.target.checked ? 'enabled' : 'disabled'
    setConsentState(current => ({ ...current, [kind]: next }))
    await setConsent(kind, next, { source: 'settings' })
  }

  return (
    <SettingsLayout title={t('privacyAnalytics.title')}>
      <SettingsRows>
        {TOGGLES.map(({ kind, labelKey }) => (
          <SettingsRow
            key={kind}
            id={`privacy-${kind}`}
            title={t(`privacyAnalytics.${labelKey}`)}
          >
            <Switch
              checked={consent[kind] === 'enabled'}
              onChange={handleToggle(kind)}
              disabled={loading}
              color={consent[kind] === 'enabled' ? 'primary' : 'neutral'}
              slotProps={{ input: { 'aria-labelledby': `privacy-${kind}` } }}
            />
          </SettingsRow>
        ))}
      </SettingsRows>
      {/* The one promise people need before deciding; everything else here is
          said by the labels. */}
      <Typography level='body-xs' textColor='text.secondary' sx={{ mt: 1.5 }}>
        {t('privacyAnalytics.description')}
      </Typography>
    </SettingsLayout>
  )
}

export default PrivacyAnalyticsSettings
