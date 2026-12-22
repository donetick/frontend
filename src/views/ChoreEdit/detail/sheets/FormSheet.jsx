import { useTranslation } from 'react-i18next'

import AppModal from '../../../../components/common/AppModal'
import ModalActions from '../../../../components/common/ModalActions'

/**
 * Several settings that are saved together, with Done. One reached from another
 * sheet gives `onBack`, which takes Cancel's place; the cross still closes it.
 */
const FormSheet = ({
  children,
  description,
  disabled,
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
      description={description}
      footer={
        <ModalActions
          tertiary={tertiary}
          secondary={
            onBack
              ? { label: t('back'), onClick: onBack }
              : { label: t('cancel'), onClick: onClose }
          }
          primary={{ disabled, label: t('done'), onClick: onDone }}
        />
      }
    >
      {children}
    </AppModal>
  )
}

export default FormSheet
