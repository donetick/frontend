import { createFakeServer } from './fakeServer'

/**
 * Cuts the preview off from the real account in this browser. Must run before
 * any app module loads, because some of them read storage as they are
 * imported.
 */
export const installSandbox = ({ options, screen }) => {
  const server = screen.server ?? options.server

  const values = new Map()
  const storage = {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: key => values.get(String(key)) ?? null,
    key: index => [...values.keys()][index] ?? null,
    removeItem: key => values.delete(String(key)),
    setItem: (key, value) => values.set(String(key), String(value)),
  }
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: storage,
  })

  // Holds the pending invite, which would redirect the next real sign-in.
  const cookies = new Map()
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => [...cookies].map(pair => pair.join('=')).join('; '),
    set: text => {
      const [pair] = String(text).split(';')
      const [name, ...value] = pair.split('=')
      cookies.set(name.trim(), value.join('='))
    },
  })

  const realIndexedDB = window.indexedDB
  const scoped = name => `onboarding-preview:${name}`
  Object.defineProperty(window, 'indexedDB', {
    configurable: true,
    value: {
      cmp: (a, b) => realIndexedDB.cmp(a, b),
      databases: async () => [],
      deleteDatabase: name => realIndexedDB.deleteDatabase(scoped(name)),
      open: (name, version) => realIndexedDB.open(scoped(name), version),
    },
  })

  const realFetch = window.fetch.bind(window)
  const answer = createFakeServer({ account: screen.account, server })
  window.fetch = async (input, init) => {
    const url = String(input?.url ?? input)
    if (url.includes('/api/v1')) return answer(url, init)
    // The app's own files. Anything else, such as analytics, goes nowhere.
    const isOwn = new URL(url, window.location.origin).host === location.host
    return isOwn ? realFetch(input, init) : new Response('{}')
  }

  storage.setItem(
    'CapacitorStorage.customServerUrl',
    server === 'official' ? 'https://api.donetick.com' : window.location.origin,
  )
  storage.setItem('joy-mode', options.theme)
  storage.setItem('themeMode', JSON.stringify(options.theme))
  if (screen.account) {
    storage.setItem('token', 'preview')
  }
}
