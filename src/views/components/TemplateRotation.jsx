import { SyncAlt } from '@mui/icons-material'
import { Box, Checkbox } from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  reconcileRotationOrder,
  rotateToCurrent,
} from '../../utils/AssignmentRotation'
import DetailRow from '../ChoreEdit/detail/DetailRow'
import WhoSheet from '../ChoreEdit/detail/sheets/WhoSheet'
import { RotationSummary } from './AssignmentRotationFields'

export default function TemplateRotation({
  canSplit,
  onChange,
  onSpread,
  people,
  spread,
  target,
  userId,
}) {
  const { t } = useTranslation('chores')
  const [open, setOpen] = useState(false)
  const shared = target.assignees.length > 1
  const active = target.assignStrategy === 'round_robin' && shared
  const names = rotateToCurrent(
    reconcileRotationOrder(target.assignmentRotation?.order, target.assignees),
    target.assignedTo,
  )
    .map(userId => people.find(person => person.userId === userId)?.displayName)
    .filter(Boolean)
  const label = t('taskPage.who.strategy.round_robin')
  return (
    <Box>
      <Box component='ul' sx={{ p: 0, m: 0 }}>
        <DetailRow
          icon={<SyncAlt />}
          primary={
            active
              ? t('templateLibrary.rotation', { names: names.join(', ') })
              : shared
                ? t(`taskPage.who.strategy.${target.assignStrategy}`)
                : label
          }
          secondary={
            active
              ? null
              : shared
                ? names.join(', ')
                : t('templateLibrary.turnsHint')
          }
          actionLabel={label}
          onClick={() => setOpen(true)}
        />
      </Box>
      {active && (
        <Box sx={{ paddingInlineStart: '40px' }}>
          <RotationSummary
            strategy={target.assignStrategy}
            value={target.assignmentRotation}
          />
          {canSplit && (
            <Box
              sx={{
                position: 'relative',
                minHeight: 44,
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Checkbox
                overlay
                size='sm'
                checked={spread}
                label={t('templateLibrary.splitFirst')}
                onChange={event => onSpread(event.target.checked)}
              />
            </Box>
          )}
        </Box>
      )}
      {open && (
        <WhoSheet
          startShared
          people={people}
          currentUserId={userId}
          projectIsPrivate={target.isPrivate}
          task={target}
          onSave={change => onChange({ ...target, ...change })}
          onClose={() => setOpen(false)}
        />
      )}
    </Box>
  )
}

TemplateRotation.propTypes = {
  canSplit: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
  onSpread: PropTypes.func.isRequired,
  people: PropTypes.array.isRequired,
  spread: PropTypes.bool.isRequired,
  target: PropTypes.object.isRequired,
  userId: PropTypes.number.isRequired,
}
