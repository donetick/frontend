import { stripHtml } from '../../../utils/Helpers'

export const hasHtmlTags = value => /<\/?[a-z][\s\S]*>/i.test(value)

export const decodeHtmlEntities = value =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')

// Quill stores an emptied document as <p><br></p>.
export const isBlankRichText = value =>
  !value || (!/<img\b/i.test(value) && stripHtml(value).trim() === '')

/**
 * HTML to store for an edited document. The editor shows images from whatever
 * src works right now, which can be a blob: URL that only exists in this tab,
 * so each stored image gets back the src it had.
 */
export const toStoredHtml = (root, originalHtml) => {
  const original = new DOMParser().parseFromString(originalHtml, 'text/html')
  const srcByPath = new Map(
    [...original.querySelectorAll('img[dt-data-path]')].map(img => [
      img.getAttribute('dt-data-path'),
      img.getAttribute('src') || '',
    ]),
  )
  const copy = root.cloneNode(true)
  copy.querySelectorAll('img[dt-data-path]').forEach(img => {
    const src = srcByPath.get(img.getAttribute('dt-data-path'))
    if (src !== undefined) img.setAttribute('src', src)
  })
  // Left behind by Quill on list markers when the caret passes them.
  copy
    .querySelectorAll('.ql-ui[style=""]')
    .forEach(marker => marker.removeAttribute('style'))
  return copy.innerHTML
}
