/**
 * What each component of the pages takes, tells and holds: read by the documentation and by
 * `viewkrafter check`, and held to the code by a test. Names are written as in a template.
 */
import type { Reference } from '../../kit/gallery/reference.ts'

type Words = [en: string, fr: string]
type Prop = [type: string, ...Words]

const NAME: Prop = ['string', 'Its name, `<owner>.<name>`: another part of the application changes it by that name', 'Son nom, `<propriétaire>.<nom>` : une autre partie de l’application la modifie par ce nom']
const LABEL: Prop = ['Label', 'Its title: a text, or one text per language', 'Son titre : un texte, ou un texte par langue']
const DESCRIPTION: Prop = ['Label', 'A sentence under the title', 'Une phrase sous le titre']
const META: Prop = ['ModelMeta', 'What is known of the model, when the data source of the host does not say it', 'Ce que l’on sait du modèle, quand la source de données de l’hôte ne le dit pas']
const ACT: Prop = ['(action, asked) => unknown', 'Does what the page does not do by itself; what it throws is told to the person', 'Fait ce que la page ne fait pas elle-même ; ce qu’elle refuse est dit à la personne']
const MAY: Prop = ['(needed: string) => boolean', 'Says whether the person has a right, in place of the host', 'Dit si la personne a un droit, à la place de l’hôte']
const SCOPE: Prop = ['object', 'What the expressions of the blocks read: `params`, `record`, `values`', 'Ce que lisent les expressions des blocs : `params`, `record`, `values`']
const INSIDE: Prop = ['boolean', 'The page has a title already: this one comes second', 'La page a déjà un titre : celui-ci vient en second']
const NEEDS: Prop = ['string', 'The right it takes to see it', 'Le droit qu’il faut pour la voir']
const WHEN: Prop = ['Expression', 'Drawn by the blocks of a page only when it holds', 'Dessinée par les blocs d’une page seulement quand c’est vrai']
const BY: Prop = ['string', 'The field that tells the records apart, `id` when not said', 'Le champ qui distingue les enregistrements, `id` sinon']
const BACK: Prop = ['string', 'The address the page goes back to', 'L’adresse où la page ramène']
const LIVE: Prop = ['string', 'The topic of the host that has it load again', 'Le sujet de l’hôte qui la fait recharger']
const BEFORE: Prop = ['PageBlock[]', 'Blocks drawn before', 'Des blocs dessinés avant']
const AFTER: Prop = ['PageBlock[]', 'Blocks drawn after', 'Des blocs dessinés après']
const ACTIONS: Prop = ['PageAction[]', 'What can be done, as buttons on the right of the title', 'Ce que l’on peut faire, en boutons à droite du titre']
const MODEL: Prop = ['string', 'The model of the data source of the host', 'Le modèle de la source de données de l’hôte']

const ACTION: Words = ['`{ action, record, values, keys, every, sought }`: an action only the application can do, when it gives no `act`', '`{ action, record, values, keys, every, sought }` : une action que seule l’application sait faire, quand elle ne donne pas `act`']
const told = (en: string, fr: string): Words => [`${en}. \`slotProps\` holds what the page knows, and \`reload\``, `${fr}. \`slotProps\` contient ce que la page sait, et \`reload\``]

