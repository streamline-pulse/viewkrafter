# @streamline-pulse/viewkrafter-kit

Thirty components for work screens: buttons, tables, windows, side panels, choices, fields, settings, statuses,
messages. They are Web Components drawn by
[`viewkrafter-templates`](https://github.com/streamline-pulse/viewkrafter/tree/main/packages/templates), with one
theme of CSS variables, light and dark, the keyboard and screen readers looked after, and their texts in English
and in French.

**Every component, live: [viewkrafter.com/kit](https://viewkrafter.com/kit/)**

```sh
npm install @streamline-pulse/viewkrafter-kit @streamline-pulse/viewkrafter-templates
```

## Quick start

```ts
import { addTemplates, Component, configure, define } from '@streamline-pulse/viewkrafter-templates'
import { createKitHost, defineKit } from '@streamline-pulse/viewkrafter-kit'

configure({ host: createKitHost({ baseUrl: '/api' }) })
defineKit()

addTemplates('shop', `
  <t t-name="shop.Repairs">
    <vk-async of="repairs">
      <vk-table label="'Repairs'" columns="columns" rows="repairs.value"/>
    </vk-async>
  </t>`)

class Repairs extends Component {
  static override template = 'shop.Repairs'
  columns = [{ key: 'bike', label: 'Bike', sortable: true }, { key: 'status', label: 'Status', type: 'status' }]
  repairs = this.useResource(() => this.env.rpc('GET', '/repairs'))
}

define('shop-repairs', Repairs)
```

[`example`](example) is a small application made of the kit alone, in two languages, under a strict security
policy: `bun run build`, `bun run example`, then open `http://localhost:4322`.

## Components

| To | Take |
|---|---|
| Act | `vk-button`, `vk-create`, `vk-confirm`, `vk-copy` |
| Show | `vk-table`, `vk-pager`, `vk-card`, `vk-stat`, `vk-status`, `vk-badge`, `vk-timeline`, `vk-avatar`, `vk-icon` |
| Fill in | `vk-field`, `vk-select`, `vk-search`, `vk-texts`, `vk-file`, `vk-setting` |
| Arrange | `vk-dialog`, `vk-sheet`, `vk-split`, `vk-split-tools`, `vk-tabs`, `vk-breadcrumb` |
| Tell | `vk-alert`, `vk-empty`, `vk-async`, `vk-skeleton`, `vk-help` |

`defineKit()` places them all, `definePieces([Button, Table])` only some, with what these are drawn with.

`reference.json`, in the package, describes each of them, its properties, its events and its slots, for a tool that reads
templates: [`viewkrafter check`](https://viewkrafter.com/guides/check/) knows them all.

## Theme

Neutral until a project gives its colours. One is enough: the hover, the chosen element, the soft backgrounds
and the text on a button follow.

```css
:root { --vk-color-primary: #1d5c74; --vk-radius: 6px; }
[data-vk-theme='dark'] { --vk-color-primary: #8cc8de; }
```

`data-vk-theme` is `light`, `dark` or `auto`, on the page or on a part of it; the class `dark` works too. The
variables are declared without any weight, so that a rule of the page always wins.

## Host

What touches the server, the pages, the rights and the words goes through the host. `createKitHost` is
`createHost` with the questions asked in a window of the kit; `languages()` and `help(page)` are what the kit asks
beside. Any word is replaced by its key, `messages: { en: { 'kit.create': 'Add' } }`.

`configure({ prefix: 'acme' })` before the first component names them `acme-button`, `--acme-color-primary`…

## Weight

Two dependencies: `viewkrafter-templates`, which brings `lit-html`, and [`lucide`](https://lucide.dev) (ISC) for the
icons, of which only those drawn are downloaded. Minified and compressed, styles included (`bun run size`):

| What | With what draws it | The kit alone |
| --- | --- | --- |
| The whole kit | 47.6 kB | 26.2 kB |
| A button | 29.6 kB | 7.9 kB |
| A table | 33.6 kB | 12.1 kB |
| A dialog, its fields and choices | 33.8 kB | 12.3 kB |

`styles.css`, for a page that loads it itself, is 7.1 kB.

## Tests

`bun run test` tries each component in jsdom. `bun run test:browser` opens the Chrome of the machine and tries them
in both languages, light and dark, on a phone, at 320 pixels and with large texts, with the keyboard and with the
rules of [axe](https://github.com/dequelabs/axe-core); on a Mac, `bun run test:webkit` does it in the engine of Safari.
Nothing is downloaded.

## License

MIT
