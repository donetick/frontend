import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { awayErrorKey, useEndAway } from '../../queries/AwayQueries'
import { useNotification } from '../../service/NotificationProvider'
import { isAwayNow } from '../../utils/Away'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'

/**
 * Coming back early, or calling a trip off. Asked first, as coming back gives
 * tasks new dates and can't be undone. Without a name it is about the reader.
 */
export const useEndAwayDialog = () => {
  const { t } = useTranslation('common')
  const { showError } = useNotification()
  const endAway = useEndAway()
  const [config, setConfig] = useState({ isOpen: false })

  const texts = (period, name) =>
    isAwayNow(period)
      ? {
          cancelText: t('away.back.notYet'),
          confirmText: name ? t('away.nameIsBack', { name }) : t('away.imBack'),
          message: name ? t('away.back.nameBody') : t('away.back.body'),
          title: name
            ? t('away.back.nameTitle', { name })
            : t('away.back.title'),
        }
      : {
          cancelText: t('away.cancel.keep'),
          confirmText: t('away.cancel.confirm'),
          message: name ? t('away.cancel.nameBody') : t('away.cancel.body'),
          title: name
            ? t('away.cancel.nameTitle', { name })
            : t('away.cancel.title'),
        }

  return {
    dialog: <ConfirmationModal config={config} />,
    isEnding: endAway.isPending,
    askToEnd: (period, name) =>
      setConfig({
        ...texts(period, name),
        isOpen: true,
        onClose: confirmed => {
          setConfig(current => ({ ...current, isOpen: false }))
          if (!confirmed) return
          endAway.mutate(period.id, {
            onError: error =>
              showError({ message: t(`away.errors.${awayErrorKey(error)}`) }),
          })
        },
      }),
  }
}
