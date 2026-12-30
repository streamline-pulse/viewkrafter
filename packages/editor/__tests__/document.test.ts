import { expect, test } from 'bun:test'
import { loadEngine } from '@streamline-pulse/viewkrafter-documents'
import { readCondition, writeCondition } from '../lib/condition.ts'
import { attribute, DocumentComposer, styleOf } from '../lib/document.ts'
import { readValue, writeValue } from '../lib/value.ts'
import { readSum, writeSum } from '../lib/words.ts'

const engine = await loadEngine(await Bun.file(`${import.meta.dir}/../../documents/engine.wasm`).arrayBuffer())
const receipt = await Bun.file(`${import.meta.dir}/../../pages/example/documents/receipt.xml`).text()
const data = {
  words: { receipt: 'Reçu', client: 'Client', date: 'Jour', gift: 'Cadeau', amount: 'Montant' },
  order: { number: 'CMD-0001', client: 'Studio Nord', date: '2026-12-30', gift: true, amount: 1500, currency: 'XOF' },
  lines: [{ label: 'Paper', count: 2, price: 500 }, { label: 'Ink', count: 1, price: 500 }],
}
const composing = (text = '', files: { owner: string; file: string; xml: string }[] = []) => new DocumentComposer(text, { engine, name: 'shop.letter', files, data, said: (name) => name.split('.').at(-1)! })

test('a document written by hand is read as a person sees it', () => {
  const one = composing(receipt)
  expect(one.rows().map((row) => `${'  '.repeat(row.depth)}${row.title}`)).toEqual([
    'document', '  Reçu CMD-0001', '  details', '    Client', '    Studio Nord', '    Jour', '    2026-12-30',
    '    condition · order.gift', '      Cadeau', '      ✓', '    Montant', '    1500', '  code',
  ])
  expect(one.faults()).toEqual([])
  expect(one.placeOf(16, 7)).toEqual(one.rows()[1].path)
})

test('every new part is drawn from the example, and undone to the first letter', async () => {
  const one = composing()
  const first = one.text
  for (const kind of ['title', 'paragraph', 'table', 'details', 'picture', 'code', 'line', 'columns', 'group', 'condition', 'repeat']) {
    one.select([])
    one.add(kind)
    expect([kind, one.kind(one.at)]).toEqual([kind, kind as never])
    // The example has no picture: the person chooses one.
    expect(one.faults().filter((fault) => fault.code !== 'doc.no_picture')).toEqual([])
  }
  const drawn = await one.library().draw('shop.letter', data, { locale: 'en' })
  expect(drawn.html).toContain('Ink')
  expect(one.text).toContain('\n      <table style="width: 100%; border-collapse: collapse; text-align: left">\n        <thead>\n          <tr><th>Label</th>')
  while (one.undo());
  expect(one.text).toBe(first)
})

test('what moves is as it was written, and the rest does not change', () => {
  const one = composing(receipt)
  const title = one.rows()[1].path
  one.select(title)
  expect(one.move(title, one.further('down')!)).toBe(true)
  expect(one.kind(one.at)).toBe('title')
  expect(one.text).toContain('      </dl>\n      <h1><t t-esc="words.receipt"/> <t t-esc="order.number"/></h1>\n      <t t-out')
  one.move(one.at, one.further('up')!)
  expect(one.text).toBe(receipt)
  // Into a group and out of it: its lines follow the depth.
  one.select([])
  one.add('group')
  const group = one.at
  one.select(one.rows()[2].path)
  expect(one.kind(one.at)).toBe('details')
  expect(one.move(one.at, { list: group, index: 99 })).toBe(true)
  expect(one.kind(one.at)).toBe('details')
  expect(one.kind(one.at.slice(0, -1))).toBe('group')
  expect(one.text).toContain('        <dl>\n          <dt>')
  one.move(one.at, one.further('out')!)
  expect(one.text).toContain('\n      <dl>\n        <dt>')
  expect(one.faults()).toEqual([])
  // A cell stays in its line, and nothing goes into itself.
  expect(one.move(group, { list: group, index: 0 })).toBe(false)
})

