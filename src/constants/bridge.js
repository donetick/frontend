// Where a Bridge account is created and managed. The app itself only ever
// talks to the user's own server about Bridge.
export const BRIDGE_WEB_URL =
  import.meta.env.VITE_BRIDGE_WEB_URL || 'https://connect.donetick.com'

export const BRIDGE_SIGNUP_URL = `${BRIDGE_WEB_URL}/signup`
