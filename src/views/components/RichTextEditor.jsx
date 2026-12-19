import 'quill/dist/quill.snow.css'
import './RichTextEditor.css'
import './richText/quillImage'

import Quill from 'quill'
import QuillMarkdown from 'quilljs-markdown'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useDescriptionHtml } from '../../hooks/useDescriptionHtml'
import { patchDescriptionHtml } from '../../utils/ImageCache'
import { useImageUpload } from './richText/useImageUpload'

const RichTextEditor = forwardRef(
  (
    {
      draftId,
      entityId,
      entityType,
      isEditable = true,
      onChange,
      placeholder = null,
      value = '',
      variant = 'outlined',
    },
    ref,
  ) => {
    const { t } = useTranslation('chores')
    // Display-only HTML with expired image srcs swapped for cached/re-signed ones
    const displayHtml = useDescriptionHtml(value)
    const quillRef = useRef(null)
    const editorRef = useRef(null)
    const initialContentSet = useRef(false)

    // Expose focus method to parent components
    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          if (editorRef.current) {
            editorRef.current.focus()
          }
        },
        blur: () => {
          if (editorRef.current) {
            editorRef.current.blur()
          }
        },
      }),
      [],
    )

    const insertImage = useCallback(image => {
      const quill = editorRef.current
      if (!quill) return
      const range = quill.getSelection()
      quill.insertEmbed(range ? range.index : 0, 'image', image)
    }, [])
    const { pickImage } = useImageUpload({
      draftId,
      entityId,
      entityType,
      onUploaded: insertImage,
    })
    // Quill binds its toolbar once, so it reaches the current handler by ref.
    const pickImageRef = useRef(pickImage)
    useEffect(() => {
      pickImageRef.current = pickImage
    }, [pickImage])

    useEffect(() => {
      if (!quillRef.current) return
      if (!editorRef.current && isEditable) {
        editorRef.current = new Quill(quillRef.current, {
          theme: variant === 'bubble' ? 'bubble' : 'snow',
          modules: {
            toolbar: {
              container: [
                [{ header: [1, 2, 3, 4, false] }],
                ['bold', 'italic', 'underline', 'strike'],
                ['blockquote', 'code-block'],
                [{ list: 'ordered' }, { list: 'bullet' }],
                ['link', 'image'],
                ['clean'],
              ],
              handlers: {
                image: () => pickImageRef.current(),
              },
            },
          },
          placeholder: placeholder ?? t('descriptionPlaceholder'),
        })
        new QuillMarkdown(editorRef.current, {})
        editorRef.current.root.innerHTML = value
        editorRef.current.on('text-change', () => {
          if (onChange) {
            onChange(editorRef.current.root.innerHTML)
          }
        })
      }
      // Keep Quill's editing state in sync with the isEditable prop
      if (editorRef.current) {
        editorRef.current.enable(isEditable)
      }
    }, [onChange, value, isEditable, variant])

    useEffect(() => {
      if (editorRef.current && isEditable) {
        if (editorRef.current.root.innerHTML !== value) {
          editorRef.current.root.innerHTML = value || ''
          // On first load, swap expired image srcs for cached/re-signed ones
          if (!initialContentSet.current && value) {
            patchDescriptionHtml(value).then(html => {
              if (editorRef.current && html !== value) {
                editorRef.current.root.innerHTML = html
              }
            })
          }
          initialContentSet.current = true
        }
      }
    }, [value, isEditable])

    if (!isEditable) {
      // Display-only mode: render HTML
      return (
        <div
          className='editor-view-mode'
          style={{
            minHeight: 120,
            overflow: 'scroll',
            //   border:
            //     '1px solid var(--joy-palette-neutral-outlinedBorder, #DDE7EE)',
            borderRadius: 8,
            padding: 16,
            background: 'var(--joy-palette-background-surface, #fff)',
            color: 'var(--joy-palette-text-primary, #1A2027)',
            fontFamily:
              'var(--joy-fontFamily-body, Inter, system-ui, Avenir, Helvetica, Arial, sans-serif)',
            fontSize: 16,
            boxShadow:
              'var(--joy-shadow-xs, 0px 1px 2px 0px rgba(16, 24, 40, 0.05))',
          }}
          dangerouslySetInnerHTML={{ __html: displayHtml }}
        />
      )
    }

    return (
      <div className={`quill-root quill-variant-${variant}`}>
        <div
          ref={quillRef}
          style={{
            minHeight: 120,
            background: 'var(--joy-palette-background-level1, #f0f4f8)',
          }}
        />
      </div>
    )
  },
)

RichTextEditor.displayName = 'RichTextEditor'

export default RichTextEditor
