import { Preferences } from '@capacitor/preferences'

// Self-hosted servers are commonly fronted by an authenticating reverse proxy
// (Pangolin, Cloudflare Access, an nginx auth_request front door). Those
// proxies reject every request that does not carry their token header, and the
// app had no way to attach one — donetick/donetick#790.
//
// Headers are stored keyed by server origin, not globally: a proxy token for
// one server must never ride along on a request to another server, and never
// on a request to a third-party endpoint (analytics, webhook relays, push).

export const MAX_CUSTOM_HEADERS = 6
const MAX_HEADER_NAME_LENGTH = 64
const MAX_HEADER_VALUE_LENGTH = 512

const STORAGE_KEY = 'customHeaders'

// Owned by the browser, the WebView or ApiClient itself. A user-supplied
// duplicate is either dropped silently or — for Authorization — would knock out
// the JWT every request authenticates with, which looks like a broken login.
const RESERVED_HEADERS = new Set([
  'accept-encoding',
  'access-control-request-headers',
  'access-control-request-method',
  'authorization',
  'connection',
  'content-length',
  'content-type',
  'cookie',
  'dnt',
  'expect',
  'forwarded',
  'host',
  'keep-alive',
  'origin',
  'referer',
  'secretkey',
  'set-cookie',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'user-agent',
  'x-forwarded-for',
  'x-forwarded-host',
  // App-internal credential, not just browser plumbing: the app attaches it
  // itself while impersonating (ApiClient.getHeaders), and `secretkey` is the
  // Donetick MCP token (MCPSettings) — neither may come from this config.
  'x-impersonate-user-id',
  'x-real-ip',
])

// RFC 7230 token production: `tchar` only. Anything else is either a typo or an
// attempt to smuggle a second header through the name.
const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/

// Control characters in a value are header-injection payloads (a CR/LF is a
// second header smuggled into the first). The runtime rejects them anyway;
// rejecting here turns that into a message the user can act on.
const hasControlChars = value =>
  [...value].some(ch => {
    const code = ch.codePointAt(0)
    return code < 0x20 || code === 0x7f
  })

// origin (lowercase) -> { 'lowercased-name': { name, value } }
let cache = null

const normalizeOrigin = url => {
  if (!url) return null
  try {
    return new URL(url).origin.toLowerCase()
  } catch {
    return null
  }
}

const isReservedName = name => {
  const lower = name.toLowerCase()
  // `Proxy-*` and `Sec-*` are forbidden wholesale by the fetch spec; the
  // browser would drop them silently, so reject them with a message instead.
  return (
    RESERVED_HEADERS.has(lower) ||
    lower.startsWith('proxy-') ||
    lower.startsWith('sec-')
  )
}

/**
 * @returns {null|string} an i18n key under `server.headers.*`, or null if valid.
 */
const validateHeaderPair = (rawName, rawValue) => {
  const name = (rawName ?? '').trim()
  const value = (rawValue ?? '').trim()

  if (!name) return 'emptyName'
  if (name.length > MAX_HEADER_NAME_LENGTH) return 'nameTooLong'
  if (!HEADER_NAME_RE.test(name)) return 'invalidName'
  if (isReservedName(name)) return 'reservedName'

  if (!value) return 'emptyValue'
  if (value.length > MAX_HEADER_VALUE_LENGTH) return 'valueTooLong'
  if (hasControlChars(value)) return 'invalidValue'

  return null
}

const entriesToCache = entries => {
  const byOrigin = new Map()
  for (const entry of entries) {
    if (!entry?.origin || !entry?.name) continue
    if (!byOrigin.has(entry.origin)) byOrigin.set(entry.origin, {})
    byOrigin.get(entry.origin)[entry.name.toLowerCase()] = {
      name: entry.name,
      value: entry.value,
    }
  }
  return byOrigin
}

const cacheToEntries = cache => {
  const entries = []
  for (const [origin, byName] of cache) {
    for (const { name, value } of Object.values(byName)) {
      entries.push({ origin, name, value })
    }
  }
  return entries
}

/** Reads the stored headers into the in-memory cache and returns it. */
export const loadCustomHeaders = async () => {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY })
    const parsed = value ? JSON.parse(value) : []
    cache = entriesToCache(Array.isArray(parsed) ? parsed : [])
  } catch (error) {
    console.error('Failed to load custom headers', error)
    if (!cache) cache = new Map()
  }
  return cache
}

/**
 * Custom headers that apply to `url`, or an empty object. Synchronous on
 * purpose: header assembly happens in request builders, and ApiClient.init()
 * (which every server call awaits) primes the cache first.
 */
export const getCustomHeadersFor = url => {
  const origin = normalizeOrigin(url)
  if (!origin || !cache) return {}
  const byName = cache.get(origin)
  if (!byName) return {}
  const headers = {}
  for (const { name, value } of Object.values(byName)) headers[name] = value
  return headers
}

/**
 * Merges the proxy headers for `url` into `headers`. Caller-supplied headers
 * win, so a per-request Authorization can never be overwritten by a stored one.
 */
export const applyCustomHeaders = (headers = {}, url) => {
  const custom = getCustomHeadersFor(url)
  if (Object.keys(custom).length === 0) return headers
  const merged = { ...custom, ...headers }
  for (const key of Object.keys(merged)) {
    if (merged[key] === undefined || merged[key] === null) delete merged[key]
  }
  return merged
}

/**
 * Replaces the stored pairs for `url`'s origin.
 * @returns {{ ok: boolean, headers: Array, errors: Array<string> }}
 *          `errors` holds i18n keys under `server.headers.*`.
 */
export const saveCustomHeadersFor = async (url, pairs = []) => {
  if (!cache) await loadCustomHeaders()
  const origin = normalizeOrigin(url)
  if (!origin) return { ok: false, headers: [], errors: ['invalidUrl'] }

  const errors = []
  const byName = {}
  let count = 0

  for (const pair of pairs) {
    const name = (pair?.name ?? '').trim()
    const value = (pair?.value ?? '').trim()
    // Blank rows are just the UI's spare inputs, not user intent.
    if (!name && !value) continue

    const error = validateHeaderPair(name, value)
    if (error) {
      errors.push(error)
      continue
    }
    const lower = name.toLowerCase()
    if (!byName[lower] && count >= MAX_CUSTOM_HEADERS) {
      errors.push('tooMany')
      continue
    }
    if (!byName[lower]) count += 1
    byName[lower] = { name, value }
  }

  if (errors.length) return { ok: false, headers: [], errors }

  if (Object.keys(byName).length) cache.set(origin, byName)
  else cache.delete(origin)

  try {
    await Preferences.set({
      key: STORAGE_KEY,
      value: JSON.stringify(cacheToEntries(cache)),
    })
  } catch (error) {
    console.error('Failed to store custom headers', error)
    return { ok: false, headers: [], errors: ['storageFailed'] }
  }

  return { ok: true, headers: Object.values(byName), errors: [] }
}

/** Drops the pairs stored for one origin (used by "reset to default server"). */
export const clearCustomHeadersFor = async url => {
  if (!cache) await loadCustomHeaders()
  const origin = normalizeOrigin(url)
  if (!origin || !cache?.delete(origin)) return
  try {
    await Preferences.set({
      key: STORAGE_KEY,
      value: JSON.stringify(cacheToEntries(cache)),
    })
  } catch (error) {
    // The in-memory cache is already cleared, so the headers cannot reach a
    // request even if persisting the deletion fails; a reset button must not
    // reject over that.
    console.error('Failed to clear stored headers', error)
  }
}
