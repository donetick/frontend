export const LANGUAGE_KEY = 'language'
export const DEFAULT_LANGUAGE = 'en'

// LocalizationProvider saves the normalized value back on mount.
export const getStoredLanguage = () => {
  try {
    const language = JSON.parse(window.localStorage.getItem(LANGUAGE_KEY))
    return language === 'es-ES' ? 'es' : language || DEFAULT_LANGUAGE
  } catch {
    return DEFAULT_LANGUAGE
  }
}
