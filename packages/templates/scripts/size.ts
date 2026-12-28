// What a page downloads for each import, minified and compressed. `bun run build` first.
import { gzipSync } from 'node:zlib'

const name = '@streamline-pulse/viewkrafter-templates'
const imports: [string, string][] = [
  ['Everything', `export * from '${name}'`],
  ['A component', `export { Component, define, mount } from '${name}'`],
  ['Templates only', `export { addTemplates, template } from '${name}/store'`],
  ['Expressions only', `export { run } from '${name}/expressions'`],
  ['State only', `export { reactive, observe } from '${name}/reactive'`],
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
  const bytes = gzipSync(await built.outputs[0].arrayBuffer(), { level: 9 }).length
  return `${(bytes / 1000).toFixed(1)} kB`
}

console.log('| Import | With lit-html | Without |\n| --- | --- | --- |')
for (const [what, code] of imports) console.log(`| ${what} | ${await weight(code, [])} | ${await weight(code, ['lit-html', 'lit-html/*'])} |`)
