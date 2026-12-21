import './quillImage'

import Quill from 'quill'
import QuillMarkdown from 'quilljs-markdown'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'

import { richTextSx } from './richTextSx'
import { decodeHtmlEntities, hasHtmlTags } from './richTextValue'
import { useImageUpload } from './useImageUpload'

// Compares documents by content; Quill touches its own markup without any edit.
export const serialize = quill => JSON.stringify(quill.getContents().ops)

// Replaces the document without it counting as an edit or an undo step.
export const loadHtml = (quill, html) => {
  const contents = hasHtmlTags(html)
    ? quill.clipboard.convert({ html })
    : quill.clipboard.convert({ text: decodeHtmlEntities(html) })
  quill.setContents(contents, Quill.sources.SILENT)
  quill.history.clear()
}

// Goes on the element that gets `hostRef`.
export const quillHostSx = {
  ...richTextSx,
  '& .ql-container': { height: 'auto' },
  '& .ql-editor': { minHeight: 72 },
  '& .ql-editor.ql-editor.ql-blank::before': {
    color: 'text.tertiary',
    fontStyle: 'normal',
    insetInline: 0,
  },
}

/**
 * The editor engine behind every rich text field: creates Quill inside
 * `hostRef`, with Markdown shortcuts and image uploads, and tracks the formats
 * at the caret for the toolbar. `initialHtml` seeds the document once;
 * `onTextChange` fires for edits only, never for loading.
 */
export const useQuill = ({
  ariaLabel,
  draftId,
  entityId,
  entityType,
  initialHtml,
  onTextChange,
  placeholder,
}) => {
  const hostRef = useRef(null)
  const quillRef = useRef(null)
  const [formats, setFormats] = useState({})

  const insertImage = useCallback(image => {
    const quill = quillRef.current
    if (!quill) return
    // The file picker took focus; savedRange is where the caret was.
    const { index } = quill.selection.savedRange
    quill.insertEmbed(index, 'image', image, Quill.sources.USER)
    quill.setSelection(index + 1, 0, Quill.sources.SILENT)
  }, [])
  const { pickImage, uploadImage, uploading } = useImageUpload({
    draftId,
    entityId,
    entityType,
    onUploaded: insertImage,
  })
  // Quill binds its handlers once, so they reach the current ones by ref.
  const uploadImageRef = useRef(uploadImage)
  uploadImageRef.current = uploadImage
  const onTextChangeRef = useRef(onTextChange)
  onTextChangeRef.current = onTextChange

  // A layout effect so callers can focus within the tap that opened the
  // editor; iOS only raises the keyboard then.
  useLayoutEffect(() => {
    const host = hostRef.current
    const container = document.createElement('div')
    host.append(container)
    const quill = new Quill(container, {
      modules: {
        keyboard: {
          // Tab moves on to the toolbar instead of trapping keyboard users.
          // In lists it still indents.
          bindings: { tab: { key: 'Tab', handler: () => true } },
        },
        // Pasted and dropped images go through the same upload as picked ones
        // rather than being embedded as base64.
        uploader: {
          handler: async (_range, files) => {
            for (const file of files) await uploadImageRef.current(file)
          },
        },
      },
      placeholder,
    })
    quill.root.setAttribute('role', 'textbox')
    quill.root.setAttribute('aria-multiline', 'true')
    quill.root.setAttribute('aria-label', ariaLabel)
    const markdown = new QuillMarkdown(quill, {})

    loadHtml(quill, initialHtml)

    quill.on('text-change', () => onTextChangeRef.current?.(quill))
    const syncFormats = () => {
      const range = quill.getSelection()
      if (range) setFormats(quill.getFormat(range))
    }
    quill.on('editor-change', syncFormats)
    // Toggling a format with nothing selected changes what is typed next but
    // emits no event, so the toolbar would keep showing the old state.
    const format = quill.format.bind(quill)
    quill.format = (...args) => {
      const change = format(...args)
      syncFormats()
      return change
    }
    quillRef.current = quill

    return () => {
      markdown.destroy?.()
      quillRef.current = null
      container.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { formats, hostRef, pickImage, quillRef, uploading }
}
