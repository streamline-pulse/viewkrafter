# @streamline-pulse/viewkrafter-kit

## 0.7.0

### Minor Changes

- 1b4cd39: New package: thirty components for work screens, drawn by `viewkrafter-templates`.

  - Buttons, statuses, cards, tabs, tables, windows, side panels, choices, fields, settings, files, alerts and more; `defineKit()` places them all, `definePieces([Button, Table])` only some.
  - One theme of CSS variables, light and dark, neutral by default: a project gives its colours, the others follow, and the text on them stays readable.
  - Keyboard, focus and names for screen readers; phones; less movement for who asks for it.
  - English and French texts, each replaceable by the host.
  - `createKitHost` gives screens the services of `createHost`, with the questions asked in a window of the kit.

### Patch Changes

- c27c827: Every expression of a template is read when the template is, drawn or not: a mistake in a hidden branch is told at once. A change cannot touch the `sandbox` of a frame. The kit exports the description of its components, `@streamline-pulse/viewkrafter-kit/reference.json`, which `viewkrafter check` reads.
- Updated dependencies [1b4cd39]
- Updated dependencies [c27c827]
- Updated dependencies [c684bee]
  - @streamline-pulse/viewkrafter-templates@0.7.0
