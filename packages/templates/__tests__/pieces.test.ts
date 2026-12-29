// Each part stands alone, nothing loads what was not asked, and nothing needs a page to be imported.
import { expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url).pathname
const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8')) as { dependencies: Record<string, string>; exports: Record<string, { import: string }> }

/** What the bundle of an import holds. */
async function bundle(code: string): Promise<string> {
  const built = await Bun.build({
    entrypoints: ['asked.ts'],
    minify: false,
    plugins: [{
      name: 'asked',
      setup(b) {
        b.onResolve({ filter: /^asked\.ts$/ }, () => ({ path: 'asked.ts', namespace: 'asked' }))
        b.onLoad({ filter: /.*/, namespace: 'asked' }, () => ({ contents: code, loader: 'ts' }))
        b.onResolve({ filter: /^@lib\// }, ({ path }) => ({ path: `${root}lib/${path.slice(5)}.ts` }))
      },
    }],
  })
  return built.outputs[0].text()
}

test('expressions and state come without the renderer nor the page', async () => {
  for (const code of [`import { run } from '@lib/expressions'; console.log(run)`, `import { reactive } from '@lib/reactive'; console.log(reactive)`]) {
    const text = await bundle(code)
    expect(text).not.toContain('_$litType$:')
    expect(text).not.toContain('createTreeWalker')
    expect(text).not.toContain('customElements')
  }
})

test('templates are read and changed without the renderer nor the components', async () => {
  const text = await bundle(`import { addTemplates, template } from '@lib/store'; console.log(addTemplates, template)`)
  expect(text).not.toContain('createTreeWalker')
  expect(text).not.toContain('connectedCallback')
})

test('every entry imports where there is no page: a server, a build', () => {
  for (const name of Object.values(pkg.exports).map((e) => e.import.replace('./dist/', 'lib/').replace('.js', '.ts'))) {
    expect(existsSync(root + name), name).toBe(true)
    const { exitCode, stderr } = Bun.spawnSync([process.execPath, '--no-install', '-e', `const m = await import(${JSON.stringify(root + name)}); if (!Object.keys(m).length) throw 1`], { cwd: '/' })
    expect([name, exitCode, stderr.toString()]).toEqual([name, 0, ''])
  }
})

test('one dependency, and no name nor address of a project', () => {
  expect(Object.keys(pkg.dependencies)).toEqual(['lit-html'])
  for (const file of readdirSync(`${root}lib`)) {
    const text = readFileSync(`${root}lib/${file}`, 'utf8')
    expect(text.toLowerCase(), file).not.toMatch(/pulse|\/api\/|\borgani[sz]ation|\bmodules?\b/)
  }
})
