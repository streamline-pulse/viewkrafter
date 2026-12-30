---
"@streamline-pulse/viewkrafter-pages": minor
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
"@streamline-pulse/viewkrafter-kit": minor
"@streamline-pulse/viewkrafter-templates": minor
---

Whole pages: the new package `viewkrafter-pages` draws a list, a record, steps and settings, in JSON or in a template.

- A page in JSON has one format, checked alike in JavaScript and in Rust: `validatePage`, `PAGE_FORMAT`, and `applyChanges` for what another part of the application changes of it, by names. `validateView('page', …)` replaces `'portal_page'`.
- **Changed:** `vk-page` leaves `viewkrafter-wc`, `viewkrafter-react` and `viewkrafter-vue` for `viewkrafter-pages`, where it draws that format. A block `records` is now a block `list`, with its `spec`.
- The views are written in a template as components are, `<vk-list spec="spec"/>`, with the records, the rights, the language and the theme of the host. `adopt(tag, …)`, in `viewkrafter-templates`, does it for the elements of any library.
- A data source may say `searches: true`: it is then asked for the words of a search in every field. It may also `create`, `remove` and tell the `history` of a record.
- On a page that has the kit, the views take its theme. The columns of a kanban are headings of the second level.
