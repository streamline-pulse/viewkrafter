# @streamline-pulse/viewkrafter-wc

## 0.10.0

### Patch Changes

- @streamline-pulse/viewkrafter-core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [20938e4]
- Updated dependencies [8500d48]
  - @streamline-pulse/viewkrafter-core@0.9.0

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

- Updated dependencies [d65d89b]
  - @streamline-pulse/viewkrafter-core@0.8.0

## 0.7.0

### Patch Changes

- 1b4cd39: The stylesheet of the views leaves alone what `viewkrafter-kit` draws under the same class names, and `data-vk-theme="auto"` follows the system. `withPrefix` also changes selectors that match the start of a class, `[class^='vk-']`.
  - @streamline-pulse/viewkrafter-core@0.7.0

## 0.6.0

### Minor Changes

- 3c276c9: `vk-list` searches, filters by facets, hides columns, lets the person pick a page size and shows
  "11–20 of 42" with the first and last pages; it draws skeleton rows while loading, offers to try again
  after a failure, and tells an empty list from one the filters emptied. The core gains `matchesSearch`,
  `matchesFacets`, `facetOptions` and `rangeText`.

### Patch Changes

- Updated dependencies [3c276c9]
  - @streamline-pulse/viewkrafter-core@0.6.0

## 0.5.0

### Minor Changes

- dcafa15: Dashboards get a common period, figures that read as durations or amounts, text cells and three more charts.

  - `period: { field, days, compare }` narrows every cell to the days up to today; `vk-dashboard` lets the person pick 7, 30, 90 or 365 days (`days`, `vkPeriod`), and with `compare` each figure shows how it moved against the days before.
  - A cell's `format` is `number`, `duration` (seconds, read as `3 j 4 h`) or `money` with a `currency`.
  - A `text` cell shows its `text` label.
  - Breakdowns are also drawn as `area`, `donut` or `radar`.
  - The builder edits all of it; the core gives `periodFilters`, `deltaOf`, `figureText`, `durationText`, `ringSlices`, `radarPoints`, `setPeriod` and `isFormatted`, and validates the new keys like the Rust crate (0.4.0).

- 40171c4: `vk-list` exports its records.

  - `exportable` shows CSV and JSON buttons; `exportAs(format)` does the same from the host, and `vkExport` gives `{ format, count }`.
  - The export reads every page under the list's filters and order, up to 10,000 records, and keeps going when a source answers fewer records than asked but gives a total.
  - The CSV holds the columns' labels and the shown values, with a byte-order mark so spreadsheets read its accents; the JSON holds the raw values of the columns.
  - The core gives `allRows(source, model, spec, { filters, order, limit })` and `exportText(rows, columns, format, locale)`.

### Patch Changes

- Updated dependencies [dcafa15]
- Updated dependencies [40171c4]
  - @streamline-pulse/viewkrafter-core@0.5.0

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
