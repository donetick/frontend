import { KeyboardArrowDownRounded, LockOutlined } from '@mui/icons-material'
import { Avatar, Option, Select, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import { usePaywall } from '../../contexts/PaywallContext'
import { isPlusHistoryWindow } from '../../utils/entitlements'
import { resolvePhotoURL } from '../../utils/Helpers'
import { PERIODS } from './useActivity'

export function PeriodSelect({
  days,
  includeToday = false,
  onChange,
  summary,
}) {
  const { t } = useTranslation('history')
  const { isPlus } = usePaywall()
  return (
    <Select
      indicator={<KeyboardArrowDownRounded />}
      size='sm'
      variant={summary ? 'plain' : 'soft'}
      aria-label={t('filter.timePeriod')}
      sx={{
        minHeight: 44,
        minWidth: 0,
        flexShrink: 0,
        ...(summary && {
          maxWidth: '100%',
          width: 'fit-content',
          bgcolor: 'transparent',
          marginInlineStart: -1,
          color: 'text.secondary',
          fontWeight: 'md',
        }),
      }}
      value={days}
      onChange={(_, value) => value && onChange(value)}
      renderValue={summary ? () => summary : undefined}
    >
      {includeToday && (
        <Option value={1} sx={{ minHeight: 44 }}>
          {t('common:calendar.today')}
        </Option>
      )}
      {PERIODS.map(count => (
        <Option key={count} value={count} sx={{ minHeight: 44 }}>
          {t('points:cards.period.lastDays', { count })}
          {!isPlus && isPlusHistoryWindow(count) && (
            <LockOutlined fontSize='small' />
          )}
        </Option>
      ))}
    </Select>
  )
}

export function MemberSelect({ members, onChange, personal = false, value }) {
  const { t } = useTranslation('history')
  const person = members.find(m => m.userId === value)
  if (members.length < 2 && (personal || !value)) return null
  const avatar = m => (
    <Avatar
      src={resolvePhotoURL(m.image)}
      alt=''
      sx={{ '--Avatar-size': '24px', fontSize: 12 }}
    >
      {m.displayName?.[0]}
    </Avatar>
  )
  return (
    <Select
      aria-label={personal ? t('points:summary.selectUser') : t('filter.user')}
      value={value ?? 'all'}
      onChange={(_, id) => onChange(id === 'all' ? null : id)}
      indicator={<KeyboardArrowDownRounded />}
      size='sm'
      variant={personal ? 'plain' : 'soft'}
      startDecorator={personal && person ? avatar(person) : undefined}
      sx={{
        minHeight: 44,
        minWidth: 0,
        maxWidth: personal ? '72vw' : '45%',
        ...(personal && {
          width: 'fit-content',
          marginInlineStart: -1,
          bgcolor: 'transparent',
        }),
        '& button': { minWidth: 0 },
      }}
      renderValue={() => (
        <Typography level='body-sm' noWrap>
          {person?.displayName ||
            (value
              ? t('activities.unknownMember')
              : t('chores:toolbar.everyone'))}
        </Typography>
      )}
    >
      {!personal && (
        <Option value='all' sx={{ minHeight: 44 }}>
          {t('chores:toolbar.everyone')}
        </Option>
      )}
      {members.map(m => (
        <Option key={m.userId} value={m.userId} sx={{ minHeight: 44 }}>
          {avatar(m)}
          {m.displayName}
        </Option>
      ))}
    </Select>
  )
}

MemberSelect.propTypes = {
  members: PropTypes.array.isRequired,
  value: PropTypes.number,
  onChange: PropTypes.func.isRequired,
  personal: PropTypes.bool,
}
PeriodSelect.propTypes = {
  days: PropTypes.number.isRequired,
  includeToday: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  summary: PropTypes.string,
}
