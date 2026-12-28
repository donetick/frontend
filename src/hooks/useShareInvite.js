import { useTranslation } from 'react-i18next'

import { track } from '../analytics'
import { copyText } from '../utils/Clipboard'
import { buildInviteLink, shareInviteLink } from '../utils/InviteLink'

export const useShareInvite = (circle, source, notify) => {
  const { t } = useTranslation('settings')
  const name = circle?.name || t('circleSettings.myCircle')
  const url = buildInviteLink(circle?.invite_code)
  const title = t('circleSettings.shareTitle', { name })
  const text = t('circleSettings.shareText', { name })

  const report = (method, linkOnly = false) => {
    if (method === 'shared' || method === 'copied') {
      track('invite_shared', { source, method })
    }
    if (method === 'copied') {
      notify({
        type: 'success',
        message: t(
          linkOnly
            ? 'circleSettings.linkCopied'
            : 'circleSettings.inviteCopied',
        ),
      })
    } else if (method === 'failed') {
      notify({ type: 'error', message: t('circleSettings.shareFailed') })
    }
  }

  const shareInvite = async () => {
    if (!url) return
    report(
      await shareInviteLink({
        url,
        title,
        text,
        dialogTitle: t('circleSettings.shareDialogTitle'),
      }),
    )
  }

  const copyLink = async () => {
    if (!url) return
    report((await copyText(url)) ? 'copied' : 'failed', true)
  }

  const subject = encodeURIComponent(title.replace(/[\r\n]+/g, ' '))
  const body = encodeURIComponent(`${text}\r\n\r\n${url}`)
  return {
    copyLink,
    shareInvite,
    emailHref: `mailto:?subject=${subject}&body=${body}`,
  }
}
