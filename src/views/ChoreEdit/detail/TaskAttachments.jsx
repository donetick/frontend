import {
  BrokenImageOutlined,
  Close,
  Download,
  InsertDriveFileOutlined,
} from '@mui/icons-material'
import { Box, IconButton, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  downloadFile,
  getAttachmentKey,
  getAttachmentUrl,
  isImageFile,
} from '../../../utils/Attachments'
import AttachmentViewerModal from '../../Modals/Inputs/AttachmentViewerModal'

const THUMB_SIZE = 96

const buttonReset = {
  border: 0,
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.500' },
}

const Thumbnail = ({ attachment, choreId, onOpen }) => {
  const { t } = useTranslation('common')
  const [src, setSrc] = useState(null)
  const [failed, setFailed] = useState(false)
  const name = attachment.file_name

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    getAttachmentUrl(attachment, choreId).then(url => {
      if (cancelled) return
      setSrc(url)
      setFailed(!url)
    })
    return () => {
      cancelled = true
    }
  }, [attachment, choreId])

  return (
    <Box
      component='button'
      type='button'
      title={failed ? t('imageLoadFailed') : name}
      aria-label={name}
      onClick={() => onOpen(attachment)}
      sx={{
        ...buttonReset,
        alignItems: 'center',
        bgcolor: 'background.level1',
        borderRadius: 'md',
        display: 'flex',
        height: THUMB_SIZE,
        justifyContent: 'center',
        overflow: 'hidden',
        p: 0,
        width: THUMB_SIZE,
      }}
    >
      {failed ? (
        <BrokenImageOutlined sx={{ color: 'text.tertiary' }} />
      ) : (
        src && (
          <img
            src={src}
            alt=''
            onError={() => setFailed(true)}
            style={{ height: '100%', objectFit: 'cover', width: '100%' }}
          />
        )
      )}
    </Box>
  )
}

const RemoveButton = ({ attachment, onRemove, sx }) => {
  const { t } = useTranslation('chores')
  const label = t('chores:taskPage.files.remove', {
    name: attachment.file_name,
  })
  return (
    <IconButton
      size='sm'
      variant='solid'
      color='neutral'
      aria-label={label}
      title={label}
      onClick={() => onRemove(attachment)}
      sx={sx}
    >
      <Close />
    </IconButton>
  )
}

/**
 * Attachments shown as themselves: photos as thumbnails, files by name. A
 * count behind a tap hides whether opening it is worth the tap.
 *
 * `onRemove` adds a remove button to each.
 */
const TaskAttachments = ({ attachments, choreId, onRemove }) => {
  const { t } = useTranslation('common')
  const [viewer, setViewer] = useState({ isOpen: false })

  const images = attachments.filter(a => isImageFile(a.file_name))
  const files = attachments.filter(a => !isImageFile(a.file_name))

  const open = async attachment => {
    const url = await getAttachmentUrl(attachment, choreId)
    if (!isImageFile(attachment.file_name)) {
      downloadFile(url, attachment.file_name)
      return
    }
    setViewer({
      fileName: attachment.file_name,
      isOpen: true,
      onClose: () => setViewer(current => ({ ...current, isOpen: false })),
      url,
    })
  }

  return (
    <>
      {images.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {images.map((attachment, index) => (
            <Box
              key={getAttachmentKey(attachment, index)}
              sx={{ position: 'relative' }}
            >
              <Thumbnail
                attachment={attachment}
                choreId={choreId}
                onOpen={open}
              />
              {onRemove && (
                <RemoveButton
                  attachment={attachment}
                  onRemove={onRemove}
                  sx={{ insetInlineEnd: 4, position: 'absolute', top: 4 }}
                />
              )}
            </Box>
          ))}
        </Box>
      )}
      {files.map((attachment, index) => (
        <Box
          key={getAttachmentKey(attachment, index)}
          sx={{
            alignItems: 'center',
            display: 'flex',
            gap: 1,
            mt: index > 0 || images.length > 0 ? 1 : 0,
          }}
        >
          <Box
            component='button'
            type='button'
            onClick={() => open(attachment)}
            sx={{
              ...buttonReset,
              alignItems: 'center',
              bgcolor: 'background.level1',
              borderRadius: 'md',
              display: 'flex',
              gap: 1.5,
              minHeight: 52,
              px: 1.5,
              py: 1,
              textAlign: 'start',
              width: '100%',
              '&:hover': { bgcolor: 'background.level2' },
            }}
          >
            <InsertDriveFileOutlined
              aria-hidden
              sx={{ color: 'text.secondary', fontSize: 22 }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography level='body-sm' noWrap sx={{ color: 'text.primary' }}>
                {attachment.file_name ||
                  t('fileNumbered', { index: index + 1 })}
              </Typography>
              {attachment.size_bytes > 0 && (
                <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                  {t('kbSize', {
                    size: (attachment.size_bytes / 1024).toFixed(1),
                  })}
                </Typography>
              )}
            </Box>
            <Download
              aria-hidden
              sx={{ color: 'text.secondary', fontSize: 20 }}
            />
          </Box>
          {onRemove && (
            <RemoveButton attachment={attachment} onRemove={onRemove} />
          )}
        </Box>
      ))}
      <AttachmentViewerModal config={viewer} />
    </>
  )
}

export default TaskAttachments
