# My shop

An application made with [ViewKrafter](https://viewkrafter.com): a list of orders, a new order in steps, and the receipt of each one.

```sh
npm install
npm run dev
```

| Where | What |
|---|---|
| `src/pages/` | The pages, in JSON: change a column, add an action |
| `src/screens/` | What is drawn by hand, in XML templates, and `src/app.ts` behind it |
| `src/documents/` | The documents, drawn alike by a server |
| `src/data.ts` | The records: plug your server here |
| `src/style.css` | The two colours of the project |
| `viewkrafter.json` | Who owns which files, for the check and your editor |

`npm run check` tells what is wrong in the pages, the screens and the documents, with the file and the line. `npm run build` checks, then writes the site in `dist/`.

[Pages in JSON](https://viewkrafter.com/pages/json/) · [The help in your editor](https://viewkrafter.com/guides/editor/) · [Documents](https://viewkrafter.com/guides/documents/)
