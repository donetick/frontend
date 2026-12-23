import { useTranslation } from 'react-i18next'

import AppModal from '../../../../components/common/AppModal'
import ModalActions from '../../../../components/common/ModalActions'

/**
 * Several settings that are saved together, with Done. One reached from another
 * sheet gives `onBack`, which takes Cancel's place; the cross still closes it.
 * Without `onDone` there is nothing to save yet, and no button for it. A step
 * that leads to another names its button with `doneLabel`.
 */
const FormSheet = ({
  children,
  contentSx,
  description,
  disabled,
  doneLabel,
  loading,
  onBack,
  onClose,
  onDone,
  size = 'sm',
  tertiary,
  title,
}) => {
  const { t } = useTranslation('common')
  return (
    <AppModal
      open
      onClose={onClose}
      title={title}
      mobilePresentation='sheet'
      showHandle
      size={size}
      contentSx={contentSx}
      description={description}
      footer={
        <ModalActions
          tertiary={tertiary}
          secondary={
            onBack
              ? { label: t('back'), onClick: onBack }
              : { label: t('cancel'), onClick: onClose }
          }
          primary={
            onDone && {
              disabled,
              label: doneLabel ?? t('done'),
              loading,
              onClick: onDone,
            }
          }
        />
      }
    >
      {children}
    </AppModal>
  )
}

export default FormSheet
