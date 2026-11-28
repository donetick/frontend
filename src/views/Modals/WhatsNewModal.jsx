import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { OpenInNew } from '@mui/icons-material'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../components/common/ModalActions'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { getChangelogHomeUrl } from '../../service/WhatsNewService'
import WhatsNewContent from '../components/WhatsNewContent'

const openUrl = async url => {
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url })
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

const WhatsNewModal = ({ onClose, open, releases }) => {
  const { t } = useTranslation('common')
  const { ResponsiveModal } = useResponsiveModal()
  const latestUrl = releases[0]?.url || getChangelogHomeUrl()

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      size='md'
      title={t('whatsNew.title')}
      description={t('whatsNew.subtitle')}
      footer={
        <ModalActions
          stackOnMobile
          secondary={{
            label: t('whatsNew.viewFull'),
            onClick: () => openUrl(latestUrl),
            endDecorator: <OpenInNew />,
          }}
          primary={{ label: t('whatsNew.gotIt'), onClick: onClose }}
        />
      }
    >
      <WhatsNewContent releases={releases} />
    </ResponsiveModal>
  )
}

WhatsNewModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  open: PropTypes.bool.isRequired,
  releases: PropTypes.arrayOf(PropTypes.object).isRequired,
}

export default WhatsNewModal
