# ViewKrafter

Declarative views as portable JSON specs: lists, forms, kanbans, dashboards and portal pages. A spec
names its model, its columns or fields, its filters, its order and its layout; the data comes from
the application. The same spec is validated identically wherever it is stored or rendered.

| Implementation | Package | Status |
|---|---|---|
| TypeScript core | [`@streamline-pulse/viewkrafter-core`](packages/core) | 0.2 — validation, queries, form composition, edits with undo/redo |
| Web Components | [`@streamline-pulse/viewkrafter-wc`](packages/wc) | 0.2 — `vk-list`, `vk-kanban`, `vk-dashboard`, `vk-form`, `vk-page` |
| React, Vue | [`@streamline-pulse/viewkrafter-react`](packages/react), [`-vue`](packages/vue) | 0.2 — generated from the Web Components |
| Rust | [`viewkrafter`](rust) on crates.io | 0.2 — spec validation |
| Python | `viewkrafter` on PyPI | planned |

## Usage

```ts
import '@streamline-pulse/viewkrafter-wc/styles.css'
import { defineCustomElements } from '@streamline-pulse/viewkrafter-wc/loader'

defineCustomElements()

const list = document.querySelector('vk-list')
list.source = mySource   // { query(descriptor), meta(model), update?(model, id, values) }
list.spec = { model: 'shop.product', columns: [{ field: 'name' }, { field: 'price' }] }
list.addEventListener('vkOpen', (e) => open(e.detail))
```

The data never lives in a spec: every component asks its `DataSource` for it, with a declarative query
(`source`, `select`, `filters`, `group_by`, `order_by`, `limit`, `offset`). The application keeps its
permissions and its SQL.

A `form` view is drawn by FormKrafter: `<vk-form>` builds the FormKrafter spec of the record and hands it to
the `<fk-form-render>` the page loads, then emits the typed record on `vkSubmit`. The two libraries share no
code, only specs.

## Parity

[`parity/cases.json`](parity/cases.json) holds the specs every implementation is tested against, each
with its expected verdict: `"ok"`, or the error codes it must produce. A rule changes in every
implementation and in these cases at once.

## License

MIT
