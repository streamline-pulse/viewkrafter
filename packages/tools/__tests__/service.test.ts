import { describe, expect, test } from 'bun:test'
import { gather, partOf, Service, type Item } from '../lib/index.ts'

const FILES: Record<string, string> = {
  'shop/screens.xml': `<templates>
  <t t-name="shop.Basket"><p/></t>
  <t t-name="shop.Row"><p/></t>
</templates>`,
  'shop/orders.page.json': '{ "name": "shop.orders", "blocks": [] }',
  'documents/receipt.xml': '<document><t t-call="shop.frame"/></document>',
  'documents/frame.xml': '<t t-name="shop.frame"><html/></t>',
  'shop/basket.ts': `
import { Component, define } from '@streamline-pulse/viewkrafter-templates'
/** class Never extends Component { static template = 'shop.Never' } */
export class Basket extends Component<Host> {
  static override template = 'shop.Basket'
  state = this.useState({ open: false, lines: [] as Line[], total: { sum: 1, tax: 2 } })
  orders = this.useResource(() => this.env.rpc('GET', '/orders'), { live: 'orders' })
  private readonly asked = new Map<string, number>()
  get empty(): boolean {
    if (this.state.lines.length) return false
    return true
  }
  async pay(line: Line): Promise<void> {
    for (const one of this.state.lines) { await one }
  }
  remove = (line: Line) => {
    const inner = 1
  }
}
define('shop-basket', Basket)
define('shop-other', class extends Component { static xml = \`<t t-name="shop.Other"><i/></t>\` })
`,
}
const CONFIG = `{ "owners": { "shop": "shop" }, "documents": { "shop": "documents" }, "kinds": ["document", "map"],
  "components": { "shop-row": { "template": "shop.Row", "props": ["item", "compact"], "events": ["removed"], "slots": ["end"] } } }`

const project = gather(Object.entries(FILES).map(([path, text]) => [path, partOf(path, text)]), CONFIG)
const en = new Service(project)
const fr = new Service(project, 'fr')

/** What is proposed at `|`. */
function at(path: string, marked: string, service = en): { items: Item[]; labels: string[]; text: string; offset: number; take: (label: string) => string } {
  const offset = marked.indexOf('|')
  const text = marked.replace('|', '')
  const items = service.complete(path, text, offset)
  const take = (label: string) => {
    const item = items.find((one) => one.label === label)
    if (!item) throw new Error(`${label} is not proposed: ${items.map((one) => one.label).join(' ')}`)
    return text.slice(0, item.start) + item.insert + text.slice(item.end)
  }
  return { items, labels: items.map((one) => one.label), text, offset, take }
}
const hover = (path: string, marked: string, service = en) => service.hover(path, marked.replace('|', ''), marked.indexOf('|'))?.says

