import { Alert, Box } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import {
  isTemplateCategory,
  localizeTemplate,
  taskTemplates,
} from '../../data/taskTemplates'
import { useImportWorkspace } from '../../hooks/useImportWorkspace'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { createTemplateSetup } from '../../utils/taskImport/templateSetup'
import TemplateBrowser from './TemplateBrowser'
import TemplateSetup from './TemplateSetup'

export default function TemplateLibraryModal({
  entryPoint = 'unknown',
  initialCategory = 'all',
  initialProjectId,
  initialQuery = '',
  initialRoutineId = null,
  onClose,
  onViewTasks,
}) {
  const { t } = useTranslation(['chores', 'routines'])
  const { ResponsiveModal } = useResponsiveModal()
  const workspace = useImportWorkspace()
  const [query, setQuery] = useState(initialQuery)
  const [category, setCategory] = useState(
    isTemplateCategory(initialCategory) ? initialCategory : 'all',
  )
  // A routine link starts on that routine's setup, ready to review.
  const [selected, setSelected] = useState(() => {
    const template = taskTemplates.find(({ id }) => id === initialRoutineId)
    return template ? localizeTemplate(template, t) : null
  })
  const isUnknownRoutine =
    initialRoutineId !== null &&
    !taskTemplates.some(({ id }) => id === initialRoutineId)
  // Kept per template, so going back to look at another one loses nothing.
  const [setups, setSetups] = useState(() =>
    selected ? { [selected.id]: createTemplateSetup(selected) } : {},
  )
  // The row to put people back on when they return from a template.
  const [openedFrom, setOpenedFrom] = useState(null)
  const [busy, setBusy] = useState(false)
  const [footerContainer, setFooterContainer] = useState(null)
  const browserRef = useRef(null)
  useEffect(() => {
    if (!selected && !openedFrom)
      browserRef.current?.focus({ preventScroll: true })
  }, [openedFrom, selected])
  // Which surface sent people here is the whole question behind the library's
  // placement, so it is recorded once per opening and carried onto the
  // selection and creation events for a per-entry-point funnel.
  useEffect(() => {
    track('template_library_opened', { entry_point: entryPoint })
  }, [entryPoint])

  const lastSelection = useRef(null)
  useEffect(() => {
    if (selected && lastSelection.current !== selected) {
      track('template_selected', {
        entry_point: entryPoint,
        template_id: selected.id,
        category: selected.category,
      })
    }
    lastSelection.current = selected
  }, [entryPoint, selected])

  const openTemplate = (template, rowKey) => {
    setOpenedFrom(rowKey)
    setSelected(template)
    setSetups(previous => ({
      ...previous,
      [template.id]: previous[template.id] ?? createTemplateSetup(template),
    }))
  }

  return (
    <ResponsiveModal
      open
      onClose={() => {
        if (!busy) onClose()
      }}
      size={selected ? 'lg' : 'xl'}
      fullWidth
      mobilePresentation='fullscreen'
      title={selected?.name ?? t('templateLibrary.title')}
      closeOnBackdrop={!busy}
      closeOnEscape={!busy}
      showCloseButton={!busy}
      footer={selected ? <Box ref={setFooterContainer} /> : undefined}
    >
      {selected ? (
        <TemplateSetup
          key={selected.id}
          entryPoint={entryPoint}
          footerContainer={footerContainer}
          initialProjectId={initialProjectId}
          onAddAnother={() => {
            // A new routine shouldn't silently inherit the previous
            // routine's reminders or assignees. Keep other unfinished drafts.
            setSetups(previous => ({ ...previous, [selected.id]: undefined }))
            setQuery('')
            setCategory('all')
            setOpenedFrom(null)
            setSelected(null)
          }}
          onBack={() => setSelected(null)}
          onBusyChange={setBusy}
          onChange={change =>
            setSetups(previous => ({
              ...previous,
              [selected.id]: change(previous[selected.id]),
            }))
          }
          onClose={onClose}
          onViewTasks={onViewTasks}
          setup={setups[selected.id]}
          template={selected}
          workspace={workspace}
        />
      ) : (
        <Box ref={browserRef} tabIndex={-1} sx={{ outline: 'none' }}>
          {isUnknownRoutine && (
            <Alert color='neutral' role='status' sx={{ mb: 1.5 }}>
              {t('templateLibrary.unknownRoutine')}
            </Alert>
          )}
          <TemplateBrowser
            category={category}
            entryPoint={entryPoint}
            query={query}
            returnTo={openedFrom}
            onCategoryChange={setCategory}
            onQueryChange={setQuery}
            onSelect={openTemplate}
          />
        </Box>
      )}
    </ResponsiveModal>
  )
}

TemplateLibraryModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  entryPoint: PropTypes.string,
  initialProjectId: PropTypes.string,
  initialQuery: PropTypes.string,
  initialRoutineId: PropTypes.string,
  initialCategory: PropTypes.string,
  onViewTasks: PropTypes.func,
}
