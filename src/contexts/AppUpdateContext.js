import { createContext, useContext } from 'react'

export const AppUpdateContext = createContext({
  updateAvailable: false,
  isUpdating: false,
  applyUpdate: async () => {},
})

export const useAppUpdate = () => useContext(AppUpdateContext)
