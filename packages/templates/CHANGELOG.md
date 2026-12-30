# @streamline-pulse/viewkrafter-templates

## 0.10.0

## 0.9.0

## 0.8.0

### Minor Changes

- 4ca0d86: Documents written as templates: certificates, letters, receipts and invoices, in the language of the pages.

  - New package `@streamline-pulse/viewkrafter-documents`: it shows a document in the browser with the engine of the server, the Rust crate `viewkrafter` compiled to WebAssembly.
  - Expressions of `@streamline-pulse/viewkrafter-templates`: `and`, `or`, `not`, `lt`, `lte`, `gt` and `gte` may be written as words (`t-if="total gt 10 and not paid"`), and names may hold any letter (`montant_payé`). A name that is one of these words still reads where a value is expected, except `not`.

- d65d89b: Whole pages: the new package `viewkrafter-pages` draws a list, a record, steps and settings, in JSON or in a template.

  - A page in JSON has one format, checked alike in JavaScript and in Rust: `validatePage`, `PAGE_FORMAT`, and `applyChanges` for what another part of the application changes of it, by names. `validateView('page', …)` replaces `'portal_page'`.
  - **Changed:** `vk-page` leaves `viewkrafter-wc`, `viewkrafter-react` and `viewkrafter-vue` for `viewkrafter-pages`, where it draws that format. A block `records` is now a block `list`, with its `spec`.
  - The views are written in a template as components are, `<vk-list spec="spec"/>`, with the records, the rights, the language and the theme of the host. `adopt(tag, …)`, in `viewkrafter-templates`, does it for the elements of any library.
  - A data source may say `searches: true`: it is then asked for the words of a search in every field. It may also `create`, `remove` and tell the `history` of a record.
  - On a page that has the kit, the views take its theme. The columns of a kanban are headings of the second level.
  - What one block of a page saves, the others show: the views, the lists and the records read again, and so does an element of the application that has a `reload`. A form that created something starts again, empty.
  - `vk-form` waits for the code of FormKrafter before it gives the form anything: `readOnly` and the button that saves were lost when it loaded after the view. Its form takes the theme of the page.
  - **Changed:** `data-vk-theme="dark"` gives the dark colours of ViewKrafter even when the stylesheet of FormKrafter is on the page. To give both their dark colours through `--fk-…`, use the class `dark`.

## 0.7.0

### Minor Changes

- c684bee: New package: screens written as XML templates and drawn by web components.

  - Templates with conditions, loops, slots, fields and events; expressions evaluated without `eval`; tracked state, loadings (`useResource`) and actions (`useAction`).
  - One part of an application changes the screens of another with `t-inherit`, `<xpath>` and `patch`, when it has the right to. A change that does not fit, or makes a component fail, is set aside and the original screen comes back; protected elements stay.
  - `createHost` gives the screens what depends on the project: calls, pages, messages, confirmations, texts, live events, components. Every service has a default.
  - The prefix of elements, classes and theme variables is a setting, `vk-` by default.
  - One dependency, `lit-html`; works under a strict security policy with trusted types.

### Patch Changes

- 1b4cd39: The stylesheet of the views leaves alone what `viewkrafter-kit` draws under the same class names, and `data-vk-theme="auto"` follows the system. `withPrefix` also changes selectors that match the start of a class, `[class^='vk-']`.
- c27c827: Every expression of a template is read when the template is, drawn or not: a mistake in a hidden branch is told at once. A change cannot touch the `sandbox` of a frame. The kit exports the description of its components, `@streamline-pulse/viewkrafter-kit/reference.json`, which `viewkrafter check` reads.
