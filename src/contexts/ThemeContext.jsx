import createCache from '@emotion/cache'
import { CacheProvider } from '@emotion/react'
import { CssBaseline } from '@mui/joy'
import { CssVarsProvider, extendTheme, useColorScheme } from '@mui/joy/styles'
import PropType from 'prop-types'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { prefixer } from 'stylis'
import rtlPlugin from 'stylis-plugin-rtl'

import { MOTION } from '@/constants/motion'
import { viewportMedia } from '@/constants/responsive'
import { applyStartupTheme } from '@/constants/startupTheme'
import { COLORS, THEME_BACKGROUND } from '@/constants/theme'
import {
  readThemeSkin,
  resolveThemeSkin,
  THEME_PRESETS,
  THEME_SKIN_STORAGE_KEY,
} from '@/constants/themePresets'
import {
  feedbackDecoratorStyles,
  feedbackSurfaceStyles,
} from '@/utils/feedbackTheme'
import { popupMotionStyles } from '@/utils/motionStyles'
import { tintNeutralPalette } from '@/utils/themePalette'

import { useLocalization } from './LocalizationContext'
import { ThemeSkinContext } from './ThemeSkinContext'

const primaryColor = 'cyan'
const shades = [
  '50',
  ...Array.from({ length: 9 }, (_, i) => String((i + 1) * 100)),
]

const getPalette = (key = primaryColor) =>
  shades.reduce((palette, shade) => {
    palette[shade] = COLORS[key][shade]
    return palette
  }, {})

const primaryPalette = getPalette(primaryColor)

// Fallbacks only. A parent that owns the radius (ButtonGroup, Input/Select
// decorator slots, CardActions) sets --Button-radius / --IconButton-radius and
// takes precedence, which is what keeps connected groups looking connected.
const CONTROL_RADIUS = '12px'
const ICON_BUTTON_RADIUS = '10px'

// Select and Autocomplete both render their popup through @mui/base's Popper,
// which defaults to popper.js's `absolute` strategy — the popup is laid out in
// *document* coordinates. That is fine on desktop, but inside a mobile bottom
// sheet (viewport-pinned, body scroll locked by Modal) it puts the list below
// the fold or lets an overflow:hidden ancestor clip it, so it reads as trapped
// inside the modal. `fixed` positions it in viewport space instead, which no
// ancestor can clip.
//
// Note that slotProps coming from defaultProps are not deep merged: a call site
// passing its own slotProps.listbox replaces this wholesale.
const POPUP_LISTBOX = {
  popperOptions: { strategy: 'fixed' },
  modifiers: [
    { name: 'flip', options: { padding: 8 } },
    // altAxis with tether off lets the popup shift fully back into view rather
    // than staying glued to an anchor that has no room around it.
    {
      name: 'preventOverflow',
      options: { padding: 8, altAxis: true, tether: false },
    },
  ],
  // Joy hardcodes 44vh, and vh resolves to the *large* viewport on mobile —
  // taller than what is actually on screen while the browser chrome is up.
  sx: { maxHeight: 'min(44dvh, 320px)' },
}

