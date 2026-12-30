# Changelog

## Unreleased

- `viewkrafter::documents` (feature `documents`) draws certificates, letters, receipts and invoices written as templates:
  one page of HTML, with its size, its margins, its pictures, its amounts, its days and its QR codes. A value that is
  missing stops the document and is named.
- `viewkrafter check` checks documents too, and `viewkrafter.json` takes `documents`.
- `viewkrafter::templates::Source` reads a template and changes it at one place, every other character kept.
- Expressions: `and`, `or`, `not`, `lt`, `lte`, `gt` and `gte` may be written as words, and names may hold any letter.
- The elements of a library whose templates were read on several threads could be taken for one another.

## 0.5.0

- `viewkrafter check` (feature `cli`) checks screens written as templates: files that do not read, expressions, changes
  without a target or without the right to be made, properties, events and slots no component has, each with its file and
  its line. In text or in JSON.
- `viewkrafter::templates` (feature `templates`) does the same in a program.
- Both are off by default: nothing changes for who only validates specs.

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
