import { ArrowForward, ChevronRight, Tune } from '@mui/icons-material'
import { Box, Button, Option, Select, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useId, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import SearchInput from '../../components/common/SearchInput'
import {
  createTemplateFilter,
  localizeTemplate,
  starterTemplates,
  taskTemplates,
  templateCategories,
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates'
import { describeTemplateRepeat } from '../../utils/taskImport/templateRepeat'
import { templateIcon } from './templateIcons'

// Long enough that a pause mid-word is not reported as a failed search.
const EMPTY_SEARCH_DELAY = 1000
const FeaturedIcon = templateIcon(starterTemplates[0].id)

// Scrolls the modal body only. scrollIntoView would also scroll the modal's
// clipped outer layers and push its header off screen.
function findScroller(element) {
  let scroller = element.parentElement
  while (
    scroller &&
    !(
      scroller.scrollHeight > scroller.clientHeight &&
      /auto|scroll/.test(getComputedStyle(scroller).overflowY)
    )
  )
    scroller = scroller.parentElement
  return scroller
}

function centerInScroller(element) {
  const scroller = findScroller(element)
  if (!scroller) return
  const row = element.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  scroller.scrollTop += row.top + row.height / 2 - (view.top + view.height / 2)
}

function FeaturedTemplate({ featuredTemplate, onSelect }) {
  const { t } = useTranslation('chores')
  const titleId = useId()
  const previewId = useId()
  const rowKey = `featured:${featuredTemplate.id}`
  const tasks = visibleTaskIndexes(featuredTemplate).map(
    index => featuredTemplate.document.tasks[index],
  )

  return (
    <Box
      component='section'
      aria-labelledby={titleId}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
        alignItems: 'center',
        gap: { xs: 1.5, sm: 3 },
        p: { xs: 2, sm: 3 },
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 'lg',
        bgcolor: 'background.level1',
      }}
    >
      <Stack spacing={1}>
        <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
          <FeaturedIcon aria-hidden sx={{ color: 'text.secondary' }} />
          <Typography id={titleId} level='h3' component='h2'>
            {featuredTemplate.name}
          </Typography>
        </Stack>
        <Typography level='body-sm'>{featuredTemplate.description}</Typography>
      </Stack>
      <Box
        component='ul'
        sx={{
          display: 'grid',
          gridTemplateColumns: 'max-content minmax(0, 1fr)',
          columnGap: 1,
          rowGap: 0.5,
          p: 0,
          m: 0,
          listStyle: 'none',
          gridColumn: { sm: 2 },
          gridRow: { sm: '1 / span 2' },
        }}
      >
        {tasks.map(task => (
          <Box
            key={task.title}
            component='li'
            sx={{
              display: 'grid',
              gridColumn: '1 / -1',
              gridTemplateColumns: 'subgrid',
              gridAutoFlow: 'column',
              alignItems: 'baseline',
            }}
          >
            <Typography
              level='body-xs'
              textColor='text.secondary'
              sx={{ minWidth: '4ch', fontWeight: 600 }}
            >
              {describeTemplateRepeat(task.repeat, t, { shortDay: true })}
            </Typography>
            <Typography level='body-sm' textColor='text.primary'>
              {templateTaskTitle(task)}
            </Typography>
          </Box>
        ))}
      </Box>
      <Button
        id={previewId}
        data-template-row={rowKey}
        aria-labelledby={`${previewId} ${titleId}`}
        onClick={() => onSelect(featuredTemplate, rowKey)}
        endDecorator={
          <ArrowForward sx={{ '[dir="rtl"] &': { transform: 'scaleX(-1)' } }} />
        }
        sx={{ minHeight: 44, justifySelf: { xs: 'stretch', sm: 'start' } }}
      >
        {t('templateLibrary.view')}
      </Button>
    </Box>
  )
}

