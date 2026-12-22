import { Avatar, Box, Button, Typography } from '@mui/joy'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useCircleMembers } from '../../queries/UserQueries'
import { resolvePhotoURL } from '../../utils/Helpers'
import { isOverdue } from '../../utils/TaskDates'
import PanelRow from '../Chores/components/PanelRow'
import CalendarMonthly from './CalendarMonthly'

// A busy day must not push the rest of the panel out of reach.
const DAY_LIMIT = 5

const getDotColor = chore =>
  isOverdue(chore)
    ? 'var(--joy-palette-danger-solidBg)'
    : 'var(--joy-palette-neutral-400)'

// One late task is enough to turn a busy day's line red.
const getLineColor = dayChores =>
  getDotColor(dayChores.find(chore => isOverdue(chore)) || dayChores[0])

/** The month at a glance. Picking a day lists its tasks underneath. */
const CalendarCard = ({ chores }) => {
  const { t } = useTranslation('chores')
  const { fmt } = useLocalization()
  const navigate = useNavigate()
  const { data: membersData } = useCircleMembers()
  const [selectedDate, setSelectedDate] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const dayChores = useMemo(() => {
    if (!selectedDate) return []
    const day = selectedDate.toDateString()
    return chores
      .filter(
        chore =>
          chore.nextDueDate &&
          new Date(chore.nextDueDate).toDateString() === day,
      )
      .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate))
  }, [chores, selectedDate])

  const selectDate = date => {
    setShowAll(false)
    // Picking the same day again closes it.
    setSelectedDate(current =>
      current?.toDateString() === date.toDateString() ? null : date,
    )
  }

  return (
    <Box
      component='section'
      aria-label={t('calendarCard.title')}
      sx={{ mt: 3 }}
    >
      <CalendarMonthly
        chores={chores}
        getDotColor={getDotColor}
        getLineColor={getLineColor}
        value={selectedDate}
        onDateChange={selectDate}
      />
      {selectedDate && (
        <Box aria-live='polite' sx={{ mt: 1.5 }}>
          <Typography component='h3' level='title-sm'>
            {fmt.date(selectedDate)}
          </Typography>
          {dayChores.length === 0 && (
            <Typography
              level='body-sm'
              sx={{ color: 'text.secondary', py: 0.75 }}
            >
              {t('calendarCard.emptyDay')}
            </Typography>
          )}
          <Box component='ul' sx={{ m: 0, p: 0 }}>
            {dayChores.slice(0, showAll ? undefined : DAY_LIMIT).map(chore => {
              const person = membersData?.res?.find(
                member => member.userId === chore.assignedTo,
              )
              const name = person?.displayName || person?.name
              return (
                <PanelRow
                  key={chore.id}
                  primary={chore.name}
                  secondary={[fmt.time(chore.nextDueDate), name]
                    .filter(Boolean)
                    .join(' · ')}
                  trailing={
                    name && (
                      <Avatar
                        aria-hidden
                        alt=''
                        src={resolvePhotoURL(person.image) || undefined}
                        sx={{ fontSize: 12, height: 24, width: 24 }}
                      >
                        {name[0].toUpperCase()}
                      </Avatar>
                    )
                  }
                  onClick={() => navigate(`/chores/${chore.id}`)}
                />
              )
            })}
          </Box>
          {!showAll && dayChores.length > DAY_LIMIT && (
            <Button
              size='sm'
              variant='plain'
              onClick={() => setShowAll(true)}
              sx={{ mx: -1, px: 1 }}
            >
              {t('calendarCard.showMore', {
                count: dayChores.length - DAY_LIMIT,
              })}
            </Button>
          )}
        </Box>
      )}
    </Box>
  )
}

export default CalendarCard
