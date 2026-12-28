// Stripe returns in the same tab. Keep the requested destination fixed and
// let checkout continue normally in browsers that block session storage.
const KEY = 'returnToCircleRequests'

export const rememberCircleCheckout = fromCircle => {
  try {
    if (fromCircle) sessionStorage.setItem(KEY, '1')
    else sessionStorage.removeItem(KEY)
  } catch {
    // The default return page is still available.
  }
}

export const isCircleCheckout = () => {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
