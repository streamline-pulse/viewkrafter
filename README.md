# ViewKrafter

Declarative views as portable JSON specs: lists, forms, kanbans, dashboards and portal pages. A spec
names its model, its columns or fields, its filters, its order and its layout; the data comes from
the application. The same spec is validated identically wherever it is stored or rendered.

| Implementation | Package | Status |
|---|---|---|
| Rust | [`viewkrafter`](rust) on crates.io | 0.1 — spec validation |
| TypeScript core | `@streamline-pulse/viewkrafter-core` | planned |
| Python | `viewkrafter` on PyPI | planned |

## Parity

[`parity/cases.json`](parity/cases.json) holds the specs every implementation is tested against, each
with its expected verdict: `"ok"`, or the error codes it must produce. A rule changes in every
implementation and in these cases at once.

## License

MIT
