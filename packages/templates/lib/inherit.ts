/** How a template is changed by `<xpath>` operations: found, then changed whole or not at all. */

export class TemplateError extends Error {}

/** Written on what a change brings, so that an expression that fails names who wrote it. */
export const BY = 't-by'

const POSITIONS = ['inside', 'before', 'after', 'replace', 'attributes']

/** `element` with every change of one owner, as a new element; an error leaves `element` as it was. */
export function changedBy(owner: string, name: string, element: Element, changes: Element[]): Element {
  const next = element.cloneNode(true) as Element
  const fail = (what: string): never => {
    throw new TemplateError(`${owner} changes ${name}${what}`)
  }
  for (const operation of changes.flatMap((change) => Array.from(change.children))) {
    if (operation.tagName !== 'xpath') fail(` with <${operation.tagName}>: use <xpath>`)
    operate(next, operation, owner, fail)
  }
  return next
}

type Fail = (what: string) => never

function operate(root: Element, operation: Element, owner: string, fail: Fail): void {
  const expr = operation.getAttribute('expr') ?? ''
  const position = operation.getAttribute('position') ?? 'inside'
  const found = locate(root, expr) ?? fail(`: nothing matches ${expr}`)
  if (!POSITIONS.includes(position)) fail(`: unknown position ${position}`)
  if (position === 'attributes') return changeAttributes(found, operation, owner, fail)
  if (found === root && position !== 'inside') fail(`: nothing can be put ${position} the root`)

  // The place is marked before anything moves: what is brought may hold the element found.
  const place = root.ownerDocument.createComment('')
  if (position === 'inside') found.append(place)
  else if (position === 'after') found.after(place)
  else found.before(place)
  const content = Array.from(operation.childNodes, (node) => brought(node, root, owner, fail))
  const wraps = content.some((node) => node.contains(found))
  if (content.some((node) => node.contains(place)) || (wraps && position !== 'replace')) fail(`: ${expr} is moved into itself`)
  if (position === 'replace' && !wraps) found.remove()
  place.replaceWith(...content)
}

/** A copy of a node of a change; `<xpath expr="…" position="move"/>` stands for the element it finds, taken from where it is. */
function brought(node: Node, root: Element, owner: string, fail: Fail): Node {
  if (node.nodeType !== 1) return node.cloneNode(true)
  const el = node as Element
  if (el.tagName === 'xpath') {
    if (el.getAttribute('position') !== 'move') fail(`: an <xpath> inside another moves an element (position="move")`)
    const expr = el.getAttribute('expr') ?? ''
    const found = locate(root, expr)
    return found && found !== root ? found : fail(`: nothing to move matches ${expr}`)
  }
  const copy = el.cloneNode(false) as Element
  copy.append(...Array.from(el.childNodes, (child) => brought(child, root, owner, fail)))
  copy.setAttribute(BY, owner)
  return copy
}

// What every browser takes as the name of an attribute.
const ATTRIBUTE = /^[A-Za-z_][\w.-]*(:[A-Za-z_][\w.-]*)?$/

function changeAttributes(found: Element, operation: Element, owner: string, fail: Fail): void {
  for (const given of Array.from(operation.children)) {
    const name = given.getAttribute('name')
    if (given.tagName !== 'attribute' || !name) continue
    if (!ATTRIBUTE.test(name)) fail(`: ${name} is no name of an attribute`)
    if (/^sandbox$/i.test(name)) fail(': a sandbox stays as it is written on its frame')
    const add = given.getAttribute('add')
    const remove = given.getAttribute('remove')
    if (add !== null || remove !== null) {
      const separator = given.getAttribute('separator') ?? ' '
      const words = (list: string | null) => (list ?? '').split(separator).flatMap((word) => word.trim() || [])
      const gone = words(remove)
      found.setAttribute(name, [...words(found.getAttribute(name)).filter((word) => !gone.includes(word)), ...words(add)].join(separator))
    } else if (given.textContent) found.setAttribute(name, given.textContent)
    else found.removeAttribute(name)
    found.setAttribute(`${BY}-${name}`, owner)
  }
}

// A template stands alone under this element while it is searched, so that an absolute path,
// wherever it is in the expression, starts above its root.
let above: Element | null = null

/** The first element of `root` an XPath 1.0 expression finds, or null. */
export function locate(root: Element, expr: string): Element | null {
  above ??= document.implementation.createDocument(null, 'vk-root', null).documentElement
  const { parentNode, nextSibling } = root
  above.append(root)
  try {
    // Browsers do not agree on these, and templates have neither.
    if (/\$|[\w.-]:(?!:)[\w*]/.test(expr.replace(/'[^']*'|"[^"]*"/g, ''))) throw new Error('templates have no variable and no prefix')
    // 9: the first node in the order of the document.
    const node = above.ownerDocument.evaluate(expr.startsWith('/') ? `.${expr}` : expr, above, null, 9, null).singleNodeValue
    return node?.nodeType === 1 && node !== above ? (node as Element) : null
  } catch (e) {
    throw new TemplateError(`invalid xpath ${expr}: ${(e as Error).message}`)
  } finally {
    if (parentNode) parentNode.insertBefore(root, nextSibling)
    else root.remove()
  }
}
