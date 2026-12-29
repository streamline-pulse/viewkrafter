---
"@streamline-pulse/viewkrafter-templates": minor
---

New package: screens written as XML templates and drawn by web components.

- Templates with conditions, loops, slots, fields and events; expressions evaluated without `eval`; tracked state, loadings (`useResource`) and actions (`useAction`).
- One part of an application changes the screens of another with `t-inherit`, `<xpath>` and `patch`, when it has the right to. A change that does not fit, or makes a component fail, is set aside and the original screen comes back; protected elements stay.
- `createHost` gives the screens what depends on the project: calls, pages, messages, confirmations, texts, live events, components. Every service has a default.
- The prefix of elements, classes and theme variables is a setting, `vk-` by default.
- One dependency, `lit-html`; works under a strict security policy with trusted types.
