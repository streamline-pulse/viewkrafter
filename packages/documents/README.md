# @streamline-pulse/viewkrafter-documents

Certificates, letters, receipts and invoices written as XML templates, shown in the browser as the server draws them. The
engine is the Rust crate [`viewkrafter`](../../rust), compiled to WebAssembly: there is no second one.

```ts
import { loadEngine, show } from '@streamline-pulse/viewkrafter-documents'

const engine = await loadEngine()
const library = engine.open({
  files: [{ owner: 'shop', file: 'shop/receipt.xml', xml: `<document page="A5"><h1>Receipt <t t-out="number"/></h1></document>` }],
})
show(document.querySelector('iframe'), await library.draw('shop.receipt', { number: 'R-7' }))
```

- `draw` gives the HTML, the name of the file and the page, or throws a `DocumentError` that names the missing value.
- `check` tells what is wrong in a template before any data is given.
- `edit` changes a template at one place and keeps every other character.
- `documentBlock`, from `viewkrafter-documents/block`, is a block for [the pages in JSON](https://viewkrafter.com/pages/json/): `addBlockKinds({ document: documentBlock({ library }) })`.
- `loadEngine(source)` reads the engine from elsewhere: an address, a response, bytes, a module.

The engine weighs 640 kB, 206 kB with Brotli. A page with a security policy needs `'wasm-unsafe-eval'` in its `script-src`.

[The guide](https://viewkrafter.com/guides/documents/) · [The preview](https://viewkrafter.com/guides/document-preview/)

## Build it

`bun run engine` compiles the engine; it needs Rust and `rustup target add wasm32-unknown-unknown`. Then `bun run test`, or
`bun run example` for a template, its data and its document side by side.

## License

MIT
