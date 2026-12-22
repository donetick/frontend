import imageCompression from 'browser-image-compression'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../../../contexts/PaywallContext'
import { useUserProfile } from '../../../queries/UserQueries'
import { useNotification } from '../../../service/NotificationProvider'
import { apiClient } from '../../../utils/ApiClient'
import { isPlusAccount, resolvePhotoURL } from '../../../utils/Helpers'

/**
 * Compresses and uploads images for a rich text editor. `onUploaded` receives
 * { src, path }: src is a fetchable signed URL, path the stable storage key
 * kept in dt-data-path so the src can be re-signed after it expires.
 */
export const useImageUpload = ({
  draftId,
  entityId,
  entityType,
  onUploaded,
}) => {
  const { t } = useTranslation('chores')
  const { showError } = useNotification()
  const { data: userProfile } = useUserProfile()
  const { showPaywall } = usePaywall()
  const [uploading, setUploading] = useState(false)
  const isPlus = isPlusAccount(userProfile)

  const uploadImage = useCallback(
    async file => {
      if (!isPlus) {
        showPaywall(PAYWALL_REASON.FILE_UPLOAD)
        return
      }
      const fail = key =>
        showError({
          title: t(`common:upload.${key}Title`),
          message: t(`common:upload.${key}Message`),
        })

      setUploading(true)
      try {
        const isProfile = entityType === 'profile'
        const compressedFile = await imageCompression(file, {
          maxSizeMB: isProfile ? 0.5 : 1,
          maxWidthOrHeight: isProfile ? 320 : 1200,
          useWebWorker: true,
          fileType: 'image/jpeg',
        })
        // .jpg extension so the backend treats it as JPEG
        const jpegFile = new File(
          [compressedFile],
          `${file.name.split('.')[0]}.jpg`,
          { type: 'image/jpeg' },
        )

        // Without a saved entity yet, upload as a draft tied to draftId — the
        // backend promotes drafts to the real entity when the chore is created.
        const formData = new FormData()
        formData.append('file', jpegFile)
        if (entityId) {
          formData.append('entityId', String(entityId))
          formData.append('entityType', entityType)
        } else if (draftId) {
          formData.append('entityType', `${entityType}_draft`)
          formData.append('draftId', draftId)
        } else {
          formData.append('entityType', entityType)
        }

        const response = await apiClient.upload('/assets/chore', formData)
        if (response.status === 507) return fail('quota')
        if (response.status === 413) return fail('tooLarge')
        if (response.status === 403) return fail('denied')
        if (!response.ok) return fail('failed')

        const data = await response.json()
        onUploaded({
          src: resolvePhotoURL(data.sign || data.url),
          path: data.path,
        })
      } catch (error) {
        console.error('Error during image processing or upload:', error)
        showError({
          title: t('common:upload.failedTitle'),
          message: t('common:upload.processingMessage'),
        })
      } finally {
        setUploading(false)
      }
    },
    [
      draftId,
      entityId,
      entityType,
      isPlus,
      onUploaded,
      showError,
      showPaywall,
      t,
    ],
  )

  const pickImage = useCallback(() => {
    // Image uploads are a Plus feature — meet the paywall on the attempt,
    // before the file picker opens.
    if (!isPlus) {
      showPaywall(PAYWALL_REASON.FILE_UPLOAD)
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      if (input.files[0]) uploadImage(input.files[0])
    }
    input.click()
  }, [isPlus, showPaywall, uploadImage])

  return { pickImage, uploadImage, uploading }
}
