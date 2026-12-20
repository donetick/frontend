import { ChevronRight, Clear, Search } from '@mui/icons-material'
import { Box, Button, IconButton, Input, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import {
  filterTaskTemplates,
  starterTemplates,
  taskTemplates,
  templateCategories,
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { templateIcon } from './templateIcons'

// Long enough that a pause mid-word is not reported as a failed search.
const EMPTY_SEARCH_DELAY = 1000

// Scrolls the modal body only. scrollIntoView would also scroll the modal's
// clipped outer layers and push its header off screen.
function centerInScroller(element) {
  let scroller = element.parentElement
  while (
    scroller &&
    !(
      scroller.scrollHeight > scroller.clientHeight &&
      /auto|scroll/.test(getComputedStyle(scroller).overflowY)
    )
  )
    scroller = scroller.parentElement
  if (!scroller) return
  const row = element.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  scroller.scrollTop += row.top + row.height / 2 - (view.top + view.height / 2)
}

function TemplateRows({ onSelect, section, templates }) {
  const { t } = useTranslation('chores')
  return (
    <Box
      component='ul'
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
        columnGap: 2,
        listStyle: 'none',
        p: 0,
        m: 0,
      }}
    >
      {templates.map(template => {
        const Icon = templateIcon(template.id)
        const rowKey = `${section}:${template.id}`
        return (
          <Box component='li' key={template.id} sx={{ minWidth: 0 }}>
            <Box
              component='button'
              type='button'
              data-template-row={rowKey}
              onClick={() => onSelect(template, rowKey)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                width: '100%',
                minHeight: 48,
                px: 1,
                py: 0.75,
                border: 'none',
                borderRadius: 'sm',
                bgcolor: 'transparent',
                color: 'text.primary',
                font: 'inherit',
                textAlign: 'start',
                cursor: 'pointer',
                '&:hover': { bgcolor: 'background.level1' },
                '&:active': { bgcolor: 'background.level2' },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.500',
                  outlineOffset: -2,
                },
              }}
            >
              <Icon
                aria-hidden
                sx={{ fontSize: 22, color: 'text.secondary', flexShrink: 0 }}
              />
              <Typography level='title-sm' sx={{ flex: 1, minWidth: 0 }}>
                {template.name}
              </Typography>
              <Typography
                level='body-xs'
                textColor='text.secondary'
                sx={{ flexShrink: 0 }}
              >
                {t('templateLibrary.taskCount', {
                  count: visibleTaskIndexes(template).length,
                })}
              </Typography>
              <ChevronRight
                aria-hidden
                sx={{
                  fontSize: 18,
                  color: 'text.tertiary',
                  flexShrink: 0,
                  '[dir="rtl"] &': { transform: 'scaleX(-1)' },
                }}
              />
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

TemplateRows.propTypes = {
  onSelect: PropTypes.func.isRequired,
  section: PropTypes.string.isRequired,
  templates: PropTypes.array.isRequired,
}

function TemplateSection({ onSelect, section, templates, title }) {
  const headingId = `template-section-${section}`
  return (
    <Box component='section' aria-labelledby={headingId}>
      <Typography
        id={headingId}
        component='h3'
        level='title-sm'
        textColor='text.secondary'
        sx={{ px: 1, mb: 0.5, fontWeight: 600 }}
      >
        {title}
      </Typography>
      <TemplateRows
        section={section}
        templates={templates}
        onSelect={onSelect}
      />
    </Box>
  )
}

TemplateSection.propTypes = {
  onSelect: PropTypes.func.isRequired,
  section: PropTypes.string.isRequired,
  templates: PropTypes.array.isRequired,
  title: PropTypes.string.isRequired,
}

/**
 * The library's first screen: starters, then everything else by category.
 * Searching or choosing a category swaps the sections for one flat list.
 */
export default function TemplateBrowser({
  category,
  entryPoint,
  onCategoryChange,
  onQueryChange,
  onSelect,
  query,
  returnTo,
}) {
  const { t } = useTranslation('chores')
  const rootRef = useRef(null)
  const filtering = Boolean(query.trim()) || category !== 'all'
  const results = filterTaskTemplates(query, category)
  const searchFailed = Boolean(query.trim()) && !results.length

  // Mount only: put people back on the row they opened, and bring a category
  // seeded by the URL into view in the scrolling filter row.
  useEffect(() => {
    const root = rootRef.current
    const pressed = root?.querySelector('[aria-pressed="true"]')
    const filters = pressed?.parentElement
    if (filters)
      filters.scrollLeft +=
        pressed.getBoundingClientRect().left -
        filters.getBoundingClientRect().left
    const row = returnTo
      ? root?.querySelector(`[data-template-row="${returnTo}"]`)
      : null
    if (!row) return
    row.focus({ preventScroll: true })
    centerInScroller(row)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!searchFailed) return undefined
    const timer = setTimeout(
      () =>
        track('template_search_empty', { entry_point: entryPoint, category }),
      EMPTY_SEARCH_DELAY,
    )
    return () => clearTimeout(timer)
  }, [searchFailed, query, category, entryPoint])

  return (
    <Stack ref={rootRef} spacing={2.5}>
      <Input
        value={query}
        onChange={event => onQueryChange(event.target.value)}
        placeholder={t('templateLibrary.search')}
        startDecorator={<Search />}
        size='lg'
        slotProps={{ input: { 'aria-label': t('templateLibrary.search') } }}
        endDecorator={
          query ? (
            <IconButton
              size='sm'
              variant='plain'
              aria-label={t('templateLibrary.clearSearch')}
              onClick={() => onQueryChange('')}
            >
              <Clear />
            </IconButton>
          ) : null
        }
      />
      <Box
        role='group'
        aria-label={t('templateLibrary.category')}
        sx={{
          display: 'flex',
          gap: 0.5,
          // Swipeable on phones; a mouse has no way to reach what is clipped.
          flexWrap: { xs: 'nowrap', sm: 'wrap' },
          overflowX: 'auto',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {templateCategories.map(value => (
          <Button
            key={value}
            size='sm'
            variant={category === value ? 'soft' : 'plain'}
            color={category === value ? 'primary' : 'neutral'}
            aria-pressed={category === value}
            onClick={() => onCategoryChange(value)}
            sx={{
              flexShrink: 0,
              minHeight: 44,
              borderRadius: 'xl',
              // The row clips anything outside it, focus ring included.
              '&:focus-visible': { outlineOffset: -2 },
            }}
          >
            {t(`templateLibrary.categories.${value}`)}
          </Button>
        ))}
      </Box>
      {/* Always mounted: a live region only announces changes to itself. */}
      <Typography
        level='body-sm'
        textColor='text.secondary'
        aria-live='polite'
        sx={filtering && results.length ? { px: 1 } : visuallyHidden}
      >
        {filtering && t('templateLibrary.results', { count: results.length })}
      </Typography>
      {filtering && results.length > 0 && (
        <TemplateRows
          section='results'
          templates={results}
          onSelect={onSelect}
        />
      )}
      {filtering && !results.length && (
        <Stack
          spacing={1.5}
          sx={{ alignItems: 'center', py: 3, textAlign: 'center' }}
        >
          <Typography level='title-md'>{t('templateLibrary.empty')}</Typography>
          <Button
            variant='outlined'
            color='neutral'
            onClick={() => {
              onQueryChange('')
              onCategoryChange('all')
            }}
          >
            {t('templateLibrary.clear')}
          </Button>
        </Stack>
      )}
      {(!filtering || !results.length) && (
        <TemplateSection
          section='starters'
          title={t('templateLibrary.starters')}
          templates={starterTemplates}
          onSelect={onSelect}
        />
      )}
      {!filtering &&
        templateCategories
          .filter(value => value !== 'all')
          .map(value => (
            <TemplateSection
              key={value}
              section={value}
              title={t(`templateLibrary.categories.${value}`)}
              templates={taskTemplates.filter(
                template => template.category === value,
              )}
              onSelect={onSelect}
            />
          ))}
    </Stack>
  )
}

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
}

TemplateBrowser.propTypes = {
  category: PropTypes.string.isRequired,
  entryPoint: PropTypes.string.isRequired,
  onCategoryChange: PropTypes.func.isRequired,
  onQueryChange: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  query: PropTypes.string.isRequired,
  returnTo: PropTypes.string,
}
