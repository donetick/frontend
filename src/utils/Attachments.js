import { resolvePhotoURL } from './Helpers'
import { getImageSrc } from './ImageCache'

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg']

export const isImageFile = fileName =>
  IMAGE_EXTENSIONS.includes(
    String(fileName || '')
      .split('.')
      .pop()
      .toLowerCase(),
  )

export const getAttachmentKey = (attachment, index) =>
  attachment.id || attachment.file_path || attachment.file_name || index

// Prefers a live signed URL, then the offline copy, then a fresh signature.
export const getAttachmentUrl = (attachment, choreId) => {
  const signed = attachment.sign ? resolvePhotoURL(attachment.sign) : null
  return getImageSrc(attachment.file_path, signed, {
    choreId: String(choreId),
    kind: 'attachment',
  }).catch(() => signed)
}

export const downloadFile = (url, fileName) => {
  const link = document.createElement('a')
  link.href = url
  link.download = fileName || 'attachment'
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
