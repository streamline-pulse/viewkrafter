<img src="./docs/public/logo.svg" width="72" alt="">

# ViewKrafter

Declarative views as portable JSON specs: lists, forms, kanbans, dashboards and whole pages. A spec
names its model, its columns or fields, its filters, its order and its layout; the data comes from
the application. The same spec is validated identically wherever it is stored or rendered.

**Documentation and live examples: [viewkrafter.com](https://viewkrafter.com)**

[![npm](https://img.shields.io/npm/v/@streamline-pulse/viewkrafter-wc)](https://www.npmjs.com/package/@streamline-pulse/viewkrafter-wc)
[![crates.io](https://img.shields.io/crates/v/viewkrafter)](https://crates.io/crates/viewkrafter)

| Implementation | Package | What it holds |
|---|---|---|
| TypeScript core | [`@streamline-pulse/viewkrafter-core`](packages/core) | Validation, queries, form composition, edits with undo/redo |
| Web Components | [`@streamline-pulse/viewkrafter-wc`](packages/wc) | `vk-list`, `vk-kanban`, `vk-dashboard`, `vk-dashboard-builder`, `vk-form` |
| React, Vue | [`@streamline-pulse/viewkrafter-react`](packages/react), [`-vue`](packages/vue) | Generated from the Web Components |
| Templates | [`@streamline-pulse/viewkrafter-templates`](packages/templates) | Screens written as XML templates, components, and changes between parts of an application |
| Components | [`@streamline-pulse/viewkrafter-kit`](packages/kit) | Thirty components for work screens, drawn by the templates, and one theme of CSS variables |
| Pages | [`@streamline-pulse/viewkrafter-pages`](packages/pages) | A list, a record, steps, settings: whole, in JSON or in a template, and open to changes |
| Documents | [`@streamline-pulse/viewkrafter-documents`](packages/documents) | Certificates, letters and invoices written as templates, shown in the browser by the Rust engine compiled to WebAssembly |
| Editor | [`@streamline-pulse/viewkrafter-editor`](packages/editor) | A visual editor of pages and documents, over the files written by hand |
| Tools | [`@streamline-pulse/viewkrafter-tools`](packages/tools) | A project to start from, the help in the editor, and `viewkrafter check` without Rust |
| Rust | [`viewkrafter`](rust) on crates.io | Validation of specs and pages, documents written as templates, and `viewkrafter check` for all that a project writes |

## Usage

```ts
import '@streamline-pulse/viewkrafter-wc/styles.css'
import '@streamline-pulse/viewkrafter-wc/components/vk-list'   // defines <vk-list>

const list = document.querySelector('vk-list')
list.source = mySource   // { query(descriptor), meta(model), update?(model, id, values) }
list.spec = { model: 'shop.product', columns: [{ field: 'name' }, { field: 'price' }] }
list.addEventListener('vkOpen', (e) => open(e.detail))
```

`<vk-list>` also takes, as properties:

- `selectable` (`"none"`, `"single"`, `"multiple"`), `rowKey` and `selected`: a check box per record, a
  select-all box on the page, the keys kept across pages; `vkSelect` gives `{ keys, rows }`.
- `sortable`, or `sortable` on a column of the spec: its header sorts, ascending then descending. The
  order goes to the data source (`order_by`); given `rows` are sorted in place, unless `presorted` says
  the host sorts them. `vkSort` gives the order.
- `renderCell(row, column)`: a node or a text the host draws in a cell (an icon and a name, badges…),
  `undefined` for the formatted value.
- `actions`: the menu of each record, `{ id, label, icon?, danger?, when?(row), href?(row) }`; `vkAction`
  gives `{ action, row }`. `renderIcon(name)` draws the icons.
- `showTotal`: the number of records under the filters (the source's `total`, else a count query) and
  the last page; `pageSize` overrides the spec's.
- `layout` (`"table"`, `"grid"`), `density` (`"comfortable"`, `"compact"`), and `layoutToggle`,
  `densityToggle` to let the person switch (`vkLayout`, `vkDensity`).
- `searchable` (fields) and `facets` (`{ field, label?, options? }`): a search box, ignoring case and
  accents, and a list of values per field. Given rows are searched in every field and each value shows
  its count; a data source that says `searches` is asked for the words in all of them, another for the first
  field with `contains`, and a facet with `eq`. `vkFilter` gives `{ search, facets }`; `clearFilters()` empties them.
- `columnMenu`: a menu hiding or showing columns. `pageSizes`: the sizes the person picks from, with
  "11–20 of 42" and the first and last pages; given rows are then paged too.
- While the first page loads, skeleton rows; a failure offers to try again; an empty list says whether the
  search and the filters emptied it, and `renderEmpty(filtered)` lets the host draw that state.

The data never lives in a spec: every component asks its `DataSource` for it, with a declarative query
(`source`, `select`, `filters`, `group_by`, `order_by`, `limit`, `offset`). The application keeps its
permissions and its SQL.

A `form` view is drawn by FormKrafter: `<vk-form>` builds the FormKrafter spec of the record and hands it to
the `<fk-form-render>` the page loads, then emits the typed record on `vkSubmit`. The two libraries share no
code, only specs.

## Used by

YALA Events, [Tilenya](https://tilenya.com) and [Streamline Pulse](https://streamline-pulse.com).

## Parity

[`parity/cases.json`](parity/cases.json) holds the specs every implementation is tested against, each
with its expected verdict: `"ok"`, or the error codes it must produce. A rule changes in every
implementation and in these cases at once. [`parity/templates.json`](parity/templates.json) and
[`parity/kit.json`](parity/kit.json) do the same for the templates, in TypeScript, in Rust and in real browsers, and
[`parity/pages.json`](parity/pages.json) for pages and their changes.
[`parity/documents.json`](parity/documents.json) does it for the documents, in Rust and in WebAssembly, and lists where a document
answers otherwise than a page.

## License

MIT
