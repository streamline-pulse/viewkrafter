# viewkrafter

ViewKrafter for Rust backends. A view spec (list, form, kanban, dashboard) or a whole page is validated on
the server before it is stored or installed, with the verdict the other ViewKrafter implementations
reach on the same spec: same error codes, same JSON paths.

It also checks screens written as templates, in the terminal or in your own program:
[`viewkrafter check`](#screens-written-as-templates).

```toml
[dependencies]
viewkrafter = "0.5"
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
| `validate_page(page, options)` | the same for a page, with the kinds of blocks of your application and the check of its expressions |
| `changed_page(page, changes, options)` | the page once another part of the application has changed it, or why it does not apply |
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
- `page`: blocks of the kinds of [`page.json`](src/page.json), each property checked by what that file says of it,
  the views it holds included; blocks, tabs, steps and sections have one key each in the whole page. A kind the
  format does not know is refused unless `PageOptions::kinds` names it.
- `block`: accepted as is.

Every code is listed in [`parity/cases.json`](../parity/cases.json) and [`parity/pages.json`](../parity/pages.json), the
cases all implementations are tested against.

## Screens written as templates

Screens of [`@streamline-pulse/viewkrafter-templates`](../packages/templates) are checked without a browser, and so are
pages written in JSON (`orders.page.json`) and what other parts of the application change of them
(`orders.changes.json`):

```sh
cargo install viewkrafter --features cli
viewkrafter check
```

```text
shop/basket.xml:6:8: error[bad_expression]: shop.Basket: unexpected end of rows.lenght +
shop/basket.xml:5:31: warning[unknown_property]: shop.Basket: <vk-button> has no property varient; the closest is variant
gifts/basket.xml:7:12: error[no_match]: gifts changes shop.Basket: nothing matches //vk-buton; the closest is //vk-button
shop/orders.page.json:12:39: error[no_template]: shop.orders: no template shop.Crad; the closest is shop.Card
3 errors, 1 warning (4 templates, 1 page, 3 changes)
```

An **error** is what a browser refuses or leaves out, a **warning** what it draws without what was meant, a **note** what
the check could not judge. The exit code is 0 when all is well, 1 when there is an error (or a warning, with `--strict`),
2 when the check cannot be done; `--json` gives the whole report. Without settings, a file belongs to the owner its
templates name. `viewkrafter.json` says the rest:

```json
{
  "owners": { "shop": "screens/shop", "gifts": ["plugins/gifts", "plugins/cards.xml"] },
  "rights": { "gifts": ["shop"] },
  "components": { "shop-row": { "template": "shop.Row", "props": ["item"], "events": ["removed"], "slots": [] } },
  "protect": { "shop": { "roots": ["shop.Page"], "keep": ["shop-exit"] } },
  "kinds": ["tracking"]
}
```

[The guide](https://viewkrafter.com/guides/check/) explains each setting and each code.

In a program, the same check is `viewkrafter::templates`, with the feature `templates`; it adds one dependency,
`roxmltree`:

```rust,ignore
use viewkrafter::templates::{Level, Settings, Templates};

let mut screens = Templates::with_pages(Settings::default());
screens.add("shop", "shop/basket.xml", &shop);
screens.add_page("shop", "shop/orders.page.json", &orders);
screens.add("gifts", "gifts/basket.xml", &gifts);
for finding in screens.check().findings {
    println!("{finding}");
}
```

The answers are those of a browser: [`parity/templates.json`](../parity/templates.json) and
[`parity/kit.json`](../parity/kit.json) are given to this crate, to Chrome and to the engine of Safari. A few limits are
those of this crate alone, far from any real screen: elements nested deeper than 200 levels, an expression longer than 8000 characters or nested deeper than 100, an XPath longer than 2000
characters or nested deeper than 16, or one that goes through millions of nodes.

## Documents written as templates

Certificates, letters, receipts and invoices, in the same language, drawn on the server as one page of HTML (feature
`documents`; it adds `roxmltree`, `time` and `qrcode`):

```rust,ignore
use viewkrafter::documents::{Library, Options};

let mut library = Library::new();
library.add("shop", "shop/receipt.xml", r#"<document page="A5" t-filename="'Receipt ' + number">
  <h1>Receipt <t t-out="number"/></h1>
  <p t-out="currency(total, 'EUR')"/>
</document>"#);

let receipt = library.draw("shop.receipt", &json!({ "number": "R-7", "total": 25 }), &Options::default())?;
```

What a document prints must be in its data: without it nothing is drawn, and `failure.missing` names it. The PDF, the
stamps, the signatures, the rights and the pictures belong to the application, which finds what it needs in `Drawn`.
[The guide](https://viewkrafter.com/guides/documents/) says the rest, and
[`packages/documents`](../packages/documents) shows the same engine in a browser.

A template is at most 256 kB, an expression 4 kB, a page 32 MB with its pictures, a loop 10,000 items.

`viewkrafter::templates::Source` changes a template, of a page or of a document, at one place, and leaves every other
character as it was written: an editor is built on it.

## License

MIT
