---
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
---

`vk-list` exports its records.

- `exportable` shows CSV and JSON buttons; `exportAs(format)` does the same from the host, and `vkExport` gives `{ format, count }`.
- The export reads every page under the list's filters and order, up to 10,000 records, and keeps going when a source answers fewer records than asked but gives a total.
- The CSV holds the columns' labels and the shown values, with a byte-order mark so spreadsheets read its accents; the JSON holds the raw values of the columns.
- The core gives `allRows(source, model, spec, { filters, order, limit })` and `exportText(rows, columns, format, locale)`.
