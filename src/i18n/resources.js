// Locale files are part of the build rather than fetched from /locales, so
// text always matches the app version and works offline. English is bundled as
// the fallback. Each other language is one chunk (see `locale-` in
// vite.config.mjs), loaded when it is first used.
const englishFiles = import.meta.glob('./locales/en/*.json', {
  eager: true,
  import: 'default',
})
const translatedFiles = import.meta.glob(
  ['./locales/*/*.json', '!./locales/en/*.json'],
  { import: 'default' },
)

export const english = Object.fromEntries(
  Object.entries(englishFiles).map(([path, strings]) => [
    path.match(/([^/]+)\.json$/)[1],
    strings,
  ]),
)

export const namespaces = Object.keys(english)

export const localeBackend = {
  type: 'backend',
  init() {},
  read(language, namespace, callback) {
    const load = translatedFiles[`./locales/${language}/${namespace}.json`]
    // Not every language has every file. Those strings fall back to English.
    if (!load) {
      callback(null, {})
      return
    }
    load().then(
      strings => callback(null, strings),
      error => callback(error, null),
    )
  },
}
