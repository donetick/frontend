import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../../../contexts/PaywallContext'
import { useDocumentScanner } from '../../../hooks/useDocumentScanner'
import { useFileUpload } from '../../../hooks/useFileUpload'
import { useNotification } from '../../../service/NotificationProvider'
import {
  DeleteChoreAttachment,
  DeleteDraftAttachment,
} from '../../../utils/Fetcher'
import { imageSourceToFile } from '../../../utils/FileConvert'
import { removeCachedImage } from '../../../utils/ImageCache'

/**
 * Adding and removing a task's files. Files are stored as soon as they are
 * picked: on the task when it exists, otherwise under `draftId` until it does.
 */
export const useTaskFiles = ({ choreId, draftId, onAdded, onRemoved }) => {
  const { t } = useTranslation('chores')
  const { showError } = useNotification()
  const { isPlus, showPaywall } = usePaywall()
  const { scanDocument } = useDocumentScanner()
  const [uploads, setUploads] = useState(0)
  const { uploadFile } = useFileUpload(
    choreId
      ? { entityId: choreId, entityType: 'chore_attachment' }
      : { draftId, entityType: 'chore_attachment_draft' },
  )

  // Resolves to the stored file, or undefined when it couldn't be.
  const upload = async file => {
    setUploads(count => count + 1)
    try {
      const uploaded = await uploadFile(file)
      if (!uploaded) return undefined
      const added = {
        file_name: uploaded.fileName,
        file_path: uploaded.path,
        sign: uploaded.url,
        size_bytes: uploaded.sizeBytes,
      }
      await onAdded(added)
      return added
    } finally {
      setUploads(count => count - 1)
    }
  }

  const allowed = () => {
    if (isPlus) return true
    showPaywall(PAYWALL_REASON.FILE_UPLOAD)
    return false
  }

  const pick = () => {
    if (!allowed()) return
    const input = document.createElement('input')
    input.type = 'file'
    input.onchange = () => input.files[0] && upload(input.files[0])
    input.click()
  }

  // The OS scanner crops and straightens the page, which beats a raw photo.
  const scan = async () => {
    if (!allowed()) return
    const { cancelled, error, image } = await scanDocument()
    if (cancelled) return
    const file =
      !error && image
        ? await imageSourceToFile(image, `scan-${Date.now()}.jpg`)
        : null
    if (!file) {
      showError({
        title: t('choreEdit.scanFailedTitle'),
        message: error || t('choreEdit.scanFailedMessage'),
      })
      return
    }
    await upload(file)
  }

  // Resolves to whether the file is gone.
  const remove = async attachment => {
    try {
      const response = await (choreId
        ? DeleteChoreAttachment(choreId, attachment.file_path)
        : DeleteDraftAttachment(attachment.file_path))
      if (!response?.ok) throw new Error('Failed to delete attachment')
      removeCachedImage(attachment.file_path)
      await onRemoved(attachment)
      return true
    } catch {
      showError({
        title: t('choreEdit.deleteFailedTitle'),
        message: t('choreEdit.deleteAttachmentFailed'),
      })
      return false
    }
  }

  return { pick, remove, scan, upload, uploading: uploads > 0 }
}
