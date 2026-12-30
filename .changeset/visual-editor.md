---
"@streamline-pulse/viewkrafter-editor": minor
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-documents": minor
"@streamline-pulse/viewkrafter-kit": patch
"@streamline-pulse/viewkrafter-tools": minor
---

Pages and documents composed without writing code.

- New package `@streamline-pulse/viewkrafter-editor`: `<vk-page-editor>` and `<vk-document-editor>`, two components for your application. They read and write the JSON and the templates written by hand, and leave what is not touched as it was, to the letter.
- `show`, in `viewkrafter-documents`, accepts `readable: true`: the page may read the sheet it shows, where no script runs, and the next drawing replaces it without a flash.
- `viewkrafter-core` exports `PLACES`, the places of a page that hold blocks; `viewkrafter-tools/json` reads a JSON text with the position of each value.
- The search box of `<vk-select>` no longer lets its own `change` out.
