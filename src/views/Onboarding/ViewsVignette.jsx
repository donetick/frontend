import {
  CalendarMonth,
  FormatListBulleted,
  Repeat,
  ViewAgenda,
  ViewKanban,
  ViewWeek,
} from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { getPriorityColor } from '../../utils/Colors'
import {
  normalizeWeekStart,
  prefersReducedMotion,
  startOfWeek,
} from '../Chores/components/calendarUtils'
import { CheckCircle, EASE } from './OnboardingParts'
import { cardSx, LabelChip, Stage } from './OnboardingVignettes'

const VIEW_MS = 2400
const MOVE_MS = 620
const HEIGHT = 244

// Days are counted from Monday, which is also the picture's own today, so the
// tasks fit in one week whichever day it starts on.
const TASKS = [
  { key: 'trashDay', day: 0, priority: 2, repeats: 'everyMonday', tag: 'Home' },
  { key: 'dogMedicine', day: 0, priority: 1, repeats: 'daily', tag: 'Pets' },
  { key: 'waterBill', day: 2, priority: 1, repeats: 'monthly', tag: 'Bills' },
  {
    key: 'acFilter',
    day: 4,
    priority: 2,
    repeats: 'everyThreeMonths',
    tag: 'Home',
  },
]
const TAG_COLORS = { Bills: '#5c6bc0', Home: '#26a69a', Pets: '#ec407a' }

const CALENDAR_ROWS = 5
const CALENDAR_HEADER = 30
const CALENDAR_ROW = 42
// The week the tasks are in, of the ones the calendar shows.
const CALENDAR_WEEK = 1

const calendarSpot = (index, monday) => {
  const { day } = TASKS[index]
  // Tasks on the same day stack.
  const above = TASKS.slice(0, index).filter(task => task.day === day).length
  return {
    start: ((monday + day + 0.18) / 7) * 100,
    top: CALENDAR_HEADER + CALENDAR_ROW * CALENDAR_WEEK + 26 + above * 7,
    width: (0.64 / 7) * 100,
    height: 5,
  }
}

/**
 * Where each task sits in each view: `start` and `width` in percent, `top` and
 * `height` in pixels. In the order they are shown.
 */
const VIEWS = [
  {
    key: 'list',
    Icon: ViewAgenda,
    spots: [0, 63, 126, 189].map(top => ({
      start: 0,
      top,
      width: 100,
      height: 55,
    })),
  },
  {
    // The app's compact cards, grouped by due date.
    key: 'timeline',
    Icon: FormatListBulleted,
    // Inside the card's edge and clear of its round corners.
    spots: [28, 71, 146, 189].map(top => ({
      start: 3.5,
      top,
      width: 93,
      height: 40,
    })),
  },
  {
    key: 'week',
    Icon: ViewWeek,
    spots: [72, 116, 160, 204].map(top => ({
      start: 15,
      top,
      width: 85,
      height: 40,
    })),
  },
  {
    key: 'calendar',
    Icon: CalendarMonth,
    // The columns depend on the day the week starts, see calendarSpot.
    spots: null,
  },
  {
    key: 'board',
    Icon: ViewKanban,
    spots: [
      { start: 51.5 + 2, top: 56 },
      { start: 2, top: 56 },
      { start: 2, top: 116 },
      { start: 2, top: 176 },
    ].map(spot => ({ ...spot, width: 44.5, height: 54 })),
  },
]
// Boards belong to projects, so there the four cards are a project's tasks, in
// the same order. The first one is already done.
const PROJECT_TASKS = ['measureWalls', 'pickPaint', 'orderRug', 'hangShelves']
const DONE_ON_BOARD = 0

const stillWhenReduced = {
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
}

/** The view picker: icons, with the name of the one being shown. */
const ViewPills = ({ shown }) => {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        ...cardSx,
        borderRadius: '999px',
        display: 'flex',
        gap: 0.25,
        p: 0.5,
      }}
    >
      {VIEWS.map(({ Icon, key }) => {
        const isShown = key === shown
        return (
          <Box
            key={key}
            sx={{
              flex: `${isShown ? 1 : 0} 1 40px`,
              minWidth: 0,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 0.75,
              borderRadius: '999px',
              overflow: 'hidden',
              bgcolor: isShown ? 'primary.softBg' : 'transparent',
              color: isShown ? 'primary.softColor' : 'text.tertiary',
              '--Icon-color': 'currentColor',
              transition: `flex-grow 360ms ${EASE}, background-color 240ms ease`,
              '& svg': { fontSize: 18, flexShrink: 0 },
              ...stillWhenReduced,
            }}
          >
            <Icon />
            {isShown && (
              <Typography
                noWrap
                textColor='inherit'
                sx={{ fontSize: '0.8125rem', fontWeight: 600 }}
              >
                {t(`onboarding.views.${key}`)}
              </Typography>
            )}
          </Box>
        )
      })}
    </Box>
  )
}