describe('a template', () => {
  const x = 'shop/x.xml'
  test('proposes the components, those of the project first', () => {
    const { items, take } = at(x, '<t t-name="shop.X"><vk-b|</t>')
    expect(items.map((one) => one.label).slice(0, 4)).toEqual(['t', 'shop-basket', 'shop-other', 'shop-row'])
    expect(take('vk-button')).toBe('<t t-name="shop.X"><vk-button</t>')
    expect(items.find((one) => one.label === 'vk-button')!.says).toContain('- `variant`')
  })
  test('proposes the properties and the events of a component, less those written', () => {
    const { labels, take } = at(x, `<t t-name="shop.X"><vk-button text="'a'" |/></t>`)
    expect(labels).toContain('variant')
    expect(labels).toContain('t-if')
    expect(labels).not.toContain('text')
    expect(take('variant')).toBe(`<t t-name="shop.X"><vk-button text="'a'" variant="$1"/></t>`)
    expect(at(x, '<shop-row |').labels.slice(0, 3)).toEqual(['item', 'compact', 't-on-removed'])
    // The value that is there already stays.
    expect(at(x, `<vk-button vari|="'sm'"/>`).take('variant')).toBe(`<vk-button variant="'sm'"/>`)
  })
  test('proposes the values a property takes, as an expression', () => {
    expect(at(x, '<vk-button size="|"/>').take('lg')).toBe(`<vk-button size="'lg'"/>`)
    const quoted = at(x, `<vk-button variant="'pri|'"/>`)
    expect(quoted.take('primary')).toBe(`<vk-button variant="'primary'"/>`)
    expect(quoted.labels).not.toContain('Math')
    expect(at(x, '<vk-icon name="|"/>').labels).toContain('pencil')
    expect(at(x, '<vk-button loading="|"/>').labels.slice(0, 2)).toEqual(['true', 'false'])
  })
  test('an expression reads the class, the loops and the names given', () => {
    const { labels } = at(x, '<t t-name="shop.Basket"><t t-set="total" t-value="1"/><li t-foreach="state.lines" t-as="line"><b t-esc="|"/></li></t>')
    for (const name of ['line', 'line_index', 'total', 'orders', 'empty', 'pay', 'remove', 'props', 'state', 't']) expect(labels).toContain(name)
    for (const name of ['inner', 'one', 'for', 'if', 'constructor', 'template']) expect(labels).not.toContain(name)
    expect(at(x, '<t t-name="shop.Basket"><b t-if="state.|"/></t>').labels).toEqual(['open', 'lines', 'total'])
    // A text is not an expression, nor what follows an unknown value.
    expect(at(x, `<t t-name="shop.Basket"><b t-esc="t('|')"/></t>`).labels).toEqual([])
    expect(at(x, '<t t-name="shop.Basket"><b t-esc="orders.|"/></t>').labels).toEqual([])
  })
  test('proposes templates, places and the tag to close', () => {
    expect(at(x, '<t t-name="shop.X"><t t-call="|"/></t>').labels).toEqual(['shop.Basket', 'shop.Row', 'shop.Other'])
    expect(at(x, '<shop-row><t t-set-slot="|"/></shop-row>').labels).toEqual(['end'])
    expect(at(x, '<shop-row><p>a</|').take('p')).toBe('<shop-row><p>a</p>')
  })
  test('says what a word means, in the language of the person', () => {
    expect(hover(x, '<vk-but|ton/>')).toContain('kit.Button')
    expect(hover(x, '<vk-button vari|ant="a"/>')).toContain('Its look')
    expect(hover(x, '<vk-button vari|ant="a"/>', fr)).toContain('Son allure')
    expect(hover(x, '<vk-list t-on-vkO|pen="a"/>', fr)).toContain('Un enregistrement a été ouvert')
    expect(hover(x, '<p t-att|-title="a"/>')).toContain('Computes an attribute')
    expect(hover(x, '<p title="a|"/>')).toBeUndefined()
  })
  test('leads to where a name is written', () => {
    const go = (marked: string) => en.definition(x, marked.replace('|', ''), marked.indexOf('|')).map(({ file, start, end }) => [file, FILES[file].slice(start, end)])
    expect(go('<t t-call="shop.R|ow"/>')).toEqual([['shop/screens.xml', 'shop.Row']])
    expect(go('<shop-bas|ket/>')).toEqual([['shop/screens.xml', 'shop.Basket']])
    expect(go('<t t-name="shop.Basket"><b t-on-click="pa|y"/></t>')).toEqual([['shop/basket.ts', 'pay']])
    expect(go('<t t-name="shop.Basket"><b t-if="state.li|nes"/></t>')).toEqual([['shop/basket.ts', 'lines']])
    expect(go('<t t-name="shop.Basket"><b t-if="line.pa|y"/></t>')).toEqual([])
  })
  test('a template inside a program is helped alike, and nothing else of it', () => {
    const program = "const a = '<vk-|'\nclass A extends Component {\n  static xml = `<t t-name=\"shop.A\"><vk-button size=\"\"/></t>`\n}"
    expect(at('shop/a.ts', program).items).toEqual([])
    const plain = program.replace('|', '')
    expect(at('shop/a.ts', plain.replace('size="', 'size="|')).take('sm')).toBe(plain.replace('size=""', `size="'sm'"`))
  })
})

describe('a document', () => {
  const d = 'documents/x.xml'
  test('reads the functions of documents, and no component', () => {
    const { labels, take } = at(d, '<document><p t-out="|"/></document>')
    expect(labels).toContain('currency')
    expect(labels).not.toContain('Math')
    expect(take('date')).toBe('<document><p t-out="date($1)"/></document>')
    expect(at(d, '<document><|</document>').labels).not.toContain('vk-button')
    expect(hover(d, '<document><p t-out="curr|ency(a)"/></document>', fr)).toContain('monnaie')
  })
  test('proposes what a document may say', () => {
    const { labels } = at(d, '<document |></document>')
    for (const name of ['page', 'margin', 't-filename']) expect(labels).toContain(name)
    for (const name of ['t-model', 't-ref', 't-on-click']) expect(labels).not.toContain(name)
    expect(at(d, '<document><t t-call="|"/></document>').labels.sort()).toEqual(['shop.frame', 'shop.receipt'])
  })
})

