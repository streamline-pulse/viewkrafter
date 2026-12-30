# @streamline-pulse/viewkrafter-pages

## 0.10.0

### Patch Changes

- @streamline-pulse/viewkrafter-core@0.10.0
- @streamline-pulse/viewkrafter-kit@0.10.0
- @streamline-pulse/viewkrafter-templates@0.10.0
- @streamline-pulse/viewkrafter-wc@0.10.0

## 0.9.0

### Minor Changes

- 20938e4: Easier to write: a project to start from, help in the editor, and documents in pages.

  - New package `@streamline-pulse/viewkrafter-tools`, with the command `viewkrafter`: `new` starts a project that works, `check` tells the mistakes without Rust installed, `editor` helps any editor that speaks the language server protocol. It carries the extension for VS Code, and the JSON Schemas of pages, changes and `viewkrafter.json`.
  - `viewkrafter check` also reads the templates written in `.ts` files, and tells a block that shows a document that does not exist.
  - `documentBlock`, in `viewkrafter-documents/block`, is a block ready to show a document in a page: `addBlockKinds({ document: documentBlock({ library }) })`.
  - A block of the application may `bind` expressions: its element receives what they give in `bound`.

### Patch Changes

- Updated dependencies [20938e4]
- Updated dependencies [8500d48]
  - @streamline-pulse/viewkrafter-core@0.9.0
  - @streamline-pulse/viewkrafter-kit@0.9.0
  - @streamline-pulse/viewkrafter-wc@0.9.0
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
  - @streamline-pulse/viewkrafter-core@0.8.0
  - @streamline-pulse/viewkrafter-wc@0.8.0
  - @streamline-pulse/viewkrafter-kit@0.8.0
