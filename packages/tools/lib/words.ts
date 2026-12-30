/** What is said of the words of templates and documents, in the two languages of the packages. */

export type Lang = 'en' | 'fr'
export interface Words {
  en: string
  fr: string
}

const w = (en: string, fr: string): Words => ({ en, fr })

export interface Directive extends Words {
  /** Written before a name: `t-att-title`. */
  open?: boolean
  /** What its value is: an expression, a name, a text, or a place in the state. */
  value: 'expression' | 'template' | 'name' | 'text' | 'place' | 'none'
  /** Where it may be written; everywhere when nothing says. */
  only?: 'screen' | 'document'
}

export const DIRECTIVES: Record<string, Directive> = {
  't-esc': { value: 'expression', ...w('Draws the value, as text.', 'Dessine la valeur, comme du texte.') },
  't-out': { value: 'expression', ...w('Draws the value; HTML your own code made with `markup(html)` is drawn as HTML.', 'Dessine la valeur ; le HTML que votre code a fait avec `markup(html)` est dessiné en HTML.') },
  't-if': { value: 'expression', ...w('Drawn only when it holds.', 'Dessiné seulement si l’expression est vraie.') },
  't-elif': { value: 'expression', ...w('Drawn when the `t-if` above does not hold and this one does.', 'Dessiné quand le `t-if` du dessus est faux et que celui-ci est vrai.') },
  't-else': { value: 'none', ...w('Drawn when nothing above holds.', 'Dessiné quand rien n’est vrai au-dessus.') },
  't-foreach': { value: 'expression', ...w('Repeats for each value of a list, named by `t-as`.', 'Répète pour chaque valeur d’une liste, nommée par `t-as`.') },
  't-as': { value: 'name', ...w('The name of the value repeated: `item` gives `item_index`, `item_first` and `item_last` too.', 'Le nom de la valeur répétée : `item` donne aussi `item_index`, `item_first` et `item_last`.') },
  't-key': { value: 'expression', ...w('What tells the repeated values apart: `item.id`.', 'Ce qui distingue les valeurs répétées : `item.id`.') },
  't-set': { value: 'name', ...w('Names a value for what follows.', 'Nomme une valeur pour la suite.') },
  't-value': { value: 'expression', ...w('The value `t-set` names.', 'La valeur que nomme `t-set`.') },
  't-call': { value: 'template', ...w('Draws another template here.', 'Dessine un autre gabarit ici.') },
  't-slot': { value: 'name', only: 'screen', ...w('A place the parent fills.', 'Une place que le parent remplit.') },
  't-set-slot': { value: 'name', only: 'screen', ...w('Fills a place of the component around it.', 'Remplit une place du composant qui l’entoure.') },
  't-model': { value: 'place', only: 'screen', ...w('Ties a field to the state, both ways: `state.name`.', 'Relie un champ à l’état, dans les deux sens : `state.name`.') },
  't-ref': { value: 'name', only: 'screen', ...w('Gives the element to the class, in `this.refs`.', 'Donne l’élément à la classe, dans `this.refs`.') },
  't-props': { value: 'expression', only: 'screen', ...w('Gives a component several properties at once.', 'Donne plusieurs propriétés à la fois à un composant.') },
  't-name': { value: 'name', ...w('The name of the template: `<owner>.<Name>`.', 'Le nom du gabarit : `<propriétaire>.<Nom>`.') },
  't-inherit': { value: 'template', ...w('The template this one changes, or starts from.', 'Le gabarit que celui-ci modifie, ou dont il part.') },
  't-inherit-mode': { value: 'text', ...w('`primary` makes a template of its own from the one it starts from.', '`primary` en fait un gabarit à part, tiré de celui dont il part.') },
  't-foot': { value: 'expression', only: 'document', ...w('What stands at the foot of each sheet.', 'Ce qui se trouve au pied de chaque feuille.') },
  't-filename': { value: 'expression', only: 'document', ...w('The name of the file the document is saved as.', 'Le nom du fichier où le document est enregistré.') },
  't-att-': { value: 'expression', open: true, ...w('Computes an attribute; `class` and `style` add up with those written.', 'Calcule un attribut ; `class` et `style` s’ajoutent à ceux qui sont écrits.') },
  't-attf-': { value: 'text', open: true, ...w('An attribute with values inside a text: `Order {{ number }}`.', 'Un attribut avec des valeurs dans un texte : `Commande {{ number }}`.') },
  't-prop-': { value: 'expression', open: true, only: 'screen', ...w('Gives an element a property as it is: a list, an object.', 'Donne à un élément une propriété telle quelle : une liste, un objet.') },
  't-on-': { value: 'expression', open: true, only: 'screen', ...w('Hears an event; add `.prevent`, `.stop` or `.self`.', 'Écoute un événement ; ajoutez `.prevent`, `.stop` ou `.self`.') },
}

/** What `<document>` and its pages say of the paper. */
export const PAPER: Record<string, Words> = {
  page: w('The paper: `A4`, `A5 landscape`, `210mm 99mm`.', 'Le papier : `A4`, `A5 landscape`, `210mm 99mm`.'),
  orientation: w('`portrait` or `landscape`.', '`portrait` ou `landscape`.'),
  strict: w('`false` lets a value be missing.', '`false` accepte qu’une valeur manque.'),
  lang: w('The language of the document.', 'La langue du document.'),
  margin: w('The margin of the paper: `14mm`.', 'La marge du papier : `14mm`.'),
}

