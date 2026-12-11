import { createContext, useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { apiClient } from '../utils/ApiClient'
import {
  clearSession,
  SessionStorageError,
  startSession,
} from '../utils/AuthSession'
import { applyCustomHeaders } from '../utils/CustomHeaders'

const AuthContext = createContext(null)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const navigate = useNavigate()
  const baseURL = apiClient.getApiURL()
  const isAuthenticated = !!token

  const isTokenExpired = () => {
    const expiry = localStorage.getItem('token_expiry')
    if (!expiry) return false
    return new Date() >= new Date(expiry)
  }

  const clearAuth = async () => {
    setToken(null)
    setUser(null)
    await clearSession()
  }

  const login = async credentials => {
    setIsLoading(true)
    try {
      // Ensure apiClient is initialized with the correct URL
      await apiClient.init()
      const currentBaseURL = apiClient.getApiURL()

      const isNative =
        typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()

      const config = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      }

      // Only use credentials for web, not for native apps
      if (!isNative) {
        config.credentials = 'include'
      }

      // The proxy headers belong on this request too: a gated server refuses
      // the login itself, and this is the one call that cannot recover by
      // refreshing a token it does not have yet.
      const loginURL = `${currentBaseURL}/auth/login`
      config.headers = applyCustomHeaders(config.headers, loginURL)
      const response = await fetch(loginURL, config)

      if (!response.ok) {
        const res = await response.json()
        // `status` is passed back so callers can tell a rejected password from
        // an unreachable or broken server without parsing the message.
        return {
          success: false,
          status: response.status,
          error: res?.error || 'Login failed',
        }
      }

      const data = await response.json()
      const userToken = data.token || data.access_token

      if (userToken) {
        await startSession({
          accessToken: userToken,
          accessTokenExpiry: data.expire || data.access_token_expiry,
          refreshToken: data.refresh_token,
          refreshTokenExpiry: data.refresh_token_expiry,
        })
        setToken(userToken)
      }

      setIsLoading(false)
      return { success: true, data }
    } catch (error) {
      setIsLoading(false)
      return {
        success: false,
        error:
          error instanceof SessionStorageError
            ? error.message
            : 'Network error',
      }
    }
  }

  const fetchUser = async () => {
    if (!token) return null

    try {
      const response = await apiClient.get('/users/profile')

      if (!response.ok) {
        return null
      }

      const userData = await response.json()
      setUser(userData)
      return userData
    } catch (error) {
      console.error('Fetch user error:', error)
      return null
    }
  }

  useEffect(() => {
    // const initAuth = async () => {
    //   if (token && !isTokenExpired()) {
    //     await fetchUser()
    //   } else if (token && isTokenExpired()) {
    //     // Token is expired, but don't refresh here
    //     // Let the first API call handle refresh via ApiClient
    //     // Just try to fetch user - if it fails, ApiClient will handle refresh
    //     await fetchUser()
    //   } else {
    //     clearAuth()
    //     navigate('/login')
    //   }
    //   setIsLoading(false)
    // }
    // initAuth()
  }, [token, navigate])

  const value = {
    token,
    user,
    isLoading,
    isAuthenticated,
    login,
    fetchUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
