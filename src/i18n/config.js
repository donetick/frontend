// One moment locale per language the app offers (see AVAILABLE_LANGUAGES in
// LocalizationContext). Without the import, moment.locale() falls back to
// English and every relative time and weekday stays untranslated.
import 'moment/dist/locale/ar'
import 'moment/dist/locale/cs'
import 'moment/dist/locale/de'
import 'moment/dist/locale/es'
import 'moment/dist/locale/fr'
import 'moment/dist/locale/he'
import 'moment/dist/locale/it'
import 'moment/dist/locale/ja'
import 'moment/dist/locale/nl'
import 'moment/dist/locale/pl'
import 'moment/dist/locale/pt-br'
import 'moment/dist/locale/ro'
import 'moment/dist/locale/ru'
import 'moment/dist/locale/zh-cn'

import i18n from 'i18next'
import moment from 'moment'
import { initReactI18next } from 'react-i18next'

import { english, localeBackend, namespaces } from './resources'
import { getStoredLanguage } from './storedLanguage'

// moment's Arabic locale writes Eastern Arabic digits, while counts coming
// from i18next and every input field use Western ones. Keep a single digit
// system on screen.
moment.updateLocale('ar', { postformat: string => string })
// Importing or updating a locale also makes it the global one; the language
// itself is applied by LocalizationProvider.
moment.locale('en')

i18n
  .use(localeBackend)
  .use(initReactI18next)
  .init({
    // The language picked in Settings. The device language is not used yet:
    // most translations are too incomplete to be switched on unasked.
    lng: getStoredLanguage(),
    // The two Spanish files are translated separately. A gap in one is better
    // filled from the other than from English.
    fallbackLng: { es: ['es-ES', 'en'], default: ['en'] },
    debug: import.meta.env.DEV,
    returnEmptyString: false,
    interpolation: {
      escapeValue: false,
    },

    // English ships inside the app; the backend loads the other languages.
    resources: { en: english },
    partialBundledLanguages: true,

    ns: namespaces,
    defaultNS: 'common',

    react: {
      useSuspense: true,
    },
  })

export default i18n
