import PropTypes from 'prop-types'
import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

import { useAssistantStatus } from '../queries/AssistantQueries'

const AssistantSheet = lazy(() => import('../views/Assistant/AssistantSheet'))

const AssistantContext = createContext(null)

// Components shared with the marketing app have no provider; there the
// assistant simply does not exist.
const UNAVAILABLE = {
  closeAssistant: () => {},
  enabled: false,
  openAssistant: () => {},
  status: null,
}

export const useAssistant = () => useContext(AssistantContext) ?? UNAVAILABLE

/**
 * Owns the one Ask Donetick sheet. Any screen opens it with
 * `openAssistant({ mode, prefill, focusChoreIds })`; the sheet is code-split
 * and only loaded the first time it is opened.
 */
export const AssistantProvider = ({ children }) => {
  const { data: status } = useAssistantStatus()
  const [open, setOpen] = useState(false)
  const [everOpened, setEverOpened] = useState(false)
  const [request, setRequest] = useState(null)

  const openAssistant = useCallback((options = {}) => {
    setRequest({ ...options, nonce: Date.now() })
    setEverOpened(true)
    setOpen(true)
  }, [])
  const closeAssistant = useCallback(() => setOpen(false), [])

  const enabled = Boolean(status?.enabled)
  const value = useMemo(
    () => ({ closeAssistant, enabled, openAssistant, status: status ?? null }),
    [closeAssistant, enabled, openAssistant, status],
  )

  return (
    <AssistantContext.Provider value={value}>
      {children}
      {enabled && everOpened && (
        <Suspense fallback={null}>
          <AssistantSheet
            open={open}
            onClose={closeAssistant}
            request={request}
            status={status}
          />
        </Suspense>
      )}
    </AssistantContext.Provider>
  )
}

AssistantProvider.propTypes = { children: PropTypes.node }

export default AssistantProvider
