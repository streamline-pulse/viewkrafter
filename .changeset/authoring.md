---
"@streamline-pulse/viewkrafter-tools": minor
"@streamline-pulse/viewkrafter-documents": minor
"@streamline-pulse/viewkrafter-pages": minor
"@streamline-pulse/viewkrafter-core": minor
---

Easier to write: a project to start from, help in the editor, and documents in pages.

- New package `@streamline-pulse/viewkrafter-tools`, with the command `viewkrafter`: `new` starts a project that works, `check` tells the mistakes without Rust installed, `editor` helps any editor that speaks the language server protocol. It carries the extension for VS Code, and the JSON Schemas of pages, changes and `viewkrafter.json`.
- `viewkrafter check` also reads the templates written in `.ts` files, and tells a block that shows a document that does not exist.
- `documentBlock`, in `viewkrafter-documents/block`, is a block ready to show a document in a page: `addBlockKinds({ document: documentBlock({ library }) })`.
- A block of the application may `bind` expressions: its element receives what they give in `bound`.
