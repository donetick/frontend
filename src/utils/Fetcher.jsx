import { apiClient } from './ApiClient'

// Migration helpers to maintain compatibility with existing code
const Fetch = async (endpoint, options = {}) => {
  // base on options.method, call the appropriate method on apiClient:
  switch (options.method) {
    case 'GET':
      return apiClient.get(endpoint, options)
    case 'POST':
      return apiClient.post(endpoint, options.body, options)
    case 'PUT':
      return apiClient.put(endpoint, options.body, options)
    case 'DELETE':
      return apiClient.delete(endpoint, options)
    default:
      return apiClient.request(endpoint, options)
  }
}

// Action callers must not mistake an HTTP rejection for a successful mutation.
const ActionFetch = async (endpoint, options) => {
  const response = await Fetch(endpoint, options)
  if (!response?.ok) {
    let message = 'Unable to perform this action. Please try again.'
    try {
      const data = await response.clone().json()
      message = data.error || data.message || message
    } catch {
      /* Some endpoints return an empty error body. */
    }
    const error = new Error(message)
    error.status = response?.status
    throw error
  }
  return response
}

const HEADERS = () => {
  return apiClient.getHeaders()
}

const apiManager = {
  getApiURL: () => apiClient.getApiURL(),
}

const createChore = userID => {
  return Fetch(`/chores/`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      createdBy: Number(userID),
    }),
  }).then(response => response.json())
}

const signUp = async (username, password, displayName, email) => {
  await apiClient.init(true)
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/auth/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      password,
      displayName,
      email,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  })
}

