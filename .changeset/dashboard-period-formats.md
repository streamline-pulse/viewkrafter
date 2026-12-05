---
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
---

Dashboards get a common period, figures that read as durations or amounts, text cells and three more charts.

- `period: { field, days, compare }` narrows every cell to the days up to today; `vk-dashboard` lets the person pick 7, 30, 90 or 365 days (`days`, `vkPeriod`), and with `compare` each figure shows how it moved against the days before.
- A cell's `format` is `number`, `duration` (seconds, read as `3 j 4 h`) or `money` with a `currency`.
- A `text` cell shows its `text` label.
- Breakdowns are also drawn as `area`, `donut` or `radar`.
- The builder edits all of it; the core gives `periodFilters`, `deltaOf`, `figureText`, `durationText`, `ringSlices`, `radarPoints`, `setPeriod` and `isFormatted`, and validates the new keys like the Rust crate (0.4.0).
