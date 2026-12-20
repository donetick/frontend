import { useTranslation } from 'react-i18next'

import { useResponsiveModal } from '../../../hooks/useResponsiveModal'
import RichTextView from '../../components/richText/RichTextView'

function NoteViewerModal({ config }) {
  const { t } = useTranslation('chores')
  const { ResponsiveModal } = useResponsiveModal()

  return (
    <ResponsiveModal
      open={config?.isOpen}
      onClose={config?.onClose}
      size='md'
      fullWidth={true}
      unmountDelay={250}
      title={config?.title || t('choreView.note')}
    >
      <RichTextView value={config?.content} />
    </ResponsiveModal>
  )
}

export default NoteViewerModal
