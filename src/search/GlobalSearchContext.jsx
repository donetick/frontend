import { useQueryClient } from '@tanstack/react-query'
import PropTypes from 'prop-types'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { useResponsiveQuery } from '../hooks/useResponsiveQuery'
import { ONBOARDING_ROUTES } from '../utils/Onboarding'
import GlobalSearchPalette from './GlobalSearchPalette'
import { getSearchScope } from './useSearchDocuments'

const GlobalSearchContext = createContext(null)
const BLOCKED_ROUTES = ['/login', '/signup', '/welcome', ...ONBOARDING_ROUTES]

export const GlobalSearchProvider = ({ children }) => {
  const client = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const isMobile = useResponsiveQuery('mobile')
  // Keep the last search in memory only. Returning to this specific browser
  // history entry restores it, while a fresh /search starts empty.
  const [entry, setEntry] = useState(null)
  const current = entry?.key === location.key ? entry : null
  const saved =
    current?.saved?.scope &&
    current.saved.scope ===
      getSearchScope(
        client.getQueryData(['userProfile', localStorage.getItem('token')]),
      )
      ? current.saved
      : null
  const dialog =
    location.pathname !== '/search' && current && (!current.saved || saved)

  const rememberSearch = useCallback(
    state => setEntry({ key: location.key, saved: state }),
    [location.key],
  )

  const openSearch = useCallback(
    (query = '') => {
      if (BLOCKED_ROUTES.some(route => location.pathname.startsWith(route)))
        return
      const initialQuery = typeof query === 'string' ? query : ''
      if (isMobile) {
        navigate('/search', { state: { initialQuery } })
      } else setEntry({ key: location.key, initialQuery })
    },
    [isMobile, location.key, location.pathname, navigate],
  )

  const closeSearch = useCallback(() => {
    setEntry(null)
    if (location.pathname === '/search') {
      if (window.history.state?.idx > 0) navigate(-1)
      else navigate('/chores', { replace: true })
    }
  }, [location.pathname, navigate])

  useEffect(() => {
    const onKeyDown = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (event.repeat) return
        if (dialog || location.pathname === '/search') closeSearch()
        else openSearch(event.shiftKey ? '/' : '')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeSearch, dialog, location.pathname, openSearch])

  const value = useMemo(
    () => ({ openSearch, closeSearch, rememberSearch, saved }),
    [openSearch, closeSearch, rememberSearch, saved],
  )
  return (
    <GlobalSearchContext.Provider value={value}>
      {children}
      {dialog && (
        <GlobalSearchPalette
          initialQuery={current.initialQuery}
          saved={saved}
          onClose={closeSearch}
          onSelect={rememberSearch}
        />
      )}
    </GlobalSearchContext.Provider>
  )
}

GlobalSearchProvider.propTypes = { children: PropTypes.node.isRequired }

export const useGlobalSearch = () => {
  const context = useContext(GlobalSearchContext)
  if (!context)
    throw new Error('useGlobalSearch must be used inside GlobalSearchProvider')
  return context
}
