import { Check, PersonOutline, ThumbUpOutlined } from '@mui/icons-material'
import { Avatar, Box, Divider, Switch } from '@mui/joy'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../../contexts/LocalizationContext'
import { resolvePhotoURL } from '../../../../utils/Helpers'
import CompletionActionsSection from '../../CompletionActionsSection'
import { describeCompletion } from '../describeCompletion'
import ExampleSteps from './ExampleSteps'
import { Reveal, Row, Stepper } from './FormParts'
import FormSheet from './FormSheet'
import Tile from './Tile'
import ToggleGrid from './ToggleGrid'

const MAX_POINTS = 1000
const USUAL_POINTS = [5, 10, 20, 50, 100]
// More names than this are harder to read than "any admin or manager".
const MAX_NAMES = 3

const PersonTile = ({ icon, person }) => (
  <Tile>
    {person ? (
      <Avatar
        alt=''
        src={resolvePhotoURL(person.image) || undefined}
        sx={{
          // Its usual background is the tile's too.
          bgcolor: 'background.surface',
          fontSize: 14,
          height: 36,
          width: 36,
        }}
      >
        {person.displayName?.[0]?.toUpperCase()}
      </Avatar>
    ) : (
      icon
    )}
  </Tile>
)

/** Where a task goes between being marked done and counting as done. */
const ApprovalExample = ({ approvers, doer, points }) => {
  const { t } = useTranslation('chores')
  const step = name => ({
    label: t(`taskPage.completion.steps.${name}`),
    name,
  })
  return (
    <ExampleSteps
      title={t('taskPage.completion.steps.title')}
      steps={[
        {
          ...step('marked'),
          tile: <PersonTile icon={<PersonOutline />} person={doer} />,
        },
        {
          ...step('approved'),
          tile: (
            <PersonTile
              icon={<ThumbUpOutlined />}
              // One face would suggest that only they can.
              person={approvers.length === 1 ? approvers[0] : null}
            />
          ),
        },
        {
          ...step('done'),
          tile: (
            <Tile marked>
              {points > 0 ? (
                <>
                  <Box
                    component='span'
                    sx={{
                      color: 'text.primary',
                      fontSize: points < 1000 ? 'lg' : 'md',
                      fontWeight: 'lg',
                    }}
                  >
                    +{points}
                  </Box>
                  <span>
                    {t('taskPage.completion.pointsUnit', { count: points })}
                  </span>
                </>
              ) : (
                <Check sx={{ color: 'text.primary' }} />
              )}
            </Tile>
          ),
        },
      ]}
    >
      {t('taskPage.completion.ifRejected')}
    </ExampleSteps>
  )
}

/**
 * What finishing the task does: the points it gives, whether someone has to
 * approve it first, and the Things it changes. `people` are those who can see
 * the task.
 */
const CompletionSheet = ({ onClose, onSave, people, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const pointsId = useId()
  const approvalId = useId()
  const [points, setPoints] = useState(Math.max(0, task.points || 0))
  const [approval, setApproval] = useState(Boolean(task.requireApproval))
  const [actions, setActions] = useState(task.completionActions || [])
  const [actionsValid, setActionsValid] = useState(true)

  const approvers = people.filter(
    ({ isActive, role }) =>
      isActive !== false && (role === 'admin' || role === 'manager'),
  )
  const names = approvers.map(person => person.displayName).filter(Boolean)
  const canName = names.length > 0 && names.length <= MAX_NAMES

  return (
    <FormSheet
      title={t('taskPage.completion.title')}
      size='md'
      description={
        <Box
          component='span'
          role='status'
          sx={{
            color: 'text.primary',
            display: 'block',
            fontSize: 'md',
            fontWeight: 'md',
          }}
        >
          {describeCompletion({ points, requireApproval: approval }, t) ||
            t('taskPage.completion.rightAway')}
        </Box>
      }
      disabled={actions.length > 0 && !actionsValid}
      onClose={onClose}
      onDone={() => {
        onClose()
        onSave({
          completionActions: actions,
          points: points > 0 ? points : null,
          requireApproval: approval,
        })
      }}
    >
      <Row
        label={t('advancedOptions.points')}
        labelId={pointsId}
        hint={t('taskPage.completion.pointsHint')}
      >
        <Stepper
          inputWidth={48}
          labelId={pointsId}
          lessLabel={t('taskPage.completion.fewerPoints')}
          max={MAX_POINTS}
          min={0}
          moreLabel={t('taskPage.completion.morePoints')}
          value={points}
          onChange={value =>
            setPoints(Math.min(MAX_POINTS, Math.max(0, value)))
          }
        />
      </Row>
      <Box sx={{ pt: 1 }}>
        <ToggleGrid
          aria-label={t('taskPage.completion.usualPoints')}
          columns={USUAL_POINTS.length}
          options={USUAL_POINTS.map(value => ({ label: value, value }))}
          selected={[points]}
          // Tapping the chosen one again takes the points off.
          onToggle={value => setPoints(value === points ? 0 : value)}
        />
      </Box>

      <Divider sx={{ mb: 1, mt: 1.5 }} />

      <Row
        label={t('advancedOptions.requireApproval')}
        labelId={approvalId}
        hint={
          canName
            ? t('taskPage.completion.approvedBy', {
                names: new Intl.ListFormat(language, {
                  type: 'disjunction',
                }).format(names),
              })
            : t('taskPage.completion.approvalHint')
        }
      >
        <Switch
          checked={approval}
          onChange={event => setApproval(event.target.checked)}
          slotProps={{ input: { 'aria-labelledby': approvalId } }}
        />
      </Row>
      <Reveal open={approval}>
        <Box sx={{ pb: 1, pt: 0.5 }}>
          <ApprovalExample
            approvers={approvers}
            doer={people.find(({ userId }) => userId === task.assignedTo)}
            points={points}
          />
        </Box>
      </Reveal>

      <Divider sx={{ mb: 2, mt: 1 }} />

      <CompletionActionsSection
        actions={actions}
        onChange={setActions}
        onValidate={setActionsValid}
      />
    </FormSheet>
  )
}

export default CompletionSheet
