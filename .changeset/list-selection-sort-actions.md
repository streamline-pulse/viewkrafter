---
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
---

`vk-list` selects, sorts, draws what the host gives it and switches to a grid.

- Selection: `selectable` (`none`, `single`, `multiple`), `rowKey`, `selected`; a check box per record and a select-all box for the page; the keys are kept across pages and `vkSelect` gives `{ keys, rows }`.
- Sorting: `sortable` on the list or on a column; a header sorts ascending then descending, the order goes to the data source, given `rows` are sorted in place unless `presorted`; `order` and `vkSort`.
- `renderCell(row, column)` draws a cell, `actions` gives each record a menu (`when`, `href`, `danger`, `icon` drawn by `renderIcon`) and `vkAction`.
- `showTotal` counts the records under the filters and knows the last page; `pageSize` overrides the spec's.
- `layout` (`table`, `grid`) and `density` (`comfortable`, `compact`), switched by the person with `layoutToggle` and `densityToggle` (`vkLayout`, `vkDensity`).
- The core exports `nextOrder`, `sortDirOf`, `sameOrder`, `sortRows`, `toggleSelection`, `toggleAll`, `selectionState`, `keyOf`, `actionsFor`, `countQuery`, `countOf`, `lastPage`, `isSortable` and `totalText`; `listQuery` takes `order` and `size`.