const themeConfig = {
  radius: {
    xs: '6px',
    sm: '8px',
    md: '10px',
    lg: '12px',
    xl: '16px',
  },
  colorSchemes: {
    light: {
      palette: {
        background: {
          body: THEME_BACKGROUND.light,
        },
        primary: primaryPalette,
        success: {
          50: '#f3faf7',
          100: '#def5eb',
          200: '#b7e7d5',
          300: '#8ed9be',
          400: '#6ecdb0',
          500: '#4ec1a2',
          600: '#46b89a',
          700: '#3cae91',
          800: '#32a487',
          900: '#229d76',
        },
        danger: {
          50: '#fef2f2',
          100: '#fde8e8',
          200: '#fbd5d5',
          300: '#f9c1c1',
          400: '#f6a8a8',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
        warning: {
          50: '#fffdf7',
          100: '#fef8e1',
          200: '#fdecb2',
          300: '#fcd982',
          400: '#fbcf52',
          500: '#f9c222',
          600: '#f6b81e',
          700: '#f3ae1a',
          800: '#f0a416',
          900: '#e99b0e',
        },
      },
    },
    dark: {
      palette: {
        background: {
          body: THEME_BACKGROUND.dark,
        },
        primary: primaryPalette,
      },
    },
  },
  components: {
    JoyButton: {
      styleOverrides: {
        root: ({ ownerState }) => ({
          minHeight:
            ownerState.size === 'lg'
              ? '44px'
              : ownerState.size === 'sm'
                ? '36px'
                : '40px',
          // Read through the CSS variable so parents that own the radius
          // (ButtonGroup, Input/Select decorators, Card actions) still win.
          borderRadius: `var(--Button-radius, ${CONTROL_RADIUS})`,
          fontWeight: 600,
          transition: `background-color 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease, transform ${MOTION.press}ms ${MOTION.easeOut}`,
          '&:active:not(:disabled)': {
            transform: 'scale(0.98)',
          },
          '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active:not(:disabled)': { transform: 'none' },
          },
        }),
      },
    },
    JoyIconButton: {
      styleOverrides: {
        root: ({ ownerState }) => ({
          borderRadius: `var(--IconButton-radius, ${ICON_BUTTON_RADIUS})`,
          transition: `background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform ${MOTION.press}ms ${MOTION.easeOut}`,
          '&:active:not(:disabled)': {
            transform: 'scale(0.96)',
          },
          // Touch target only for the default size. `sm`/`lg` are explicit
          // choices by the call site and keep Joy's own sizing.
          ...(ownerState.size === 'md' && {
            minWidth: '40px',
            minHeight: '40px',
            [viewportMedia.mobile]: {
              minWidth: '44px',
              minHeight: '44px',
            },
          }),
          '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active:not(:disabled)': { transform: 'none' },
          },
        }),
      },
    },
    JoyButtonGroup: {
      styleOverrides: {
        root: ({ ownerState, theme }) => ({
          '--ButtonGroup-radius': CONTROL_RADIUS,
          ...(theme.direction === 'rtl' && buttonGroupRtlGeometry(ownerState)),
        }),
      },
    },
    // ToggleButtonGroup is styled(StyledButtonGroup) under its own slot name, so
    // it inherits the same geometry — and the same RTL problem — but not the
    // JoyButtonGroup override. Its radius is left at Joy's default on purpose;
    // only the direction-sensitive geometry needs correcting.
    JoyToggleButtonGroup: {
      styleOverrides: {
        root: ({ ownerState, theme }) =>
          theme.direction === 'rtl' ? buttonGroupRtlGeometry(ownerState) : {},
      },
    },
    JoyMenu: {
      styleOverrides: { root: popupMotionStyles },
    },
    JoySelect: {
      defaultProps: { slotProps: { listbox: POPUP_LISTBOX } },
      styleOverrides: { listbox: popupMotionStyles },
    },
    JoyAutocomplete: {
      defaultProps: { slotProps: { listbox: POPUP_LISTBOX } },
      styleOverrides: { listbox: popupMotionStyles },
    },
    JoyTooltip: {
      styleOverrides: {
        root: {
          ...popupMotionStyles,
          transitionDuration: `${MOTION.tooltip}ms`,
          '@media (prefers-reduced-motion: reduce)': {
            ...popupMotionStyles['@media (prefers-reduced-motion: reduce)'],
          },
        },
      },
    },
    JoySnackbar: {
      styleOverrides: {
        root: ({ ownerState }) => ({
          // Replace Joy's restarting keyframes; keep its positioning transform
          // and built-in delayed unmount / auto-dismiss lifecycle intact.
          animation: 'none',
          opacity: ownerState.open ? 1 : 0,
          translate: ownerState.open
            ? '0 0'
            : ownerState.anchorOrigin?.vertical === 'top'
              ? '0 -12px'
              : '0 12px',
          transition: `opacity ${ownerState.animationDuration}ms ${MOTION.easeOut}, translate ${ownerState.animationDuration}ms ${MOTION.easeOut}`,
          '@starting-style': {
            opacity: 0,
            translate:
              ownerState.anchorOrigin?.vertical === 'top'
                ? '0 -12px'
                : '0 12px',
          },
          '@media (prefers-reduced-motion: reduce)': {
            translate: 'none',
            transition: `opacity ${MOTION.reduced}ms ${MOTION.easeOut}`,
            '@starting-style': { opacity: 0, translate: 'none' },
          },
        }),
      },
    },
  },
}

