// Match the API's signup username rules.
export const getSignupUsernameError = username => {
  if (!username.trim()) return 'usernameRequired'
  if (username.length < 4) return 'usernameMinLength'
  if (username.length > 20) return 'usernameMaxLength'
  if (!/^[a-z0-9.-]+$/.test(username)) return 'usernameCharsInvalid'
  return null
}

/**
 * A friendly display name guessed from an email ("alex.smith@" -> "Alex
 * Smith"), used only when the optional name field is left empty. Returns ''
 * when there is nothing sensible to guess; the API then falls back to the
 * username.
 */
export const nameFromEmail = email => {
  const words = String(email ?? '')
    .split('@')[0]
    .replace(/\+.*$/, '')
    .split(/[^\p{L}\p{M}]+/u)
    .filter(word => word.length > 1)
    .slice(0, 3)
  return words
    .map(word => word[0].toLocaleUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}
