import { Typography } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  awayErrorKey,
  useAwayPeople,
  useAwayPeriods,
  useSaveAway,
} from '../../queries/AwayQueries'
import { useNotification } from '../../service/NotificationProvider'
import { findAway, isAwayNow } from '../../utils/Away'
import { detectTimezone } from '../../utils/timezone'
import { SheetSummary } from '../ChoreEdit/detail/sheets/FormParts'
import FormSheet from '../ChoreEdit/detail/sheets/FormSheet'
import { dayKey } from '../Chores/components/calendarUtils'
import AwayDates, { RETURN, START } from './AwayDates'

/** Setting who is away and when. Give `period` to change one. */
const AwaySheet = ({ onClose, period }) => {
  const { t } = useTranslation('common')
  const { showError, showSuccess } = useNotification()
  const { periods } = useAwayPeriods()
  const { isAlone, meId, members, people } = useAwayPeople()
  const saveAway = useSaveAway()

  // Decided once: a period starting mid-edit must not rearrange the form.
  const [hasStarted] = useState(() => Boolean(period && isAwayNow(period)))
  const [field, setField] = useState(hasStarted ? RETURN : START)
  const [userIds, setUserIds] = useState(() => {
    if (period) return [period.userId]
    return findAway(periods, meId) ? [] : [meId]
  })
  const [startDate, setStartDate] = useState(
    period?.startDate ?? dayKey(moment()),
  )
  // undefined until answered; null is an answer: not sure yet.
  const [returnDate, setReturnDate] = useState(period?.returnDate)
  const [isRefused, setIsRefused] = useState(false)

  const isMe = userIds.length === 1 && userIds[0] === meId
  const name =
    !isMe && userIds.length === 1
      ? members.find(member => member.userId === userIds[0])?.displayName
      : undefined

  const getMissing = () => {
    if (userIds.length === 0) return t('away.setUp.needsWho')
    if (returnDate !== undefined) return null
    return isMe ? t('away.setUp.needsBack') : t('away.setUp.nameNeedsBack')
  }
  const missing = getMissing()

  const getStatus = () => {
    if (missing) return missing
    if (returnDate) {
      return t('away.setUp.days', {
        count: moment(returnDate).diff(moment(startDate), 'days'),
      })
    }
    return isMe ? t('away.setUp.notSureHint') : t('away.setUp.nameNotSureHint')
  }

  const getTitle = () => {
    if (period) {
      return name
        ? t('away.setUp.nameEditTitle', { name })
        : t('away.setUp.editTitle')
    }
    return isMe || isAlone ? t('away.setUp.title') : t('away.setUp.addTitle')
  }

  const save = () => {
    setIsRefused(Boolean(missing))
    if (missing) {
      if (userIds.length > 0) setField(RETURN)
      return
    }
    saveAway.mutate(
      {
        ...(period ? { id: period.id } : { userIds }),
        returnDate,
        startDate,
        // Dates already set belong to the timezone they were set in.
        timezone: period?.timezone ?? detectTimezone() ?? 'UTC',
      },
      {
        onError: error =>
          showError({ message: t(`away.errors.${awayErrorKey(error)}`) }),
        onSuccess: () => {
          onClose()
          showSuccess({ message: t('away.saved') })
        },
      },
    )
  }

  return (
    <FormSheet
      title={getTitle()}
      description={
        <SheetSummary
          isAlert={isRefused && Boolean(missing)}
          isMissing={Boolean(missing)}
        >
          {getStatus()}
        </SheetSummary>
      }
      loading={saveAway.isPending}
      onClose={onClose}
      onDone={save}
    >
      <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 2 }}>
        {isAlone
          ? t('away.effect.alone')
          : isMe
            ? t('away.effect.you')
            : t('away.effect.others')}
      </Typography>
      <AwayDates
        canChangeStart={!hasStarted}
        field={field}
        meId={meId}
        people={period ? [] : people}
        periods={periods}
        returnDate={returnDate}
        startDate={startDate}
        userIds={userIds}
        onFieldChange={setField}
        onReturnDateChange={setReturnDate}
        onStartDateChange={date => {
          setStartDate(date)
          // You can't be back before you leave.
          if (returnDate && returnDate <= date) setReturnDate(undefined)
        }}
        onUserIdsChange={setUserIds}
      />
    </FormSheet>
  )
}

export default AwaySheet
