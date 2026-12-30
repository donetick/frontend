import { installSandbox } from './sandbox'
import { DEFAULT_OPTIONS, findScreen } from './screens'

// The page inside the phone frame of OnboardingDebugView.
const params = new URLSearchParams(window.location.search)
const screen = findScreen(params.get('screen'))
const options = {
  server: params.get('server') ?? DEFAULT_OPTIONS.server,
  device: params.get('device') ?? DEFAULT_OPTIONS.device,
  theme: params.get('theme') ?? DEFAULT_OPTIONS.theme,
}

installSandbox({ options, screen })

// Only now: app modules read storage while they load.
import('./PreviewApp').then(({ renderPreview }) =>
  renderPreview({ options, screen }),
)
