---
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
---

Dashboards compute more and draw it in more ways.

- `min` and `max` cells, beside `count`, `sum` and `avg`.
- A breakdown can measure each group with `measure: { agg, field }` (`count`, `sum`, `avg`, `min`, `max`) rather than count it.
- A breakdown is drawn as `chart: "bar"` (the default), `"line"`, `"pie"` or `"table"`, in SVG and CSS themed by the `--vk-*` variables.
- `filters` on the dashboard narrow every cell; a cell takes `filters` of its own on top. `vk-dashboard-builder` edits both as field, operator and value rows from the model meta.
- A dashboard without a cell is valid and `vk-dashboard` shows it as empty.
- `cellFilters`, `pieSlices`, `linePoints`, `setFilters`, `MEASURES` and `CHART_FORMS` are exported by the core.