test('a part is taken with its line', () => {
  const one = composing(receipt)
  one.select(one.rows()[1].path)
  one.take()
  expect(one.text).toBe(receipt.replace('      <h1><t t-esc="words.receipt"/> <t t-esc="order.number"/></h1>\n', ''))
  one.undo()
  one.duplicate()
  expect(one.text.match(/<h1>/g)).toHaveLength(2)
})

test('the columns of a table change in each of its lines', () => {
  const one = composing()
  one.add('table')
  const table = one.at
  expect(one.columns(table).map((c) => c.title)).toEqual(['Label', 'Count', 'Price'])
  one.moveColumn(table, 2, 0)
  expect(one.columns(table).map((c) => c.title)).toEqual(['Price', 'Label', 'Count'])
  one.takeColumn(table, 2)
  one.addColumn(table, { path: 'line.count', sample: '2', list: false })
  expect(one.columns(table).map((c) => c.title)).toEqual(['Price', 'Label', 'Count'])
  expect(one.text).toContain('<td t-esc="line.label"/><td style="text-align: right" t-esc="line.count"/></tr>')
  expect(one.values(one.columns(table)[0].body!).slice(0, 3).map((v) => v.path)).toEqual(['line.label', 'line.count', 'line.price'])
})

test('words, attributes and style change alone', () => {
  const one = composing('<document>\n  <p class="a"   style="color: red">Hi</p>\n  <p t-esc="order.client"/>\n</document>')
  one.word([1], 'Hello <t t-esc="order.client"/>')
  one.dress([1], 'text-align', 'right')
  expect(one.text).toBe('<document>\n  <p class="a"   style="color: red; text-align: right">Hello <t t-esc="order.client"/></p>\n  <p t-esc="order.client"/>\n</document>')
  one.dress([1], 'color', '')
  expect(attribute(one.piece([1])!, 'style')).toBe('text-align: right')
  one.say([3], '{order.client}, **dear** {order.date}\n*bye* 2 \\* 3 < 7')
  expect(one.text).toContain(`<p><t t-esc="order.client"/>, <b>dear</b> <t t-esc="date(order.date, 'long')"/><br/><i>bye</i> 2 * 3 &lt; 7</p>`)
  expect(one.words([3])).toEqual({ text: '{order.client}, **dear** {order.date}\n*bye* 2 \\* 3 < 7', values: ['order.client', "date(order.date, 'long')"] })
  one.retag([3], 'h2')
  expect(one.kind([3])).toBe('title')
  one.say([3], '')
  expect(one.text).toContain('<h2></h2>')
})

test('a column of the page takes and leaves its room', () => {
  const one = composing()
  one.add('columns')
  const at = one.at
  one.widen(at)
  expect(styleOf(one.piece(at)!, 'grid-template-columns')).toBe('1fr 1fr 1fr')
  one.take(one.inside(at)[0])
  expect(styleOf(one.piece(at)!, 'grid-template-columns')).toBe('1fr 1fr')
  expect(one.inside(at)).toHaveLength(2)
})

test('values are called as a person calls them', () => {
  const names: Record<string, string> = { 'order.client': 'Client', 'order.number': 'Order {number}', 'lines.label': 'Article', 'words.client': 'Same', 'words.date': 'Same' }
  const one = new DocumentComposer(receipt, { engine, name: 'shop.receipt', files: [], data, said: (name) => name, named: (path) => names[path] ?? '' })
  const title = one.rows()[1].path
  expect(one.words(title)!.text).toBe('{words.receipt} {Order \\{number\\}}')
  one.say(title, '{Order \\{number\\}} · {Client}, {order.date}')
  expect(one.words(title)!.values).toEqual(['order.number', 'order.client', "date(order.date, 'long')"])
  // Two of the same name are told apart by their paths.
  expect(one.called('words.client', title)).toBe('words.client')
  one.select([])
  one.add('table')
  expect(one.columns(one.at)[0].title).toBe('Article')
  expect(one.words(one.columns(one.at)[0].body!)!.text).toBe('{Article}')
})

