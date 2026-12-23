import PropTypes from 'prop-types'
import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

// How far outside the viewport rows are built, so a normal scroll reaches
// finished cards rather than placeholders.
const OVERSCAN_PX = 800

/**
 * Holds a row's place in the list and builds the row only once it is near the
 * viewport. Cards and their swipe trays are expensive enough that mounting a
 * whole list blocks navigation for seconds. Once built, a row stays built.
 */
const LazyChoreRow = ({
  estimatedHeight,
  renderRow,
  // Injected by SwipeableList into its direct children (listType, fullSwipe,
  // thresholds…); the real row needs them.
  ...listProps
}) => {
  const placeholderRef = useRef(null)
  const [isNear, setIsNear] = useState(false)

  // Measured before paint so the first screen never flashes placeholders. Only
  // what is on screen: the overscan would double the work before that paint.
  useLayoutEffect(() => {
    const { bottom, top } = placeholderRef.current.getBoundingClientRect()
    if (bottom >= 0 && top <= window.innerHeight) {
      setIsNear(true)
    }
  }, [])

  useEffect(() => {
    if (isNear) return undefined

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          // Off screen still, so let taps and scrolling interrupt the build.
          startTransition(() => setIsNear(true))
        }
      },
      { rootMargin: `${OVERSCAN_PX}px 0px` },
    )
    observer.observe(placeholderRef.current)
    return () => observer.disconnect()
  }, [isNear])

  if (isNear) return renderRow(listProps)

  return <div ref={placeholderRef} style={{ height: estimatedHeight }} />
}

LazyChoreRow.propTypes = {
  estimatedHeight: PropTypes.number.isRequired,
  renderRow: PropTypes.func.isRequired,
}

export default LazyChoreRow
