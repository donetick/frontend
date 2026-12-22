import { Close } from '@mui/icons-material'
import { Box, Divider, IconButton, Modal, Sheet, Typography } from '@mui/joy'
import { forwardRef, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { MOTION } from '../../constants/motion'
import { useHoldPageShortcuts } from '../../contexts/KeyboardShortcutScopeContext'
import { useKeyboardViewport } from '../../hooks/useKeyboardViewport'
import { useMotionPresence } from '../../hooks/useMotionPresence'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'

const WIDTH_BY_SIZE = {
  sm: 400,
  md: 520,
  lg: 680,
  xl: 840,
}

/**
 * The app's modal primitive. It owns modal layout, spacing, accessibility,
 * responsive presentation, and motion so feature components only own content.
 */
const AppModal = forwardRef(
  (
    {
      backdropBlur = true,
      children,
      closeOnBackdrop = true,
      closeOnEscape = true,
      contentSx,
      description,
      footer,
      footerSx,
      fullWidth = true,
      headerActions,
      headerStart,
      isMobile: isMobileProp,
      keepMounted = false,
      maxHeight = '90dvh',
      mobilePresentation = 'sheet',
      onClose,
      open,
      role = 'dialog',
      showCloseButton = true,
      showHandle = false,
      size = 'md',
      sx,
      title,
      unmountDelay = MOTION.exit,
      ...modalProps
    },
    ref,
  ) => {
    const { t } = useTranslation('common')
    useHoldPageShortcuts(Boolean(open))
    const generatedId = useId()
    const detectedMobile = useResponsiveQuery('mobile')
    const isMobile = isMobileProp ?? detectedMobile
    const titleId = title ? `${generatedId}-title` : undefined
    const descriptionId = description ? `${generatedId}-description` : undefined
    const isSheet = isMobile && mobilePresentation === 'sheet'
    const isFullscreen = isMobile && mobilePresentation === 'fullscreen'
    const reduceMotion = useResponsiveQuery('(prefers-reduced-motion: reduce)')
    const exitDuration = reduceMotion
      ? Math.min(unmountDelay, MOTION.reduced)
      : unmountDelay
    const { entered, present } = useMotionPresence(open, exitDuration)
    // Keeps the modal, footer included, in the space the keyboard leaves.
    const keyboard = useKeyboardViewport(present)
    const keyboardOpen = keyboard.bottom > 0
    const enterDuration = isSheet ? MOTION.sheet : MOTION.modal
    const duration = open ? enterDuration : exitDuration
    const easing = isSheet ? MOTION.easeDrawer : MOTION.easeOut
    const closedTransform = isSheet
      ? 'translateY(100%)'
      : isFullscreen
        ? 'translateY(12px)'
        : 'translateY(8px) scale(0.96)'

    const handleClose = (event, reason) => {
      if (reason === 'backdropClick' && !closeOnBackdrop) return
      if (reason === 'escapeKeyDown' && !closeOnEscape) return
      // Closing must never leak through to whatever is behind the modal —
      // without this, a backdrop tap or the close button bubbles up to any
      // click handler on the element that opened the modal (e.g. a card's
      // own navigate-on-click).
      event?.stopPropagation?.()
      if (open) onClose?.(event, reason)
    }

    return (
      <Modal
        open={present}
        onClose={handleClose}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        keepMounted={keepMounted}
        sx={{
          // Joy raises portaled listboxes above modals, but its selector misses
          // Menu because Menu renders with role="menu". Keep the workaround in
          // the modal primitive so individual menus never need a z-index.
          ...(open && {
            '& ~ [role="menu"]': {
              '--unstable_popup-zIndex': 'calc(var(--joy-zIndex-modal) + 1)',
            },
          }),
          display: 'flex',
          alignItems: isSheet ? 'flex-end' : 'center',
          justifyContent: 'center',
          p: isMobile ? 0 : 2,
          ...(keyboardOpen && {
            pb: `${keyboard.bottom + (isMobile ? 0 : 16)}px`,
            pt: `${keyboard.top + (isMobile ? 0 : 16)}px`,
          }),
          '& .MuiModal-backdrop': {
            backgroundColor: 'rgba(8, 15, 24, 0.52)',
            backdropFilter: backdropBlur ? 'blur(4px)' : 'none',
            opacity: entered ? 1 : 0,
            transition: `opacity ${duration}ms ${MOTION.easeOut}`,
            '@media (prefers-reduced-motion: reduce)': {
              transitionDuration: `${MOTION.reduced}ms`,
            },
          },
        }}
        {...modalProps}
      >
        <Sheet
          ref={ref}
          role={role}
          aria-modal='true'
          aria-label={modalProps['aria-label']}
          aria-labelledby={titleId}
          aria-describedby={descriptionId || modalProps['aria-describedby']}
          variant='outlined'
          sx={{
            display: 'flex',
            flexDirection: 'column',
            width: isFullscreen
              ? '100%'
              : isSheet
                ? '100%'
                : fullWidth
                  ? `min(calc(100vw - 32px), ${WIDTH_BY_SIZE[size] || WIDTH_BY_SIZE.md}px)`
                  : 'auto',
            maxWidth: isMobile
              ? 'none'
              : WIDTH_BY_SIZE[size] || WIDTH_BY_SIZE.md,
            height: isFullscreen ? '100dvh' : 'auto',
            maxHeight: isFullscreen ? '100dvh' : maxHeight,
            overflow: 'hidden',
            borderRadius: isFullscreen ? 0 : isSheet ? '16px 16px 0 0' : '16px',
            borderBottom: isSheet ? 0 : undefined,
            boxShadow: 'lg',
            outline: 0,
            pt: isFullscreen ? 'env(safe-area-inset-top)' : 0,
            pb: isMobile && !keyboardOpen ? 'env(safe-area-inset-bottom)' : 0,
            opacity: entered ? 1 : 0,
            transform: entered ? 'none' : closedTransform,
            transformOrigin: 'center',
            transition: `opacity ${duration}ms ${MOTION.easeOut}, transform ${duration}ms ${easing}`,
            pointerEvents: open ? 'auto' : 'none',
            '@media (prefers-reduced-motion: reduce)': {
              transform: 'none',
              transition: `opacity ${MOTION.reduced}ms ${MOTION.easeOut}`,
            },
            ...sx,
            ...(keyboardOpen && { maxHeight: '100%' }),
          }}
        >
          {isSheet && showHandle && (
            <Box
              aria-hidden='true'
              sx={{ display: 'flex', justifyContent: 'center', pt: 1.25 }}
            >
              <Box
                sx={{
                  width: 36,
                  height: 4,
                  borderRadius: 999,
                  bgcolor: 'neutral.300',
                }}
              />
            </Box>
          )}

          {(title ||
            description ||
            headerActions ||
            headerStart ||
            showCloseButton) && (
            <Box
              component='header'
              sx={{
                position: 'relative',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 1,
                flexShrink: 0,
                minHeight:
                  !title && !description && showCloseButton ? 52 : undefined,
                px: { xs: 2, sm: 3 },
                pt: isSheet && showHandle ? 1.25 : { xs: 2, sm: 2.5 },
                pb: description ? 1.5 : 2,
                pr: showCloseButton ? { xs: 7, sm: 8 } : { xs: 2, sm: 3 },
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                {title && (
                  <Typography
                    id={titleId}
                    level='title-lg'
                    sx={{ fontWeight: 650 }}
                  >
                    {title}
                  </Typography>
                )}
                {description && (
                  <Typography
                    id={descriptionId}
                    level='body-sm'
                    sx={{ color: 'text.tertiary', mt: 0.5 }}
                  >
                    {description}
                  </Typography>
                )}
                {headerStart && (
                  <Box
                    sx={{
                      alignItems: 'center',
                      display: 'flex',
                      minHeight: 44,
                      // In line with the close button, without adding height.
                      mb: -1,
                      mt: isSheet && showHandle ? -0.5 : { xs: -0.5, sm: -1 },
                    }}
                  >
                    {headerStart}
                  </Box>
                )}
              </Box>
              {headerActions && (
                <Box
                  sx={{
                    alignItems: 'center',
                    display: 'flex',
                    flexShrink: 0,
                    // In line with the close button, without adding height.
                    mb: -1,
                    mr: showCloseButton ? { xs: -1, sm: -1.25 } : 0,
                    mt: isSheet && showHandle ? -0.5 : { xs: -0.5, sm: -1 },
                  }}
                >
                  {headerActions}
                </Box>
              )}
              {showCloseButton && (
                <IconButton
                  aria-label={t('closeDialog')}
                  variant='plain'
                  color='neutral'
                  onClick={handleClose}
                  sx={{
                    position: 'absolute',
                    zIndex: 1,
                    top: isSheet && showHandle ? 6 : 12,
                    right: { xs: 10, sm: 16 },
                    borderRadius: '50%',
                  }}
                >
                  <Close />
                </IconButton>
              )}
            </Box>
          )}

          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              px: { xs: 2, sm: 3 },
              pb: { xs: 2.5, sm: 3 },
              ...contentSx,
            }}
          >
            {children}
          </Box>

          {footer && (
            <>
              <Divider />
              <Box
                component='footer'
                sx={{
                  flexShrink: 0,
                  px: { xs: 2, sm: 3 },
                  py: 2,
                  bgcolor: 'background.surface',
                  ...footerSx,
                }}
              >
                {footer}
              </Box>
            </>
          )}
        </Sheet>
      </Modal>
    )
  },
)

AppModal.displayName = 'AppModal'

export default AppModal
