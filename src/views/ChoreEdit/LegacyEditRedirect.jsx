import { Navigate, useParams, useSearchParams } from 'react-router-dom'

/** Tasks are edited on their own page now; saved links to the editor still work. */
const LegacyEditRedirect = () => {
  const { choreId } = useParams()
  const [searchParams] = useSearchParams()
  return (
    <Navigate
      replace
      to={
        searchParams.get('clone') === 'true'
          ? `/chores/create?from=${choreId}`
          : `/chores/${choreId}`
      }
    />
  )
}

export default LegacyEditRedirect
