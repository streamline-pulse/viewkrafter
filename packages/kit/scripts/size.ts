// What a page downloads for the kit, minified and compressed, styles included. `bun run build` first.
import { gzipSync } from 'node:zlib'

const kit = '@streamline-pulse/viewkrafter-kit'
const some = (...names: string[]) => `import { definePieces, ${names.join(', ')} } from '${kit}'\ndefinePieces([${names.join(', ')}])`
const imports: [string, string][] = [
  ['The whole kit', `import { defineKit } from '${kit}'\ndefineKit()`],
  ['A button', some('Button')],
  ['A table', some('Table')],
  ['A dialog, its fields and choices', some('Dialog', 'Field', 'Select')],
]

async function weight(code: string, external: string[]): Promise<string> {
  const built = await Bun.build({
    entrypoints: ['asked.js'],
    minify: true,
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
  return size(await built.outputs[0].arrayBuffer())
}
const size = (bytes: ArrayBuffer) => `${(gzipSync(bytes, { level: 9 }).length / 1000).toFixed(1)} kB`

console.log('| What | With what draws it | The kit alone |\n| --- | --- | --- |')
for (const [what, code] of imports) console.log(`| ${what} | ${await weight(code, [])} | ${await weight(code, ['@streamline-pulse/viewkrafter-templates', 'lit-html', 'lit-html/*'])} |`)
console.log(`\nstyles.css: ${size(await Bun.file(`${import.meta.dir}/../dist/styles.css`).arrayBuffer())}`)
