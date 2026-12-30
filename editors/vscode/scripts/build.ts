// Makes `dist/extension.cjs`, and the file VS Code installs, which `viewkrafter-tools` carries.
// A .vsix is a zip: nothing else is needed to write one.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { version } from '../../../packages/tools/package.json'
import manifest from '../package.json'

const here = `${import.meta.dir}/..`
const box = `${here}/dist/box`
const made = resolve(here, '../../packages/tools/viewkrafter.vsix')
rmSync(`${here}/dist`, { recursive: true, force: true })
rmSync(made, { force: true })
mkdirSync(`${box}/extension/dist`, { recursive: true })

const built = await Bun.build({ entrypoints: [`${here}/extension.ts`], target: 'node', format: 'cjs', external: ['vscode'], define: { 'import.meta.url': '"file:///"' }, minify: { syntax: true, whitespace: true } })
if (!built.success) throw new AggregateError(built.logs, 'the extension is not built')
await Bun.write(`${here}/dist/extension.cjs`, built.outputs[0])

cpSync(`${here}/dist/extension.cjs`, `${box}/extension/dist/extension.cjs`)
cpSync(`${here}/../../packages/tools/check.wasm`, `${box}/extension/check.wasm`)
cpSync(`${here}/README.md`, `${box}/extension/README.md`)
cpSync(`${here}/../../LICENSE`, `${box}/extension/LICENSE.txt`)
const { scripts: _scripts, devDependencies: _packages, private: _private, ...published } = manifest
writeFileSync(`${box}/extension/package.json`, JSON.stringify({ ...published, version }, null, 2))
const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
writeFileSync(
  `${box}/extension.vsixmanifest`,
  `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${manifest.name}" Version="${version}" Publisher="${manifest.publisher}"/>
    <DisplayName>${escaped(manifest.displayName)}</DisplayName>
    <Description xml:space="preserve">${escaped(manifest.description)}</Description>
    <Categories>${manifest.categories.join(',')}</Categories>
    <Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="${manifest.engines.vscode}"/></Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/>
  </Assets>
</PackageManifest>
`,
)
writeFileSync(
  `${box}/[Content_Types].xml`,
  `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json"/><Default Extension=".vsixmanifest" ContentType="text/xml"/><Default Extension=".cjs" ContentType="application/javascript"/><Default Extension=".md" ContentType="text/markdown"/><Default Extension=".txt" ContentType="text/plain"/><Default Extension=".wasm" ContentType="application/wasm"/></Types>
`,
)
const zipped = spawnSync('zip', ['-q', '-r', made, '[Content_Types].xml', 'extension.vsixmanifest', 'extension'], { cwd: box, stdio: 'inherit' })
if (zipped.status !== 0) throw new Error('zip is needed to make the extension')
rmSync(box, { recursive: true, force: true })
console.log(`viewkrafter.vsix: ${(statSync(made).size / 1000).toFixed(0)} kB`)
