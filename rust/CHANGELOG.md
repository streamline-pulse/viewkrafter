# Changelog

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
