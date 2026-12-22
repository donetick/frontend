import { ExpandMore } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { Transition } from 'react-transition-group'

import { MOTION } from '../../constants/motion'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
const sectionMotion = `${MOTION.popup}ms ${MOTION.easeOut}`
const reducedMotionStyles = {
  [`@media ${reducedMotionQuery}`]: { transition: 'none' },
}

export default function EditorSection({
  children,
  collapsible = false,
  defaultOpen = false,
  error,
  hideHeading = false,
  icon: Icon,
  onOpenChange,
  open: openProp,
  section,
  summary,
  sx,
  title,
}) {
  // Open state lives here unless a parent drives it (used for the
  // one-section-at-a-time behaviour on narrow screens).
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = isControlled ? openProp : uncontrolledOpen
  useEffect(() => {
    if (isControlled) return
    if (defaultOpen || error) setUncontrolledOpen(true)
  }, [defaultOpen, error, isControlled])
  // A section holding a validation error has to be reachable, so it still
  // opens itself even when a parent is choosing which one is open.
  useEffect(() => {
    if (isControlled && error && !openProp) onOpenChange?.(true)
    // onOpenChange is recreated each render; reacting to the error alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, isControlled, openProp])
  const expanded = !collapsible || open
  const reduceMotion = useResponsiveQuery(reducedMotionQuery)
  const panelRef = useRef(null)
  const contentId = `editor-${section}`
  const content = children && (
    <Box
      id={collapsible ? undefined : contentId}
      sx={{ px: { xs: 2, sm: 3 }, pb: 2, pt: hideHeading ? 2 : 0, minWidth: 0 }}
    >
      {children}
    </Box>
  )
  const toggle = () => {
    if (isControlled) onOpenChange?.(!open)
    else setUncontrolledOpen(value => !value)
  }
  return (
    <Box
      data-editor-section={section}
      sx={{
        minWidth: 0,
        borderBottom: '1px solid',
        borderColor: error ? 'danger.outlinedBorder' : 'divider',
        ...sx,
      }}
    >
      {!hideHeading && (
        <Box
          component={collapsible ? 'button' : 'div'}
          type={collapsible ? 'button' : undefined}
          aria-expanded={collapsible ? expanded : undefined}
          aria-controls={collapsible ? contentId : undefined}
          onClick={collapsible ? toggle : undefined}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            textAlign: 'left',
            width: '100%',
            flex: 1,
            minWidth: 0,
            px: { xs: 2, sm: 3 },
            // Collapsed, the header is the whole section and carries the tap
            // target; expanded, the controls below say everything it would.
            py: expanded ? 1 : 1.5,
            minHeight: expanded ? 40 : 56,
            transition: `min-height ${sectionMotion}, padding ${sectionMotion}`,
            ...reducedMotionStyles,
            border: 0,
            background: 'transparent',
            color: 'text.primary',
            cursor: collapsible ? 'pointer' : 'default',
            '&:hover': collapsible ? { bgcolor: 'background.level1' } : {},
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.500',
              outlineOffset: -2,
            },
          }}
        >
          {Icon && (
            <Icon
              sx={{
                fontSize: 20,
                color: error ? 'danger.500' : 'text.tertiary',
                flexShrink: 0,
              }}
            />
          )}
          <Box
            sx={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'flex-start', sm: 'center' },
              gap: { xs: expanded ? 0 : 0.25, sm: 2 },
              transition: `row-gap ${sectionMotion}`,
              ...reducedMotionStyles,
            }}
          >
            <Typography level='title-sm' sx={{ flexShrink: 0 }}>
              {title}
            </Typography>
            {collapsible && summary && (
              <Box
                aria-hidden={expanded}
                sx={{
                  display: 'grid',
                  gridTemplateRows: expanded ? '0fr' : '1fr',
                  opacity: expanded ? 0 : 1,
                  minWidth: 0,
                  maxWidth: '100%',
                  ml: { sm: 'auto' },
                  transition: `grid-template-rows ${sectionMotion}, opacity ${sectionMotion}`,
                  ...reducedMotionStyles,
                }}
              >
                <Typography
                  level='body-sm'
                  textColor='text.tertiary'
                  sx={{
                    minHeight: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {summary}
                </Typography>
              </Box>
            )}
          </Box>
          {collapsible && (
            <ExpandMore
              sx={{
                fontSize: 20,
                color: 'text.tertiary',
                transform: expanded ? 'rotate(180deg)' : 'none',
                transition: `transform ${sectionMotion}`,
                ...reducedMotionStyles,
              }}
            />
          )}
        </Box>
      )}
      {collapsible ? (
        // The region remains an ARIA target, but closing controls immediately
        // leave the tab order while the exit transition finishes.
        <Box id={contentId} inert={expanded ? undefined : ''}>
          <Transition
            nodeRef={panelRef}
            in={expanded}
            timeout={reduceMotion ? 0 : MOTION.popup}
            mountOnEnter
            unmountOnExit
          >
            {state => (
              <Box
                ref={panelRef}
                sx={{
                  display: 'grid',
                  gridTemplateRows:
                    state === 'entering' || state === 'entered' ? '1fr' : '0fr',
                  transition: `grid-template-rows ${sectionMotion}`,
                  ...reducedMotionStyles,
                }}
              >
                <Box
                  sx={{
                    minHeight: 0,
                    minWidth: 0,
                    overflow: state === 'entered' ? 'visible' : 'hidden',
                  }}
                >
                  {content}
                </Box>
              </Box>
            )}
          </Transition>
        </Box>
      ) : (
        content
      )}
    </Box>
  )
}
