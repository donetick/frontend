import { CalendarMonth, ImageOutlined, Subject } from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Sheet,
  Typography,
} from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { photoDueDay } from '../../../utils/QuickAddDraft'
import AttachmentViewerModal from '../../Modals/Inputs/AttachmentViewerModal'

const photoSx = size => ({
  alignItems: 'center',
  bgcolor: 'background.level1',
  borderRadius: 'sm',
  color: 'text.tertiary',
  display: 'flex',
  flexShrink: 0,
  height: size,
  justifyContent: 'center',
  overflow: 'hidden',
  width: size,
  '& img': { height: '100%', objectFit: 'cover', width: '100%' },
})

/**
 * A photo being read, small enough for the modal's header: the form below
 * stays put and usable meanwhile.
 */
export const PhotoProgress = ({ analysis, onCancel }) => {
  const { t } = useTranslation(['chores', 'common'])
  return (
    <Box sx={{ alignItems: 'center', display: 'flex', gap: 1, minWidth: 0 }}>
      <Box aria-hidden sx={photoSx(32)}>
        {analysis.photoUrl ? (
          <img src={analysis.photoUrl} alt='' />
        ) : (
          <ImageOutlined sx={{ fontSize: 18 }} />
        )}
      </Box>
      <CircularProgress
        aria-hidden
        size='sm'
        color='neutral'
        sx={{ '--CircularProgress-size': '18px', flexShrink: 0 }}
        thickness={2}
      />
      <Typography
        role='status'
        level='body-sm'
        noWrap
        sx={{ color: 'text.secondary', minWidth: 0 }}
      >
        {t(
          analysis.textRead
            ? 'photoTask.identifyingTask'
            : 'addTask.findingDetails',
        )}
      </Typography>
      {/* A word, not a cross: the modal's own close button is right there. */}
      <Button
        size='sm'
        variant='plain'
        color='neutral'
        onClick={onCancel}
        sx={{ flexShrink: 0, minHeight: 44, px: 1 }}
      >
        {t('common:cancel')}
      </Button>
    </Box>
  )
}

const Detail = ({ children, icon: Icon, lines = 1 }) => (
  <Box sx={{ color: 'text.secondary', display: 'flex', gap: 0.75, mt: 0.5 }}>
    <Icon aria-hidden sx={{ flexShrink: 0, fontSize: 16, mt: '2px' }} />
    <Typography
      level='body-sm'
      textColor='inherit'
      sx={{
        display: '-webkit-box',
        minWidth: 0,
        overflow: 'hidden',
        overflowWrap: 'anywhere',
        WebkitBoxOrient: 'vertical',
        WebkitLineClamp: lines,
      }}
    >
      {children}
    </Typography>
  </Box>
)

/**
 * What a photo turned out to say. Two separate choices: whether to use it for
 * the task, and whether the photo itself stays attached.
 */
const PhotoAnalysis = ({
  analysis,
  busy,
  canKeepPhoto,
  onApply,
  onDismiss,
  onKeepPhoto,
  onRetry,
  replaces,
}) => {
  const { t } = useTranslation('chores')
  const [viewing, setViewing] = useState(false)
  const { keepPhoto, photoUrl, status, suggestion } = analysis
  const found = status === 'found'
  const dueDay = photoDueDay(suggestion?.dueDate)

  return (
    <Sheet
      component='section'
      variant='soft'
      aria-label={t('addTask.photoReview')}
      sx={{ borderRadius: 'md', p: 1.5 }}
    >
      <Box sx={{ alignItems: 'flex-start', display: 'flex', gap: 1.5 }}>
        {photoUrl && (
          <Box
            component='button'
            type='button'
            aria-label={t('addTask.viewPhoto')}
            onClick={() => setViewing(true)}
            sx={{
              ...photoSx(64),
              border: 0,
              cursor: 'zoom-in',
              p: 0,
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.500',
                outlineOffset: '2px',
              },
            }}
          >
            <img src={photoUrl} alt='' />
          </Box>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            role='status'
            level={found ? 'body-xs' : 'title-sm'}
            sx={found ? { color: 'text.secondary' } : undefined}
          >
            {t(
              {
                empty: 'addTask.noDetailsFound',
                error: 'addTask.analysisFailed',
                found: 'addTask.detailsFound',
              }[status],
            )}
          </Typography>
          {found ? (
            <>
              <Typography
                level='title-md'
                sx={{ overflowWrap: 'anywhere', textWrap: 'pretty' }}
              >
                {suggestion.taskName}
              </Typography>
              {dueDay && (
                <Detail icon={CalendarMonth}>
                  {t('photoTask.dueDate', { date: dueDay.format('LL') })}
                </Detail>
              )}
              {suggestion.description && (
                <Detail icon={Subject} lines={3}>
                  {suggestion.description}
                </Detail>
              )}
            </>
          ) : (
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('addTask.continueManually')}
            </Typography>
          )}
        </Box>
      </Box>

      <Box
        sx={{
          alignItems: 'center',
          columnGap: 1,
          display: 'flex',
          flexWrap: 'wrap',
          mt: 1,
        }}
      >
        {canKeepPhoto && (
          <Checkbox
            size='sm'
            checked={keepPhoto}
            disabled={busy}
            onChange={event => onKeepPhoto(event.target.checked)}
            label={t('photoTask.keepAsAttachment')}
            sx={{ alignItems: 'center', minHeight: 44 }}
          />
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, ml: 'auto' }}>
          <Button
            variant='plain'
            color='neutral'
            onClick={onDismiss}
            sx={{ minHeight: 44, px: 1.5 }}
          >
            {t('addTask.dismiss')}
          </Button>
          {found && (
            <Button
              variant='soft'
              onClick={onApply}
              sx={{ minHeight: 44, px: 2 }}
            >
              {t(
                replaces
                  ? 'addTask.replaceWithSuggestion'
                  : 'addTask.useSuggestion',
              )}
            </Button>
          )}
          {status === 'error' && (
            <Button
              variant='soft'
              color='neutral'
              onClick={onRetry}
              sx={{ minHeight: 44, px: 2 }}
            >
              {t('addTask.tryAgain')}
            </Button>
          )}
        </Box>
      </Box>
      <AttachmentViewerModal
        config={{
          fileName: t('addTask.photo'),
          isOpen: viewing,
          onClose: () => setViewing(false),
          url: photoUrl,
        }}
      />
    </Sheet>
  )
}

export default PhotoAnalysis
