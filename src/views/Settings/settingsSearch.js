const normalize = text =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

// Terms match from the start of a word, so "date" does not find "update".
// Scripts written without spaces have no word starts to anchor to.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const hasTerm = (haystack, term) =>
  UNSPACED.test(term)
    ? haystack.includes(term)
    : ` ${haystack.replace(/[^\p{L}\p{N}]+/gu, ' ')}`.includes(` ${term}`)

const pageTitle = (id, t) => t(`overview.sections.${id}.title`)

// Pages whose name matches come first, then individual controls (shown with the
// page they live on), then pages that only match on their description.
export const searchSettings = (sections, query, t) => {
  const terms = normalize(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  if (!terms.length) return []
  const matches = text => {
    const haystack = normalize(text)
    return terms.every(term => hasTerm(haystack, term))
  }
  const byName = []
  const byControl = []
  const byDescription = []
  for (const section of sections) {
    const title = pageTitle(section.id, t)
    const page = {
      key: section.id,
      section,
      title,
      trail: section.parent && pageTitle(section.parent, t),
    }
    const controls = (section.contents ?? [])
      .map(key => ({ key, section, title: t(key), trail: title }))
      .filter(control => matches(control.title) && control.title !== title)
    if (matches(title)) byName.push(page)
    byControl.push(...controls)
    if (
      !matches(title) &&
      !controls.length &&
      (matches(t(`overview.sections.${section.id}.description`)) ||
        (section.awayOnly && matches(t('overview.sections.away.keywords'))))
    )
      byDescription.push(page)
  }
  return [...byName, ...byControl, ...byDescription]
}
