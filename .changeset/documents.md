---
"@streamline-pulse/viewkrafter-documents": minor
"@streamline-pulse/viewkrafter-templates": minor
---

Documents written as templates: certificates, letters, receipts and invoices, in the language of the pages.

- New package `@streamline-pulse/viewkrafter-documents`: it shows a document in the browser with the engine of the server, the Rust crate `viewkrafter` compiled to WebAssembly.
- Expressions of `@streamline-pulse/viewkrafter-templates`: `and`, `or`, `not`, `lt`, `lte`, `gt` and `gte` may be written as words (`t-if="total gt 10 and not paid"`), and names may hold any letter (`montant_payé`). A name that is one of these words still reads where a value is expected, except `not`.
