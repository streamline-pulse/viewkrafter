# viewkrafter

ViewKrafter for Rust backends. A view spec (list, form, kanban, dashboard, portal page) is validated on
the server before it is stored or installed, with the verdict the other ViewKrafter implementations
reach on the same spec: same error codes, same JSON paths.

```toml
[dependencies]
viewkrafter = "0.3"
```

```rust
let spec = serde_json::json!({
    "model": "shop.product",
    "columns": [{ "field": "name" }, { "field": "price", "format": "number" }],
    "default_order": [{ "field": "name", "dir": "asc" }],
    "pagination": { "size": 50 },
});
assert!(viewkrafter::validate_view("list", &spec).is_ok());

let errors = viewkrafter::validate_view("list", &serde_json::json!({ "columns": [] })).unwrap_err();
let codes: Vec<_> = errors.iter().map(|e| e.code).collect();
assert_eq!(codes, ["vk.missing_model", "vk.empty_columns"]);
```

## What it does

| Function | Role |
|---|---|
| `validate_view(view_type, spec)` | every finding of the spec, not just the first: `ViewError { code, path, message }` |
| `spec_field_refs(view_type, spec)` | the model fields a list or a form references, for checks against your own models |

The crate knows no data and no model: a spec is self-sufficient, and checking that its fields exist
belongs to the caller.

## Rules

- `"v"` absent means version 1; any other version is refused (`vk.unsupported_version`).
- Unknown keys are ignored, so newer specs stay readable; known keys are checked strictly.
- `list`: a `model`, at least one column, column formats `text`, `date`, `datetime`, `number`,
  `boolean`, filter operators `eq`, `ne`, `contains`, `gt`, `gte`, `lt`, `lte`, `in`,
  `default_order` on listed columns only, page size from 1 to 500.
- `form`: a `model`, a layout of fields and labelled groups without duplicates, a `validation`
  reference of the form `formkrafter:<spec>`, `submit_actions` among `save`, `save_and_new`,
  `save_and_close`, `cancel`.
- `kanban`: a `model`, a `group_by` and a card `title`.
- `dashboard`: a `cells` array, possibly empty, of cells with a `kind` and a non-negative geometry, a grid of 1 to
  24 columns; the `filters` of the dashboard and of each cell, a cell's `measure` (`count`, `sum`, `avg`, `min`, `max`)
  and `chart` (`bar`, `line`, `area`, `pie`, `donut`, `radar`, `table`), a cell's `format` (`number`, `duration`,
  `money`) and `currency`, the `text` of a `text` cell, and a common `period` (a date `field`, 1 to 3660 `days`,
  `compare`).
- `portal_page`: a `route` starting with `/` and blocks with a `kind`.
- `block`: accepted as is.

Every code is listed in [`parity/cases.json`](../parity/cases.json), the cases all implementations are
tested against.

## License

MIT