const UpdatePassword = async newPassword => {
  await apiClient.init(true)
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/users/change_password`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ password: newPassword }),
  })
}

const login = async (username, password) => {
  await apiClient.init(true)
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/auth/login`, {
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

const logout = async () => {
  await apiClient.init(true)
  const baseURL = apiManager.getApiURL()
  const isNative =
    typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()

  const config = {
    method: 'POST',
  }

  // Only use credentials for web, not for native apps
  if (!isNative) {
    config.credentials = 'include'
  }

  return fetch(`${baseURL}/auth/logout`, config)
}

const GetAllUsers = () => {
  return Fetch(`/users/`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const GetChoresNew = async includeArchived => {
  var url = `/chores/`
  if (includeArchived) {
    url += `?includeArchived=true`
  }

  const resp = await Fetch(url, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const GetChores = () => {
  return Fetch(`/chores/`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const GetArchivedChores = () => {
  return Fetch(`/chores/archived`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const ArchiveChore = id => {
  return ActionFetch(`/chores/${id}/archive`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}
const UnArchiveChore = id => {
  return ActionFetch(`/chores/${id}/unarchive`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}

const GetChoreByID = id => {
  return Fetch(`/chores/${id}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const GetChoreDetails = (id, signal) =>
  Fetch(`/chores/${id}/details`, { method: 'GET', headers: HEADERS(), signal })

const MarkChoreComplete = (id, body, completedDate, performer) => {
  var markChoreURL = `/chores/${id}/do`

  let completedDateFormated = ''
  if (completedDate) {
    completedDateFormated = `?completedDate=${new Date(
      completedDate,
    ).toISOString()}`
    markChoreURL += completedDateFormated
  }
  if (performer) {
    body.performer = Number(performer)
    if (completedDateFormated === '') {
      markChoreURL += `&performer=${performer}`
    } else {
      markChoreURL += `?performer=${performer}`
    }
  }

  return ActionFetch(markChoreURL, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(body),
  }).then(response => {
    if (response?.ok) {
      // Single choke point for completions, so queued offline completions are
      // counted once, when they sync.
      import('../service/FeedbackService')
        .then(({ recordTaskCompleted }) => recordTaskCompleted())
        .catch(() => {})
      import('../analytics')
        .then(({ track }) => track('chore_completed'))
        .catch(() => {})
    }
    return response
  })
}

const StartChore = id => {
  return ActionFetch(`/chores/${id}/start`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}

const PauseChore = id => {
  return ActionFetch(`/chores/${id}/pause`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}

const CompleteSubTask = (id, choreId, completedAt) => {
  var markChoreURL = `/chores/${choreId}/subtask`
  return ActionFetch(markChoreURL, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ completedAt, id, choreId }),
  })
}

const SkipChore = id => {
  return ActionFetch(`/chores/${id}/skip`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  })
}

const ApproveChore = id => {
  return ActionFetch(`/chores/${id}/approve`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({}),
  })
}

const RejectChore = id => {
  return ActionFetch(`/chores/${id}/reject`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({}),
  })
}

const UndoChoreAction = id => {
  return ActionFetch(`/chores/${id}/undo`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({}),
  })
}

const NudgeChore = (id, { message, notifyAllAssignees }) => {
  return Fetch(`/chores/${id}/nudge`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      all_assignees: notifyAllAssignees,
      message: message || '',
    }),
  })
}

const UpdateChoreAssignee = (id, assignee) => {
  return Fetch(`/chores/${id}/assignee`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({
      assignee: Number(assignee),
      updatedAt: new Date().toISOString(),
    }),
  })
}

const CreateChore = chore => {
  return Fetch(`/chores/`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(chore),
  })
}

const DeleteChore = id => {
  return Fetch(`/chores/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const SaveChore = chore => {
  return Fetch(`/chores/`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(chore),
  })
}

const UpdateChorePriority = (id, priority) => {
  return Fetch(`/chores/${id}/priority `, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ priority: priority }),
  })
}
const GetChoreHistory = choreId => {
  return Fetch(`/chores/${choreId}/history`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const DeleteChoreHistory = (choreId, id) => {
  return Fetch(`/chores/${choreId}/history/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const UpdateChoreHistory = (choreId, id, choreHistory) => {
  return Fetch(`/chores/${choreId}/history/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(choreHistory),
  })
}

const GetAllCircleMembers = async () => {
  const resp = await Fetch(`/circles/members`, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const UpdateMemberRole = async (memberId, role) => {
  return Fetch(`/circles/members/role`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ role, memberId }),
  })
}

const GetUserProfile = () => {
  return Fetch(`/users/profile`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetUserCircle = () => {
  return Fetch(`/circles/`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

export const PreviewCircleInvite = inviteCode =>
  Fetch(`/circles/invite?invite_code=${encodeURIComponent(inviteCode)}`, {
    method: 'GET',
    headers: HEADERS(),
  })

const JoinCircle = inviteCode => {
  return Fetch(`/circles/join?invite_code=${encodeURIComponent(inviteCode)}`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const GetCircleMemberRequests = () => {
  return Fetch(`/circles/members/requests`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const AcceptCircleMemberRequest = id => {
  return Fetch(`/circles/members/requests/accept?requestId=${id}`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}

const DeclineCircleMemberRequest = id => {
  return Fetch(`/circles/members/requests/decline?requestId=${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const LeaveCircle = id => {
  return Fetch(`/circles/leave?circle_id=${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const DeleteCircleMember = (circleID, memberID) => {
  return Fetch(`/circles/${circleID}/members/delete?member_id=${memberID}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const UpdateUserDetails = userDetails => {
  return Fetch(`/users`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(userDetails),
  })
}

const UpdateNotificationTarget = notificationTarget => {
  return Fetch(`/users/targets`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(notificationTarget),
  })
}

const GetNotificationPreferences = () => {
  return Fetch(`/users/notifications/preferences`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const UpdateNotificationPreferences = preference => {
  return Fetch(`/users/notifications/preferences`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(preference),
  })
}

const GetSubscriptionSession = () => {
  return Fetch(`/payments/create-subscription`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CancelSubscription = () => {
  return Fetch(`/payments/cancel-subscription`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const GetThings = () => {
  return Fetch(`/things`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const CreateThing = thing => {
  return Fetch(`/things`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(thing),
  })
}

const SaveThing = thing => {
  return Fetch(`/things`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(thing),
  })
}

const UpdateThingState = thing => {
  return Fetch(`/things/${thing.id}/state?value=${thing.state}`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}
const DeleteThing = id => {
  return Fetch(`/things/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const GetThingHistory = (id, offset) => {
  return Fetch(`/things/${id}/history?offset=${offset}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateLongLiveToken = payload => {
  return Fetch(`/users/tokens`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(payload),
  })
}
const GetAPITokenScopes = () =>
  Fetch('/users/tokens/scopes', { method: 'GET', headers: HEADERS() })

const UpdateAPIToken = (id, payload) =>
  Fetch(`/users/tokens/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(payload),
  })

const DeleteLongLiveToken = id => {
  return Fetch(`/users/tokens/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const GetLongLiveTokens = () => {
  return Fetch(`/users/tokens`, {
    method: 'GET',
    headers: HEADERS(),
  })
}
const PutNotificationTarget = (platform, deviceToken) => {
  return Fetch(`/users/targets`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ platform, deviceToken }),
  })
}
// Donetick Bridge (hosted push-notification relay for self-hosted instances).
// These call Core's own /api/v1/bridge/* endpoints; the browser never talks
// to Bridge directly and never persists the instance token.
const GetBridgeStatus = () => {
  return Fetch(`/bridge/status`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const ConnectBridge = ({ baseUrl, instanceId, instanceToken }) => {
  return Fetch(`/bridge/connect`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ baseUrl, instanceId, instanceToken }),
  })
}

const RotateBridgeCredential = ({ baseUrl, instanceId, instanceToken }) => {
  return Fetch(`/bridge/rotate`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ baseUrl, instanceId, instanceToken }),
  })
}

const DisconnectBridge = () => {
  return Fetch(`/bridge/disconnect`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const CreateLabel = label => {
  return Fetch(`/labels`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(label),
  })
}

const GetLabels = async () => {
  const resp = await Fetch(`/labels`, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const GetResource = async () => {
  await apiClient.init()
  const basedURL = apiManager.getApiURL()
  const resp = await fetch(`${basedURL}/resource`, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const UpdateLabel = label => {
  return Fetch(`/labels`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(label),
  })
}
const DeleteLabel = id => {
  return Fetch(`/labels/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const ChangePassword = (verifiticationCode, password) => {
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/auth/password?c=${verifiticationCode}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: password }),
  })
}

const ResetPassword = async email => {
  await apiClient.init()
  const basedURL = apiManager.getApiURL()
  return fetch(`${basedURL}/auth/reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email }),
  })
}

// MFA Related Functions
const GetMFAStatus = () => {
  return Fetch(`/users/mfa/status`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const SetupMFA = () => {
  return Fetch(`/users/mfa/setup`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const ConfirmMFA = (secret, code, backupCodes) => {
  return Fetch(`/users/mfa/confirm`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      secret,
      code,
      backupCodes,
    }),
  })
}

const DisableMFA = code => {
  return Fetch(`/users/mfa/disable`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ code }),
  })
}

const RegenerateBackupCodes = code => {
  return Fetch(`/users/mfa/regenerate-backup-codes`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ code }),
  })
}

const VerifyMFA = (sessionToken, code) => {
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/auth/mfa/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sessionToken,
      code,
    }),
  })
}

export const UpdatePlannedFor = ({ id, nextDueDate, plannedFor, updatedAt }) =>
  ActionFetch(`/chores/${id}/plannedFor`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plannedFor, nextDueDate, updatedAt }),
  })

const UpdateDueDate = (id, dueDate) => {
  return Fetch(`/chores/${id}/dueDate`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      updatedAt: new Date().toISOString(),
    }),
  })
}

const RedeemPoints = (userId, points, circleID) => {
  return Fetch(`/circles/${circleID}/members/points/redeem`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ points, userId }),
  })
}

const GetRewards = async () => {
  const resp = await Fetch(`/rewards`, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const CreateReward = reward => {
  return Fetch(`/rewards`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(reward),
  }).then(response => response.json())
}

const UpdateReward = (id, reward) => {
  return Fetch(`/rewards/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(reward),
  }).then(response => response.json())
}

const DeleteReward = id => {
  return Fetch(`/rewards/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const RedeemReward = (id, note) => {
  return Fetch(`/rewards/${id}/redeem`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ note: note || null }),
  }).then(response => response.json())
}

const GetRedemptions = async (status = null) => {
  const query = status ? `?status=${status}` : ''
  const resp = await Fetch(`/rewards/redemptions${query}`, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const ApproveRedemption = id => {
  return Fetch(`/rewards/redemptions/${id}/approve`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({}),
  })
}

const RejectRedemption = (id, note) => {
  return Fetch(`/rewards/redemptions/${id}/reject`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ note: note || null }),
  })
}
const RefreshToken = async () => {
  const basedURL = apiManager.getApiURL()

  // Check if running on native platform
  const isNative =
    typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()

  if (isNative) {
    // For native platforms, send refresh token in request body
    const { Preferences } = await import('@capacitor/preferences')
    const { value: refreshToken } = await Preferences.get({
      key: 'refresh_token',
    })

    if (!refreshToken) {
      throw new Error('No refresh token available')
    }

    return fetch(`${basedURL}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
  } else {
    // For web, continue using cookies
    return fetch(`${basedURL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: HEADERS(),
    })
  }
}
const GetChoresHistory = async (limit, includeMembers) => {
  var url = `/chores/history`
  if (!limit) limit = 7

  if (limit) {
    url += `?limit=${limit}`
  }
  if (includeMembers) {
    url += `&members=true`
  }
  const resp = await Fetch(url, {
    method: 'GET',
    headers: HEADERS(),
  })
  return resp.json()
}

const PutWebhookURL = url => {
  return Fetch(`/users/webhook`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ url }),
  })
}

const GetStorageUsage = () => {
  return Fetch(`/users/storage`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetCalendarURL = () => {
  return Fetch(`/chores/calendar/url`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateCalendarURL = () => {
  return Fetch(`/chores/calendar/url`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const RotateCalendarURL = () => {
  return Fetch(`/chores/calendar/url/rotate`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const RevokeCalendarURL = () => {
  return Fetch(`/chores/calendar/url`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

// Timer/TimeSession API functions
const GetChoreTimer = choreId => {
  return Fetch(`/chores/${choreId}/timer`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const UpdateTimeSession = (choreId, sessionId, sessionData) => {
  return ActionFetch(`/chores/${choreId}/timer/${sessionId}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(sessionData),
  })
}

const DeleteTimeSession = (choreId, sessionId) => {
  return ActionFetch(`/chores/${choreId}/timer/${sessionId}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const ResetChoreTimer = choreId => {
  return ActionFetch(`/chores/${choreId}/timer/reset`, {
    method: 'PUT',
    headers: HEADERS(),
  })
}

const ClearChoreTimer = choreId => {
  return ActionFetch(`/chores/${choreId}/timer`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const CheckUserDeletion = password => {
  return Fetch(`/users/delete/check`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      password,
    }),
  })
}

const DeleteUser = (password, confirmation, transferOptions = []) => {
  return Fetch(`/users/delete`, {
    method: 'DELETE',
    headers: HEADERS(),
    body: JSON.stringify({
      password,
      confirmation,
      transferOptions,
    }),
  })
}

// Emails a deletion link to accounts that have no password to confirm with.
const RequestAccountDeletion = () => {
  return Fetch(`/users/delete/request`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

// Public: the emailed link may open in a browser that is signed out, or signed
// in as someone else, so no session headers go with it.
const ConfirmAccountDeletion = async (token, confirmation) => {
  await apiClient.init()
  const baseURL = apiManager.getApiURL()
  return fetch(`${baseURL}/auth/account-deletion/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token, confirmation }),
  })
}

const UploadChoreAttachment = (
  file,
  entityType,
  { draftId, entityId } = {},
) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('entityType', entityType)
  if (entityId != null) formData.append('entityId', String(entityId))
  if (draftId != null) formData.append('draftId', draftId)
  return apiClient.upload('/assets/chore', formData)
}

const DeleteDraftAttachment = filePath => {
  return Fetch(`/assets/chore`, {
    method: 'DELETE',
    headers: HEADERS(),
    body: JSON.stringify({ file_path: filePath }),
  })
}

// Returns a fresh signed URL for a stored asset path the current user may access.
const SignAssetURL = path => {
  return Fetch(`/files/sign?path=${encodeURIComponent(path)}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetChoreAttachments = choreId => {
  return Fetch(`/chores/${choreId}/attachments`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const DeleteChoreAttachment = (choreId, filePath) => {
  return Fetch(`/chores/${choreId}/attachments`, {
    method: 'DELETE',
    headers: HEADERS(),
    body: JSON.stringify({ file_path: filePath }),
  })
}

const CreateBackup = (encryptionKey, includeAssets = true, backupName = '') => {
  return Fetch(`/backup/create`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      encryption_key: encryptionKey,
      include_assets: includeAssets,
      backup_name: backupName,
    }),
  })
}

const RestoreBackup = (encryptionKey, backupData) => {
  return Fetch(`/backup/restore`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      encryption_key: encryptionKey,
      backup_data: backupData,
    }),
  })
}

const RegisterDeviceToken = (
  token,
  deviceId,
  platform,
  appVersion,
  deviceModel,
) => {
  return Fetch(`/devices/tokens`, {
    method: 'POST',
    skipAuthRecovery: true,
    headers: HEADERS(),
    body: JSON.stringify({
      token,
      deviceId,
      platform,
      appVersion,
      deviceModel,
    }),
  })
}

const UnregisterDeviceToken = (deviceId, token) => {
  return Fetch(`/devices/tokens`, {
    method: 'DELETE',
    skipAuthRecovery: true,
    headers: HEADERS(),
    body: JSON.stringify({
      deviceId,
      token,
    }),
  })
}

// Launch-time heartbeat that keeps this device's registration from being
// reaped as inactive, without re-sending an unchanged token. A 404 means the
// server has no active row for this device and the caller must re-register.
const UpdateDeviceActivity = deviceId => {
  return Fetch(`/devices/tokens/${encodeURIComponent(deviceId)}/activity`, {
    method: 'PUT',
    skipAuthRecovery: true,
    headers: HEADERS(),
  })
}

const GetDeviceTokens = (active = true) => {
  return Fetch(`/devices/tokens?active=${active}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

// Child User Management Functions
const CreateChildUser = (childName, displayName, password) => {
  return Fetch(`/users/subaccounts`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({
      childName,
      displayName,
      password,
    }),
  })
}

const GetChildUsers = () => {
  return Fetch(`/users/subaccounts`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const UpdateChildPassword = (childUserId, password) => {
  return Fetch(`/users/subaccounts/password`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({
      childUserId,
      password,
    }),
  })
}

const DeleteChildUser = childUserId => {
  return Fetch(`/users/subaccounts/${childUserId}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

// Project-related API functions
const GetProjects = () => {
  return Fetch(`/projects`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetProjectById = id => {
  return Fetch(`/projects/${id}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateProject = project => {
  return Fetch(`/projects`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(project),
  })
}

const UpdateProject = (id, project) => {
  return Fetch(`/projects/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(project),
  })
}

const DeleteProject = id => {
  return ActionFetch(`/projects/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

// Server-side dry run of a change of who can see a project: which tasks change
// assignees and who gains or loses access. Nothing is written.
const PreviewProjectAccess = (id, access) => {
  return Fetch(`/projects/${id}/access-preview`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(access),
  })
}

// Project board: sections (columns) are shared by everyone who can see the
// project; the view preference (board vs list) is private to each user.
const GetProjectSections = projectId => {
  return Fetch(`/projects/${projectId}/sections`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateProjectSection = (projectId, name) => {
  return Fetch(`/projects/${projectId}/sections`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify({ name }),
  })
}

const RenameProjectSection = (projectId, sectionId, name) => {
  return Fetch(`/projects/${projectId}/sections/${sectionId}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ name }),
  })
}

const DeleteProjectSection = (projectId, sectionId) => {
  return Fetch(`/projects/${projectId}/sections/${sectionId}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const MoveProjectSection = (projectId, sectionId, afterSectionId) => {
  return Fetch(`/projects/${projectId}/sections/${sectionId}/move`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({ afterSectionId: afterSectionId ?? null }),
  })
}

const MoveProjectChore = (projectId, choreId, sectionId, afterChoreId) => {
  return Fetch(`/projects/${projectId}/board/chores/${choreId}/move`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify({
      sectionId,
      afterChoreId: afterChoreId ?? null,
    }),
  })
}

// Away: who is away, and when. A plain Fetch for the list, because an older server answers 404 and that is not a failure.
const GetAway = () => {
  return Fetch(`/away`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateAway = body => {
  return ActionFetch(`/away`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(body),
  })
}

const UpdateAway = (id, body) => {
  return ActionFetch(`/away/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(body),
  })
}

const EndAway = id => {
  return ActionFetch(`/away/${id}/end`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

// Filter-related API functions
const GetFilters = () => {
  return Fetch(`/filters`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetPinnedFilters = () => {
  return Fetch(`/filters/pinned`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetFiltersByUsage = () => {
  return Fetch(`/filters/by-usage`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const GetFilterById = id => {
  return Fetch(`/filters/${id}`, {
    method: 'GET',
    headers: HEADERS(),
  })
}

const CreateFilter = filter => {
  return Fetch(`/filters`, {
    method: 'POST',
    headers: HEADERS(),
    body: JSON.stringify(filter),
  })
}

const UpdateFilter = (id, filter) => {
  return Fetch(`/filters/${id}`, {
    method: 'PUT',
    headers: HEADERS(),
    body: JSON.stringify(filter),
  })
}

const DeleteFilter = id => {
  return Fetch(`/filters/${id}`, {
    method: 'DELETE',
    headers: HEADERS(),
  })
}

const ToggleFilterPin = id => {
  return Fetch(`/filters/${id}/toggle-pin`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

const TrackFilterUsage = id => {
  return Fetch(`/filters/${id}/track-usage`, {
    method: 'POST',
    headers: HEADERS(),
  })
}

export {
  AcceptCircleMemberRequest,
  ApproveChore,
  ApproveRedemption,
  ArchiveChore,
  CancelSubscription,
  ChangePassword,
  CheckUserDeletion,
  ClearChoreTimer,
  CompleteSubTask,
  ConfirmAccountDeletion,
  ConfirmMFA,
  ConnectBridge,
  CreateAway,
  CreateBackup,
  CreateCalendarURL,
  CreateChildUser,
  CreateChore,
  createChore,
  CreateFilter,
  CreateLabel,
  CreateLongLiveToken,
  CreateProject,
  CreateProjectSection,
  CreateReward,
  CreateThing,
  DeclineCircleMemberRequest,
  DeleteChildUser,
  DeleteChore,
  DeleteChoreAttachment,
  DeleteChoreHistory,
  DeleteCircleMember,
  DeleteDraftAttachment,
  DeleteFilter,
  DeleteLabel,
  DeleteLongLiveToken,
  DeleteProject,
  DeleteProjectSection,
  DeleteReward,
  DeleteThing,
  DeleteTimeSession,
  DeleteUser,
  DisableMFA,
  DisconnectBridge,
  EndAway,
  GetAllCircleMembers,
  GetAllUsers,
  GetAPITokenScopes,
  GetArchivedChores,
  GetAway,
  GetBridgeStatus,
  GetCalendarURL,
  GetChildUsers,
  GetChoreAttachments,
  GetChoreByID,
  GetChoreDetails,
  GetChoreHistory,
  GetChores,
  GetChoresHistory,
  GetChoresNew,
  GetChoreTimer,
  GetCircleMemberRequests,
  GetDeviceTokens,
  GetFilterById,
  GetFilters,
  GetFiltersByUsage,
  GetLabels,
  GetLongLiveTokens,
  GetMFAStatus,
  GetNotificationPreferences,
  GetPinnedFilters,
  GetProjectById,
  GetProjects,
  GetProjectSections,
  GetRedemptions,
  GetResource,
  GetRewards,
  GetStorageUsage,
  GetSubscriptionSession,
  GetThingHistory,
  GetThings,
  GetUserCircle,
  GetUserProfile,
  JoinCircle,
  LeaveCircle,
  login,
  logout,
  MarkChoreComplete,
  MoveProjectChore,
  MoveProjectSection,
  NudgeChore,
  PauseChore,
  PreviewProjectAccess,
  PutNotificationTarget,
  PutWebhookURL,
  RedeemPoints,
  RedeemReward,
  RefreshToken,
  RegenerateBackupCodes,
  RegisterDeviceToken,
  RejectChore,
  RejectRedemption,
  RenameProjectSection,
  RequestAccountDeletion,
  ResetChoreTimer,
  ResetPassword,
  RestoreBackup,
  RevokeCalendarURL,
  RotateBridgeCredential,
  RotateCalendarURL,
  SaveChore,
  SaveThing,
  SetupMFA,
  SignAssetURL,
  signUp,
  SkipChore,
  StartChore,
  ToggleFilterPin,
  TrackFilterUsage,
  UnArchiveChore,
  UndoChoreAction,
  UnregisterDeviceToken,
  UpdateAPIToken,
  UpdateAway,
  UpdateChildPassword,
  UpdateChoreAssignee,
  UpdateChoreHistory,
  UpdateChorePriority,
  UpdateDeviceActivity,
  UpdateDueDate,
  UpdateFilter,
  UpdateLabel,
  UpdateMemberRole,
  UpdateNotificationPreferences,
  UpdateNotificationTarget,
  UpdatePassword,
  UpdateProject,
  UpdateReward,
  UpdateThingState,
  UpdateTimeSession,
  UpdateUserDetails,
  UploadChoreAttachment,
  VerifyMFA,
}
