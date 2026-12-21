import { OpenInNewRounded } from '@mui/icons-material'
import { Link, Option, Select, Typography } from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import {
  DATE_FORMATS,
  TIME_FORMATS,
  useLocalization,
} from '@/contexts/LocalizationContext'

import { track } from '../../analytics'
import SettingsLayout from './SettingsLayout'
import SettingsRow, { SettingsRows } from './SettingsRow'
import SettingsSegmented from './SettingsSegmented'

const selectSx = { maxWidth: '100%', minWidth: 160 }
const listbox = { sx: { maxHeight: 320, maxWidth: 'calc(100vw - 32px)' } }

const LocalizationSettings = () => {
  const { t } = useTranslation('settings')
  const {
    availableLanguages,
    dateFormat,
    firstDayOfWeek,
    language,
    setDateFormat,
    setFirstDayOfWeek,
    setLanguage,
    setTimeFormat,
    timeFormat,
  } = useLocalization()

  // One fixed example makes formats easy to compare, including after a
  // language switch (without waiting for Moment's global locale effect).
  const sampleDate = moment('2026-01-15T14:30:00').locale(language)
  const dateFormatOptions = [
    { value: DATE_FORMATS.MDY, label: t('localization.formats.mdy') },
    { value: DATE_FORMATS.DMY, label: t('localization.formats.dmy') },
    { value: DATE_FORMATS.YMD, label: t('localization.formats.ymd') },
    { value: DATE_FORMATS.LONG, label: t('localization.formats.long') },
    { value: DATE_FORMATS.SHORT, label: t('localization.formats.short') },
  ]
  const weekStarts = [
    { value: 0, name: 'sunday' },
    { value: 1, name: 'monday' },
    { value: 6, name: 'saturday' },
  ]

  return (
    <SettingsLayout title={t('localization.title')}>
      <SettingsRows>
        <SettingsRow title={t('localization.language')}>
          <Select
            name='language'
            value={language}
            slotProps={{
              button: { 'aria-label': t('localization.language') },
              listbox,
            }}
            onChange={(_, value) => {
              if (!value) return
              setLanguage(value)
              track('localization_setting_changed', {
                setting: 'language',
                value,
              })
            }}
            renderValue={() =>
              availableLanguages.find(({ code }) => code === language)
                ?.nativeName
            }
            sx={selectSx}
          >
            {availableLanguages.map(lang => (
              <Option key={lang.code} value={lang.code} sx={{ minHeight: 44 }}>
                <Typography component='span' lang={lang.code} dir='auto'>
                  {lang.nativeName}
                </Typography>
                {lang.nativeName !== lang.name && (
                  <Typography
                    component='span'
                    level='body-sm'
                    textColor='text.secondary'
                  >
                    ({lang.name})
                  </Typography>
                )}
              </Option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title={t('localization.dateFormat')}>
          <Select
            name='date-format'
            value={dateFormat}
            slotProps={{
              button: { 'aria-label': t('localization.dateFormat') },
              listbox,
            }}
            onChange={(_, value) => {
              if (!value) return
              setDateFormat(value)
              track('localization_setting_changed', {
                setting: 'date_format',
                value,
              })
            }}
            renderValue={option => option && sampleDate.format(option.value)}
            sx={selectSx}
          >
            {dateFormatOptions.map(option => (
              <Option
                key={option.value}
                value={option.value}
                sx={{ minHeight: 44 }}
              >
                {sampleDate.format(option.value)}
                <Typography
                  component='span'
                  level='body-sm'
                  textColor='text.secondary'
                >
                  {option.label}
                </Typography>
              </Option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title={t('localization.timeFormat')}>
          <SettingsSegmented
            label={t('localization.timeFormat')}
            name='time-format'
            value={timeFormat}
            onChange={value => {
              setTimeFormat(value)
              track('localization_setting_changed', {
                setting: 'time_format',
                value,
              })
            }}
            options={[TIME_FORMATS.HOUR_12, TIME_FORMATS.HOUR_24].map(
              value => ({ value, label: sampleDate.format(value) }),
            )}
          />
        </SettingsRow>
        <SettingsRow title={t('localization.firstDayOfWeek')}>
          <Select
            name='week-start'
            value={firstDayOfWeek}
            slotProps={{
              button: { 'aria-label': t('localization.firstDayOfWeek') },
            }}
            onChange={(_, value) => {
              if (value === null) return
              setFirstDayOfWeek(value)
              track('localization_setting_changed', {
                setting: 'first_day_of_week',
                value: weekStarts.find(day => day.value === value).name,
              })
            }}
            sx={selectSx}
          >
            {weekStarts.map(day => (
              <Option key={day.value} value={day.value} sx={{ minHeight: 44 }}>
                {t(`localization.${day.name}`)}
              </Option>
            ))}
          </Select>
        </SettingsRow>
      </SettingsRows>
      {language !== 'en' && (
        <Link
          href={`https://crowdin.com/project/donetick/${language}`}
          target='_blank'
          rel='noopener noreferrer'
          endDecorator={<OpenInNewRounded sx={{ fontSize: 16 }} />}
          onClick={() =>
            track('localization_help_translate_clicked', { language })
          }
          sx={{ mt: 1.5, fontSize: 'sm' }}
        >
          {t('localization.helpTranslate')}
        </Link>
      )}
    </SettingsLayout>
  )
}

export default LocalizationSettings
