# @streamline-pulse/viewkrafter-documents

## 0.10.0

## 0.9.0

### Minor Changes

- 20938e4: Easier to write: a project to start from, help in the editor, and documents in pages.

  - New package `@streamline-pulse/viewkrafter-tools`, with the command `viewkrafter`: `new` starts a project that works, `check` tells the mistakes without Rust installed, `editor` helps any editor that speaks the language server protocol. It carries the extension for VS Code, and the JSON Schemas of pages, changes and `viewkrafter.json`.
  - `viewkrafter check` also reads the templates written in `.ts` files, and tells a block that shows a document that does not exist.
  - `documentBlock`, in `viewkrafter-documents/block`, is a block ready to show a document in a page: `addBlockKinds({ document: documentBlock({ library }) })`.
  - A block of the application may `bind` expressions: its element receives what they give in `bound`.

- 8500d48: Pages and documents composed without writing code.

  - New package `@streamline-pulse/viewkrafter-editor`: `<vk-page-editor>` and `<vk-document-editor>`, two components for your application. They read and write the JSON and the templates written by hand, and leave what is not touched as it was, to the letter.
  - `show`, in `viewkrafter-documents`, accepts `readable: true`: the page may read the sheet it shows, where no script runs, and the next drawing replaces it without a flash.
  - `viewkrafter-core` exports `PLACES`, the places of a page that hold blocks; `viewkrafter-tools/json` reads a JSON text with the position of each value.
  - The search box of `<vk-select>` no longer lets its own `change` out.

## 0.8.0

### Minor Changes

- 4ca0d86: Documents written as templates: certificates, letters, receipts and invoices, in the language of the pages.

  - New package `@streamline-pulse/viewkrafter-documents`: it shows a document in the browser with the engine of the server, the Rust crate `viewkrafter` compiled to WebAssembly.
  - Expressions of `@streamline-pulse/viewkrafter-templates`: `and`, `or`, `not`, `lt`, `lte`, `gt` and `gte` may be written as words (`t-if="total gt 10 and not paid"`), and names may hold any letter (`montant_payé`). A name that is one of these words still reads where a value is expected, except `not`.
