import { useCallback, useLayoutEffect, useRef } from 'react'

/**
 * A callback whose identity never changes but that always runs the latest
 * `fn`. For event handlers handed to memoized children only: it must not be
 * called while rendering, where the latest `fn` is not yet in place.
 */
export const useStableCallback = fn => {
  const latestRef = useRef(fn)

  useLayoutEffect(() => {
    latestRef.current = fn
  })

  return useCallback((...args) => latestRef.current?.(...args), [])
}