describe('a page', () => {
  const p = 'shop/x.page.json'
  test('proposes its members, less those written', () => {
    const { labels, take, items } = at(p, '{ "name": "shop.x", | }')
    expect(labels).toContain('blocks')
    expect(labels).not.toContain('name')
    expect(items.find((one) => one.label === 'blocks')!.detail).toBe('Required')
    expect(take('label')).toBe('{ "name": "shop.x", "label": { "en": "$1", "fr": "$2" } }')
    expect(at(p, '{ "blo|" }').take('blocks')).toBe('{ "blocks": [$1] }')
  })
  test('proposes each kind of block, whole, then what this kind takes', () => {
    const { labels, take } = at(p, '{ "blocks": [|] }')
    for (const kind of ['list', 'form', 'steps', 'document']) expect(labels).toContain(kind)
    expect(take('document')).toBe('{ "blocks": [{ "kind": "document", "document": "$1" }] }')
    expect(at(p, '{ "blocks": [{ "kind": "|" }] }').labels).toEqual(expect.arrayContaining(['list', 'map', 'document']))
    const list = at(p, '{ "blocks": [{ "kind": "list", "spec": { "model": "shop.order", | } }] }').labels
    expect(list.sort()).toEqual(['columns', 'default_order', 'filters', 'pagination', 'v'])
    const names = at(p, '{ "blocks": [{ "kind": "text", | }] }').labels
    expect(names).toContain('text')
    expect(names).not.toContain('spec')
  })
  test('proposes the values: choices, templates, documents, elements, what an expression reads', () => {
    expect(at(p, '{ "blocks": [{ "kind": "list", "open": "|" }] }').take('sheet')).toBe('{ "blocks": [{ "kind": "list", "open": "sheet" }] }')
    expect(at(p, '{ "blocks": [{ "kind": "list", "open": | }] }').labels).toEqual(['page', 'split', 'sheet', 'window'])
    expect(at(p, '{ "blocks": [{ "kind": "template", "template": "|" }] }').labels).toEqual(['shop.Basket', 'shop.Row', 'shop.Other'])
    expect(at(p, '{ "blocks": [{ "kind": "document", "document": "|" }] }').labels.sort()).toEqual(['shop.frame', 'shop.receipt'])
    expect(at(p, '{ "blocks": [{ "kind": "element", "tag": "|" }] }').labels).toContain('shop-row')
    expect(at(p, '{ "blocks": [{ "kind": "text", "when": "|" }] }').take('can')).toBe(`{ "blocks": [{ "kind": "text", "when": "can('$1')" }] }`)
    expect(at(p, '{ "blocks": [{ "kind": "text", "when": "record.|" }] }').labels).toEqual([])
  })
  test('says what a member is for, and leads to what it names', () => {
    expect(hover(p, '{ "blocks": [{ "kind": "list", "sea|rch": [] }] }', fr)).toContain('Les champs où cherche')
    expect(hover(p, '{ "blocks": [{ "kind": "li|st" }] }')).toContain('Records in a table')
    const marked = '{ "blocks": [{ "kind": "template", "template": "shop.R|ow" }] }'
    expect(en.definition(p, marked.replace('|', ''), marked.indexOf('|'))).toMatchObject([{ name: 'shop.Row', file: 'shop/screens.xml' }])
  })
})

test('changes of a page: the verbs, the page, what a part takes', () => {
  const c = 'gifts/x.changes.json'
  expect(at(c, '{ "page": "|" }').labels).toEqual(['shop.orders'])
  expect(at(c, '{ "changes": [{ | }] }').labels).toEqual(expect.arrayContaining(['add', 'remove', 'move', 'set', 'key', 'before']))
  expect(at(c, '{ "changes": [{ "add": "|" }] }').labels).toEqual(expect.arrayContaining(['block', 'action', 'column']))
  const action = at(c, '{ "changes": [{ "add": "action", "value": { | } }] }').items
  expect(action.find((one) => one.label === 'label')?.detail).toBe('Required')
  const set = at(c, '{ "changes": [{ "set": "column", "key": "total", "value": { | } }] }').items
  expect(set.map((one) => one.label)).toEqual(['field', 'label', 'format', 'sortable'])
  expect(set.every((one) => !one.detail)).toBe(true)
})

test('viewkrafter.json: what it says of a project', () => {
  expect(at('viewkrafter.json', '{ "owners": {}, | }').labels).toEqual(expect.arrayContaining(['documents', 'rights', 'kinds']))
  expect(hover('viewkrafter.json', '{ "kin|ds": [] }', fr)).toContain('Les types de blocs')
})

test('nothing it is asked while a text is written stops it', () => {
  const texts = { 'x.xml': FILES['shop/screens.xml'] + `<vk-button t-on-click="() => state.a = '1'" size='sm'>a &lt; b</vk-button><!-- a --><![CDATA[x]]>`, 'x.page.json': '{ "name": "a.b", "blocks": [{ "kind": "list", "spec": { "columns": [{ "field": "a\\"b" }] } }, 3, null] }', 'x.changes.json': '{ "page": "a.b", "changes": [{ "add": "block", "value": { "kind": "text" }, "into": "x" }] }', 'x.ts': FILES['shop/basket.ts'] }
  for (const [path, whole] of Object.entries(texts))
    for (let end = 0; end <= whole.length; end++) {
      partOf(path, whole.slice(0, end))
      for (const text of [whole, whole.slice(0, end)]) {
        en.complete(path, text, end)
        en.hover(path, text, end)
        en.definition(path, text, end)
      }
    }
})
