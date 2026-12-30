import { expect, test } from 'bun:test'
import { runCommand, Server, type Diagnostic, type Disk } from '../lib/index.ts'

/** Files in memory, under `/work`. */
function disk(files: Record<string, string>) {
  return (folder: string): Disk => {
    const at = (path: string) => `${folder}/${path}`.replace(/\/\.$/, '')
    return {
      read: (path) => files[at(path)],
      list(path) {
        const names = new Set(Object.keys(files).filter((one) => one.startsWith(`${at(path)}/`)).map((one) => one.slice(at(path).length + 1).replace(/\/.*/, '/')))
        return names.size ? [...names] : undefined
      },
    }
  }
}
/** Answers as the check does, once it has the files it wants. */
const engine = (said: () => { code: number; out: string; err: string }, wanted = ['viewkrafter.json']) => ({
  ask: (_: string, asked: object) => {
    const { files, folders, absent } = asked as { files: object; folders: object; absent: string[] }
    const lacks = wanted.filter((path) => !(path in files) && !(path in folders) && !absent.includes(path))
    return { said: said(), wanted: lacks }
  },
})
const uri = (path: string) => `file://${path}`
const finding = (more: object) => JSON.stringify({ findings: [{ level: 'warning', code: 'unknown_property', file: 'shop/a.xml', line: 2, column: 14, owner: 'shop', message: 'no property varient', near: 'variant', ...more }] })

function open(files: Record<string, string>, said: () => { code: number; out: string; err: string }, locale = 'en') {
  const told: { uri: string; diagnostics: Diagnostic[] }[] = []
  const server = new Server({ notify: (_, params) => told.push(params as (typeof told)[0]), engine: engine(said), disk: disk(files), toPath: (at) => at.replace('file://', ''), toUri: uri, delay: 0 })
  server.receive('initialize', { workspaceFolders: [{ uri: uri('/work') }], locale, capabilities: { textDocument: { completion: { completionItem: { snippetSupport: true } } } } } as never)
  return { server, told }
}
const later = () => new Promise((done) => setTimeout(done, 20))

test('the check is asked until it has every file it looks for', () => {
  const files = disk({ '/work/viewkrafter.json': '{}', '/work/shop/a.xml': '<t/>' })
  const asked: object[] = []
  const inner = engine(() => ({ code: 0, out: 'ok', err: '' }), ['viewkrafter.json', 'shop', 'shop/b.xml'])
  const said = runCommand({ ask: (question, given) => (asked.push(structuredClone(given)), inner.ask(question, given)) }, ['check'], files('/work'))
  expect(said.out).toBe('ok')
  expect(asked).toHaveLength(2)
  expect(asked[1]).toMatchObject({ files: { 'viewkrafter.json': '{}' }, folders: { shop: ['a.xml'] }, absent: ['shop/b.xml'] })
})

test('what is wrong shows where it stands, and goes once it is right', async () => {
  const files = { '/work/viewkrafter.json': '{}', '/work/shop/a.xml': '' }
  let wrong = true
  const { server, told } = open(files, () => ({ code: 1, out: wrong ? finding({}) : '{ "findings": [] }', err: '' }), 'fr')
  const text = `<t t-name="shop.A">\n  <vk-button varient="'a'"/></t>`
  server.receive('textDocument/didOpen', { textDocument: { uri: uri('/work/shop/a.xml'), text } })
  await later()
  expect(told).toEqual([
    { uri: uri('/work/shop/a.xml'), diagnostics: [{ range: { start: { line: 1, character: 13 }, end: { line: 1, character: 20 } }, severity: 2, code: 'unknown_property', source: 'viewkrafter', message: 'no property varient; the closest is variant' }] },
  ])
  wrong = false
  server.receive('textDocument/didChange', { textDocument: { uri: uri('/work/shop/a.xml') }, contentChanges: [{ text }] })
  await later()
  expect(told[1]).toEqual({ uri: uri('/work/shop/a.xml'), diagnostics: [] })
})

test('what was wrong still goes when viewkrafter.json has moved in between', async () => {
  const files = { '/work/viewkrafter.json': '{}', '/work/shop/a.xml': '', '/work/app/viewkrafter.json': '{}', '/work/app/b.xml': '' }
  let wrong = true
  const { server, told } = open(files, () => ({ code: 1, out: wrong ? finding({}) : '{ "findings": [] }', err: '' }))
  server.receive('textDocument/didOpen', { textDocument: { uri: uri('/work/shop/a.xml'), text: '<t/>' } })
  await later()
  expect(told.map((one) => one.diagnostics.length)).toEqual([1])
  // The settings of another project move: this one is read again too, and its mistakes are not forgotten.
  wrong = false
  server.receive('workspace/didChangeWatchedFiles', { changes: [{ uri: uri('/work/app/viewkrafter.json') }] })
  await later()
  expect(told.slice(1)).toEqual([{ uri: uri('/work/shop/a.xml'), diagnostics: [] }])
})

test('a viewkrafter.json that does not read is told in it', async () => {
  const { server, told } = open({ '/work/viewkrafter.json': '{\n  "owner": {}\n}' }, () => ({ code: 2, out: '', err: 'viewkrafter: viewkrafter.json: unknown field `owner` at line 2 column 9\nmore' }))
  server.receive('textDocument/didOpen', { textDocument: { uri: uri('/work/viewkrafter.json'), text: '{\n  "owner": {}\n}' } })
  await later()
  expect(told[0].diagnostics[0]).toMatchObject({ code: 'project', range: { start: { line: 1 } }, message: 'viewkrafter.json: unknown field `owner` at line 2 column 9' })
})

test('proposals, words and definitions, by the protocol', () => {
  const files = { '/work/app/viewkrafter.json': '{}', '/work/app/rows.xml': '<templates>\n<t t-name="shop.Row"/></templates>', '/work/other.xml': '<t t-name="other.One"/>', '/work/app/node_modules/x/a.xml': '<t t-name="x.One"/>' }
  const { server } = open(files, () => ({ code: 0, out: '{"findings":[]}', err: '' }))
  const textDocument = { uri: uri('/work/app/a.xml') }
  const line = '<t t-name="shop.A"><t t-call="shop.Row"/><vk-button size=""/></t>'
  server.receive('textDocument/didOpen', { textDocument: { ...textDocument, text: `\n${line}` } })
  const ask = (method: string, character: number) => server.receive(method, { textDocument, position: { line: 1, character } }) as never
  const { items } = ask('textDocument/completion', line.indexOf('Row')) as { items: { label: string }[] }
  expect(items.map((one) => one.label).sort()).toEqual(['shop.A', 'shop.Row'])
  const sizes = ask('textDocument/completion', line.indexOf('""') + 1) as { items: object[] }
  const at = line.indexOf('""') + 1
  expect(sizes.items[0]).toMatchObject({ label: 'sm', insertTextFormat: 2, filterText: 'sm', textEdit: { newText: "'sm'", range: { start: { line: 1, character: at }, end: { line: 1, character: at } } } })
  expect(ask('textDocument/hover', line.indexOf('vk-') + 1)).toMatchObject({ contents: { kind: 'markdown' } })
  expect(ask('textDocument/definition', line.indexOf('Row'))).toEqual([{ uri: uri('/work/app/rows.xml'), range: { start: { line: 1, character: 11 }, end: { line: 1, character: 19 } } }] as never)
  expect(server.receive('shutdown')).toBeNull()
  expect(server.receive('some/other')).toBeUndefined()
})
