import { Add, Remove } from '@mui/icons-material'
import { Box, IconButton, Switch, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../../../components/common/NumberInput'
import CompletionActionsSection from '../../CompletionActionsSection'
import FormSheet from './FormSheet'

const MAX_POINTS = 1000

const Setting = ({ children, hint, label, labelId }) => (
  <Box sx={{ alignItems: 'center', display: 'flex', gap: 2 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography id={labelId} level='title-sm'>
        {label}
      </Typography>
      <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
        {hint}
      </Typography>
    </Box>
    {children}
  </Box>
)

/** What finishing the task does. */
const CompletionSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [points, setPoints] = useState(Math.max(0, task.points || 0))
  const [approval, setApproval] = useState(Boolean(task.requireApproval))
  const [actions, setActions] = useState(task.completionActions || [])
  const [actionsValid, setActionsValid] = useState(true)

  return (
    <FormSheet
      title={t('taskPage.completion.title')}
      size='md'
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
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Setting
          label={t('advancedOptions.points')}
          hint={t('taskPage.completion.pointsHint')}
        >
          <Box sx={{ alignItems: 'center', display: 'flex', gap: 0.5 }}>
            <IconButton
              variant='outlined'
              color='neutral'
              aria-label={t('taskPage.completion.fewerPoints')}
              disabled={points === 0}
              onClick={() => setPoints(points - 1)}
            >
              <Remove />
            </IconButton>
            <NumberInput
              aria-label={t('advancedOptions.points')}
              min={0}
              max={MAX_POINTS}
              selectOnFocus
              value={points}
              onValueChange={setPoints}
              slotProps={{ input: { style: { textAlign: 'center' } } }}
              sx={{ width: 68 }}
            />
            <IconButton
              variant='outlined'
              color='neutral'
              aria-label={t('taskPage.completion.morePoints')}
              disabled={points >= MAX_POINTS}
              onClick={() => setPoints(points + 1)}
            >
              <Add />
            </IconButton>
          </Box>
        </Setting>
        <Setting
          label={t('advancedOptions.requireApproval')}
          labelId='require-approval'
          hint={t('taskPage.completion.approvalHint')}
        >
          <Switch
            checked={approval}
            onChange={event => setApproval(event.target.checked)}
            slotProps={{ input: { 'aria-labelledby': 'require-approval' } }}
          />
        </Setting>
        <CompletionActionsSection
          actions={actions}
          onChange={setActions}
          onValidate={setActionsValid}
        />
      </Box>
    </FormSheet>
  )
}

export default CompletionSheet
