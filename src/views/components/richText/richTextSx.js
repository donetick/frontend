import 'quill/dist/quill.core.css'

// Doubled to outrank the same selectors in Quill's stylesheets.
const TEXT = '& .ql-editor.ql-editor'

// Shared by the read view and the inline editor, so switching between them
// never moves the text. Goes on an ancestor of the `ql-editor` element; the core
// stylesheet draws Quill's list markers, which are stored as
// <ol><li data-list="bullet">.
export const richTextSx = {
  [TEXT]: {
    color: 'text.primary',
    fontFamily: 'body',
    fontSize: 'md',
    height: 'auto',
    lineHeight: 1.55,
    maxWidth: '70ch',
    overflow: 'visible',
    overflowWrap: 'anywhere',
    p: 0,
    textAlign: 'start',
  },
  [`${TEXT} p, ${TEXT} ul, ${TEXT} ol, ${TEXT} pre, ${TEXT} blockquote, ${TEXT} .ql-code-block-container`]:
    {
      my: 1,
    },
  [`${TEXT} h1, ${TEXT} h2, ${TEXT} h3, ${TEXT} h4`]: {
    fontWeight: 'lg',
    lineHeight: 1.3,
    mb: 0.5,
    mt: 2,
  },
  [`${TEXT} h1`]: { fontSize: 'xl' },
  [`${TEXT} h2`]: { fontSize: 'lg' },
  [`${TEXT} h3, ${TEXT} h4`]: { fontSize: 'md' },
  [`${TEXT} ol`]: { paddingInlineStart: 0 },
  // Lists that didn't come from Quill keep the browser's own markers.
  [`${TEXT} ul, ${TEXT} ol:not(:has(> li[data-list]))`]: {
    paddingInlineStart: 3,
  },
  [`${TEXT} li:not([data-list])`]: { listStyleType: 'revert', pl: 0 },
  [`${TEXT} img`]: { borderRadius: 'sm', height: 'auto', maxWidth: '100%' },
  [`${TEXT} a`]: { color: 'primary.plainColor' },
  [`${TEXT} blockquote`]: {
    borderInlineStart: '3px solid',
    borderColor: 'neutral.outlinedBorder',
    paddingInlineStart: 1.5,
  },
  [`${TEXT} pre, ${TEXT} .ql-code-block-container, ${TEXT} code`]: {
    bgcolor: 'background.level1',
    borderRadius: 'sm',
    fontFamily: 'code',
    fontSize: 'sm',
  },
  [`${TEXT} pre, ${TEXT} .ql-code-block-container`]: {
    overflowX: 'auto',
    p: 1,
  },
  [`${TEXT} code`]: { px: 0.5 },
  [`${TEXT} > :first-child`]: { mt: 0 },
  [`${TEXT} > :last-child`]: { mb: 0 },
}

// The frame around the text. It bleeds into the gutter so the text itself
// stays aligned with the rest of the page.
export const richTextFrameSx = { borderRadius: 'sm', m: -1, p: 1 }