FeaturedTemplate.propTypes = {
  featuredTemplate: PropTypes.object.isRequired,
  onSelect: PropTypes.func.isRequired,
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
                alignItems: 'flex-start',
                gap: 1.5,
                width: '100%',
                minHeight: 48,
                px: 1,
                py: 1.25,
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
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack
                  direction='row'
                  spacing={1}
                  sx={{
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                  }}
                >
                  <Typography level='title-sm' sx={{ fontWeight: 600 }}>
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
                </Stack>
                <Typography level='body-sm' sx={{ mt: 0.25 }}>
                  {template.description}
                </Typography>
              </Box>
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
  const headingId = useId()
  return (
    <Box component='section' aria-labelledby={headingId}>
      <Typography
        id={headingId}
        component='h3'
        level='title-md'
        sx={{
          px: 1,
          pb: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          fontWeight: 650,
        }}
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
 * Search and category selection go straight to matching templates.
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
  const { filterTaskTemplates, remainingTemplates, starters } = useMemo(() => {
    const templates = taskTemplates.map(template =>
      localizeTemplate(template, t),
    )
    const starters = starterTemplates.map(starter =>
      templates.find(template => template.id === starter.id),
    )
    return {
      starters,
      remainingTemplates: templates.filter(
        template => !starters.includes(template),
      ),
      filterTaskTemplates: createTemplateFilter(templates),
    }
  }, [t])
  const [featuredTemplate, ...otherStarters] = starters
  const rootRef = useRef(null)
  const searchRef = useRef(null)
  const showTop = () => findScroller(rootRef.current)?.scrollTo({ top: 0 })
  const filtering = Boolean(query.trim()) || category !== 'all'
  const results = filtering ? filterTaskTemplates(query, category) : []
  const searchFailed = Boolean(query.trim()) && !results.length

  // Mount only: put people back on the template they opened.
  useEffect(() => {
    const root = rootRef.current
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
    <Stack ref={rootRef} spacing={2}>
      <Box
        sx={{
          display: 'grid',
          position: 'sticky',
          top: 0,
          zIndex: 2,
          bgcolor: 'background.surface',
          py: 0.75,
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          gap: 1,
        }}
      >
        <SearchInput
          value={query}
          onChange={event => {
            showTop()
            onQueryChange(event.target.value)
          }}
          placeholder={t('templateLibrary.search')}
          slotProps={{
            input: {
              ref: searchRef,
              'aria-label': t('templateLibrary.search'),
            },
          }}
          clearLabel={t('templateLibrary.clearSearch')}
          onClear={() => {
            showTop()
            onQueryChange('')
            searchRef.current?.focus()
          }}
        />
        <Select
          slotProps={{
            button: { 'aria-label': t('templateLibrary.category') },
          }}
          renderValue={option => (
            <Stack
              component='span'
              direction='row'
              sx={{ gap: 1, alignItems: 'center', minWidth: 0 }}
            >
              <Tune aria-hidden />
              <Typography
                noWrap
                component='span'
                sx={{
                  display: {
                    xs: category === 'all' ? 'none' : 'inline',
                    sm: 'inline',
                  },
                }}
              >
                {option?.label}
              </Typography>
            </Stack>
          )}
          value={category}
          onChange={(_, value) => {
            if (value) {
              showTop()
              onCategoryChange(value)
            }
          }}
          sx={{
            minHeight: 44,
            maxWidth: { xs: '44vw', sm: 'none' },
            ...(category === 'all' && {
              '& .MuiSelect-indicator': { display: { xs: 'none', sm: 'flex' } },
            }),
          }}
        >
          {templateCategories.map(value => (
            <Option key={value} value={value} sx={{ minHeight: 44 }}>
              {t(`templateLibrary.categories.${value}`)}
            </Option>
          ))}
        </Select>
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
              searchRef.current?.focus()
            }}
          >
            {t('templateLibrary.clear')}
          </Button>
        </Stack>
      )}
      {!filtering && (
        <>
          <FeaturedTemplate
            featuredTemplate={featuredTemplate}
            onSelect={onSelect}
          />
          <TemplateSection
            section='starters'
            title={t('templateLibrary.starters')}
            templates={otherStarters}
            onSelect={onSelect}
          />
          {templateCategories.map(value => {
            const templates = remainingTemplates.filter(
              template => template.category === value,
            )
            return (
              templates.length > 0 && (
                <TemplateSection
                  key={value}
                  section={value}
                  title={t(`templateLibrary.categories.${value}`)}
                  templates={templates}
                  onSelect={onSelect}
                />
              )
            )
          })}
        </>
      )}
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