/** What a view draws behind the tasks. Fades as the tasks move over it. */
const Scenery = ({ children, isShown, sx }) => (
  <Box
    sx={{
      position: 'absolute',
      inset: 0,
      opacity: isShown ? 1 : 0,
      transition: `opacity ${isShown ? 360 : 180}ms ease ${isShown ? 160 : 0}ms`,
      ...stillWhenReduced,
      ...sx,
    }}
  >
    {children}
  </Box>
)

const SmallLabel = ({ children, sx }) => (
  <Typography
    noWrap
    textColor='text.secondary'
    sx={{ fontSize: '0.6875rem', fontWeight: 600, ...sx }}
  >
    {children}
  </Typography>
)

const DayNumber = ({ children, isToday }) => (
  <Box
    sx={{
      width: 22,
      height: 22,
      mx: 'auto',
      borderRadius: '50%',
      display: 'grid',
      placeItems: 'center',
      fontSize: '0.75rem',
      fontWeight: isToday ? 700 : 500,
      bgcolor: isToday ? 'primary.softBg' : 'transparent',
      color: isToday ? 'primary.softColor' : 'text.primary',
    }}
  >
    {children}
  </Box>
)

const TimelineScenery = ({ isShown }) => {
  const { t } = useTranslation()
  return (
    <Scenery isShown={isShown} sx={{ ...cardSx, overflow: 'hidden' }}>
      <SmallLabel sx={{ position: 'absolute', top: 8, insetInlineStart: 14 }}>
        {t('onboarding.widget.today')}
      </SmallLabel>
      <SmallLabel sx={{ position: 'absolute', top: 126, insetInlineStart: 14 }}>
        {t('workspaceReady.later')}
      </SmallLabel>
    </Scenery>
  )
}

const WeekScenery = ({ days, isShown, monday }) => {
  const { fmt } = useLocalization()
  const { spots } = VIEWS.find(view => view.key === 'week')
  return (
    <Scenery isShown={isShown}>
      <Box
        sx={{
          ...cardSx,
          height: 62,
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          alignContent: 'center',
          gap: 0.25,
          textAlign: 'center',
        }}
      >
        {days.map((day, index) => (
          <SmallLabel key={index}>{fmt.date(day, 'dd')}</SmallLabel>
        ))}
        {days.map((day, index) => (
          <DayNumber key={index} isToday={index === monday}>
            {fmt.date(day, 'D')}
          </DayNumber>
        ))}
      </Box>
      {TASKS.map(
        (task, index) =>
          // One label for all the tasks of a day.
          TASKS[index - 1]?.day !== task.day && (
            <SmallLabel
              key={task.key}
              sx={{
                position: 'absolute',
                top: spots[index].top + 11,
                insetInlineStart: 0,
                width: '14%',
              }}
            >
              {fmt.date(days[monday + task.day], 'ddd')}
            </SmallLabel>
          ),
      )}
    </Scenery>
  )
}

const CalendarScenery = ({ days, isShown, monday }) => {
  const { fmt } = useLocalization()
  return (
    <Scenery isShown={isShown} sx={{ ...cardSx, overflow: 'hidden' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gridTemplateRows: `${CALENDAR_HEADER}px`,
          gridAutoRows: CALENDAR_ROW,
          textAlign: 'center',
        }}
      >
        {days.map((day, index) => (
          <SmallLabel key={index} sx={{ alignSelf: 'center' }}>
            {fmt.date(day, 'dd')}
          </SmallLabel>
        ))}
        {Array.from({ length: CALENDAR_ROWS * 7 }, (_, index) => {
          const offset = index - CALENDAR_WEEK * 7
          return (
            <DayNumber key={index} isToday={offset === monday}>
              {fmt.date(days[0].clone().add(offset, 'days'), 'D')}
            </DayNumber>
          )
        })}
      </Box>
    </Scenery>
  )
}

const BoardScenery = ({ isShown }) => {
  const { t } = useTranslation()
  return (
    <Scenery
      isShown={isShown}
      sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
    >
      <Typography
        noWrap
        level='title-sm'
        sx={{ height: 20, px: 0.5, fontSize: '0.8125rem', fontWeight: 700 }}
      >
        {t('onboarding.views.project')}
      </Typography>
      <Box sx={{ flex: 1, display: 'flex', justifyContent: 'space-between' }}>
        {['views.toDo', 'turns.completed'].map(column => (
          <Box
            key={column}
            sx={{
              ...cardSx,
              width: '48.5%',
              px: 1.25,
              pt: 0.875,
              boxShadow: 'none',
              bgcolor: 'background.level1',
            }}
          >
            <SmallLabel>{t(`onboarding.${column}`)}</SmallLabel>
          </Box>
        ))}
      </Box>
    </Scenery>
  )
}

