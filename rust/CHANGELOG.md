# Changelog

## 0.5.0

- `viewkrafter check` (feature `cli`) checks what a project writes, without a browser: screens and documents written as
  templates, pages in JSON (`*.page.json`) and what changes them (`*.changes.json`). Files that do not read, expressions,
  changes without a target or without the right to be made, properties, events and slots no component has: each with its
  file and its line, in text or in JSON.
- `viewkrafter::templates` (feature `templates`) does the same in a program. Its `Source` reads a template and changes it at
  one place, every other character kept.
- `viewkrafter::documents` (feature `documents`) draws certificates, letters, receipts and invoices written as templates:
  one page of HTML, with its size, its margins, its pictures, its amounts, its days and its QR codes. A value that is
  missing stops the document and is named.
- `validate_page` checks a whole page written in JSON, block by block, with the verdict of `validatePage` in JavaScript:
  same codes, same paths, same order. `page` replaces the view type `portal_page`, which knew only a route and kinds.
- `changed_page` and `apply_changes` make the changes another part of the application asks for, by the names of the
  blocks, columns, actions, tabs or fields: whole or not at all.
- The features are off by default: nothing more to compile for who only validates views and pages. Rust 1.88 or later.

## 0.4.0

- A cell's `chart` may also be `area`, `donut` or `radar` (`vk.unknown_chart`).
- A cell's `format` is `number`, `duration` or `money` (`vk.unknown_format`), and its `currency` an ISO 4217 code
  (`vk.invalid_currency`).
- A `text` cell requires a `text` label (`vk.missing_text`).
- A dashboard's `period` is an object with a date `field`, a number of `days` between 1 and 3660 and an optional
  boolean `compare` (`vk.invalid_period`, `vk.period_missing_field`, `vk.invalid_period_days`, `vk.invalid_period_compare`).

## 0.3.0

- Dashboards may have no cell: an empty `cells` array is valid.
- Dashboard `filters`, and the `filters` of a cell, are checked as list filters are (`vk.filters_not_array`,
  `vk.filter_not_object`, `vk.filter_missing_field`, `vk.filter_missing_operator`, `vk.filter_unknown_operator`).
- A cell's `measure` is an object whose `agg` is `count`, `sum`, `avg`, `min` or `max`, with a `field` unless it counts
  (`vk.invalid_measure`, `vk.unknown_measure`, `vk.measure_missing_field`).
- A cell's `chart` is `bar`, `line`, `pie` or `table` (`vk.unknown_chart`).
- Pages accept `element` blocks: a custom element `tag` with object `props` (`vk.invalid_element_tag`, `vk.invalid_element_props`).

## 0.2.0

- List filters accept the `is_null` and `not_null` operators, which take no value.
- The TypeScript packages (`@streamline-pulse/viewkrafter-*`) are held to the same verdicts by `parity/cases.json`.

## 0.1.0

First release.

- `validate_view` checks `list`, `form`, `kanban`, `dashboard`, `portal_page` and `block` specs and returns
  every finding with a stable `vk.*` code and its JSON path.
- `spec_field_refs` lists the model fields a list or a form references.
- Verdicts pinned by the shared cases in `parity/cases.json`.
