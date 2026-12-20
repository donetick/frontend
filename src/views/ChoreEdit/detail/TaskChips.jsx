import { Flag, OutlinedFlag } from '@mui/icons-material'
import { Box, Chip } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { visibleLabels } from '../../../utils/Labels'
import Priorities from '../../../utils/Priorities'
import { SHEET } from './TaskSheets'

/**
 * Priority and labels. Each chip opens the list it was picked from; an empty
 * flag holds the place of a priority for those who can set one.
 */
const TaskChips = ({ canEdit, onOpen, task }) => {
  const { t } = useTranslation('chores')
  const priority = Priorities.find(item => item.value === task.priority)
  const labels = visibleLabels(task.labelsV2)
  if (!priority && !canEdit && labels.length === 0) return null

  const chipProps = (sheet, label) => ({
    variant: 'soft',
    ...(canEdit && {
      onClick: () => onOpen(sheet),
      slotProps: { action: { 'aria-label': label, title: label } },
    }),
    sx: {
      '--Chip-minHeight': '32px',
      px: 1.25,
      '& .MuiChip-label': { color: 'text.primary' },
    },
  })

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
      {priority && (
        <Chip
          {...chipProps(
            SHEET.PRIORITY,
            `${t('priority')}: ${priority.name.trim()}`,
          )}
          color={priority.color || 'neutral'}
          startDecorator={<Flag />}
        >
          {priority.name.trim()}
        </Chip>
      )}
      {!priority && canEdit && (
        <Chip
          {...chipProps(SHEET.PRIORITY, t('taskEditor.noPriority'))}
          color='neutral'
          variant='outlined'
        >
          <OutlinedFlag
            sx={{
              color: 'text.secondary',
              display: 'block',
              fontSize: 18,
            }}
          />
        </Chip>
      )}
      {labels.map(label => (
        <Chip
          key={label.id ?? label.name}
          {...chipProps(
            SHEET.LABELS,
            `${t('choreEdit.labels')}: ${label.name}`,
          )}
          color='neutral'
          startDecorator={
            <Box
              sx={{
                bgcolor: label.color,
                borderRadius: '50%',
                height: 10,
                width: 10,
              }}
            />
          }
        >
          {label.name}
        </Chip>
      ))}
    </Box>
  )
}

export default TaskChips