// Joy packs a ButtonGroup's direction-sensitive geometry into CSS custom
// properties: --Button-radius as a four-corner shorthand, --Button-margin as the
// negative overlap that collapses the seam between siblings. stylis-plugin-rtl
// mirrors real properties only — it cannot know what a custom property will end
// up feeding — so those two survive into RTL still in LTR order, while the
// separator borders declared alongside them *do* flip. The result is rounded
// corners on the wrong ends and the overlap pulling the wrong way. Re-mirror
// them here. Vertical groups have no horizontal geometry, so they are left be.
const GROUP_RADIUS = 'var(--ButtonGroup-radius)'
const CHILD_RADIUS = 'var(--unstable_childRadius)'
const OVERLAP = 'calc(var(--ButtonGroup-separatorSize) * -1)'

// Corners read clockwise from top-left. [data-first-child] is the DOM-first
// button, which in RTL renders at the *right* end of the group, so it is the one
// that needs its right corners rounded — and vice versa for [data-last-child].
const ROUNDED_RIGHT = `${CHILD_RADIUS} ${GROUP_RADIUS} ${GROUP_RADIUS} ${CHILD_RADIUS}`
const ROUNDED_LEFT = `${GROUP_RADIUS} ${CHILD_RADIUS} ${CHILD_RADIUS} ${GROUP_RADIUS}`

const buttonGroupRtlGeometry = ownerState => {
  if (ownerState.orientation === 'vertical') return {}
  return {
    '& > [data-first-child]': {
      '--Button-radius': ROUNDED_RIGHT,
      '--IconButton-radius': ROUNDED_RIGHT,
    },
    '& > [data-last-child]': {
      '--Button-radius': ROUNDED_LEFT,
      '--IconButton-radius': ROUNDED_LEFT,
    },
    // Each non-first button overlaps the sibling to its right in RTL.
    '& > :not([data-first-child]):not(:only-child)': {
      '--Button-margin': `0 ${OVERLAP} 0 0`,
      '--IconButton-margin': `0 ${OVERLAP} 0 0`,
    },
  }
}

// One theme and one emotion cache per direction, built once and reused. The RTL
// cache runs every rule through stylis-plugin-rtl, which mirrors the physical
// properties (margin-left, left, text-align, translateX, …) that `sx` emits, so
// components written for LTR lay out correctly without per-component overrides.
const byDirection = {
  ltr: {
    theme: extendTheme({ ...themeConfig, direction: 'ltr' }),
    cache: createCache({ key: 'dt', stylisPlugins: [prefixer] }),
  },
  rtl: {
    theme: extendTheme({ ...themeConfig, direction: 'rtl' }),
    cache: createCache({ key: 'dt-rtl', stylisPlugins: [prefixer, rtlPlugin] }),
  },
}

