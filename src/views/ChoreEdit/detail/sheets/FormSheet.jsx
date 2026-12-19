import { useTranslation } from 'react-i18next'

import AppModal from '../../../../components/common/AppModal'
import ModalActions from '../../../../components/common/ModalActions'

/** Several settings that are saved together, with Done. */
const FormSheet = ({
  children,
  disabled,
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
      footer={
        <ModalActions
          tertiary={tertiary}
          secondary={{ label: t('cancel'), onClick: onClose }}
          primary={{ disabled, label: t('done'), onClick: onDone }}
        />
      }
    >
      {children}
    </AppModal>
  )
}

export default FormSheet
