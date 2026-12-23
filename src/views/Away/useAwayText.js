import moment from 'moment'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useAwayPeriods } from '../../queries/AwayQueries'
import { isAwayNow, onHoldReturnDate } from '../../utils/Away'

/** Every sentence about being away, so all screens word it the same. */
export const useAwayText = () => {
  const { t } = useTranslation('common')
  const { language } = useLocalization()

  // Civil dates: read as local days, never shifted by a timezone.
  const day = (date, options) => {
    const value = moment(date)
    // Without a year, a date reads as the next one there is.
    const isFar = Math.abs(value.diff(moment(), 'months')) >= 11
    return new Intl.DateTimeFormat(language, {
      day: 'numeric',
      month: 'short',
      ...(isFar && { year: 'numeric' }),
      ...options,
    }).format(value.toDate())
  }

  return {
    day,
    /** "Away until Jan 4", for beside someone's name. */
    status: period => {
      if (isAwayNow(period)) {
        return period.returnDate
          ? t('away.awayUntil', { date: day(period.returnDate) })
          : t('away.title')
      }
      return period.returnDate
        ? t('away.awayFromUntil', {
            from: day(period.startDate),
            until: day(period.returnDate),
          })
        : t('away.awayFrom', { date: day(period.startDate) })
    },
    /** A full sentence. Without a name it is about the reader. */
    line: (period, name) => {
      if (!isAwayNow(period)) {
        const date = day(period.startDate)
        return name
          ? t('away.line.nameFrom', { date, name })
          : t('away.awayFrom', { date })
      }
      if (!period.returnDate) {
        return name ? t('away.line.nameOpen', { name }) : t('away.line.youOpen')
      }
      const date = day(period.returnDate)
      return name
        ? t('away.line.nameUntil', { date, name })
        : t('away.line.youUntil', { date })
    },
  }
}

/** "On hold until Jan 4", or just "On hold" when nobody knows yet. */
export const useOnHoldText = chore => {
  const { t } = useTranslation('common')
  const { day } = useAwayText()
  const { periods } = useAwayPeriods()
  if (!chore?.onHold) return null
  const date = onHoldReturnDate(chore, periods)
  // A copy from before they were back shouldn't promise a day gone by.
  const isPast = date && moment(date).isBefore(moment(), 'day')
  return date && !isPast
    ? t('away.onHoldUntil', { date: day(date) })
    : t('away.onHold')
}
