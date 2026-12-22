import { isOfficialDonetickInstance } from './FeatureToggle'
import {
  GetAllCircleMembers,
  GetBridgeStatus,
  GetResource,
  GetUserProfile,
} from './Fetcher'

// A server that is slow to answer must not hold up onboarding for an offer.
const GIVE_UP_AFTER_MS = 5000

/** The server only lets circle admins configure Bridge. */
export const isCircleAdmin = (members, profile) =>
  Boolean(profile?.id) &&
  (members ?? []).some(
    member => member.userId === profile.id && member.role === 'admin',
  )

/**
 * `bridge_enabled` is missing on servers too old to have Bridge, and false on
 * most others, since it ships switched off. While it is off the server has no
 * Bridge routes at all, so there is no status to ask for. Once on, DISABLED is
 * the answer of a server that has no credentials yet; any other answer means
 * someone already set it up.
 */
export const canOfferBridge = ({ members, profile, resource, status }) => {
  if (typeof resource?.bridge_enabled !== 'boolean') return false
  if (!isCircleAdmin(members, profile)) return false
  return !resource.bridge_enabled || status?.code === 'DISABLED'
}

const checkBridgeOffer = async () => {
  if (await isOfficialDonetickInstance()) return null

  const resource = await GetResource()
  if (typeof resource?.bridge_enabled !== 'boolean') return null

  const [members, profile, status] = await Promise.all([
    GetAllCircleMembers(),
    GetUserProfile().then(resp => resp.json()),
    resource.bridge_enabled
      ? GetBridgeStatus().then(resp => resp.json())
      : null,
  ])
  const canOffer = canOfferBridge({
    members: members?.res,
    profile: profile?.res,
    resource,
    status,
  })
  return canOffer ? { needsEnabling: !resource.bridge_enabled } : null
}

/**
 * Resolves to null when there is nothing to offer, including whenever that
 * can't be established: this is a suggestion, never a reason to get stuck.
 */
export const getBridgeOffer = async () => {
  let timer
  const giveUp = new Promise(resolve => {
    timer = setTimeout(() => resolve(null), GIVE_UP_AFTER_MS)
  })
  try {
    return await Promise.race([checkBridgeOffer(), giveUp])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
