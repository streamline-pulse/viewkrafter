# @streamline-pulse/viewkrafter-templates

## 0.7.0

### Minor Changes

- c684bee: New package: screens written as XML templates and drawn by web components.

  - Templates with conditions, loops, slots, fields and events; expressions evaluated without `eval`; tracked state, loadings (`useResource`) and actions (`useAction`).
  - One part of an application changes the screens of another with `t-inherit`, `<xpath>` and `patch`, when it has the right to. A change that does not fit, or makes a component fail, is set aside and the original screen comes back; protected elements stay.
  - `createHost` gives the screens what depends on the project: calls, pages, messages, confirmations, texts, live events, components. Every service has a default.
  - The prefix of elements, classes and theme variables is a setting, `vk-` by default.
  - One dependency, `lit-html`; works under a strict security policy with trusted types.

### Patch Changes

- 1b4cd39: The stylesheet of the views leaves alone what `viewkrafter-kit` draws under the same class names, and `data-vk-theme="auto"` follows the system. `withPrefix` also changes selectors that match the start of a class, `[class^='vk-']`.
- c27c827: Every expression of a template is read when the template is, drawn or not: a mistake in a hidden branch is told at once. A change cannot touch the `sandbox` of a frame. The kit exports the description of its components, `@streamline-pulse/viewkrafter-kit/reference.json`, which `viewkrafter check` reads.
