import { Checklist, DeleteOutline, ExpandMore } from '@mui/icons-material'
import { Box, Button, Checkbox, IconButton, Stack, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { formatDueDate } from '../../utils/ChoreCardHelpers'
import { formatIntl, MONTH_DAY } from '../../utils/IntlFormat'
import { describeTemplateRepeat } from '../../utils/taskImport/templateRepeat'
import TemplateScheduleInput from './TemplateScheduleInput'

function formatFirstDue(date, timeFormat) {
  const due = moment(date)
  if (due.isSame(moment(), 'day') || due.isSame(moment().add(1, 'day'), 'day'))
    return formatDueDate(date, timeFormat)
  const day = formatIntl(due.toDate(), {
    ...MONTH_DAY,
    year: due.isSame(moment(), 'year') ? undefined : 'numeric',
  })
  return due.format('HH:mm:ss') === '23:59:59'
    ? day
    : `${day} · ${due.format(timeFormat)}`
}

// The schedule is edited where it is read, one row at a time.
export default function TemplateTaskRow({
  checked,
  description,
  dueDate,
  editing,
  firstAssignee,
  onCheckedChange,
  onEditingChange,
  onRemove,
  onRepeatChange,
  onStepsChange,
  onTimeChange,
  onTimingChange,
  repeat,
  rowId,
  seasonError,
  steps = [],
  subtasks = [],
  time,
  timing,
  title,
}) {
  const { t } = useTranslation('chores')
  const { timeFormat } = useLocalization()
  const cadence = describeTemplateRepeat(repeat, t)
  const schedule =
    timing === 'start' || timing === 'end'
      ? t(`templateLibrary.timing.${timing}`)
      : timing === 'always'
        ? t('templateLibrary.allYearRepeat', { repeat: cadence })
        : cadence
  const firstDue = dueDate ? formatFirstDue(dueDate, timeFormat) : null
  const [showSteps, setShowSteps] = useState(false)
  const stepsId = useId()
  const editorId = `template-schedule-${rowId}`
  return (
    <Box component='li'>
      <Stack
        direction='row'
        spacing={0.5}
        sx={{
          alignItems: 'center',
          position: 'relative',
          minHeight: 44,
          py: 0.5,
        }}
      >
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {onRemove ? (
            <Typography
              level='body-sm'
              textColor='text.primary'
              sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}
            >
              {title}
            </Typography>
          ) : (
            <Checkbox
              overlay
              size='sm'
              label={title}
              checked={checked}
              onChange={event => onCheckedChange(event.target.checked)}
              sx={{ fontWeight: 500 }}
            />
          )}
          {firstAssignee && (
            <Typography
              level='body-xs'
              textColor='text.secondary'
              sx={{
                paddingInlineStart: onRemove ? 0 : '26px',
                overflowWrap: 'anywhere',
              }}
            >
              {t('templateLibrary.startsWith', { name: firstAssignee })}
            </Typography>
          )}
          {description && (
            <Typography
              level='body-xs'
              textColor='text.secondary'
              sx={{ ps: 3.25 }}
            >
              {description}
            </Typography>
          )}
        </Box>
        {steps.length > 0 && (
          <Button
            size='sm'
            color='neutral'
            variant={showSteps ? 'soft' : 'plain'}
            aria-expanded={showSteps}
            aria-controls={stepsId}
            aria-label={t('templateLibrary.chooseSteps', {
              name: title,
              count: subtasks.length,
            })}
            onClick={() => setShowSteps(open => !open)}
            sx={{
              zIndex: 1,
              minHeight: 44,
              minWidth: 44,
              px: 0.5,
              gap: 0.5,
              fontWeight: 400,
            }}
          >
            <Checklist aria-hidden sx={{ fontSize: 18 }} />
            {subtasks.length}
          </Button>
        )}
        <Button
          size='sm'
          variant='plain'
          color='neutral'
          aria-expanded={editing}
          aria-controls={editorId}
          aria-label={t('templateLibrary.changeSchedule', {
            name: title,
            schedule: [schedule, firstDue].filter(Boolean).join(', '),
          })}
          endDecorator={
            <ExpandMore
              aria-hidden
              sx={{
                fontSize: 18,
                transform: editing ? 'rotate(180deg)' : undefined,
              }}
            />
          }
          onClick={() => onEditingChange(!editing)}
          // Above the checkbox overlay that makes the rest of the row a target.
          sx={{
            zIndex: 1,
            flexShrink: 0,
            maxWidth: '48%',
            minHeight: 44,
            fontWeight: 400,
            px: 0.5,
            textAlign: 'end',
          }}
        >
          <Box component='span'>
            {schedule}
            {firstDue && (
              <Typography
                component='span'
                level='body-xs'
                textColor='text.secondary'
                sx={{ display: 'block' }}
              >
                {firstDue}
              </Typography>
            )}
          </Box>
        </Button>
        {onRemove && (
          <IconButton
            size='sm'
            variant='plain'
            color='neutral'
            aria-label={t('templateLibrary.removeCustomTask', { title })}
            onClick={onRemove}
          >
            <DeleteOutline />
          </IconButton>
        )}
      </Stack>
      {seasonError && (
        <Typography level='body-sm' color='danger' role='alert'>
          {t('taskPage.bounds.errSeason')}
        </Typography>
      )}
      <Box id={editorId} hidden={!editing} sx={{ pb: 1.5 }}>
        {editing && (
          <TemplateScheduleInput
            name={title}
            timing={timing}
            onTimingChange={onTimingChange}
            value={repeat}
            time={time}
            onTimeChange={onTimeChange}
            onChange={onRepeatChange}
          />
        )}
      </Box>
      {steps.length > 0 && (
        <Box id={stepsId} hidden={!showSteps} sx={{ ps: 3.25, pb: 1 }}>
          {showSteps &&
            steps.map(step => (
              <Box
                key={step}
                sx={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  minHeight: 44,
                }}
              >
                <Checkbox
                  overlay
                  size='sm'
                  label={step}
                  checked={subtasks.includes(step)}
                  disabled={!checked}
                  onChange={event =>
                    onStepsChange(
                      steps.filter(value =>
                        value === step
                          ? event.target.checked
                          : subtasks.includes(value),
                      ),
                    )
                  }
                />
              </Box>
            ))}
        </Box>
      )}
    </Box>
  )
}

TemplateTaskRow.propTypes = {
  checked: PropTypes.bool,
  firstAssignee: PropTypes.string,
  timing: PropTypes.string,
  onTimingChange: PropTypes.func.isRequired,
  seasonError: PropTypes.bool,
  description: PropTypes.string,
  dueDate: PropTypes.string,
  onTimeChange: PropTypes.func.isRequired,
  time: PropTypes.string.isRequired,
  editing: PropTypes.bool.isRequired,
  onCheckedChange: PropTypes.func,
  onEditingChange: PropTypes.func.isRequired,
  onRemove: PropTypes.func,
  onRepeatChange: PropTypes.func.isRequired,
  repeat: PropTypes.string.isRequired,
  rowId: PropTypes.string.isRequired,
  subtasks: PropTypes.arrayOf(PropTypes.string),
  steps: PropTypes.arrayOf(PropTypes.string),
  onStepsChange: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
}
