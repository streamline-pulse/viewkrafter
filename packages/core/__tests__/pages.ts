/** A page that holds something of everything, and what is changed in it: read by JavaScript and by Rust. */
import type { PageChange } from "../lib/index.ts";

const L = (en: string, fr = en) => ({ en, fr });

export const whole = {
  v: 1,
  name: "shop.orders",
  route: "/orders",
  label: L("Orders", "Commandes"),
  description: L("What clients asked for", "Ce que les clients ont demandé"),
  needs: "orders",
  own: { kept: [1, 2] },
  actions: [{ key: "import", label: L("Import"), icon: "upload", to: "/orders/import", needs: "orders:import" }],
  blocks: [
    { kind: "text", key: "hello", text: L("Hello", "Bonjour"), when: "params.new !== '1'" },
    {
      kind: "list",
      key: "orders",
      label: L("Orders", "Commandes"),
      spec: {
        model: "order",
        columns: [{ field: "number" }, { field: "client", label: L("Client") }, { field: "status" }],
        default_order: [{ field: "number", dir: "desc" }],
        pagination: { size: 20 },
      },
      search: ["number", "client"],
      facets: [{ field: "status", as: "tabs", options: ["open", { value: "sent", label: L("Sent", "Envoyée") }] }, { field: "city" }],
      create: { label: L("New order", "Nouvelle commande"), fields: [{ name: "client", type: "text", required: true }], done: L("Created", "Créée") },
      open: "split",
      record: {
        title: L("{number}"),
        status: "status",
        facts: [{ field: "client" }, { field: "amount", label: L("Amount", "Montant"), format: "number", when: "record.amount > 0" }],
        actions: [
          { key: "send", label: L("Send", "Expédier"), tone: "primary", when: "record.status === 'open'", blocked: "!record.address", why: L("No address yet", "Pas encore d’adresse"), set: { status: "sent" }, done: L("Sent", "Expédiée") },
          { key: "cancel", label: L("Cancel", "Annuler"), tone: "danger", confirm: L("Cancel this order?", "Annuler cette commande ?"), explain: L("The client is told.", "Le client est prévenu."), ask: [{ name: "reason", type: "longtext", label: L("Reason", "Motif"), required: true }] },
          { key: "delete", label: L("Delete", "Supprimer"), remove: true },
        ],
        tabs: [{ key: "lines", label: L("Lines", "Lignes"), count: "record.lines.length", blocks: [{ kind: "template", template: "shop.Lines", bind: { order: "record" }, props: { big: true } }] }],
        edit: [{ name: "address", type: "longtext" }],
        history: true,
        aside: [{ kind: "zone", key: "beside" }],
      },
      actions: [{ key: "print", label: L("Print", "Imprimer") }],
      menu: [{ key: "copy", label: L("Copy", "Copier") }],
      bulk: [{ key: "close", label: L("Close", "Clore") }],
      select: "multiple",
      layout: "table",
      export: true,
      empty: L("No order", "Aucune commande"),
      hint: L("They come from the site.", "Elles viennent du site."),
      live: "orders",
      address: true,
      before: [{ kind: "zone", key: "above" }],
    },
    {
      kind: "columns",
      key: "figures",
      blocks: [
        { kind: "dashboard", key: "board", spec: { model: "order", cells: [{ key: "total", kind: "count", x: 0, y: 0, w: 3, h: 2 }] } },
        { kind: "kanban", key: "steps-board", spec: { model: "order", group_by: "status", card: { title: "number" } }, to: "/orders/{id}" },
      ],
    },
    {
      kind: "tabs",
      key: "more",
      tabs: [
        { key: "help", label: L("Help", "Aide"), needs: "help", blocks: [{ kind: "link", key: "guide", to: "https://example.org/guide", label: L("Guide") }, { kind: "element", tag: "shop-map", props: { zoom: 3 }, bind: { place: "params.city" } }] },
        { key: "form", label: L("Form", "Formulaire"), blocks: [{ kind: "form", key: "quick", spec: { model: "order", layout: [{ field: "client" }] }, of: "params.id", to: "/orders", done: L("Saved", "Enregistré") }] },
      ],
    },
    { kind: "card", key: "one", label: L("One order", "Une commande"), description: L("The last", "La dernière"), blocks: [{ kind: "record", key: "last", model: "order", of: "params.id", back: "/orders", live: "orders", facts: [{ field: "number" }] }] },
    {
      kind: "steps",
      key: "wizard",
      model: "order",
      summary: true,
      back: "/orders",
      draft: "orders",
      submit: L("Send", "Envoyer"),
      done: L("Sent", "Envoyée"),
      to: "/orders",
      steps: [
        { key: "who", label: L("Who", "Qui"), description: L("The client", "Le client"), fields: [{ name: "client", type: "text", required: true }, { name: "company", type: "text", when: "values.client !== ''" }] },
        { key: "what", label: L("What", "Quoi"), when: "values.client", blocks: [{ kind: "text", text: L("Nearly there", "Presque fini") }] },
      ],
    },
    {
      kind: "settings",
      key: "settings",
      model: "shop",
      sections: [
        { key: "mail", label: L("Messages"), needs: "settings", fields: [{ name: "sender", type: "text", help: L("Who writes", "Qui écrit") }, { name: "tone", type: "enum", options: ["warm", "short"], readonly: true }, { name: "place", type: "text", tag: "shop-place" }, { name: "secret", type: "text", sensitive: true }] },
      ],
    },
    { kind: "zone", key: "end" },
  ],
  aside: [{ kind: "text", key: "note", text: L("Note") }],
};

