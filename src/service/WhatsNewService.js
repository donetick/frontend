import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

import { isCloudInstance } from './FeedbackService'

const STATE_KEY = 'whatsNewState'
const DEFAULT_CHANGELOG_URL = 'https://donetick.com/app/changelog/releases.json'

const defaultState = {
  observedVersion: null,
  seenVersion: null,
}

let cachedState = null

export const normalizeVersion = value => {
  const match = String(value || '').match(/\d+(?:\.\d+){0,3}/)
  return match?.[0] || null
}

export const compareVersions = (left, right) => {
  const leftParts = (normalizeVersion(left) || '0').split('.').map(Number)
  const rightParts = (normalizeVersion(right) || '0').split('.').map(Number)
  const length = Math.max(leftParts.length, rightParts.length)

  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] || 0) - (rightParts[index] || 0)
    if (difference !== 0) return difference > 0 ? 1 : -1
  }
  return 0
}

const readState = async () => {
  if (cachedState) return cachedState
  try {
    const { value } = await Preferences.get({ key: STATE_KEY })
    cachedState = { ...defaultState, ...(value ? JSON.parse(value) : {}) }
  } catch (error) {
    console.warn('WhatsNewService: unable to read state', error)
    cachedState = { ...defaultState }
  }
  return cachedState
}

const writeState = async patch => {
  const current = await readState()
  cachedState = { ...current, ...patch }
  try {
    await Preferences.set({
      key: STATE_KEY,
      value: JSON.stringify(cachedState),
    })
  } catch (error) {
    console.warn('WhatsNewService: unable to persist state', error)
  }
  return cachedState
}

export const getCurrentAppVersion = async () => {
  if (Capacitor.isNativePlatform()) {
    try {
      const { App } = await import('@capacitor/app')
      const info = await App.getInfo()
      const nativeVersion = normalizeVersion(info.version)
      if (nativeVersion) return nativeVersion
    } catch (error) {
      console.warn('WhatsNewService: unable to read native app version', error)
    }
  }
  return normalizeVersion(import.meta.env.VITE_APP_VERSION) || '0.0.0'
}

export const getChangelogPlatform = () => {
  const platform = Capacitor.getPlatform()
  if (platform === 'ios' || platform === 'android') return platform
  if (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true)
  ) {
    return 'pwa'
  }
  return 'web'
}

export const getVersionState = async () => {
  const currentVersion = await getCurrentAppVersion()
  const state = await readState()

  if (!state.observedVersion) {
    await writeState({
      observedVersion: currentVersion,
      seenVersion: currentVersion,
    })
    return { currentVersion, fromVersion: currentVersion, isFreshInstall: true }
  }

  const observedComparison = compareVersions(
    currentVersion,
    state.observedVersion,
  )

  // A downgrade should become a new baseline rather than showing release notes
  // for a version that is no longer installed.
  if (observedComparison < 0) {
    await writeState({
      observedVersion: currentVersion,
      seenVersion: currentVersion,
    })
    return { currentVersion, fromVersion: currentVersion, isFreshInstall: true }
  }

  if (observedComparison > 0) {
    await writeState({ observedVersion: currentVersion })
  }

  return {
    currentVersion,
    fromVersion: state.seenVersion || state.observedVersion,
    isFreshInstall: false,
  }
}

export const markWhatsNewSeen = version =>
  writeState({
    observedVersion: normalizeVersion(version),
    seenVersion: normalizeVersion(version),
  })

const asList = value => {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

const matchesTarget = (item, keys, target) => {
  const configured = keys.flatMap(key => asList(item?.[key]))
  if (!configured.length) return true
  return configured.some(
    value => value === 'all' || String(value).toLowerCase() === target,
  )
}

const normalizeHighlight = (highlight, deployment, platform) => {
  if (typeof highlight === 'string') return { text: highlight }
  if (!highlight || typeof highlight !== 'object' || !highlight.text)
    return null
  if (
    !matchesTarget(
      highlight,
      ['deployments', 'audiences', 'audience'],
      deployment,
    ) ||
    !matchesTarget(highlight, ['platforms', 'platform'], platform)
  ) {
    return null
  }
  return highlight
}

const normalizeRelease = (release, deployment, platform) => {
  const version = normalizeVersion(release?.version)
  if (!version || !release || typeof release !== 'object') return null
  if (
    !matchesTarget(
      release,
      ['deployments', 'audiences', 'audience'],
      deployment,
    ) ||
    !matchesTarget(release, ['platforms', 'platform'], platform)
  ) {
    return null
  }

  const highlights = asList(release.highlights)
    .map(item => normalizeHighlight(item, deployment, platform))
    .filter(Boolean)

  if (!release.summary && !highlights.length) return null
  return { ...release, version, highlights }
}

export const fetchChangelog = async ({ fromVersion, toVersion } = {}) => {
  const [isCloud, currentVersion] = await Promise.all([
    isCloudInstance(),
    toVersion ? Promise.resolve(toVersion) : getCurrentAppVersion(),
  ])
  const deployment = isCloud ? 'cloud' : 'selfhosted'
  const platform = getChangelogPlatform()
  const endpoint = import.meta.env.VITE_CHANGELOG_URL || DEFAULT_CHANGELOG_URL
  const url = new URL(endpoint)

  url.searchParams.set('deployment', deployment)
  url.searchParams.set('platform', platform)
  url.searchParams.set('to', normalizeVersion(currentVersion) || currentVersion)
  if (fromVersion) {
    url.searchParams.set('from', normalizeVersion(fromVersion) || fromVersion)
  }

  const response = await fetch(url, {
    cache: 'no-cache',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Changelog request failed with HTTP ${response.status}`)
  }

  const payload = await response.json()
  const rawReleases = Array.isArray(payload) ? payload : payload?.releases
  if (!Array.isArray(rawReleases)) {
    throw new Error('Changelog response does not contain a releases array')
  }

  const from = normalizeVersion(fromVersion)
  const to = normalizeVersion(currentVersion)
  const releases = rawReleases
    .map(release => normalizeRelease(release, deployment, platform))
    .filter(Boolean)
    .filter(release => !from || compareVersions(release.version, from) > 0)
    .filter(release => !to || compareVersions(release.version, to) <= 0)
    .sort((left, right) => compareVersions(right.version, left.version))

  return {
    deployment,
    platform,
    releases,
    requestUrl: url.toString(),
  }
}

export const getChangelogHomeUrl = () => 'https://donetick.com/app/changelog'
