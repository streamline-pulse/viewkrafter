// Compiles the Rust engine for the browser, and tells what it weighs. It needs Rust and its target:
// rustup target add wasm32-unknown-unknown
// `packages/tools` gives a file and a feature: its own does more.
import { spawnSync } from 'node:child_process'
import { copyFileSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'

const crate = fileURLToPath(new URL('../../../rust/wasm/', import.meta.url))
const target = 'wasm32-unknown-unknown'
const [engine = fileURLToPath(new URL('../engine.wasm', import.meta.url)), feature] = process.argv.slice(2)
const built = spawnSync('cargo', ['build', '--release', '--locked', '--target', target, ...(feature ? ['--features', feature] : [])], { cwd: crate, stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const folder = process.env.CARGO_TARGET_DIR ?? `${crate}target`
copyFileSync(`${folder}/${target}/release/viewkrafter_wasm.wasm`, engine)

const bytes = new Uint8Array(readFileSync(engine))
const weight = (size: number) => `${(size / 1000).toFixed(0)} kB`
console.log(`${basename(engine)}: ${weight(bytes.length)}, ${weight(gzipSync(bytes, { level: 9 }).length)} with gzip, ${weight(brotliCompressSync(bytes).length)} with brotli`)