/** What is put in place of each value of the page, by what it was. */
export const spoils = (value: unknown): unknown[] => {
  if (typeof value === "string") return ["", 7, "a b", null];
  if (typeof value === "boolean" || typeof value === "number") return ["x", null];
  if (Array.isArray(value)) return [[], {}, null, [3]];
  return [[], {}, null, "x"];
};

const list = (more: object = {}) => ({ kind: "list", key: "orders", spec: { model: "order", columns: [{ field: "number" }, { field: "client" }] }, ...more });
const page = { blocks: [{ kind: "text", key: "a", text: L("A") }, { kind: "text", key: "b", text: L("B") }, list({ actions: [{ key: "print", label: L("Print") }] })] };
const text = (key: string) => ({ kind: "text", key, text: L(key) });
const action = (key: string) => ({ key, label: L(key) });

/** What another part changes: of a page, or of one block of a template when it has no `blocks`. */
export const changes: [name: string, on: object, changes: PageChange[]][] = [
  ["a block goes at the end", page, [{ add: "block", value: text("c") }]],
  ["a block goes before another", page, [{ add: "block", value: text("c"), before: "b" }]],
  ["a block goes after another", page, [{ add: "block", value: text("c"), after: "a" }]],
  ["a block goes in a place of a list", page, [{ add: "block", value: text("c"), into: "orders", place: "before" }]],
  ["a block goes in a zone", { blocks: [{ kind: "zone", key: "z" }] }, [{ add: "block", value: text("c"), into: "z" }]],
  ["a block goes beside the page", page, [{ add: "block", value: text("c"), place: "aside" }]],
  ["a column goes after another", page, [{ add: "column", value: { field: "city" }, after: "number" }]],
  ["a column goes away", page, [{ remove: "column", key: "client" }]],
  ["a column gets a label", page, [{ set: "column", key: "client", value: { label: L("Buyer") } }]],
  ["a cell comes", { blocks: [{ kind: "dashboard", key: "d", spec: { model: "o", cells: [] } }] }, [{ add: "cell", value: { key: "n", kind: "count", x: 0, y: 0, w: 1, h: 1 } }]],
  ["an action comes to a list", page, [{ add: "action", value: action("stamp"), into: "orders", before: "print" }]],
  ["an action comes to the page", page, [{ add: "action", value: action("stamp") }]],
  ["an action comes to a menu", page, [{ add: "action", value: action("stamp"), into: "orders", place: "menu" }]],
  ["a tab comes to a record", { blocks: [{ kind: "record", key: "r", model: "o" }] }, [{ add: "tab", value: { key: "t", label: L("T"), blocks: [text("c")] } }]],
  ["a tab comes to the record a list opens", { blocks: [list({ record: { status: "status" } })] }, [{ add: "tab", value: { key: "t", label: L("T"), blocks: [text("c")] }, into: "orders" }]],
  ["a field comes to a section", { blocks: [{ kind: "settings", key: "s", model: "o", sections: [{ key: "one", label: L("One"), fields: [{ name: "x", type: "text" }] }] }] }, [{ add: "field", value: { name: "y", type: "text" }, before: "x" }]],
  ["a block moves", page, [{ move: "block", key: "b", before: "a" }]],
  ["a block moves into another", page, [{ move: "block", key: "a", into: "orders" }]],
  ["properties are set and taken away", page, [{ set: "block", key: "orders", value: { export: true, search: ["number"], spec: null } }]],
  ["the page gets a title", page, [{ set: "page", value: { label: L("Orders") } }]],
  ["several follow each other", page, [{ add: "block", value: text("c") }, { add: "block", value: text("d"), before: "c" }, { remove: "block", key: "a" }]],
  ["one block of a template gets a column", list(), [{ add: "column", value: { field: "city" } }, { add: "block", value: text("c") }, { add: "action", value: action("stamp") }]],
  ["one block of a template is named by its key", list(), [{ add: "block", value: text("c"), into: "orders", place: "before" }]],
  ["a name that is not there", page, [{ remove: "block", key: "ordres" }]],
  ["a name close to another", page, [{ remove: "column", key: "cliant" }]],
  ["a place that is not there", page, [{ add: "block", value: text("c"), into: "order" }]],
  ["a place that takes no such part", page, [{ add: "tab", value: { key: "t", label: L("T"), blocks: [text("c")] }, into: "a" }]],
  ["no place at all", page, [{ add: "step", value: { key: "t", label: L("T") } }]],
  ["a key taken", page, [{ add: "block", value: text("a") }]],
  ["a key taken by a tab", { blocks: [{ kind: "tabs", tabs: [{ key: "a", label: L("A"), blocks: [text("b")] }] }] }, [{ add: "block", value: text("a") }]],
  ["a column taken", page, [{ add: "column", value: { field: "client" } }]],
  ["two lists hold the column", { blocks: [list(), { ...list(), key: "others" }] }, [{ remove: "column", key: "client" }]],
  ["two lists could take it", { blocks: [list(), { ...list(), key: "others" }] }, [{ add: "column", value: { field: "city" } }]],
  ["one of two lists is named", { blocks: [list(), { ...list(), key: "others" }] }, [{ remove: "column", key: "client", into: "others" }]],
  ["two verbs", page, [{ add: "block", remove: "block", value: text("c") }]],
  ["no verb", page, [{ key: "a" }]],
  ["an unknown part", page, [{ remove: "row", key: "a" }]],
  ["nothing to add", page, [{ add: "block" }]],
  ["something without a name", page, [{ add: "block", value: { kind: "text", text: L("x") } }]],
  ["a key given to add", page, [{ add: "block", key: "c", value: text("c") }]],
  ["nothing to remove", page, [{ remove: "block" }]],
  ["a removal that goes somewhere", page, [{ remove: "block", key: "a", before: "b" }]],
  ["a move that goes nowhere", page, [{ move: "block", key: "a" }]],
  ["a move with a value", page, [{ move: "block", key: "a", before: "b", value: {} }]],
  ["before and after", page, [{ add: "block", value: text("c"), before: "a", after: "b" }]],
  ["a set that moves", page, [{ set: "block", key: "a", value: {}, before: "b" }]],
  ["a set without a value", page, [{ set: "block", key: "a" }]],
  ["a set that renames", page, [{ set: "block", key: "a", value: { key: "z" } }]],
  ["a set that changes the kind", page, [{ set: "block", key: "a", value: { kind: "link" } }]],
  ["a set of a list of parts", page, [{ set: "block", key: "orders", value: { actions: [] } }]],
  ["the page taken away", page, [{ remove: "page" }]],
  ["the page set by a key", page, [{ set: "page", key: "a", value: {} }]],
  ["a page left without blocks", { blocks: [text("a")] }, [{ remove: "block", key: "a" }]],
  ["a part that is none", page, [{ add: "block", value: { kind: "text", key: "c" } }]],
  ["the second is wrong", page, [{ remove: "block", key: "a" }, { remove: "block", key: "a" }]],
];
