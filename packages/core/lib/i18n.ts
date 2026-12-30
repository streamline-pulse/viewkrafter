import type { Label } from "./types.js";

export const DEFAULT_LOCALE = "fr";

/** The words the views write themselves; data labels come from the specs. */
export interface Words {
  empty: string;
  none: string;
  yes: string;
  no: string;
  loading: string;
  save: string;
  cancel: string;
  saving: string;
  previous: string;
  next: string;
  /** A dashboard without a cell. */
  noCells: string;
  selectAll: string;
  selectRow: string;
  /** The total of a list: `{n}` is the number of records. */
  oneRecord: string;
  records: string;
  table: string;
  grid: string;
  compact: string;
  actions: string;
  /** The buttons saving the records of a list as a file. */
  export: string;
  /** The search box of a list. */
  search: string;
  /** No record under the search and the filters the person chose. */
  emptyFiltered: string;
  clearFilters: string;
  /** A filter of a list left open. */
  allValues: string;
  /** The menu showing or hiding the columns of a list. */
  columns: string;
  perPage: string;
  /** The records a page shows: `{from}`, `{to}` and `{n}`. */
  range: string;
  first: string;
  last: string;
  retry: string;
  /** The short units of a duration. */
  units: { day: string; hour: string; minute: string; second: string };
  /** The figure of the period before, under a figure: `{v}` is its value. */
  before: string;
  /** The choice of a common period: `{n}` days. */
  lastDays: string;
  period: string;
  kinds: Record<string, string>;
}

const WORDS: Record<string, Words> = {
  fr: {
    empty: "Aucun enregistrement.",
    none: "Sans valeur",
    yes: "Oui",
    no: "Non",
    loading: "…",
    save: "Enregistrer",
    cancel: "Annuler",
    saving: "Enregistrement…",
    previous: "Précédent",
    next: "Suivant",
    noCells: "Ce tableau n’a pas encore de cellule.",
    selectAll: "Tout sélectionner",
    selectRow: "Sélectionner",
    oneRecord: "1 enregistrement",
    records: "{n} enregistrements",
    table: "Tableau",
    grid: "Grille",
    compact: "Compact",
    actions: "Actions",
    export: "Exporter",
    search: "Rechercher…",
    emptyFiltered: "Aucun résultat pour cette recherche ou ces filtres.",
    clearFilters: "Réinitialiser les filtres",
    allValues: "Tous",
    columns: "Colonnes",
    perPage: "Par page",
    range: "{from}–{to} sur {n}",
    first: "Première page",
    last: "Dernière page",
    retry: "Réessayer",
    units: { day: "j", hour: "h", minute: "min", second: "s" },
    before: "période précédente : {v}",
    lastDays: "{n} derniers jours",
    period: "Période",
    kinds: {
      count: "Nombre",
      sum: "Total",
      avg: "Moyenne",
      min: "Minimum",
      max: "Maximum",
      breakdown: "Répartition",
      records: "Dernières fiches",
      text: "Texte",
    },
  },
  en: {
    empty: "No records.",
    none: "No value",
    yes: "Yes",
    no: "No",
    loading: "…",
    save: "Save",
    cancel: "Cancel",
    saving: "Saving…",
    previous: "Previous",
    next: "Next",
    noCells: "This dashboard has no cell yet.",
    selectAll: "Select all",
    selectRow: "Select",
    oneRecord: "1 record",
    records: "{n} records",
    table: "Table",
    grid: "Grid",
    compact: "Compact",
    actions: "Actions",
    export: "Export",
    search: "Search…",
    emptyFiltered: "No result for this search or these filters.",
    clearFilters: "Reset filters",
    allValues: "All",
    columns: "Columns",
    perPage: "Per page",
    range: "{from}–{to} of {n}",
    first: "First page",
    last: "Last page",
    retry: "Retry",
    units: { day: "d", hour: "h", minute: "min", second: "s" },
    before: "previous period: {v}",
    lastDays: "last {n} days",
    period: "Period",
    kinds: {
      count: "Count",
      sum: "Total",
      avg: "Average",
      min: "Minimum",
      max: "Maximum",
      breakdown: "Breakdown",
      records: "Latest records",
      text: "Text",
    },
  },
};

const language = (locale?: string) => (locale ?? DEFAULT_LOCALE).toLowerCase().split(/[-_]/)[0];

/** Adds or overrides the words of a locale. */
export function registerWords(locale: string, words: Partial<Words>): void {
  const base = WORDS[language(locale)] ?? WORDS.en;
  WORDS[language(locale)] = { ...base, ...words, kinds: { ...base.kinds, ...(words.kinds ?? {}) } };
}

export function wordsFor(locale?: string): Words {
  return WORDS[language(locale)] ?? WORDS.en;
}

/** The total of a list in words: "1 record", "12 records". */
export function totalText(total: number, locale?: string): string {
  const words = wordsFor(locale);
  return total === 1 ? words.oneRecord : words.records.replace("{n}", total.toLocaleString(formatLocale(locale)));
}

/** The text of a label in a locale, then in French or English, then any, then the fallback. */
export function labelOf(label: Label | string | null | undefined, locale?: string, fallback = ""): string {
  if (!label) return fallback;
  // Written in one language, by code.
  if (typeof label === "string") return label;
  const wanted = language(locale);
  return (
    label[locale ?? ""] ??
    label[wanted] ??
    label[DEFAULT_LOCALE] ??
    label.en ??
    Object.values(label).find((text) => typeof text === "string" && text !== "") ??
    fallback
  );
}

/** The BCP 47 tag used to format numbers and dates. */
export function formatLocale(locale?: string): string {
  const wanted = language(locale);
  return wanted === "fr" ? "fr-FR" : wanted === "en" ? "en-GB" : (locale ?? "fr-FR");
}
