export const LANGUAGE_KEY = 'language'
export const DEFAULT_LANGUAGE = 'en'

// Written by LocalizationProvider through useStickyState, hence the JSON.
export const getStoredLanguage = () => {
  try {
    return (
      JSON.parse(window.localStorage.getItem(LANGUAGE_KEY)) || DEFAULT_LANGUAGE
    )
  } catch {
    return DEFAULT_LANGUAGE
  }
}
