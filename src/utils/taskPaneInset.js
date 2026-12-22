// Written straight to the few bars that need it. A CSS variable on the root
// would restyle the whole page on every frame of a pane resize.
const bars = new Set()
let inset = 0

const apply = node => {
  node.style.insetInlineEnd = inset ? `${inset}px` : ''
}

export const setTaskPaneInset = width => {
  inset = width
  bars.forEach(apply)
}

/** Ref callback factory: keeps a viewport-fixed bar clear of the task pane. */
export const createTaskPaneInsetRef = () => {
  let current = null
  return node => {
    if (current) bars.delete(current)
    current = node
    if (!node) return
    bars.add(node)
    apply(node)
  }
}
