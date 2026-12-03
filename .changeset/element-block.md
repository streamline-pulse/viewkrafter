---
"@streamline-pulse/viewkrafter-core": minor
"@streamline-pulse/viewkrafter-wc": minor
"@streamline-pulse/viewkrafter-react": minor
"@streamline-pulse/viewkrafter-vue": minor
---

A page places any custom element with an `element` block: `{ kind: "element", tag, props }`. The tag must be a custom element name (lowercase, with a hyphen) and `props`, when given, an object set as the element's properties. `vk-page` creates the element itself when the host's `renderBlock` does not draw the block (`vk.invalid_element_tag`, `vk.invalid_element_props`).
