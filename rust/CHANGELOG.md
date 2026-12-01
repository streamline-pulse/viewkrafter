# Changelog

## 0.2.0

- List filters accept the `is_null` and `not_null` operators, which take no value.
- The TypeScript packages (`@streamline-pulse/viewkrafter-*`) are held to the same verdicts by `parity/cases.json`.

## 0.1.0

First release.

- `validate_view` checks `list`, `form`, `kanban`, `dashboard`, `portal_page` and `block` specs and returns
  every finding with a stable `vk.*` code and its JSON path.
- `spec_field_refs` lists the model fields a list or a form references.
- Verdicts pinned by the shared cases in `parity/cases.json`.