const skinThemes = new Map()
const getSkinTheme = (skin, direction) => {
  if (skin === 'default') return byDirection[direction].theme
  const key = `${skin}-${direction}`
  if (!skinThemes.has(key)) {
    const preset = THEME_PRESETS[skin]
    const solidShade = preset.solidShade ?? 700
    const colorSchemes = Object.fromEntries(
      ['light', 'dark'].map(mode => [
        mode,
        {
          ...themeConfig.colorSchemes[mode],
          palette: {
            ...themeConfig.colorSchemes[mode].palette,
            primary: {
              ...getPalette(preset.accent),
              // White button labels need a darker accent, especially on Sand.
              solidBg: COLORS[preset.accent][solidShade],
              solidHoverBg: COLORS[preset.accent][solidShade + 100],
              solidActiveBg: COLORS[preset.accent][solidShade + 200],
              ...(mode === 'light' && {
                plainColor: COLORS[preset.accent][700],
                outlinedColor: COLORS[preset.accent][700],
              }),
              ...(mode === 'dark' && preset.darkPrimary),
            },
            neutral: tintNeutralPalette(
              getPalette(preset.neutral),
              getPalette(preset.accent),
            ),
            success: {
              ...getPalette('emerald'),
              solidBg: COLORS.emerald[700],
              solidHoverBg: COLORS.emerald[800],
              solidActiveBg: COLORS.emerald[900],
              plainColor: COLORS.emerald[mode === 'light' ? 800 : 300],
              outlinedColor: COLORS.emerald[mode === 'light' ? 800 : 300],
              softColor: COLORS.emerald[mode === 'light' ? 800 : 300],
            },
            warning: {
              ...getPalette('amber'),
              solidBg: COLORS.amber[700],
              solidHoverBg: COLORS.amber[800],
              solidActiveBg: COLORS.amber[900],
              plainColor: COLORS.amber[mode === 'light' ? 800 : 300],
              outlinedColor: COLORS.amber[mode === 'light' ? 800 : 300],
              softColor: COLORS.amber[mode === 'light' ? 800 : 300],
            },
            background: preset[mode],
          },
        },
      ]),
    )
    skinThemes.set(
      key,
      extendTheme({
        ...themeConfig,
        direction,
        colorSchemes,
        components: {
          ...themeConfig.components,
          ...Object.fromEntries(
            ['JoyAlert', 'JoySnackbar'].map(component => [
              component,
              {
                styleOverrides: {
                  root: props => ({
                    ...themeConfig.components[
                      component
                    ]?.styleOverrides?.root?.(props),
                    ...feedbackSurfaceStyles(props),
                  }),
                  startDecorator: feedbackDecoratorStyles,
                },
              },
            ]),
          ),
        },
      }),
    )
  }
  return skinThemes.get(key)
}

// index.html resolves the startup colors once, before JavaScript. This keeps
// them current for the rest of the session, so the Suspense fallback shown on a
// later route transition matches the skin and mode the user has since picked.
// It must live inside CssVarsProvider to read useColorScheme.
const StartupThemeSync = ({ skin }) => {
  const { mode, systemMode } = useColorScheme()
  useEffect(() => {
    const resolved = mode === 'system' ? systemMode : mode
    // Both are undefined until Joy hydrates; index.html's value holds till then.
    if (resolved) applyStartupTheme(skin, resolved)
  }, [skin, mode, systemMode])
  return null
}

StartupThemeSync.propTypes = {
  skin: PropType.string.isRequired,
}

const ThemeContext = ({ children }) => {
  const { isRTL } = useLocalization()
  const [skin, setSkinState] = useState(() => readThemeSkin())
  const setSkin = useCallback(value => {
    const next = resolveThemeSkin(value)
    setSkinState(next)
    try {
      window.localStorage.setItem(THEME_SKIN_STORAGE_KEY, next)
    } catch {
      // Keep the selection usable even when persistence is unavailable.
    }
  }, [])

  useEffect(() => {
    const syncSkin = event => {
      if (event.key === THEME_SKIN_STORAGE_KEY || event.key === null) {
        setSkinState(readThemeSkin())
      }
    }
    window.addEventListener('storage', syncSkin)
    return () => window.removeEventListener('storage', syncSkin)
  }, [])

  const direction = isRTL ? 'rtl' : 'ltr'
  const cache = byDirection[direction].cache
  const theme = useMemo(() => getSkinTheme(skin, direction), [skin, direction])
  const skinContext = useMemo(() => ({ skin, setSkin }), [skin, setSkin])

  return (
    <ThemeSkinContext.Provider value={skinContext}>
      <CacheProvider value={cache}>
        <CssVarsProvider theme={theme} defaultMode='system'>
          <CssBaseline />
          <StartupThemeSync skin={skin} />
          {children}
        </CssVarsProvider>
      </CacheProvider>
    </ThemeSkinContext.Provider>
  )
}

ThemeContext.propTypes = {
  children: PropType.node,
}

export default ThemeContext
