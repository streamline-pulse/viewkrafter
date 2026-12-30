# @streamline-pulse/viewkrafter-editor

## 0.10.0

### Minor Changes

- eedf5e7: The two editors work on a phone. Where there is little room, what may be added, the page and the settings show one at a time, with a button for each below; the buttons are the size of a finger; a finger scrolls, and carries what it rests on.

### Patch Changes

- @streamline-pulse/viewkrafter-core@0.10.0
- @streamline-pulse/viewkrafter-documents@0.10.0
- @streamline-pulse/viewkrafter-kit@0.10.0
- @streamline-pulse/viewkrafter-pages@0.10.0
- @streamline-pulse/viewkrafter-templates@0.10.0
- @streamline-pulse/viewkrafter-tools@0.10.0
- @streamline-pulse/viewkrafter-wc@0.10.0

## 0.9.0

### Minor Changes

- 8500d48: Pages and documents composed without writing code.

  - New package `@streamline-pulse/viewkrafter-editor`: `<vk-page-editor>` and `<vk-document-editor>`, two components for your application. They read and write the JSON and the templates written by hand, and leave what is not touched as it was, to the letter.
  - `show`, in `viewkrafter-documents`, accepts `readable: true`: the page may read the sheet it shows, where no script runs, and the next drawing replaces it without a flash.
  - `viewkrafter-core` exports `PLACES`, the places of a page that hold blocks; `viewkrafter-tools/json` reads a JSON text with the position of each value.
  - The search box of `<vk-select>` no longer lets its own `change` out.

### Patch Changes

- Updated dependencies [20938e4]
- Updated dependencies [8500d48]
  - @streamline-pulse/viewkrafter-tools@0.9.0
  - @streamline-pulse/viewkrafter-documents@0.9.0
  - @streamline-pulse/viewkrafter-pages@0.9.0
  - @streamline-pulse/viewkrafter-core@0.9.0
  - @streamline-pulse/viewkrafter-kit@0.9.0
  - @streamline-pulse/viewkrafter-wc@0.9.0
  - @streamline-pulse/viewkrafter-templates@0.9.0
