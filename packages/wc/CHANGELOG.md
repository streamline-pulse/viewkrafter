# @streamline-pulse/viewkrafter-wc

## 0.4.0

### Minor Changes

- 52671e8: `vk-list` selects, sorts, draws what the host gives it and switches to a grid.

  - Selection: `selectable` (`none`, `single`, `multiple`), `rowKey`, `selected`; a check box per record and a select-all box for the page; the keys are kept across pages and `vkSelect` gives `{ keys, rows }`.
  - Sorting: `sortable` on the list or on a column; a header sorts ascending then descending, the order goes to the data source, given `rows` are sorted in place unless `presorted`; `order` and `vkSort`.
  - `renderCell(row, column)` draws a cell, `actions` gives each record a menu (`when`, `href`, `danger`, `icon` drawn by `renderIcon`) and `vkAction`.
  - `showTotal` counts the records under the filters and knows the last page; `pageSize` overrides the spec's.
  - `layout` (`table`, `grid`) and `density` (`comfortable`, `compact`), switched by the person with `layoutToggle` and `densityToggle` (`vkLayout`, `vkDensity`).
  - The core exports `nextOrder`, `sortDirOf`, `sameOrder`, `sortRows`, `toggleSelection`, `toggleAll`, `selectionState`, `keyOf`, `actionsFor`, `countQuery`, `countOf`, `lastPage`, `isSortable` and `totalText`; `listQuery` takes `order` and `size`.

### Patch Changes

- Updated dependencies [52671e8]
  - @streamline-pulse/viewkrafter-core@0.4.0

## 0.3.0

### Minor Changes

- 79725db: Dashboards compute more and draw it in more ways.

  - `min` and `max` cells, beside `count`, `sum` and `avg`.
  - A breakdown can measure each group with `measure: { agg, field }` (`count`, `sum`, `avg`, `min`, `max`) rather than count it.
  - A breakdown is drawn as `chart: "bar"` (the default), `"line"`, `"pie"` or `"table"`, in SVG and CSS themed by the `--vk-*` variables.
  - `filters` on the dashboard narrow every cell; a cell takes `filters` of its own on top. `vk-dashboard-builder` edits both as field, operator and value rows from the model meta.
  - A dashboard without a cell is valid and `vk-dashboard` shows it as empty.
  - `cellFilters`, `pieSlices`, `linePoints`, `setFilters`, `MEASURES` and `CHART_FORMS` are exported by the core.

- 79725db: A page places any custom element with an `element` block: `{ kind: "element", tag, props }`. The tag must be a custom element name (lowercase, with a hyphen) and `props`, when given, an object set as the element's properties. `vk-page` creates the element itself when the host's `renderBlock` does not draw the block (`vk.invalid_element_tag`, `vk.invalid_element_props`).

### Patch Changes

- Updated dependencies [79725db]
- Updated dependencies [79725db]
- Updated dependencies [5aff89a]
  - @streamline-pulse/viewkrafter-core@0.3.0

## 0.2.1

### Patch Changes

- eba5b84: Publish with the dependency versions resolved: 0.2.0 went out with `workspace:` and `catalog:` ranges that no installer outside this repository can read.
- Updated dependencies [eba5b84]
  - @streamline-pulse/viewkrafter-core@0.2.1
