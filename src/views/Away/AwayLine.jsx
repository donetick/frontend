import { Luggage } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAwayPeople, useAwayPeriods } from '../../queries/AwayQueries'
import { findAway, isAwayNow } from '../../utils/Away'
import AwaySheet from './AwaySheet'
import { useAwayText } from './useAwayText'
import { useEndAwayDialog } from './useEndAwayDialog'

/** One quiet line on Home while someone is away, or about to be. */
const AwayLine = () => {
  const { t } = useTranslation('common')
  const { periods } = useAwayPeriods()
  const { canSet, meId, members, viewedId } = useAwayPeople()
  const { line } = useAwayText()
  const { askToEnd, dialog, isEnding } = useEndAwayDialog()
  const [isEditing, setIsEditing] = useState(false)

  const period = findAway(periods, viewedId)
  const name =
    viewedId === meId
      ? undefined
      : members.find(member => member.userId === viewedId)?.displayName
  const buttonProps = {
    color: 'neutral',
    size: 'sm',
    sx: { minHeight: 44, px: 1 },
    variant: 'plain',
  }

  // The dialog and sheet outlive the line, so they can close as it goes.
  return (
    <>
      {period && (
        <Box
          sx={{
            alignItems: 'center',
            color: 'text.secondary',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            minHeight: 44,
          }}
        >
          <Luggage aria-hidden sx={{ fontSize: 18 }} />
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {line(period, name)}
          </Typography>
          {canSet(viewedId) && (
            <Box sx={{ display: 'flex' }}>
              {isAwayNow(period) ? (
                <Button
                  {...buttonProps}
                  color='primary'
                  loading={isEnding}
                  onClick={() => askToEnd(period, name)}
                >
                  {name ? t('away.nameIsBack', { name }) : t('away.imBack')}
                </Button>
              ) : (
                <>
                  <Button {...buttonProps} onClick={() => setIsEditing(true)}>
                    {t('edit')}
                  </Button>
                  <Button
                    {...buttonProps}
                    disabled={isEnding}
                    onClick={() => askToEnd(period, name)}
                  >
                    {t('cancel')}
                  </Button>
                </>
              )}
            </Box>
          )}
        </Box>
      )}
      {period && isEditing && (
        <AwaySheet period={period} onClose={() => setIsEditing(false)} />
      )}
      {dialog}
    </>
  )
}

export default AwayLine