export const reference: Record<string, Reference> = {
  page: {
    props: {
      name: ['string', 'The page given by `addPage` under that name', 'La page donnée par `addPage` sous ce nom'],
      page: ['PageSpec', 'The page itself, in place of `name`', 'La page elle-même, à la place de `name`'],
      params: ['object', 'The parameters of its address, read by its expressions', 'Les paramètres de son adresse, lus par ses expressions'],
      titled: ['boolean', '`false` when the application draws its title', '`false` quand l’application dessine son titre'],
      act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      action: ['Asked', ...ACTION],
      done: ['object', '`{ action, asked, result }`: something was done', '`{ action, asked, result }` : quelque chose a été fait'],
      open: ['object', 'A record was opened in one of its blocks', 'Un enregistrement a été ouvert dans un de ses blocs'],
    },
  },
  'list-page': {
    props: {
      name: NAME, label: LABEL, description: DESCRIPTION,
      spec: ['ListSpec', 'Its records: model, columns, filters, order, records per page', 'Ses enregistrements : modèle, colonnes, filtres, ordre, nombre par page'],
      load: ['(sought) => Promise', 'Loads a page of records, in place of the data source of the host', 'Charge une page d’enregistrements, à la place de la source de données de l’hôte'],
      rows: ['Row[]', 'The records themselves: the page searches, sorts and cuts them', 'Les enregistrements eux-mêmes : la page les cherche, les trie et les découpe'],
      meta: META, by: BY,
      search: ['string[]', 'The fields its search looks into; without them, no search', 'Les champs où cherche sa recherche ; sans eux, pas de recherche'],
      facets: ['PageFacet[]', 'Its filters: a choice, or tabs with `as: \'tabs\'`', 'Ses filtres : un choix, ou des onglets avec `as: \'tabs\'`'],
      create: ['PageCreation', 'Creates a record: `fields` in a window, or `to`, the page of a long creation', 'Crée un enregistrement : `fields` dans une fenêtre, ou `to`, la page d’une longue création'],
      open: ["'page' | 'split' | 'sheet' | 'window'", 'How a record opens: on its page, beside the list, over it from the side, or in a window', 'Comment s’ouvre un enregistrement : sur sa page, à côté de la liste, par-dessus depuis le côté, ou dans une fenêtre'],
      to: ['string', 'The page of a record: `/orders/{id}`', 'La page d’un enregistrement : `/orders/{id}`'],
      record: ['RecordParts', 'What the opened record shows: facts, actions, tabs, history', 'Ce que montre l’enregistrement ouvert : informations, actions, onglets, historique'],
      openable: ['boolean', 'A record answers a click even when nothing says how it opens: `open` is told', 'Un enregistrement répond au clic même si rien ne dit comment il s’ouvre : `open` est dit'],
      actions: ACTIONS,
      menu: ['PageAction[]', 'The menu of each record', 'Le menu de chaque enregistrement'],
      bulk: ['PageAction[]', 'What is done to the records ticked, or to all those sought', 'Ce que l’on fait aux enregistrements cochés, ou à tous ceux que l’on cherche'],
      select: ["'none' | 'single' | 'multiple'", 'Whether records are ticked', 'Si l’on coche des enregistrements'],
      layout: ["'table' | 'grid'", 'A table, or cards', 'Un tableau, ou des cartes'],
      sortable: ['boolean', '`false`: the headers do not sort', '`false` : les en-têtes ne trient pas'],
      cells: ['string[]', 'The columns that the slot `cell` draws; all of them when not said', 'Les colonnes que dessine l’emplacement `cell` ; toutes sinon'],
      export: ['boolean', 'A button that saves every record sought, for a spreadsheet', 'Un bouton qui enregistre tout ce que l’on cherche, pour un tableur'],
      empty: ['Label', 'What it says without any record', 'Ce qu’elle dit quand il n’y a rien'],
      hint: ['Label', 'And what to do about it', 'Et quoi faire alors'],
      address: ['boolean | string', 'Keeps the search, the filters, the order and the page in the address; a name when the page has several lists', 'Garde la recherche, les filtres, l’ordre et la page dans l’adresse ; un nom quand la page a plusieurs listes'],
      'detail-width': ['number', 'The width of the opened record, in pixels', 'La largeur de l’enregistrement ouvert, en pixels'],
      live: LIVE, before: BEFORE, after: AFTER, inside: INSIDE, needs: NEEDS, when: WHEN, act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      open: ['Row', 'The record opened', 'L’enregistrement ouvert'],
      pick: ['string[]', 'The keys of the records ticked', 'Les clés des enregistrements cochés'],
      created: ['unknown', 'What the creation gave', 'Ce que la création a donné'],
      action: ['Asked', ...ACTION],
    },
    slots: {
      head: told('Under the title', 'Sous le titre'),
      actions: told('On the right of the title, before the actions', 'À droite du titre, avant les actions'),
      before: told('Between the title and the search', 'Entre le titre et la recherche'),
      tools: told('Beside the search and the filters', 'À côté de la recherche et des filtres'),
      row: ['Draws each record as a card, with `slotProps.row`, `open()`, `current`, `picked` and `pick()`', 'Dessine chaque enregistrement comme une carte, avec `slotProps.row`, `open()`, `current`, `picked` et `pick()`'],
      cell: ['Draws the cells of the columns named in `cells`, with `slotProps.row`, `column`, `value` and `text`', 'Dessine les cellules des colonnes nommées dans `cells`, avec `slotProps.row`, `column`, `value` et `text`'],
      detail: ['Draws the opened record, with `slotProps.record`, `id`, `close()` and `reload()`', 'Dessine l’enregistrement ouvert, avec `slotProps.record`, `id`, `close()` et `reload()`'],
      empty: ['In place of what it says without records, with `slotProps.filtered` and `clear()`', 'À la place de ce qu’elle dit sans enregistrement, avec `slotProps.filtered` et `clear()`'],
      after: told('Under the records', 'Sous les enregistrements'),
    },
  },
  'record-page': {
    props: {
      name: NAME, model: MODEL,
      of: ['unknown', 'The key of the record', 'La clé de l’enregistrement'],
      load: ['(id) => Promise<Row>', 'Loads the record, in place of the data source of the host', 'Charge l’enregistrement, à la place de la source de données de l’hôte'],
      row: ['Row', 'What is known of it already, shown until it is loaded', 'Ce que l’on en sait déjà, montré en attendant'],
      past: ['(id, record) => Promise<HistoryEntry[]>', 'Loads what happened to it, the latest first', 'Charge ce qui lui est arrivé, le plus récent d’abord'],
      meta: META, by: BY,
      label: ['Label', 'Its title, when `title` is not said', 'Son titre, quand `title` n’est pas dit'],
      title: ['Label', 'Its title, where `{field}` is replaced: `Order {number}`', 'Son titre, où `{champ}` est remplacé : `Commande {number}`'],
      status: ['string', 'The field that holds its status', 'Le champ qui porte son statut'],
      facts: ['PageFact[]', 'What is known of it: names and values', 'Ce que l’on en sait : des noms et des valeurs'],
      actions: ACTIONS,
      edit: ['PageField[]', 'The fields a window changes', 'Les champs qu’une fenêtre modifie'],
      tabs: ['PageTab[]', 'Its other tabs, each with its blocks', 'Ses autres onglets, chacun avec ses blocs'],
      history: ['boolean', 'What happened to it, under a tab', 'Ce qui lui est arrivé, sous un onglet'],
      settling: ['(record) => boolean', 'Whether the server still works on it: it is then read again until it is done', 'Si le serveur y travaille encore : il est alors relu jusqu’à ce que ce soit fini'],
      address: ['boolean', 'Keeps the open tab in the address', 'Garde l’onglet ouvert dans l’adresse'],
      bare: ['boolean', 'Without its title: the window around it has one', 'Sans son titre : la fenêtre autour en a un'],
      close: ['boolean', 'With a button that closes it: `close` is told', 'Avec un bouton qui la ferme : `close` est dit'],
      aside: ['PageBlock[]', 'Blocks beside, when there is room', 'Des blocs à côté, quand il y a la place'],
      back: BACK, live: LIVE, before: BEFORE, after: AFTER, inside: INSIDE, act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      action: ['Asked', ...ACTION],
      done: ['object', '`{ action, asked, result }`: it was changed, deleted, or something was done to it', '`{ action, asked, result }` : il a été modifié, supprimé, ou une action l’a touché'],
      close: ['—', 'It is to be closed', 'Il est à fermer'],
    },
    slots: {
      default: told('Under the facts', 'Sous les informations'),
      head: told('Under the title', 'Sous le titre'),
      actions: told('On the right of the title, before the actions', 'À droite du titre, avant les actions'),
      before: told('Between the title and the tabs', 'Entre le titre et les onglets'),
      tab: ['In each tab of its own, with `slotProps.tab`, `record` and `reload()`', 'Dans chaque onglet ajouté, avec `slotProps.tab`, `record` et `reload()`'],
      aside: told('Beside, when there is room', 'À côté, quand il y a la place'),
    },
  },
  'steps-page': {
    props: {
      name: NAME, label: LABEL, description: DESCRIPTION, model: MODEL, meta: META,
      steps: ['PageStep[]', 'Its steps: fields, blocks, and when each is there', 'Ses étapes : des champs, des blocs, et quand chacune est là'],
      values: ['Row', 'What is known already', 'Ce que l’on sait déjà'],
      check: ['(step, values) => errors', 'What only the application can tell of a step: what is wrong by field, or a sentence', 'Ce que seule l’application sait dire d’une étape : ce qui ne va pas par champ, ou une phrase'],
      summary: ['boolean', 'What was filled is shown again before it is sent', 'Ce qui a été rempli est montré avant l’envoi'],
      submit: ['Label', 'What the last button says', 'Ce que dit le dernier bouton'],
      done: ['Label', 'What is told once it is sent', 'Ce qui est dit une fois envoyé'],
      to: ['string', 'Where the page goes then: `/orders/{id}`', 'Où va la page ensuite : `/orders/{id}`'],
      draft: ['string', 'Keeps what is filled in this tab of the browser, under this name, until it is sent; never a secret nor a file', 'Garde ce qui est rempli dans cet onglet du navigateur, sous ce nom, jusqu’à l’envoi ; jamais un secret ni un fichier'],
      columns: ['2', 'Two fields side by side, when there is room', 'Deux champs côte à côte, quand il y a la place'],
      back: BACK, inside: INSIDE, needs: NEEDS, when: WHEN, act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      change: ['object', '`{ name, value, values }`: a field was filled', '`{ name, value, values }` : un champ a été rempli'],
      step: ['string', 'The key of the step that opens', 'La clé de l’étape qui s’ouvre'],
      done: ['unknown', 'It was sent: what the server gave', 'C’est envoyé : ce que le serveur a donné'],
    },
    slots: {
      step: ['In each step, under its fields, with `slotProps.step`, `values`, `errors` and `set(name, value)`', 'Dans chaque étape, sous ses champs, avec `slotProps.step`, `values`, `errors` et `set(nom, valeur)`'],
      sum: ['In the summary, under each step, with `slotProps.step` and `values`', 'Dans le récapitulatif, sous chaque étape, avec `slotProps.step` et `values`'],
    },
  },
  'settings-page': {
    props: {
      name: NAME, label: LABEL, description: DESCRIPTION, model: MODEL, meta: META,
      of: ['unknown', 'The key of the record that holds them; the only one there is when not said', 'La clé de l’enregistrement qui les contient ; le seul qu’il y a sinon'],
      load: ['() => Promise<Settings>', 'Loads `{ values, origins?, stored? }`, in place of the data source of the host', 'Charge `{ values, origins?, stored? }`, à la place de la source de données de l’hôte'],
      sections: ['PageSection[]', 'Its parts, each with its fields', 'Ses parties, chacune avec ses champs'],
      back: BACK, inside: INSIDE, needs: NEEDS, when: WHEN, act: ACT, may: MAY, scope: SCOPE,
    },
    events: { done: ['Row', 'They are saved: what was changed', 'Ils sont enregistrés : ce qui a changé'] },
    slots: {
      actions: told('On the right of the title', 'À droite du titre'),
      before: told('Before the parts', 'Avant les parties'),
      section: ['In each part, under its fields, with `slotProps.section`, `values` and `set(name, value)`', 'Dans chaque partie, sous ses champs, avec `slotProps.section`, `values` et `set(nom, valeur)`'],
      after: told('After the parts', 'Après les parties'),
    },
  },
  blocks: {
    props: {
      blocks: ['PageBlock[]', 'The blocks, one under the other', 'Les blocs, l’un sous l’autre'],
      across: ['boolean', 'Side by side, as many as there is room for', 'Côte à côte, autant qu’il y a de place'],
      inside: ['boolean', '`false`: a list or a record alone gives the page its title', '`false` : une liste ou un enregistrement seul donne son titre à la page'],
      act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      action: ['Asked', ...ACTION],
      done: ['object', 'Something was done in one of them', 'Quelque chose a été fait dans l’un d’eux'],
      open: ['object', 'A record was opened in one of them', 'Un enregistrement a été ouvert dans l’un d’eux'],
      close: ['—', 'One of them is to be closed', 'L’un d’eux est à fermer'],
    },
  },
  'page-head': {
    props: {
      title: ['string', 'Its title', 'Son titre'],
      description: ['string', 'A sentence under the title', 'Une phrase sous le titre'],
      eyebrow: ['string', 'A word above the title', 'Un mot au-dessus du titre'],
      status: ['string', 'A status beside the title', 'Un statut à côté du titre'],
      kind: ['string', 'What it is a status of', 'Ce dont il est le statut'],
      'status-label': ['string', 'Another text for the status', 'Un autre texte pour le statut'],
      back: ['boolean', 'With a button that goes back', 'Avec un bouton de retour'],
      'back-text': ['string', 'What that button says', 'Ce que dit ce bouton'],
      inside: INSIDE,
    },
    events: { back: ['—', 'The person goes back', 'La personne revient'] },
    slots: { default: ['Under the title', 'Sous le titre'], actions: ['On the right of the title', 'À droite du titre'] },
  },
  actions: {
    props: {
      actions: ['PageAction[]', 'What can be done: see below', 'Ce que l’on peut faire : voir plus bas'],
      record: ['Row', 'The record it is done to', 'L’enregistrement concerné'],
      model: ['ModelMeta', 'Its model, for the rights and the data source', 'Son modèle, pour les droits et la source de données'],
      asked: ['Asked', 'What is told to the application beside the record: `{ keys, every, sought }`', 'Ce qui est dit à l’application en plus de l’enregistrement : `{ keys, every, sought }`'],
      by: BY,
      own: ['boolean', 'The records come from the application: it changes them too, through `act`', 'Les enregistrements viennent de l’application : c’est elle aussi qui les modifie, par `act`'],
      first: ['boolean', 'The first button stands out', 'Le premier bouton ressort'],
      hidden: ['boolean', 'No button: the page starts the actions, from a menu', 'Aucun bouton : la page lance les actions, depuis un menu'],
      size: ["'sm' | 'lg'", 'Smaller or larger buttons', 'Des boutons plus petits ou plus grands'],
      act: ACT, may: MAY, scope: SCOPE,
    },
    events: {
      action: ['Asked', ...ACTION],
      done: ['object', '`{ action, asked, result }`: it succeeded', '`{ action, asked, result }` : elle a réussi'],
    },
  },
  fields: {
    props: {
      fields: ['(PageField | string)[]', 'The fields, or the names of those the model describes', 'Les champs, ou les noms de ceux que décrit le modèle'],
      model: ['ModelMeta', 'What is known of the model: types, labels, choices', 'Ce que l’on sait du modèle : types, noms, choix'],
      values: ['Row', 'What they hold', 'Ce qu’ils contiennent'],
      errors: ['object', 'What is wrong, by field', 'Ce qui ne va pas, par champ'],
      origins: ['object', 'By field, who else gives a value: `{ from, value, locked }`', 'Par champ, qui d’autre donne une valeur : `{ from, value, locked }`'],
      stored: ['string[]', 'The secrets that are set: their value never comes', 'Les secrets déjà définis : leur valeur ne vient jamais'],
      record: ['Row', 'The record read by their conditions', 'L’enregistrement que lisent leurs conditions'],
      columns: ['2', 'Two fields side by side, when there is room', 'Deux champs côte à côte, quand il y a la place'],
      disabled: ['boolean', 'Nothing can be changed', 'Rien ne peut être modifié'],
      'focus-first': ['boolean', 'The keyboard goes to the first field once they are drawn: for a window', 'Le clavier va au premier champ une fois dessinés : pour une fenêtre'],
      may: MAY, scope: SCOPE,
    },
    events: { change: ['object', '`{ name, value, values }`; an emptied field is `null`', '`{ name, value, values }` ; un champ vidé vaut `null`'] },
    slots: { default: ['More fields, after those', 'D’autres champs, après ceux-là'] },
  },
  facts: {
    props: {
      facts: ['PageFact[]', 'The fields shown, with their label and their format', 'Les champs montrés, avec leur nom et leur format'],
      record: ['Row', 'The record they are read from', 'L’enregistrement où ils sont lus'],
      model: ['ModelMeta', 'What is known of the model', 'Ce que l’on sait du modèle'],
      may: MAY, scope: SCOPE,
    },
    slots: { default: ['More, after those: `<div><dt/><dd/></div>`', 'D’autres, après celles-là : `<div><dt/><dd/></div>`'] },
  },
  stepper: {
    props: {
      items: ['Stage[]', '`{ key, label, state?, hint? }`; `state` is `done`, `todo` or `stopped`', '`{ key, label, state?, hint? }` ; `state` vaut `done`, `todo` ou `stopped`'],
      active: ['string', 'The key of the one shown', 'La clé de celle que l’on montre'],
      free: ['boolean', 'Every stage opens: a work several people carry on over days', 'Toutes les étapes s’ouvrent : un travail mené à plusieurs, sur des jours'],
      label: ['string', 'Its name, for a screen reader', 'Son nom, pour un lecteur d’écran'],
    },
    events: { change: ['string', 'The key of the stage asked for', 'La clé de l’étape demandée'] },
  },
  placed: {
    props: {
      tag: ['string', 'The tag of the element', 'La balise de l’élément'],
      give: ['object', 'What it is given: props of a component, properties of another element', 'Ce qui lui est donné : les props d’un composant, les propriétés d’un autre élément'],
    },
    events: {
      change: ['unknown', 'What the element says in its own `change`', 'Ce que l’élément dit dans son propre `change`'],
      tell: ['object', '`{ name, detail }`: its `action`, `done`, `open` or `close`', '`{ name, detail }` : son `action`, `done`, `open` ou `close`'],
    },
  },
}
