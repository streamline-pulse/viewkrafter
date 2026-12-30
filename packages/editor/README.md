# @streamline-pulse/viewkrafter-editor

Compose a page or a document without writing code, in your own application. The editor reads and writes the same JSON and
the same templates as those written by hand, and leaves what a person does not touch as it was, to the letter.

**The guide: [viewkrafter.com/guides/visual-editor](https://viewkrafter.com/guides/visual-editor/)**

```sh
npm install @streamline-pulse/viewkrafter-editor
```

## Quick start

```ts
import '@streamline-pulse/viewkrafter-wc/styles.css'
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { defineKit } from '@streamline-pulse/viewkrafter-kit'
import { createPagesHost } from '@streamline-pulse/viewkrafter-pages'
import { defineEditor, PageEditor } from '@streamline-pulse/viewkrafter-editor'

configure({ host: createPagesHost({ data: source }) })
defineKit()
defineEditor()

const editor = document.createElement(PageEditor.tag) as PageEditor
editor.props = { source: text, models: ['shop.order', 'shop.client'], savable: true }
editor.addEventListener('save', (event) => keep(event.detail.source))
document.querySelector('main').append(editor)
```

| | |
|---|---|
| `<vk-page-editor>` | Lists, records, forms, steps, figures, texts, columns and tabs, drawn with the data of the application |
| `<vk-document-editor>` | Titles, texts, tables, details, pictures, codes and conditions, on the sheet the engine of documents draws |

Both have the blocks to add, the structure, the sheet and the settings, undo and redo, and errors told at their block.
Everything works with the mouse and with the keyboard, also inside a shadow root, in English and in French,
light and dark.

[`example`](example) composes the pages and a receipt of a small shop: `bun run build`, `bun run --cwd ../documents engine`,
`bun run example`, then open `http://localhost:4324`, or `http://localhost:4324?document=receipt`.

## Weight

Minified and compressed (`bun run size`): 58.7 kB for the two editors, 140.1 kB with the pages and the kit, and 37.8 kB later,
for the views. `styles.css`, which holds those of the kit and of the pages too: 12.0 kB.

## Tests

`bun run test` tries what is composed, letter for letter. `bun run test:browser` uses the example as a person does, in the
Chrome of the machine: with the mouse and the keyboard, in both languages, light and dark, in a shadow root, with the rules
of [axe](https://github.com/dequelabs/axe-core).

## License

MIT
