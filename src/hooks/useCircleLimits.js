import { useResource } from '../queries/ResourceQueries'
import { apiClient } from '../utils/ApiClient'
import { DEFAULT_CIRCLE_LIMITS } from '../utils/entitlements'
import { isOfficialServer } from '../utils/ServerInfo'

export function useCircleLimits() {
  const { data } = useResource()
  if (!data) return null
  if ('circle_member_limits' in data) return data.circle_member_limits
  // Older cloud servers predate the configuration field.
  const server = new URL(apiClient.getApiURL(), window.location.origin)
  return isOfficialServer(server.origin) ? DEFAULT_CIRCLE_LIMITS : null
}