export const FUNCTIONS: Record<string, Words & { use: string }> = {
  currency: { use: "currency(amount, 'EUR')", ...w('The amount with the decimals of its currency. A third value says how many decimals.', 'Le montant avec les décimales de sa monnaie. Une troisième valeur dit combien de décimales.') },
  number: { use: 'number(value, 2)', ...w('A number, with that many decimals.', 'Un nombre, avec autant de décimales.') },
  round: { use: 'round(value, 2)', ...w('Rounded on the digits as written.', 'Arrondi sur les chiffres tels qu’écrits.') },
  sum: { use: "sum(list, 'field')", ...w('The total of a field over a list.', 'Le total d’un champ sur une liste.') },
  date: { use: "date(day, 'long')", ...w('A day: `short`, `long`, `month` or `iso`.', 'Un jour : `short`, `long`, `month` ou `iso`.') },
  datetime: { use: 'datetime(moment)', ...w('The day and the time.', 'Le jour et l’heure.') },
  today: { use: 'today()', ...w('The day of the drawing, that your program gives.', 'Le jour du dessin, que donne votre programme.') },
  now: { use: 'now()', ...w('The moment of the drawing, that your program gives.', 'Le moment du dessin, que donne votre programme.') },
  upper: { use: 'upper(text)', ...w('In capitals.', 'En majuscules.') },
  lower: { use: 'lower(text)', ...w('In small letters.', 'En minuscules.') },
  trim: { use: 'trim(text)', ...w('Without the blanks around it.', 'Sans les espaces autour.') },
  join: { use: "join(list, ', ')", ...w('The values of a list, one after the other.', 'Les valeurs d’une liste, à la suite.') },
  len: { use: 'len(list)', ...w('How many values a list holds.', 'Combien de valeurs contient une liste.') },
  default: { use: 'default(value, other)', ...w('`other` when there is nothing.', '`other` quand il n’y a rien.') },
  eq: { use: 'eq(a, b)', ...w('Whether they are the same.', 'Si les deux sont pareils.') },
  qr: { use: 'qr(text)', ...w('A QR code, as a drawing: print it with `t-out`.', 'Un code QR, en dessin : à imprimer avec `t-out`.') },
  image: { use: 'image(value)', ...w('A picture your program puts in: `t-att-src="image(photo)"`.', 'Une image que votre programme met en place : `t-att-src="image(photo)"`.') },
  html: { use: 'html(text)', ...w('HTML printed as it is: only for what your own program made.', 'Du HTML imprimé tel quel : seulement pour ce que votre programme a fait.') },
  json: { use: 'json(value)', ...w('The value in JSON.', 'La valeur en JSON.') },
}

/** What every component gives its template, beyond what its class writes. */
export const GIVEN: Record<string, Words> = {
  props: w('What the parent gives.', 'Ce que donne le parent.'),
  state: w('The state of the component: a change of it draws again.', 'L’état du composant : le changer redessine.'),
  env: w('The host: the services of the application.', 'L’hôte : les services de l’application.'),
  t: w('A text of the application, in the language of the person: `t(\'save\')`.', 'Un texte de l’application, dans la langue de la personne : `t(\'save\')`.'),
  localized: w('A text written in several languages, in that of the person.', 'Un texte écrit en plusieurs langues, dans celle de la personne.'),
  hasSlot: w('Whether the parent fills a place: `hasSlot(\'footer\')`.', 'Si le parent remplit une place : `hasSlot(\'footer\')`.'),
  trigger: w('Tells the parent: `trigger(\'done\', value)`.', 'Prévient le parent : `trigger(\'done\', valeur)`.'),
}
export const SLOT_PROPS = w('What the place gives to what fills it.', 'Ce que la place donne à ce qui la remplit.')

/** What the expressions of a page in JSON read. */
export const PAGE_SCOPE: Record<string, Words> = {
  record: w('The record, in a record or a list.', 'L’enregistrement, seul ou dans une liste.'),
  values: w('What is filled, in steps.', 'Ce qui est rempli, dans des étapes.'),
  params: w('What the application gives the page: `params.id`.', 'Ce que l’application donne à la page : `params.id`.'),
  can: w('Whether the person has a right: `can(\'orders\')`.', 'Si la personne a un droit : `can(\'orders\')`.'),
}

export const LABELS = {
  required: w('Required', 'Obligatoire'),
  template: w('Template', 'Gabarit'),
  document: w('Document', 'Document'),
  page: w('Page', 'Page'),
  component: w('Component of the project', 'Composant du projet'),
  own: w('Kind of block of the application', 'Type de bloc de l’application'),
  properties: w('Properties', 'Propriétés'),
  events: w('Events', 'Événements'),
  slots: w('Places', 'Places'),
  repeated: w('The value repeated.', 'La valeur répétée.'),
  named: w('Named by `t-set`.', 'Nommé par `t-set`.'),
  written: w('Written in the class of the component.', 'Écrit dans la classe du composant.'),
}
