import i18n from 'i18next'

import importErrors from '../../i18n/locales/en/importErrors.json' with { type: 'json' }

// The portable importer can also run outside the app, before i18n is set up.
let standalone
export function importMessage(key, values) {
  if (i18n.isInitialized) return i18n.t(`importErrors:${key}`, values)
  if (!standalone) {
    standalone = i18n.createInstance()
    standalone.init({
      lng: 'en',
      resources: { en: { importErrors } },
      interpolation: { escapeValue: false },
    })
  }
  return standalone.t(`importErrors:${key}`, values)
}