test('a picture that is not chosen is told, and the parts are called as the sheet reads', () => {
  const one = composing()
  one.add('picture')
  expect(one.faults()).toEqual([{ code: 'doc.no_picture', path: `$${one.at.map((i) => `[${i}]`).join('')}`, message: '' }])
  const read = composing(receipt)
  const day = read.rows()[6].path
  expect(read.heard(new Map([[day.join('.'), 'December 30, 2026']]))).toBe(true)
  expect(read.title(day)).toBe('December 30, 2026')
  read.select(read.rows()[1].path)
  read.take()
  expect(read.rows()[5].title).toBe('December 30, 2026')
})

test('texts put end to end are words, and back', () => {
  for (const source of ["words.receipt + ' ' + order.number", "'Receipt ' + number", 'number', "'it\\'s ' + date(a, 'long')"]) {
    const { text, values } = readSum(source)!
    expect(writeSum(text, values)).toBe(source)
  }
  expect(writeSum('{a}{b}', ['a', 'b'])).toBe("a + '' + b")
  expect(readSum('a ? b : c')).toBeNull()
})

test('without an example, one is made of what is read', async () => {
  const one = new DocumentComposer(receipt, { engine, name: 'shop.receipt', files: [], said: (name) => name })
  expect(one.data).toMatchObject({ words: { receipt: 'receipt' }, order: { number: 'number', date: '2026-01-15', amount: 1250, currency: 'EUR' } })
  expect((await one.library().draw('shop.receipt', one.data)).html).toContain('client')
  const lines = new DocumentComposer('<document><tr t-foreach="a.lines" t-as="line"><td t-esc="line.label"/></tr></document>', { engine, name: 'o.d', files: [], said: (name) => name })
  expect(lines.data).toEqual({ a: { lines: [{ label: 'label' }] } })
})

test('the template drawn says where each part is', async () => {
  const one = composing(receipt)
  const { html } = await one.known.engine.open({ files: [{ owner: 'shop', file: 'receipt.xml', xml: one.marked('empty') }] }).draw('shop.receipt', data)
  for (const row of one.rows().slice(1)) if (one.piece(row.path)!.tag !== 't' || one.kind(row.path) === 'code') expect(html).toContain(`data-vk-at="${row.path.join('.')}"`)
})

test('what is wrong is told of its part', async () => {
  const one = composing('<document>\n  <h1>é</h1><p>É <t t-esc="a +"/></p>\n</document>')
  expect(one.faults()).toEqual([{ code: 'doc.bad_expression', path: '$[2][1]', message: 'a +' }])
  expect(one.rows().map((row) => row.wrong)).toEqual([0, 0, 1])
  one.say([2], '{order.nobody}')
  const failure = await one.library().draw('shop.letter', data, { strict: true }).catch((e) => e)
  one.fail(failure)
  expect(one.faults()).toMatchObject([{ code: 'doc.missing', path: '$[2][0]' }])
  expect(composing('<document><p></document>').broken).toBe(true)
})

test('a value is read as a person chooses it', () => {
  for (const said of ['order.number', 'date(order.date)', "date(order.date, 'long')", 'currency(a.b, a.c)', "currency(a.b, 'XOF')", 'number(a, 2)', 'upper(a)', 'datetime(a)']) expect(writeValue(readValue(said)!)).toBe(said)
  for (const other of ['a + b', 'round(a, 2)', "words.a + ' ' + b"]) expect(readValue(other)).toBeNull()
  expect(readCondition("order.gift and order.status == 'paid'", '')).toEqual([{ field: 'order.gift', how: 'full' }, { field: 'order.status', how: 'eq', value: 'paid' }])
  expect(writeCondition([{ field: 'order.gift', how: 'empty' }], '')).toBe('!order.gift')
})
