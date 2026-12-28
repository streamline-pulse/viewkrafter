/**
 * What each component takes, tells and holds: read by the documentation, and held to the code by a
 * test. Names are written as in a template: `page-size` is the prop `pageSize`.
 */
type Words = [en: string, fr: string]
export interface Reference {
  props?: Record<string, [type: string, ...Words]>
  /** What it tells, and what `ev.detail` holds. */
  events?: Record<string, [detail: string, ...Words]>
  slots?: Record<string, Words>
}

const LABEL = (type = 'string'): [string, ...Words] => [type, 'Its name, for a screen reader', 'Son nom, pour un lecteur d’écran']
const DISABLED: [string, ...Words] = ['boolean', 'It cannot be used', 'Il ne peut pas servir']
const TONES = "'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger'"

const overlay = (side: Reference['props'] = {}): Reference => ({
  props: {
    open: ['boolean', 'Whether it shows. The page decides, and hears `close`', 'S’il se voit. La page décide, et entend `close`'],
    title: ['string', 'Its title, which also names it', 'Son titre, qui le nomme aussi'],
    description: ['string', 'A sentence under the title', 'Une phrase sous le titre'],
    label: ['string', 'Its name for a screen reader, when it has no title', 'Son nom pour un lecteur d’écran, quand il n’a pas de titre'],
    width: ['string', 'Its width, never more than the screen: `40rem`', 'Sa largeur, jamais plus que l’écran : `40rem`'],
    ...side,
    role: ["'dialog' | 'alertdialog'", '`alertdialog` for a question that cannot wait', '`alertdialog` pour une question qui ne peut pas attendre'],
  },
  events: { close: ['—', 'The person wants to leave it: Escape, the cross, a click beside', 'La personne veut le quitter : Échap, la croix, un clic à côté'] },
  slots: { default: ['What it holds; it scrolls when it is long', 'Ce qu’il contient ; défile quand c’est long'], footer: ['Its buttons, always in sight', 'Ses boutons, toujours visibles'] },
})

