# @streamline-pulse/viewkrafter-kit

## 0.10.0

### Patch Changes

- @streamline-pulse/viewkrafter-templates@0.10.0

## 0.9.0

### Patch Changes

- 8500d48: Pages and documents composed without writing code.

  - New package `@streamline-pulse/viewkrafter-editor`: `<vk-page-editor>` and `<vk-document-editor>`, two components for your application. They read and write the JSON and the templates written by hand, and leave what is not touched as it was, to the letter.
  - `show`, in `viewkrafter-documents`, accepts `readable: true`: the page may read the sheet it shows, where no script runs, and the next drawing replaces it without a flash.
  - `viewkrafter-core` exports `PLACES`, the places of a page that hold blocks; `viewkrafter-tools/json` reads a JSON text with the position of each value.
  - The search box of `<vk-select>` no longer lets its own `change` out.
  - @streamline-pulse/viewkrafter-templates@0.9.0

## 0.8.0

### Minor Changes

- d65d89b: Whole pages: the new package `viewkrafter-pages` draws a list, a record, steps and settings, in JSON or in a template.

  - A page in JSON has one format, checked alike in JavaScript and in Rust: `validatePage`, `PAGE_FORMAT`, and `applyChanges` for what another part of the application changes of it, by names. `validateView('page', …)` replaces `'portal_page'`.
  - **Changed:** `vk-page` leaves `viewkrafter-wc`, `viewkrafter-react` and `viewkrafter-vue` for `viewkrafter-pages`, where it draws that format. A block `records` is now a block `list`, with its `spec`.
  - The views are written in a template as components are, `<vk-list spec="spec"/>`, with the records, the rights, the language and the theme of the host. `adopt(tag, …)`, in `viewkrafter-templates`, does it for the elements of any library.
  - A data source may say `searches: true`: it is then asked for the words of a search in every field. It may also `create`, `remove` and tell the `history` of a record.
  - On a page that has the kit, the views take its theme. The columns of a kanban are headings of the second level.
  - What one block of a page saves, the others show: the views, the lists and the records read again, and so does an element of the application that has a `reload`. A form that created something starts again, empty.
  - `vk-form` waits for the code of FormKrafter before it gives the form anything: `readOnly` and the button that saves were lost when it loaded after the view. Its form takes the theme of the page.
  - **Changed:** `data-vk-theme="dark"` gives the dark colours of ViewKrafter even when the stylesheet of FormKrafter is on the page. To give both their dark colours through `--fk-…`, use the class `dark`.

### Patch Changes

- Updated dependencies [4ca0d86]
- Updated dependencies [d65d89b]
  - @streamline-pulse/viewkrafter-templates@0.8.0

## 0.7.0

### Minor Changes

- 1b4cd39: New package: thirty components for work screens, drawn by `viewkrafter-templates`.

  - Buttons, statuses, cards, tabs, tables, windows, side panels, choices, fields, settings, files, alerts and more; `defineKit()` places them all, `definePieces([Button, Table])` only some.
  - One theme of CSS variables, light and dark, neutral by default: a project gives its colours, the others follow, and the text on them stays readable.
  - Keyboard, focus and names for screen readers; phones; less movement for who asks for it.
  - English and French texts, each replaceable by the host.
  - `createKitHost` gives screens the services of `createHost`, with the questions asked in a window of the kit.

### Patch Changes

- c27c827: Every expression of a template is read when the template is, drawn or not: a mistake in a hidden branch is told at once. A change cannot touch the `sandbox` of a frame. The kit exports the description of its components, `@streamline-pulse/viewkrafter-kit/reference.json`, which `viewkrafter check` reads.
- Updated dependencies [1b4cd39]
- Updated dependencies [c27c827]
- Updated dependencies [c684bee]
  - @streamline-pulse/viewkrafter-templates@0.7.0
