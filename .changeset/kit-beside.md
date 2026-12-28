---
"@streamline-pulse/viewkrafter-wc": patch
"@streamline-pulse/viewkrafter-templates": patch
---

The stylesheet of the views leaves alone what `viewkrafter-kit` draws under the same class names, and `data-vk-theme="auto"` follows the system. `withPrefix` also changes selectors that match the start of a class, `[class^='vk-']`.