export const reference: Record<string, Reference> = {
  icon: {
    props: {
      name: ['string', 'The name it was added with', 'Le nom sous lequel elle a été ajoutée'],
      size: ['number', 'Its side in pixels; that of what holds it when not said', 'Son côté en pixels ; celui de ce qui la contient sinon'],
      label: ['string', 'What it says to a screen reader, when it says something alone', 'Ce qu’elle dit à un lecteur d’écran, quand elle dit quelque chose à elle seule'],
    },
  },
  button: {
    props: {
      text: ['string', 'What it says', 'Ce qu’il dit'],
      action: ['Action', 'What it runs, made with `useAction`: busy as long as it runs, it takes no second click', 'Ce qu’il lance, fait avec `useAction` : occupé tant que cela dure, il ne prend pas de second clic'],
      args: ['unknown[]', 'What the action gets; of several buttons that share one, only the one clicked is busy', 'Ce que reçoit l’action ; de plusieurs boutons qui en partagent une, seul celui cliqué est occupé'],
      variant: ["'primary' | 'outline' | 'secondary' | 'ghost' | 'danger' | 'link'", 'Its look, `primary` when not said', 'Son allure, `primary` sinon'],
      size: ["'sm' | 'lg'", 'Smaller or larger', 'Plus petit ou plus grand'],
      icon: ['string', 'An icon before the text, or alone', 'Une icône avant le texte, ou seule'],
      'icon-end': ['string', 'An icon after the text', 'Une icône après le texte'],
      label: ['string', 'Its name for a screen reader: needed by an icon alone', 'Son nom pour un lecteur d’écran : nécessaire à une icône seule'],
      href: ['string', 'Makes it a link; an address of the application opens through the host', 'En fait un lien ; une adresse de l’application s’ouvre par l’hôte'],
      target: ['string', 'Where the link opens', 'Où s’ouvre le lien'],
      loading: ['boolean', 'Busy, without an action', 'Occupé, sans action'],
      pressed: ['boolean', 'A button that stays pressed: says whether it is', 'Un bouton qui reste enfoncé : dit s’il l’est'],
      disabled: DISABLED,
      block: ['boolean', 'As wide as its place', 'Aussi large que sa place'],
      type: ["'button' | 'submit'", 'What it does in a form', 'Ce qu’il fait dans un formulaire'],
      title: ['string', 'A tip under the mouse', 'Une bulle sous la souris'],
    },
    slots: { default: ['What it says, in place of `text`', 'Ce qu’il dit, à la place de `text`'] },
  },
  badge: {
    props: {
      label: ['string', 'What it says', 'Ce qu’il dit'],
      tone: [`${TONES} | 'outline'`, 'Its colour', 'Sa couleur'],
      icon: ['string', 'An icon before the text', 'Une icône avant le texte'],
      title: ['string', 'A tip under the mouse', 'Une bulle sous la souris'],
    },
    slots: { default: ['More, after the label', 'Un complément, après le texte'] },
  },
  status: {
    props: {
      value: ['string', 'The status, as the data holds it: `waiting`', 'Le statut, comme dans les données : `waiting`'],
      kind: ['string', 'What it is a status of: `repair:ready` is read before `ready`', 'Ce dont il est le statut : `repair:ready` est lu avant `ready`'],
      label: ['string', 'Another text, once', 'Un autre texte, pour cette fois'],
    },
  },
  card: {
    props: {
      title: ['string', 'Its title', 'Son titre'],
      description: ['string', 'A sentence under the title', 'Une phrase sous le titre'],
      flush: ['boolean', 'No margin around what it holds: a table, a list', 'Pas de marge autour du contenu : un tableau, une liste'],
      interactive: ['boolean', 'It answers the mouse: for a card inside a link', 'Elle répond à la souris : pour une carte placée dans un lien'],
    },
    slots: {
      default: ['What it holds', 'Ce qu’elle contient'],
      actions: ['On the right of the title', 'À droite du titre'],
      header: ['In place of the title and the description', 'À la place du titre et de la phrase'],
      footer: ['Its foot, for buttons', 'Son pied, pour des boutons'],
    },
  },
  tabs: {
    props: {
      items: ['Tab[]', '`{ key, label, icon?, count?, panel? }`; `panel` is the id of what the tab shows', '`{ key, label, icon?, count?, panel? }` ; `panel` est l’identifiant de ce que l’onglet montre'],
      active: ['string', 'The key of the chosen one', 'La clé de celui qui est choisi'],
      label: LABEL(),
      variant: ["'pill'", 'A small choice between two or three', 'Un petit choix entre deux ou trois'],
    },
    events: { change: ['string', 'The key of the tab chosen', 'La clé de l’onglet choisi'] },
  },
  table: {
    props: {
      columns: ['Column[]', 'Its columns: see below', 'Ses colonnes : voir plus bas'],
      rows: ['object[]', 'Its rows', 'Ses lignes'],
      label: LABEL(),
      'row-key': ['string', 'What tells a row from another, `id` when not said', 'Ce qui distingue une ligne d’une autre, `id` sinon'],
      clickable: ['boolean', 'A row opens, by a click or by Enter', 'Une ligne s’ouvre, d’un clic ou avec Entrée'],
      selected: ['unknown', 'The key of the row that is open', 'La clé de la ligne ouverte'],
      loading: ['boolean', 'The rows are on their way', 'Les lignes arrivent'],
      empty: ['string', 'What it says without rows', 'Ce qu’il dit sans ligne'],
      'empty-hint': ['string', 'And what to do about it', 'Et quoi faire alors'],
      'empty-icon': ['string', 'The icon beside it', 'L’icône à côté'],
      'page-size': ['number', 'Rows on a page; all of them when not said', 'Lignes par page ; toutes sinon'],
      page: ['number', 'The page shown, when the application holds it', 'La page montrée, quand l’application la tient'],
      total: ['number', 'All the rows there are, when the server cuts the pages', 'Le nombre total de lignes, quand le serveur coupe les pages'],
      sortable: ["'server'", 'The server sorts: `sort` is told, the rows stay as given', 'Le serveur trie : `sort` est dit, les lignes restent comme données'],
      sort: ['string', 'The column sorted by, when the application holds it', 'La colonne de tri, quand l’application la tient'],
      desc: ['boolean', 'Largest first', 'Du plus grand au plus petit'],
    },
    events: {
      open: ['object', 'The row opened', 'La ligne ouverte'],
      page: ['number', 'The page asked for', 'La page demandée'],
      sort: ['string', 'The column asked for, when the server sorts', 'La colonne demandée, quand le serveur trie'],
    },
    slots: { cell: ['Draws the columns that have `slot: true`, with `slotProps.row`, `column` and `value`', 'Dessine les colonnes qui ont `slot: true`, avec `slotProps.row`, `column` et `value`'] },
  },
  pager: {
    props: {
      page: ['number', 'The page shown, from 1', 'La page montrée, à partir de 1'],
      pages: ['number', 'How many there are', 'Combien il y en a'],
      total: ['number', 'How many elements there are in all', 'Combien d’éléments en tout'],
      label: LABEL(),
    },
    events: { page: ['number', 'The page asked for', 'La page demandée'] },
  },
  dialog: overlay(),
  sheet: overlay({ side: ["'left'", 'The side it comes from, the right when not said', 'Le côté d’où il vient, la droite sinon'] }),
  create: {
    props: {
      text: ['string', 'What the button says', 'Ce que dit le bouton'],
      action: ['Action', 'What creates, made with `useAction` and `inline: true`: its failure shows in the window', 'Ce qui crée, fait avec `useAction` et `inline: true` : son échec se lit dans la fenêtre'],
      args: ['unknown[]', 'What the action gets', 'Ce que reçoit l’action'],
      title: ['string', 'The title of the window, that of the button when not said', 'Le titre de la fenêtre, celui du bouton sinon'],
      description: ['string', 'A sentence under the title', 'Une phrase sous le titre'],
      submit: ['string', 'The button of the window, « Create » when not said', 'Le bouton de la fenêtre, « Créer » sinon'],
      'submit-icon': ['string', 'Its icon', 'Son icône'],
      disabled: ['boolean', 'Something is missing: nothing is created', 'Il manque quelque chose : rien n’est créé'],
      href: ['string', 'The page of a long creation, in place of the window', 'La page d’une création longue, à la place de la fenêtre'],
      open: ['boolean', 'The page opens and closes the window itself', 'La page ouvre et ferme elle-même la fenêtre'],
      button: ['boolean', '`false` leaves the button out', '`false` enlève le bouton'],
      variant: ['string', 'The look of the button', 'L’allure du bouton'],
      size: ["'sm' | 'lg'", 'Its size', 'Sa taille'],
      icon: ['string', 'Its icon, `plus` when not said', 'Son icône, `plus` sinon'],
      width: ['string', 'The width of the window', 'La largeur de la fenêtre'],
    },
    events: {
      open: ['—', 'The window opens', 'La fenêtre s’ouvre'],
      done: ['unknown', 'It is created: what the action gave', 'C’est créé : ce que l’action a rendu'],
      cancel: ['—', 'The person gave up', 'La personne a renoncé'],
    },
    slots: { default: ['The fields', 'Les champs'] },
  },
  split: {
    props: {
      'store-key': ['string', 'The browser keeps the widths under this name', 'Le navigateur garde les largeurs sous ce nom'],
      'left-width': ['number', 'The left pane to begin with, 320 pixels when not said', 'Le panneau de gauche au départ, 320 pixels sinon'],
      'right-width': ['number', 'The right pane to begin with, 340 when not said', 'Le panneau de droite au départ, 340 sinon'],
      min: ['number', 'The least a pane may have, 220 when not said', 'Le moins qu’un panneau puisse avoir, 220 sinon'],
      max: ['number', 'The most, 720 when not said', 'Le plus, 720 sinon'],
      right: ['boolean', '`false` leaves the right pane out', '`false` enlève le panneau de droite'],
      'right-name': ['string', 'Its name, on the strip that brings it back', 'Son nom, sur la bande qui le fait revenir'],
    },
    slots: { default: ['The pane in the middle', 'Le panneau du milieu'], left: ['The left pane', 'Le panneau de gauche'], right: ['The right pane', 'Le panneau de droite'] },
  },
  'split-tools': {},
  select: {
    props: {
      options: ['Option[]', '`{ value, label, description? }`', '`{ value, label, description? }`'],
      value: ['string | null', 'The one chosen', 'Celui qui est choisi'],
      placeholder: ['string', 'What it says when nothing is chosen', 'Ce qu’il dit quand rien n’est choisi'],
      clearable: ['boolean', 'Nothing is a choice too', 'Ne rien choisir est possible'],
      searchable: ['boolean', '`false` leaves the search out of a long list', '`false` enlève la recherche d’une longue liste'],
      label: ['string', 'Its name, outside a `vk-field`', 'Son nom, hors d’un `vk-field`'],
      disabled: DISABLED,
    },
    events: { change: ['string | null', 'The value chosen', 'La valeur choisie'] },
  },
  search: {
    props: {
      value: ['string', 'What is sought', 'Ce qui est cherché'],
      placeholder: ['string', 'What it says when empty', 'Ce qu’elle dit quand elle est vide'],
      label: LABEL(),
      delay: ['number', 'How long to wait after the last key, 250 ms when not said', 'L’attente après la dernière touche, 250 ms sinon'],
      disabled: DISABLED,
    },
    events: { search: ['string', 'What is typed, once the person stops, or at once on Enter', 'Ce qui est écrit, quand la personne s’arrête, ou tout de suite avec Entrée'] },
  },
  field: {
    props: {
      label: ['string', 'Its label; a click on it reaches the control', 'Son étiquette ; un clic dessus va au champ'],
      hint: ['string', 'A help under the control', 'Une aide sous le champ'],
      error: ['string', 'What is wrong, in red, said at once by a screen reader', 'Ce qui ne va pas, en rouge, dit tout de suite par un lecteur d’écran'],
      required: ['boolean', 'It must be filled', 'Il faut le remplir'],
    },
    slots: { default: ['The control: `input`, `select`, `textarea`, `vk-select`, boxes to tick', 'Le champ : `input`, `select`, `textarea`, `vk-select`, des cases à cocher'] },
  },
  setting: {
    props: {
      setting: ['SettingDeclaration', '`{ type, label, help, options, localized, value, set }`', '`{ type, label, help, options, localized, value, set }`'],
      value: ['unknown', 'What the page holds until it saves', 'Ce que la page tient jusqu’à l’enregistrement'],
      name: ['string', 'The name of the setting', 'Le nom du réglage'],
      label: ['string', 'In place of the label declared', 'À la place de l’étiquette déclarée'],
      hint: ['string', 'In place of the help declared', 'À la place de l’aide déclarée'],
      error: ['string', 'What is wrong', 'Ce qui ne va pas'],
      disabled: DISABLED,
    },
    events: { change: ['unknown', 'The new value: a number as a number, an emptied field as `null`', 'La nouvelle valeur : un nombre en nombre, un champ vidé en `null`'] },
  },
  texts: {
    props: {
      value: ['Record<string, string>', 'The text in each language, `{ en, fr }`', 'Le texte dans chaque langue, `{ en, fr }`'],
      languages: ['Language[]', '`{ code, native, dir? }`; those of the host when not said', '`{ code, native, dir? }` ; celles de l’hôte sinon'],
      label: LABEL(),
      name: ['string', 'Marks each field with `data-text="<name>:<language>"`', 'Marque chaque champ avec `data-text="<nom>:<langue>"`'],
      multiline: ['boolean', 'Several lines', 'Plusieurs lignes'],
      rows: ['number', 'How many, 3 when not said', 'Combien, 3 sinon'],
      maxlength: ['number', 'The longest text', 'Le texte le plus long'],
      placeholder: ['string', 'What the first language says when empty', 'Ce que dit la première langue quand elle est vide'],
      disabled: DISABLED,
    },
    events: {
      change: ['Record<string, string>', 'The text at each key typed, without its empty languages', 'Le texte à chaque touche, sans ses langues vides'],
      commit: ['Record<string, string>', 'The same, once a field that changed is left', 'La même chose, quand on quitte un champ changé'],
    },
  },
  file: {
    props: {
      accept: ['string', 'The files taken, as a browser has it: `.pdf,image/*`', 'Les fichiers acceptés, comme dans un navigateur : `.pdf,image/*`'],
      label: ['string', 'What it says', 'Ce qu’il dit'],
      hint: ['string', 'The files taken, in words', 'Les fichiers acceptés, en mots'],
      disabled: DISABLED,
    },
    events: { change: ['File | null', 'The file taken, or `null` once removed', 'Le fichier pris, ou `null` une fois retiré'] },
  },
  breadcrumb: {
    props: { items: ['Crumb[]', '`{ label, to? }`, the page itself last', '`{ label, to? }`, la page elle-même en dernier'], label: LABEL() },
  },
  empty: {
    props: {
      title: ['string', 'What is not there', 'Ce qui n’est pas là'],
      description: ['string', 'Why, or what to do', 'Pourquoi, ou quoi faire'],
      icon: ['string', 'Its icon', 'Son icône'],
    },
    slots: { default: ['A button', 'Un bouton'] },
  },
  skeleton: {
    props: {
      lines: ['number', 'How many lines', 'Combien de lignes'],
      height: ['string', 'The height of one: `14px`', 'La hauteur d’une ligne : `14px`'],
      label: ['string', 'What a screen reader says, « Loading… » when not said', 'Ce que dit un lecteur d’écran, « Chargement… » sinon'],
    },
  },
  alert: {
    props: {
      text: ['string', 'What to know', 'Ce qu’il faut savoir'],
      title: ['string', 'A title over it', 'Un titre au-dessus'],
      tone: ["'info' | 'success' | 'warning' | 'danger' | 'ai'", '`danger` is said at once by a screen reader', '`danger` est dit tout de suite par un lecteur d’écran'],
      icon: ['string', 'Another icon than that of the tone', 'Une autre icône que celle du ton'],
    },
    slots: { default: ['In place of `text`', 'À la place de `text`'], actions: ['What to do about it', 'Ce qu’on peut faire'] },
  },
  async: {
    props: {
      of: ['Resource', 'What is loaded, made with `useResource`', 'Ce qui est chargé, fait avec `useResource`'],
      lines: ['number', 'The lines of its place while it comes', 'Les lignes de sa place pendant l’attente'],
      empty: ['boolean', 'It came with nothing in it', 'Il est arrivé vide'],
      'empty-title': ['string', 'What to say then', 'Ce qu’il faut dire alors'],
      'empty-hint': ['string', 'And what to do', 'Et quoi faire'],
      'empty-icon': ['string', 'And its icon', 'Et son icône'],
    },
    slots: { default: ['What to draw once it is there', 'Ce qui se dessine une fois arrivé'] },
  },
  confirm: {
    props: {
      title: ['string', 'The question', 'La question'],
      text: ['string', 'What it does', 'Ce que cela fait'],
      confirm: ['string', 'What the button says: name the action', 'Ce que dit le bouton : nommez l’action'],
      tone: ["'danger' | 'primary'", '`danger` when not said', '`danger` sinon'],
      answer: ['(yes: boolean) => void', 'Called once with the answer', 'Appelé une fois avec la réponse'],
    },
  },
  stat: {
    props: {
      label: ['string', 'What is counted', 'Ce qui est compté'],
      value: ['string | number', 'The figure', 'Le chiffre'],
      icon: ['string', 'An icon', 'Une icône'],
      tone: [TONES, 'The colour of the icon', 'La couleur de l’icône'],
    },
  },
  timeline: {
    props: { items: ['Moment[]', '`{ title, meta?, icon?, tone?, status?, kind? }`', '`{ title, meta?, icon?, tone?, status?, kind? }`'], label: LABEL() },
    slots: { item: ['More under each moment, which `slotProps` holds', 'Un complément sous chaque moment, que `slotProps` contient'] },
  },
  copy: {
    props: {
      value: ['string', 'What is shown and copied', 'Ce qui se voit et se copie'],
      label: ['string', 'What it is: the button says « Copy the number »', 'Ce que c’est : le bouton dit « Copier le numéro »'],
      mono: ['boolean', '`false` for a text, not a number or a key', '`false` pour un texte, pas un numéro ni une clé'],
    },
  },
  avatar: { props: { name: ['string', 'The name of the person', 'Le nom de la personne'] } },
  help: {
    props: {
      text: ['string', 'One short sentence', 'Une phrase courte'],
      page: ['string', 'The page that says the rest, whose address the host gives', 'La page qui dit le reste, dont l’hôte donne l’adresse'],
      href: ['string', 'Or its address', 'Ou son adresse'],
      link: ['string', 'What the link says, « Learn more » when not said', 'Ce que dit le lien, « En savoir plus » sinon'],
    },
  },
}
