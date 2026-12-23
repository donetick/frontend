import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  awayErrorKey,
  useAwayPeople,
  useAwayPeriods,
  useAwayPreview,
  useSaveAway,
} from '../../queries/AwayQueries'
import { useNotification } from '../../service/NotificationProvider'
import {
  applyChoices,
  choicesFromPeriod,
  choicesToSave,
  findAway,
  isAwayNow,
  setChoice,
} from '../../utils/Away'
import { detectTimezone } from '../../utils/timezone'
import { SheetSummary } from '../ChoreEdit/detail/sheets/FormParts'
import FormSheet from '../ChoreEdit/detail/sheets/FormSheet'
import { dayKey } from '../Chores/components/calendarUtils'
import AwayDates, { RETURN, START } from './AwayDates'
import AwayReview from './AwayReview'
import OutcomeSheet from './OutcomeSheet'
import { useReviewSummary } from './useReviewSummary'

/**
 * Setting time away in two steps: who and when, then what happens to the tasks
 * due in that time. Give `period` to change one. Nothing is saved until the end,
 * and choices survive going back to fix a date.
 */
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
  const [choices, setChoices] = useState(() => choicesFromPeriod(period))
  const [isReviewing, setIsReviewing] = useState(false)
  const [isRefused, setIsRefused] = useState(false)
  const [openTask, setOpenTask] = useState(null)

  const request = {
    userIds,
    startDate,
    returnDate: returnDate ?? null,
    // Dates already set belong to the timezone they were set in.
    timezone: period?.timezone ?? detectTimezone() ?? 'UTC',
    ...(period && { awayId: period.id }),
  }
  const preview = useAwayPreview(request, { enabled: isReviewing })
  const listed = preview.data?.tasks ?? []
  const tasks = applyChoices(listed, choices)
  const summary = useReviewSummary(tasks, meId, members)

  const isMe = userIds.length === 1 && userIds[0] === meId
  const nameOf = id =>
    members.find(member => member.userId === id)?.displayName ?? ''
  const name = !isMe && userIds.length === 1 ? nameOf(userIds[0]) : undefined

  if (!isReviewing) {
    const missing =
      userIds.length === 0
        ? t('away.setUp.needsWho')
        : returnDate === undefined
          ? isMe
            ? t('away.setUp.needsBack')
            : t('away.setUp.nameNeedsBack')
          : null
    const days = returnDate
      ? moment(returnDate).diff(moment(startDate), 'days')
      : 0
    const status =
      missing ??
      (returnDate
        ? t('away.setUp.days', { count: days })
        : isMe
          ? t('away.setUp.notSureHint')
          : t('away.setUp.nameNotSureHint'))
    const title = !period
      ? isMe || isAlone
        ? t('away.setUp.title')
        : t('away.setUp.addTitle')
      : name
        ? t('away.setUp.nameEditTitle', { name })
        : t('away.setUp.editTitle')

    return (
      <FormSheet
        title={title}
        description={
          <SheetSummary
            isAlert={isRefused && Boolean(missing)}
            isMissing={Boolean(missing)}
          >
            {status}
          </SheetSummary>
        }
        doneLabel={t('away.setUp.next')}
        onClose={onClose}
        onDone={() => {
          setIsRefused(Boolean(missing))
          if (!missing) setIsReviewing(true)
          else if (userIds.length > 0) setField(RETURN)
        }}
      >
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

  const save = () =>
    saveAway.mutate(
      {
        ...(period ? { id: period.id } : { userIds }),
        choices: choicesToSave(listed, choices, period),
        returnDate: request.returnDate,
        startDate,
        timezone: request.timezone,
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

  return (
    <>
      <FormSheet
        title={
          isMe
            ? t('away.review.title')
            : name
              ? t('away.review.nameTitle', { name })
              : t('away.review.severalTitle')
        }
        size='md'
        description={
          <SheetSummary isMissing={!preview.data}>
            {preview.isPending
              ? t('away.review.loading')
              : preview.isError
                ? t('away.review.failed')
                : summary ||
                  (preview.data.hiddenCount > 0
                    ? t('away.review.nothingVisible')
                    : isMe
                      ? t('away.review.nothing')
                      : t('away.review.nameNothing'))}
          </SheetSummary>
        }
        disabled={!preview.data}
        loading={saveAway.isPending}
        onBack={() => setIsReviewing(false)}
        onClose={onClose}
        onDone={save}
      >
        <AwayReview
          error={preview.error}
          hiddenCount={preview.data?.hiddenCount ?? 0}
          isLoading={preview.isPending}
          isOpenEnded={returnDate === null}
          meId={meId}
          nameOf={nameOf}
          tasks={tasks}
          userIds={userIds}
          onOpen={setOpenTask}
          onRetry={preview.refetch}
        />
      </FormSheet>
      {openTask && (
        <OutcomeSheet
          meId={meId}
          members={members}
          task={openTask}
          onClose={() => setOpenTask(null)}
          onSelect={outcome =>
            setChoices(current => setChoice(current, openTask, outcome))
          }
        />
      )}
    </>
  )
}

export default AwaySheet
