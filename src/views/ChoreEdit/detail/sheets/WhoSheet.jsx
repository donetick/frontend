import { Group, Groups } from '@mui/icons-material'
import { Avatar, Box, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAwayPeriods } from '../../../../queries/AwayQueries'
import {
  canConfigureHandOff,
  isRepeatingFrequency,
  normalizeAssignStrategy,
} from '../../../../utils/AssignmentRotation'
import { resolvePhotoURL } from '../../../../utils/Helpers'
import { useAwayText } from '../../../Away/useAwayText'
import AssigneeRoster from '../../../components/AssigneeRoster'
import AssignmentRotationFields from '../../../components/AssignmentRotationFields'
import InvitePeople from '../../../components/InvitePeople'
import ChoiceSheet from './ChoiceSheet'
import FormSheet from './FormSheet'
import Pills from './Pills'

const ANYONE = 'anyone'
const SEVERAL = 'several'
const STRATEGIES = [
  'round_robin',
  'random_except_last_assigned',
  'least_completed',
  'keep_last_assigned',
]
// Older tasks can still hold these; they stay selectable only there.
const LEGACY_STRATEGIES = ['least_assigned', 'no_assignee']

const SharedTask = ({ onBack, onClose, onSave, people, task }) => {
  const { t } = useTranslation('chores')
  const repeats = isRepeatingFrequency(task.frequencyType)
  const alreadyShared = task.assignees?.length > 1
  const [assignees, setAssignees] = useState(() =>
    // With only two people to choose from, several means both.
    !alreadyShared && people.length === 2
      ? people.map(({ userId }) => ({ userId }))
      : task.assignees || [],
  )
  const [assignedTo, setAssignedTo] = useState(task.assignedTo ?? null)
  const [rotation, setRotation] = useState(task.assignmentRotation ?? null)
  const saved = normalizeAssignStrategy(task.assignStrategy)
  const [strategy, setStrategy] = useState(
    alreadyShared ? saved : repeats ? 'round_robin' : 'keep_last_assigned',
  )

  const shared = assignees.length > 1
  const holder = assignees.some(person => person.userId === assignedTo)
    ? assignedTo
    : (assignees[0]?.userId ?? null)
  const hasHolder = shared && strategy !== 'no_assignee'

  return (
    <FormSheet
      title={t('taskPage.who.several')}
      size='md'
      disabled={assignees.length === 0}
      tertiary={{ label: t('taskPage.who.onePerson'), onClick: onBack }}
      onClose={onClose}
      onDone={() => {
        onClose()
        onSave({
          assignees,
          assignedTo: strategy === 'no_assignee' ? null : holder,
          assignmentRotation: rotation,
          assignStrategy: strategy,
        })
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <AssigneeRoster
          assignedTo={holder}
          orderable={hasHolder && repeats && strategy === 'round_robin'}
          people={people}
          poolLabel={t('taskPage.who.addPeople')}
          restLabel={t('taskPage.who.alsoThem')}
          rotation={rotation}
          selected={assignees}
          showNow={hasHolder}
          onAssignedToChange={setAssignedTo}
          onRotationChange={setRotation}
          onSelectedChange={setAssignees}
        />
        {shared && repeats && (
          <Box>
            <Typography level='title-sm' sx={{ mb: 1 }}>
              {t('taskPage.who.nextTime')}
            </Typography>
            <Pills
              aria-label={t('taskPage.who.nextTime')}
              value={strategy}
              options={[
                ...STRATEGIES,
                ...LEGACY_STRATEGIES.filter(value => value === saved),
              ].map(value => ({
                label: t(`taskPage.who.strategy.${value}`),
                value,
              }))}
              onChange={setStrategy}
            />
            {(STRATEGIES.includes(strategy) ||
              LEGACY_STRATEGIES.includes(strategy)) && (
              <Typography
                level='body-sm'
                sx={{ color: 'text.secondary', mt: 1 }}
              >
                {t(`assignmentRotation.strategyHint.${strategy}`)}
              </Typography>
            )}
          </Box>
        )}
        {canConfigureHandOff(strategy, task.frequencyType, assignees) && (
          <Box sx={{ display: 'grid', gap: 2 }}>
            <AssignmentRotationFields
              assignees={assignees}
              people={people}
              showHandOff
              showOrder={false}
              strategy={strategy}
              value={rotation}
              onChange={setRotation}
            />
          </Box>
        )}
      </Box>
    </FormSheet>
  )
}

/**
 * Who does it. One person or anyone is a single tap. Sharing it between
 * several people opens the rest: who has it now and who gets it next.
 */
const WhoSheet = ({
  currentUserId,
  onClose,
  onSave,
  people,
  projectIsPrivate,
  startShared = false,
  task,
}) => {
  const { t } = useTranslation('chores')
  const { awayNow } = useAwayPeriods()
  const { status } = useAwayText()
  const [several, setSeveral] = useState(
    startShared || task.assignees?.length > 1,
  )

  if (several) {
    return (
      <SharedTask
        people={people}
        task={task}
        onBack={() => setSeveral(false)}
        onClose={onClose}
        onSave={onSave}
      />
    )
  }

  const current =
    task.assignees?.length > 1
      ? undefined
      : task.assignees?.length === 1
        ? task.assignees[0].userId
        : ANYONE

  const select = choice =>
    onSave(
      choice === ANYONE
        ? {
            assignees: [],
            assignedTo: null,
            assignmentRotation: null,
            assignStrategy: 'no_assignee',
            // Whoever picks it up has to be able to see it.
            isPrivate: projectIsPrivate ? Boolean(task.isPrivate) : false,
          }
        : {
            assignees: [{ userId: choice }],
            assignedTo: choice,
            assignmentRotation: null,
            assignStrategy: 'keep_last_assigned',
          },
    )

  return (
    <ChoiceSheet
      title={t('taskPage.who.title')}
      value={current}
      footer={
        <>
          {people.length > 1 && (
            <Typography level='body-sm' sx={{ mb: 1 }}>
              {t('taskPage.who.singleHint')}
            </Typography>
          )}
          {!projectIsPrivate && <InvitePeople />}
        </>
      }
      onClose={onClose}
      onSelect={select}
      options={[
        ...people.map(person => {
          const away = awayNow(person.userId)
          return {
            description: away ? status(away) : undefined,
            icon: (
              <Avatar
                size='sm'
                alt=''
                src={resolvePhotoURL(person.image) || undefined}
              >
                {person.displayName?.[0]?.toUpperCase()}
              </Avatar>
            ),
            label:
              person.userId === currentUserId
                ? t('choreView.you', { name: person.displayName })
                : person.displayName,
            value: person.userId,
          }
        }),
        {
          description: t('taskPage.who.anyoneHint'),
          icon: <Group />,
          label: t('taskEditor.assignMode.anyone'),
          value: ANYONE,
        },
        ...(people.length > 1
          ? [
              {
                description: t(
                  isRepeatingFrequency(task.frequencyType)
                    ? 'taskPage.who.severalHint'
                    : 'taskPage.who.severalOnceHint',
                ),
                icon: <Groups />,
                label: t('taskPage.who.several'),
                onClick: () => setSeveral(true),
                value: SEVERAL,
              },
            ]
          : []),
      ]}
    />
  )
}

export default WhoSheet
