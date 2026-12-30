import { Box } from '@mui/joy'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { patchDescriptionHtml } from '../../../utils/ImageCache'
import RichTextToolbar from './RichTextToolbar'
import { isBlankRichText, toStoredHtml } from './richTextValue'
import { loadHtml, quillHostSx, serialize, useQuill } from './useQuill'

/**
 * Rich text as one field of a larger form, which owns saving: `onChange`
 * reports the HTML to store on every edit ('' when blank). Loading a value
 * never calls it, so an untouched field leaves the form clean.
 *
 * `inline` drops the box around it: one line of placeholder to type straight
 * into, with the toolbar joining on first focus. It then stays, so leaving the
 * field never moves the button being pressed.
 */
const RichTextField = forwardRef(
  (
    {
      ariaLabel,
      draftId,
      entityId,
      entityType,
      inline = false,
      onChange,
      onUploadingChange,
      placeholder,
      value: rawValue,
    },
    ref,
  ) => {
    const { t } = useTranslation('chores')
    const value = rawValue || ''
    const [used, setUsed] = useState(false)
    // The value last loaded from the form, and the document it became.
    const loadedRef = useRef({ contents: null, html: null })
    // The value the form and the editor agree on; any other is a new one.
    const syncedRef = useRef(null)

    const { formats, hostRef, pickImage, quillRef, uploading } = useQuill({
      ariaLabel: ariaLabel ?? t('description'),
      draftId,
      entityId,
      entityType,
      initialHtml: '',
      onTextChange: quill => {
        const loaded = loadedRef.current
        let html = toStoredHtml(quill.root, loaded.html)
        if (isBlankRichText(html)) html = ''
        // Back where it started: report the original markup, not Quill's
        // rewrite of it, so the form is clean again.
        if (serialize(quill) === loaded.contents) html = loaded.html
        syncedRef.current = html
        onChange(html)
      },
      placeholder: placeholder ?? t('descriptionPlaceholder'),
    })

    useEffect(() => {
      onUploadingChange?.(uploading)
    }, [onUploadingChange, uploading])

    useImperativeHandle(
      ref,
      () => ({
        blur: () => quillRef.current?.blur(),
        focus: () => quillRef.current?.focus(),
      }),
      [quillRef],
    )

    useEffect(() => {
      const quill = quillRef.current
      if (!quill || value === syncedRef.current) return undefined
      const load = html => {
        loadHtml(quill, html)
        loadedRef.current = { contents: serialize(quill), html: value }
      }
      load(value)
      syncedRef.current = value

      // Swap in image srcs that load right now, unless typing got there first.
      let cancelled = false
      patchDescriptionHtml(value).then(html => {
        const untouched = serialize(quill) === loadedRef.current.contents
        if (!cancelled && html !== value && untouched) load(html)
      })
      return () => {
        cancelled = true
      }
    }, [quillRef, value])

    // StrictMode rebuilds the editor, so the new one has to load again.
    useEffect(
      () => () => {
        syncedRef.current = null
      },
      [],
    )

    return (
      <Box
        onFocus={() => setUsed(true)}
        sx={
          inline
            ? undefined
            : {
                bgcolor: 'background.surface',
                border: '1px solid',
                borderColor: 'neutral.outlinedBorder',
                borderRadius: 'sm',
                px: 1.5,
                pt: 1,
                '&:focus-within': { borderColor: 'primary.outlinedBorder' },
              }
        }
      >
        <Box
          ref={hostRef}
          onKeyDown={event => {
            // Quill already used this for bold; don't also trigger a page
            // shortcut on the same keys.
            const isMod = event.metaKey || event.ctrlKey
            if (isMod && event.key.toLowerCase() === 'b') {
              event.stopPropagation()
            }
          }}
          sx={
            inline
              ? { ...quillHostSx, '& .ql-editor': { minHeight: 44 } }
              : quillHostSx
          }
        />
        {(!inline || used) && (
          <RichTextToolbar
            formats={formats}
            getQuill={() => quillRef.current}
            onPickImage={pickImage}
            uploading={uploading}
          />
        )}
      </Box>
    )
  },
)

RichTextField.displayName = 'RichTextField'

export default RichTextField
