// The command as npm installs it, with the check in WebAssembly: what the one in Rust says, it says.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runCommand } from '../lib/index.ts'
import { folderDisk, loadCheck } from '../lib/node.ts'

const root = join(import.meta.dir, '../../..')
if (!existsSync(join(import.meta.dir, '../check.wasm'))) throw new Error('check.wasm is not there: `bun run engine` compiles it')

const folder = mkdtempSync(join(tmpdir(), 'viewkrafter-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

let check: Awaited<ReturnType<typeof loadCheck>>
beforeAll(async () => {
  check = await loadCheck()
})
const command = join(import.meta.dir, '../bin/viewkrafter.js')
const run = (args: string[], cwd: string, lang = 'en_US.UTF-8') => {
  const { stdout, stderr, exitCode } = Bun.spawnSync(['node', command, ...args], { cwd, env: { ...process.env, LC_ALL: lang } })
  return { out: stdout.toString(), err: stderr.toString(), code: exitCode }
}

test('a project with mistakes: each one with its file and its line', () => {
  const said = runCommand(check, ['check'], folderDisk(join(root, 'rust/tests/project')))
  expect(said.code).toBe(1)
  expect(said.out).toContain('gifts/basket.xml:7:12: error[no_match]: gifts changes shop.Basket: nothing matches //vk-buton; the closest is //vk-button\n')
})

test('the example of the pages is right', () => {
  const said = runCommand(check, ['check', '--strict'], folderDisk(join(root, 'packages/pages/example')))
  expect(said).toMatchObject({ code: 0 })
})

test('the command starts a project, and what it starts with is right', () => {
  const at = join(folder, 'My Shop')
  const made = run(['new', at], folder)
  expect(made).toMatchObject({ code: 0, err: '' })
  const project = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8'))
  expect(project.name).toBe('my-shop')
  expect(JSON.stringify(project)).not.toContain('workspace:')
  expect(existsSync(join(at, '.gitignore'))).toBe(true)
  expect(run(['check', '--strict'], at)).toMatchObject({ code: 0, err: '' })
  // A name nobody has is found, on the first try.
  const page = join(at, 'src/pages/orders.page.json')
  writeFileSync(page, readFileSync(page, 'utf8').replace('"kind": "list"', '"kind": "lisst"'))
  expect(run(['check'], at).out).toContain('src/pages/orders.page.json')
  expect(run(['new', at], folder, 'fr_FR.UTF-8')).toMatchObject({ code: 2, err: expect.stringContaining('contient déjà quelque chose') })
})

test('it answers an editor through its two streams', async () => {
  const editor = Bun.spawn(['node', command, 'editor'], { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' })
  const send = (message: object) => {
    const body = JSON.stringify({ jsonrpc: '2.0', ...message })
    editor.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
  }
  const project = join(root, 'rust/tests/project')
  const uri = Bun.pathToFileURL(join(project, 'gifts/basket.xml')).href
  send({ id: 1, method: 'initialize', params: { rootUri: Bun.pathToFileURL(project).href, capabilities: {} } })
  send({ method: 'textDocument/didOpen', params: { textDocument: { uri, text: readFileSync(join(project, 'gifts/basket.xml'), 'utf8') } } })
  let said = ''
  const reader = editor.stdout.getReader()
  while (!said.includes('no_match')) {
    const { value, done } = await reader.read()
    if (done) break
    said += new TextDecoder().decode(value)
  }
  expect(said).toContain('"completionProvider"')
  expect(said).toContain('"code":"no_match"')
  send({ id: 2, method: 'shutdown' })
  send({ method: 'exit' })
  editor.stdin.end()
  expect(await editor.exited).toBe(0)
})
