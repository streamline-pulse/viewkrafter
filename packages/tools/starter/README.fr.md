# Ma boutique

Une application faite avec [ViewKrafter](https://viewkrafter.com/fr/) : une liste de commandes, une nouvelle commande par étapes, et le reçu de chacune.

```sh
npm install
npm run dev
```

| Où | Quoi |
|---|---|
| `src/pages/` | Les pages, en JSON : changez une colonne, ajoutez une action |
| `src/screens/` | Ce qui est dessiné à la main, en gabarits XML, avec `src/app.ts` derrière |
| `src/documents/` | Les documents, qu’un serveur dessine à l’identique |
| `src/data.ts` | Les enregistrements : branchez votre serveur ici |
| `src/style.css` | Les deux couleurs du projet |
| `viewkrafter.json` | À qui sont les fichiers, pour la vérification et votre éditeur |

`npm run check` dit ce qui ne va pas dans les pages, les écrans et les documents, avec le fichier et la ligne. `npm run build` vérifie, puis écrit le site dans `dist/`.

[Les pages en JSON](https://viewkrafter.com/fr/pages/json/) · [L’aide dans l’éditeur](https://viewkrafter.com/fr/guides/editor/) · [Les documents](https://viewkrafter.com/fr/guides/documents/)