const Task = ({ projectTask, spot, task, view }) => {
  const { t } = useTranslation()
  const isCalendar = view === 'calendar'
  const isBoard = view === 'board'
  const isFlat = view === 'timeline'
  const hasLabel = view === 'list' || isFlat
  const color = getPriorityColor(task.priority)
  return (
    <Box
      sx={{
        position: 'absolute',
        insetInlineStart: `${spot.start}%`,
        top: spot.top,
        width: `${spot.width}%`,
        height: spot.height,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: isFlat || isCalendar ? 'transparent' : 'divider',
        borderRadius: isCalendar ? 3 : isFlat ? 0 : 14,
        bgcolor: isCalendar ? color : 'background.surface',
        boxShadow: isFlat || isCalendar ? 'none' : 'sm',
        transitionProperty:
          'inset-inline-start, top, width, height, border-radius, border-color, background-color, box-shadow',
        transitionDuration: `${MOVE_MS}ms`,
        transitionTimingFunction: EASE,
        '&::before': {
          content: '""',
          position: 'absolute',
          insetInlineStart: 0,
          top: 0,
          bottom: 0,
          width: isFlat ? '3px' : '4px',
          bgcolor: color,
        },
        ...stillWhenReduced,
      }}
    >
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          paddingInlineStart: isBoard ? '10px' : '14px',
          paddingInlineEnd: '8px',
          opacity: isCalendar ? 0 : 1,
          transition: `opacity ${isCalendar ? 120 : 320}ms ease ${isCalendar ? 0 : 160}ms`,
          ...stillWhenReduced,
        }}
      >
        <CheckCircle isChecked={isBoard && task === TASKS[DONE_ON_BOARD]} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            // A new name fades in rather than changing under the reader.
            key={isBoard ? 'project' : 'home'}
            level='title-sm'
            sx={{
              animation: 'taskNameIn 320ms ease',
              '@keyframes taskNameIn': { from: { opacity: 0 } },
              fontSize: '0.8125rem',
              fontWeight: 600,
              lineHeight: 1.3,
              ...(isBoard
                ? {
                    display: '-webkit-box',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: 2,
                    overflow: 'hidden',
                  }
                : {
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }),
            }}
          >
            {isBoard
              ? t(`onboarding.views.${projectTask}`)
              : t(`onboarding.things.${task.key}`)}
          </Typography>
          {hasLabel && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.375 }}>
              <Repeat sx={{ fontSize: 12, color: 'text.tertiary' }} />
              <Typography
                noWrap
                level='body-xs'
                sx={{ color: 'text.tertiary', fontSize: '0.6875rem' }}
              >
                {t(`onboarding.things.${task.repeats}`)}
              </Typography>
            </Box>
          )}
        </Box>
        {hasLabel && (
          <LabelChip
            color={TAG_COLORS[task.tag]}
            label={t(`onboarding.things.tag${task.tag}`)}
            sx={{ alignSelf: 'center', flexShrink: 0, px: 0.875 }}
          />
        )}
      </Box>
    </Box>
  )
}

/**
 * The same four tasks, rearranged into each view in turn: it is one list that
 * can be looked at in different ways, not five features to learn. Only the
 * board, which needs a project, gives the cards other names. Moves only
 * while its slide is the one on screen. With reduced motion it stays on the
 * list.
 */
export const ViewsVignette = ({ isActive }) => {
  const { firstDayOfWeek } = useLocalization()
  const [shownIndex, setShownIndex] = useState(0)

  useEffect(() => {
    if (!isActive || prefersReducedMotion()) return undefined
    const timer = setInterval(
      () => setShownIndex(index => (index + 1) % VIEWS.length),
      VIEW_MS,
    )
    return () => clearInterval(timer)
  }, [isActive])

  const { key: view, spots } = VIEWS[shownIndex]
  const firstDay = normalizeWeekStart(firstDayOfWeek)
  const monday = (1 - firstDay + 7) % 7
  const weekStart = startOfWeek(new Date(), firstDay)
  const days = Array.from({ length: 7 }, (_, index) =>
    weekStart.clone().add(index, 'days'),
  )

  return (
    <Stage
      sx={{
        // Leaves room for the copy and the buttons on a small phone.
        '@media (max-height: 700px)': { zoom: 0.82 },
        '@media (max-height: 600px)': { zoom: 0.78 },
      }}
    >
      <ViewPills shown={view} />
      <Box sx={{ height: HEIGHT }}>
        <TimelineScenery isShown={view === 'timeline'} />
        <WeekScenery days={days} isShown={view === 'week'} monday={monday} />
        <CalendarScenery
          days={days}
          isShown={view === 'calendar'}
          monday={monday}
        />
        <BoardScenery isShown={view === 'board'} />
        {TASKS.map((task, index) => (
          <Task
            key={task.key}
            projectTask={PROJECT_TASKS[index]}
            spot={spots?.[index] ?? calendarSpot(index, monday)}
            task={task}
            view={view}
          />
        ))}
      </Box>
    </Stage>
  )
}
