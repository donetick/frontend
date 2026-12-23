import { Avatar, Box, Typography } from '@mui/joy'
import moment from 'moment'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { findAway } from '../../utils/Away'
import { resolvePhotoURL } from '../../utils/Helpers'
import Pills from '../ChoreEdit/detail/sheets/Pills'
import { dayKey } from '../Chores/components/calendarUtils'
import DueCalendar from '../components/DueCalendar'
import { useAwayText } from './useAwayText'

export const START = 'start'
export const RETURN = 'return'
const NOT_SURE = 'notSure'

/** One end of the trip. The pressed one is what the calendar sets. */
const DateField = ({ isActive, label, onClick, value }) => (
  <Box
    component='button'
    type='button'
    aria-pressed={isActive}
    disabled={!onClick}
    onClick={onClick}
    sx={{
      bgcolor: 'neutral.softBg',
      border: 0,
      borderRadius: 'md',
      boxShadow: isActive
        ? 'inset 0 0 0 1.5px var(--joy-palette-primary-500)'
        : 'none',
      color: 'text.primary',
      cursor: 'pointer',
      flex: 1,
      font: 'inherit',
      minHeight: 60,
      minWidth: 0,
      px: 1.5,
      py: 1,
      textAlign: 'start',
      '&:disabled': { cursor: 'default' },
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: 'focusVisible',
        outlineOffset: 2,
      },
    }}
  >
    <Typography
      component='span'
      level='body-xs'
      sx={{ color: 'text.secondary', display: 'block' }}
    >
      {label}
    </Typography>
    <Typography component='span' level='title-sm' sx={{ display: 'block' }}>
      {value}
    </Typography>
  </Box>
)

/** Who is leaving, and between which days. */
const AwayDates = ({
  canChangeStart,
  field,
  meId,
  onFieldChange,
  onReturnDateChange,
  onStartDateChange,
  onUserIdsChange,
  people,
  periods,
  returnDate,
  startDate,
  userIds,
}) => {
  const { t } = useTranslation('common')
  const { day } = useAwayText()
  const whoId = useId()

  const today = dayKey(moment())
  const dayAfterStart = dayKey(moment(startDate).add(1, 'day'))
  // The first day back is still ahead, even when they left a while ago.
  const tomorrow = dayKey(moment().add(1, 'day'))
  const earliestReturn = dayAfterStart > tomorrow ? dayAfterStart : tomorrow
  const named = date => day(date, { weekday: 'short' })

  return (
    // Pills are a finger tall here, like everything else on the sheet.
    <Box sx={{ display: 'grid', gap: 2, '& li': { minHeight: 44 } }}>
      {people.length > 1 && (
        <Box>
          <Typography id={whoId} level='title-sm' sx={{ mb: 1 }}>
            {t('away.setUp.who')}
          </Typography>
          <Pills
            aria-label={t('away.setUp.who')}
            options={people.map(person => {
              const name =
                person.userId === meId ? t('away.you') : person.displayName
              const isSet = Boolean(findAway(periods, person.userId))
              return {
                disabled: isSet,
                icon: (
                  <Avatar
                    alt=''
                    src={resolvePhotoURL(person.image) || undefined}
                    sx={{ fontSize: 11, height: 22, width: 22 }}
                  >
                    {person.displayName?.[0]?.toUpperCase()}
                  </Avatar>
                ),
                label: isSet ? t('away.setUp.whoAway', { name }) : name,
                selected: userIds.includes(person.userId),
                value: person.userId,
              }
            })}
            onChange={id =>
              onUserIdsChange(
                userIds.includes(id)
                  ? userIds.filter(userId => userId !== id)
                  : [...userIds, id],
              )
            }
          />
        </Box>
      )}

      <Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <DateField
            isActive={field === START}
            label={t('away.setUp.leaving')}
            value={named(startDate)}
            onClick={canChangeStart ? () => onFieldChange(START) : undefined}
          />
          <DateField
            isActive={field === RETURN}
            label={t('away.setUp.firstDayBack')}
            value={
              returnDate
                ? named(returnDate)
                : returnDate === null
                  ? t('away.setUp.notSure')
                  : t('away.setUp.pickDay')
            }
            onClick={() => onFieldChange(RETURN)}
          />
        </Box>
        <Box sx={{ mt: 1 }}>
          {field === START ? (
            <DueCalendar
              key={START}
              min={today}
              value={startDate}
              onChange={onStartDateChange}
            />
          ) : (
            <>
              <DueCalendar
                key={RETURN}
                min={earliestReturn}
                // Opens where the trip starts until there is a day to show.
                openAt={startDate}
                value={returnDate ?? null}
                onChange={onReturnDateChange}
              />
              <Box sx={{ mt: 1 }}>
                <Pills
                  aria-label={t('away.setUp.firstDayBack')}
                  options={[
                    {
                      label: t('away.setUp.notSure'),
                      selected: returnDate === null,
                      value: NOT_SURE,
                    },
                  ]}
                  onChange={() =>
                    onReturnDateChange(returnDate === null ? undefined : null)
                  }
                />
              </Box>
            </>
          )}
        </Box>
      </Box>
    </Box>
  )
}

export default AwayDates
