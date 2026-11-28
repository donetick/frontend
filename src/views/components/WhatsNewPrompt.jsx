import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import {
  compareVersions,
  fetchChangelog,
  getVersionState,
  markWhatsNewSeen,
} from '../../service/WhatsNewService'
import WhatsNewModal from '../Modals/WhatsNewModal'

const OPEN_DELAY_MS = 1800
const MODAL_RETRY_MS = 1000

const WhatsNewPrompt = () => {
  const [releaseState, setReleaseState] = useState(null)
  const { pathname } = useLocation()
  const { data: userProfile } = useUserProfile()
  const { data: circleMembersData } = useCircleMembers()

  useEffect(() => {
    const members = circleMembersData?.res
    if (
      pathname === '/settings/whats-new' ||
      !userProfile ||
      !Array.isArray(members)
    ) {
      return undefined
    }

    let cancelled = false
    let timer = null
    const membership = members.find(member => member.userId === userProfile.id)
    const canSeeAutomaticPrompt =
      membership?.role === 'admin' || membership?.role === 'manager'

    const scheduleOpen = result => {
      const tryOpen = () => {
        if (cancelled) return
        // Policy, feedback, and task dialogs take priority. Wait until the
        // screen is clear instead of stacking two modal experiences.
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
          timer = window.setTimeout(tryOpen, MODAL_RETRY_MS)
          return
        }
        setReleaseState(result)
      }
      timer = window.setTimeout(tryOpen, OPEN_DELAY_MS)
    }

    const prepare = async () => {
      const versionState = await getVersionState()
      if (cancelled || versionState.isFreshInstall) return
      if (
        compareVersions(
          versionState.currentVersion,
          versionState.fromVersion,
        ) <= 0
      ) {
        return
      }

      if (!canSeeAutomaticPrompt) {
        await markWhatsNewSeen(versionState.currentVersion)
        return
      }

      try {
        const changelog = await fetchChangelog({
          fromVersion: versionState.fromVersion,
          toVersion: versionState.currentVersion,
        })
        if (cancelled) return
        if (!changelog.releases.length) {
          await markWhatsNewSeen(versionState.currentVersion)
          return
        }
        scheduleOpen({
          currentVersion: versionState.currentVersion,
          releases: changelog.releases,
        })
      } catch (error) {
        // Keep seenVersion unchanged so a temporary website or network failure
        // can be retried on the next eligible launch.
        console.warn('WhatsNewPrompt: unable to load changelog', error)
      }
    }

    prepare()

    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [circleMembersData, pathname, userProfile])

  if (!releaseState) return null

  const handleClose = () => {
    markWhatsNewSeen(releaseState.currentVersion)
    setReleaseState(null)
  }

  return (
    <WhatsNewModal
      open
      releases={releaseState.releases}
      onClose={handleClose}
    />
  )
}

export default WhatsNewPrompt
