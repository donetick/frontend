export const normalizeServerUrl = url =>
  String(url ?? '')
    .trim()
    .replace(/\/+$/, '')
