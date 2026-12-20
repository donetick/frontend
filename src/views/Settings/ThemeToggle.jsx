import { Box, useColorScheme } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import useStickyState from '@/hooks/useStickyState'

import SettingsRow, { SettingsRows } from './SettingsRow'
import SettingsSection from './SettingsSection'
import SettingsSegmented from './SettingsSegmented'
import ThemeSkinPicker from './ThemeSkinPicker'

const ThemeToggle = () => {
  const { t } = useTranslation('settings')
  const { mode, setMode } = useColorScheme()
  const [, setThemeMode] = useStickyState(mode, 'themeMode')

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <SettingsRows>
        <SettingsRow title={t('theme.themeMode')}>
          <SettingsSegmented
            label={t('theme.themeMode')}
            name='theme-mode'
            value={mode || 'system'}
            onChange={value => {
              setThemeMode(value)
              setMode(value)
            }}
            options={['light', 'dark', 'system'].map(value => ({
              value,
              label: t(`theme.${value}`),
            }))}
          />
        </SettingsRow>
      </SettingsRows>
      <SettingsSection title={t('theme.skin')}>
        <ThemeSkinPicker />
      </SettingsSection>
    </Box>
  )
}
export default ThemeToggle
