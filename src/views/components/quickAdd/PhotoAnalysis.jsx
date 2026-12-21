import { AutoAwesome, Close } from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Typography,
} from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { photoDueDay } from '../../../utils/QuickAddDraft'

/** What was found in a scanned or shared photo, offered but not forced. */
const PhotoAnalysis = ({ analysis, onApply, onDismiss, removingPhoto }) => {
  const { t } = useTranslation('chores')
  const dueDay = photoDueDay(analysis.suggestion?.dueDate)
  return (
    <Alert
      variant='soft'
      color={
        analysis.status === 'found'
          ? 'success'
          : analysis.status === 'error'
            ? 'warning'
            : 'primary'
      }
      startDecorator={
        analysis.status === 'processing' ? (
          <CircularProgress size='sm' />
        ) : (
          <AutoAwesome />
        )
      }
      endDecorator={
        <IconButton
          size='sm'
          variant='plain'
          color='neutral'
          aria-label={t('addTask.dismissAnalysis')}
          onClick={onDismiss}
        >
          <Close />
        </IconButton>
      }
      sx={{ mt: 1, alignItems: 'flex-start' }}
    >
      {analysis.status === 'processing' && (
        <Box>
          <Typography level='title-sm'>
            {t('addTask.findingDetails')}
          </Typography>
          <Typography level='body-sm'>
            {t('addTask.findingDetailsHint')}
          </Typography>
        </Box>
      )}
      {analysis.status === 'found' && (
        <Box sx={{ width: '100%' }}>
          <Typography level='title-sm'>{t('addTask.detailsFound')}</Typography>
          <Box sx={{ mt: 0.75 }}>
            <Typography level='body-sm' sx={{ fontWeight: 'lg' }}>
              {analysis.suggestion?.taskName}
            </Typography>
            {dueDay && (
              <Typography level='body-xs' sx={{ mt: 0.25 }}>
                {t('addTask.suggestedDue', {
                  date: dueDay.format('LL'),
                })}
              </Typography>
            )}
            {analysis.suggestion?.description && (
              <Typography
                level='body-xs'
                sx={{
                  mt: 0.25,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {analysis.suggestion.description}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
            <Button
              size='sm'
              variant='solid'
              // This removes the photo, which has to be stored first.
              loading={
                removingPhoto ||
                (analysis.hasAttachment && !analysis.attachment)
              }
              onClick={() => onApply(analysis.hasAttachment)}
              sx={{ borderRadius: '128px', px: 1.5 }}
            >
              {t('addTask.useSuggestion')}
            </Button>
            {analysis.hasAttachment && (
              <Button
                size='sm'
                variant='outlined'
                color='neutral'
                onClick={() => onApply(false)}
                sx={{ borderRadius: '128px', px: 1.5 }}
              >
                {t('addTask.useAndKeepAttachment')}
              </Button>
            )}
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              onClick={onDismiss}
              sx={{ borderRadius: '128px', px: 1.5 }}
            >
              {t('addTask.dismissSuggestion')}
            </Button>
          </Box>
        </Box>
      )}
      {analysis.status === 'empty' && (
        <Box>
          <Typography level='title-sm'>
            {t('addTask.noDetailsFound')}
          </Typography>
          <Typography level='body-sm'>
            {analysis.hasAttachment
              ? t('addTask.attachmentStillAdded')
              : t('addTask.continueManually')}
          </Typography>
        </Box>
      )}
      {analysis.status === 'error' && (
        <Box>
          <Typography level='title-sm'>
            {t('addTask.analysisFailed')}
          </Typography>
          <Typography level='body-sm'>
            {analysis.hasAttachment
              ? t('addTask.attachmentStillAdded')
              : t('addTask.continueManually')}
          </Typography>
        </Box>
      )}
    </Alert>
  )
}

export default PhotoAnalysis
