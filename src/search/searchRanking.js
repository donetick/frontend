import Fuse from 'fuse.js'

const options = {
  includeScore: true,
  ignoreLocation: true,
  threshold: 0.3,
}

// Search notes by their text only. Matching a task's title must not also
// surface every note from its history.
export const createSearchIndex = documents => {
  const notes = new Fuse(
    documents.filter(item => item.provider === 'history'),
    {
      ...options,
      keys: ['body'],
    },
  )
  const items = new Fuse(
    documents.filter(item => item.provider !== 'history'),
    {
      ...options,
      keys: [
        { name: 'title', weight: 0.55 },
        { name: 'keywords', weight: 0.25 },
        { name: 'body', weight: 0.15 },
        { name: 'subtitle', weight: 0.05 },
      ],
    },
  )
  return query => {
    const term = query.trim().toLocaleLowerCase()
    const matches = [...items.search(term), ...notes.search(term)]
    // Fuzzy title matches help with typos. Fuzzy hits in long descriptions
    // and keyword lists mostly add noise when there are literal matches.
    const literal = matches.filter(({ item }) =>
      (item.provider === 'history'
        ? [item.body]
        : [item.title, item.subtitle, item.body, item.keywords]
      ).some(value => value?.toLocaleLowerCase().includes(term)),
    )
    const candidates = literal.length ? literal : matches
    const ranked = candidates
      .map(({ item, score }) => {
        const title =
          item.provider === 'history' ? '' : item.title.toLocaleLowerCase()
        // Rank across providers before limiting any group. In particular, a
        // person's name outranks tasks which only mention them as an assignee.
        const rank =
          title === term
            ? 0
            : title.startsWith(term)
              ? 1
              : title.includes(term)
                ? 2
                : 3
        return { item, rank, score }
      })
      .sort((a, b) => a.rank - b.rank || a.score - b.score)
    const top = ranked[0]?.rank < 3 ? ranked.shift().item : null
    return {
      top,
      matches: ranked.map(match => match.item),
      count: candidates.length,
      // The task-list filter does not search projects, people or archives.
      canFilterTasks: candidates.some(
        ({ item }) =>
          item.provider === 'tasks' &&
          !item.isArchived &&
          [item.title, item.body, ...(item.labels || [])].some(value =>
            value?.toLocaleLowerCase().includes(term),
          ),
      ),
    }
  }
}

export const groupMatches = (matches, getGroup) => {
  const groups = new Map()
  for (const item of matches) {
    const group = getGroup(item)
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(item)
  }
  return groups
}

export const searchDescription = (item, query) => {
  const term = query.trim().toLocaleLowerCase()
  const body = item.body || ''
  const start = term ? body.toLocaleLowerCase().indexOf(term) : -1
  if (start >= 0 || item.provider === 'history') {
    const from = start > 24 ? body.lastIndexOf(' ', start - 16) + 1 : 0
    const end = Math.max(from + 88, start + term.length + 24)
    const snippet =
      (from ? '…' : '') +
      body.slice(from, end).trim() +
      (end < body.length ? '…' : '')
    return snippet || item.subtitle
  }
  const assignee =
    term &&
    item.assignees?.find(name => name.toLocaleLowerCase().includes(term))
  if (assignee && !item.subtitle?.includes(assignee))
    return [assignee, item.subtitle].filter(Boolean).join(' · ')
  return item.subtitle
}
