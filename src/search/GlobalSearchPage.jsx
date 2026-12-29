import { useLocation } from 'react-router-dom'

import { useGlobalSearch } from './GlobalSearchContext'
import GlobalSearchPalette from './GlobalSearchPalette'

const GlobalSearchPage = () => {
  const location = useLocation()
  const { closeSearch, rememberSearch, saved } = useGlobalSearch()
  return (
    <GlobalSearchPalette
      key={location.key}
      initialQuery={location.state?.initialQuery || ''}
      saved={saved}
      onSelect={rememberSearch}
      onClose={closeSearch}
      presentation='page'
    />
  )
}
export default GlobalSearchPage
