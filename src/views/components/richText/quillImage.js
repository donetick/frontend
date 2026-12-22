import Quill from 'quill'

// Extend the built-in Image blot to preserve dt-data-path
const ImageBlot = Quill.import('formats/image')
class DtImageBlot extends ImageBlot {
  static create(value) {
    const node = super.create(typeof value === 'string' ? value : value.src)
    if (value?.path) node.setAttribute('dt-data-path', value.path)
    return node
  }
  // Offline-cached images display from blob: URLs, which Quill blanks out.
  static sanitize(url) {
    return url?.startsWith('blob:') ? url : super.sanitize(url)
  }
  static value(node) {
    return {
      src: node.getAttribute('src'),
      path: node.getAttribute('dt-data-path'),
    }
  }
  static formats(node) {
    return { 'dt-data-path': node.getAttribute('dt-data-path') }
  }
  format(name, value) {
    if (name === 'dt-data-path') {
      if (value) this.domNode.setAttribute('dt-data-path', value)
      else this.domNode.removeAttribute('dt-data-path')
    } else {
      super.format(name, value)
    }
  }
}
DtImageBlot.blotName = 'image'
DtImageBlot.tagName = 'img'
Quill.register(DtImageBlot, true)
