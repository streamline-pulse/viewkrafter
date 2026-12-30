# @streamline-pulse/viewkrafter-tools

What helps to write with [ViewKrafter](https://viewkrafter.com): a project to start from, the help in the editor, and the check.

```sh
npx @streamline-pulse/viewkrafter-tools new my-shop
```

| Command | What it does |
|---|---|
| `viewkrafter new <folder>` | Starts a project that works: a list, a record, steps and a document |
| `viewkrafter check` | Tells what is wrong in the screens, the pages and the documents, with the file and the line. The check is that of the Rust crate, compiled to WebAssembly |
| `viewkrafter editor` | Helps any editor that speaks the language server protocol |

`viewkrafter.vsix` is the extension for VS Code and the editors made from it:

```sh
code --install-extension node_modules/@streamline-pulse/viewkrafter-tools/viewkrafter.vsix
```

`schemas/` holds the JSON Schemas of a page, of changes and of `viewkrafter.json`.

`Service` gives the same proposals and the same words to an application of yours; it reads texts and nothing else.

[The help in your editor](https://viewkrafter.com/guides/editor/) · [The check](https://viewkrafter.com/guides/check/)

## Build it

`bun run engine` compiles the check; it needs Rust and `rustup target add wasm32-unknown-unknown`. `bun run build` gathers what the packages say of themselves, then compiles. `bun run test` tries it all.

## License

MIT
