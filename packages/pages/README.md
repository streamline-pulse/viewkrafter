# @streamline-pulse/viewkrafter-pages

The four pages work screens are made of, whole: a list with its search, its filters and its creation; a record with its
tabs, its history and its change; a request step by step; a page of settings. Written in JSON, or as components in your own
templates, with the records, the rights, the language and the theme of your application.

**Every page, live: [viewkrafter.com/guides/pages](https://viewkrafter.com/guides/pages/)**

```sh
npm install @streamline-pulse/viewkrafter-pages
```

## Quick start

```ts
import '@streamline-pulse/viewkrafter-wc/styles.css'
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { addPage, createPagesHost, definePages } from '@streamline-pulse/viewkrafter-pages'

configure({ host: createPagesHost({ data: source, can: (right) => rights.has(right) }) })
definePages()

addPage('shop.orders', {
  route: '/orders',
  blocks: [
    {
      kind: 'list',
      key: 'orders',
      label: { en: 'Orders', fr: 'Commandes' },
      spec: { model: 'order', columns: [{ field: 'number' }, { field: 'client' }, { field: 'status' }] },
      search: ['number', 'client'],
      facets: [{ field: 'status', as: 'tabs' }],
      create: { fields: [{ name: 'client' }, { name: 'amount' }] },
      open: 'split',
      record: { status: 'status', facts: [{ field: 'client' }, { field: 'amount' }], history: true },
    },
  ],
})
```

`<vk-page name="'shop.orders'"/>`, in a template, draws it. [`example`](example) is a small application made of pages, most in
JSON, one in a template, two changed by another part of the application: `bun run build`, `bun run example`, then open
`http://localhost:4323`. Its [`/counter`](example/counter.ts) brings a dashboard, a form of FormKrafter and a document of
`viewkrafter-documents` together in one page (`bun run --cwd ../documents engine` first): what the form saves, the two others show.

## What it holds

| | |
|---|---|
| Whole pages | `vk-list-page`, `vk-record-page`, `vk-steps-page`, `vk-settings-page` |
| A page in JSON | `vk-page`, and `vk-blocks` for some blocks alone |
| Their parts | `vk-page-head`, `vk-actions`, `vk-fields`, `vk-facts`, `vk-stepper` |
| The views, in a template | `vk-list`, `vk-kanban`, `vk-dashboard`, `vk-dashboard-builder`, `vk-form`: `<vk-list spec="spec"/>` |

A page keeps the size it is given: only what is long scrolls, and the title, the search and the buttons stay in sight.

## Pages of one, changed by another

```ts
changePage('gifts', 'shop.orders', [{ add: 'column', into: 'orders', after: 'client', value: { field: 'gift' } }])
```

Changes aim at names, apply whole or not at all, and never break the page: what no longer fits is set aside and told.
`checkPage`, `viewkrafter check` and the Rust crate give the same verdict on a page and on its changes.

## Weight

Minified and compressed (`bun run size`). The code of a view comes the first time one is drawn.

| What | At once, with the kit | The pages alone | Later, for the views |
| --- | --- | --- | --- |
| Every page | 81.0 kB | 27.0 kB | 37.8 kB |
| A list | 66.0 kB | 16.0 kB | 37.8 kB |
| A record | 58.1 kB | 12.4 kB | — |
| Steps | 53.8 kB | 10.7 kB | — |
| Settings | 53.4 kB | 9.6 kB | — |

`styles.css`, for a page that loads the styles itself, holds those of the kit too: 9.3 kB.

## Tests

`bun run test` tries the pages in jsdom. `bun run test:browser` uses the example as a person does, in the Chrome of the
machine: in both languages, light and dark, on a phone, with the keyboard, with the rules of
[axe](https://github.com/dequelabs/axe-core). On a Mac, `bun run test:webkit` opens every page in the engine of Safari.

## License

MIT
