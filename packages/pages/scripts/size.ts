// What a page downloads for the pages, minified and compressed. `bun run build` first.
import { gzipSync } from 'node:zlib'

const pages = '@streamline-pulse/viewkrafter-pages'
const some = (...names: string[]) => `import { definePieces } from '@streamline-pulse/viewkrafter-kit'\nimport { ${names.join(', ')} } from '${pages}'\ndefinePieces([${names.join(', ')}])`
const imports: [string, string][] = [
  ['Every page', `import { definePages } from '${pages}'\ndefinePages()`],
  ['A list', some('ListPage')],
  ['A record', some('RecordPage')],
  ['Steps', some('StepsPage')],
  ['Settings', some('SettingsPage')],
]
const size = (bytes: ArrayBuffer) => gzipSync(bytes, { level: 9 }).length
const said = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`

/** What comes at once, and what waits for a view to be drawn. */
async function weight(code: string, external: string[] = []): Promise<[number, number]> {
  const built = await Bun.build({
    entrypoints: ['asked.js'],
    minify: true,
    splitting: true,
    external,
    conditions: ['production'],
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'asked',
        setup(b) {
          b.onResolve({ filter: /^asked\.js$/ }, () => ({ path: `${import.meta.dir}/asked.js`, namespace: 'asked' }))
          b.onLoad({ filter: /.*/, namespace: 'asked' }, () => ({ contents: code, loader: 'js' }))
        },
      },
    ],
  })
  // From the entry, by what each file imports without waiting.
  const files = new Map(await Promise.all(built.outputs.map(async (one) => [one.path.replace(/^.*\//, ''), await one.text()] as const)))
  const first = built.outputs.find((one) => one.kind === 'entry-point')!.path.replace(/^.*\//, '')
  const now = new Set([first])
  for (const name of now) for (const [, next] of files.get(name)!.matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g)) now.add(next)
  const sum = (names: string[]) => names.reduce((all, name) => all + size(new TextEncoder().encode(files.get(name)!).buffer as ArrayBuffer), 0)
  return [sum([...now]), sum([...files.keys()].filter((name) => !now.has(name)))]
}

console.log('| What | At once, with the kit | The pages alone | Later, for the views |\n| --- | --- | --- | --- |')
for (const [what, code] of imports) {
  const [now, later] = await weight(code)
  const [alone] = await weight(code, ['@streamline-pulse/viewkrafter-templates', '@streamline-pulse/viewkrafter-templates/*', '@streamline-pulse/viewkrafter-kit', '@streamline-pulse/viewkrafter-core', '@streamline-pulse/viewkrafter-wc', '@streamline-pulse/viewkrafter-wc/*', 'lucide', 'lit-html', 'lit-html/*'])
  console.log(`| ${what} | ${said(now)} | ${said(alone)} | ${later ? said(later) : '—'} |`)
}
console.log(`\nstyles.css, that of the kit included: ${said(size(await Bun.file(`${import.meta.dir}/../dist/styles.css`).arrayBuffer()))}`)
