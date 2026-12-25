import i18n from 'i18next'

/**
 * Locale tag for Intl. Digits stay Western in every language, matching the
 * counts and inputs around them.
 */
export const intlLocale = (language = i18n.language || 'en') =>
  `${language}-u-nu-latn`

/**
 * Formats a date in the app's language. Use it instead of a moment pattern such
 * as 'MMM D', which keeps the English order: Japanese needs "12月24日" and
 * German "24. Dez.".
 */
export const formatIntl = (date, options, language) =>
  new Intl.DateTimeFormat(intlLocale(language), options).format(new Date(date))

export const MONTH_DAY = { day: 'numeric', month: 'short' }
export const WEEKDAY_MONTH_DAY = { ...MONTH_DAY, weekday: 'short' }
export const MONTH_YEAR = { month: 'long', year: 'numeric' }
