import { formatLocale, labelOf, wordsFor } from "./i18n.js";
import type {
  ColumnFormat,
  DataSource,
  FieldMeta,
  Label,
  ListAction,
  ListSpec,
  ModelMeta,
  OrderDir,
  OrderTerm,
  DataSource,
  QueryDescriptor,
  QueryFilter,
  QueryResult,
  Row,
  RowKey,
  Selectable,
} from "./types.js";

export const DEFAULT_PAGE_SIZE = 50;

export interface Column {
  field: string;
  label: string;
  format: ColumnFormat;
  sortable?: boolean;
}

export function formatOf(type: string | undefined): ColumnFormat {
  switch (type) {
    case "date":
    case "datetime":
    case "boolean":
      return type;
    case "integer":
    case "float":
    case "number":
    case "money":
      return "number";
    default:
      return "text";
  }
}

export const fieldOf = (meta: ModelMeta, name: string | undefined): FieldMeta | undefined =>
  name === undefined ? undefined : meta.fields.find((f) => f.name === name);

/** The columns to show: the spec's, or every field of the model; never a sensitive field. */
export function columnsOf(meta: ModelMeta, spec?: ListSpec | null, locale?: string): Column[] {
  const sensitive = new Set(meta.fields.filter((f) => f.sensitive).map((f) => f.name));
  if (!spec) {
    return meta.fields
      .filter((f) => !sensitive.has(f.name))
      .map((f) => ({ field: f.name, label: labelOf(f.label, locale, f.name), format: formatOf(f.type) }));
  }
  return spec.columns
    .filter((c) => !sensitive.has(c.field))
    .map((c) => {
      const field = fieldOf(meta, c.field);
      return {
        field: c.field,
        label: labelOf(c.label ?? field?.label, locale, c.field),
        format: c.format ?? formatOf(field?.type),
        ...(c.sortable === undefined ? {} : { sortable: c.sortable }),
      };
    });
}

export function formatValue(value: unknown, format: ColumnFormat, locale?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const tag = formatLocale(locale);
  switch (format) {
    case "boolean":
      return value ? wordsFor(locale).yes : wordsFor(locale).no;
    case "date": {
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(tag);
    }
    case "datetime": {
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(tag);
    }
    case "number":
      return typeof value === "number" ? value.toLocaleString(tag) : String(value);
    default:
      return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}

/** The value of a field of a row, formatted after the field's type. */
export function shownValue(meta: ModelMeta, row: Record<string, unknown>, name: string | undefined, locale?: string) {
  if (!name) return "";
  const field = fieldOf(meta, name);
  const value = row[name];
  const option = field?.options?.find((o) => typeof o === "object" && o.value === value);
  if (typeof option === "object" && option.label) return labelOf(option.label, locale, String(value));
  return formatValue(value, formatOf(field?.type), locale);
}

const needsValue = (filter: QueryFilter) => filter.operator !== "is_null" && filter.operator !== "not_null";

function listFilters(spec?: ListSpec | null, extra: QueryFilter[] = []): QueryFilter[] {
  const fixed = (spec?.filters ?? [])
    .filter((f) => !needsValue(f) || f.value !== undefined)
    .map(({ field, operator, value }) => (needsValue({ field, operator }) ? { field, operator, value } : { field, operator }));
  return [...fixed, ...extra];
}

/**
 * The query of a page of a list: its fixed filters with a value, its order (the
 * one the person chose, else the spec's), its page size (the host's, else the spec's).
 */
export function listQuery(
  model: string,
  spec?: ListSpec | null,
  options: { page?: number; size?: number; filters?: QueryFilter[]; order?: OrderTerm[] } = {},
): QueryDescriptor {
  const size = options.size ?? spec?.pagination?.size ?? DEFAULT_PAGE_SIZE;
  const filters = listFilters(spec, options.filters);
  const page = Math.max(0, options.page ?? 0);
  return {
    source: model,
    ...(filters.length ? { filters } : {}),
    order_by: options.order ?? spec?.default_order ?? [],
    limit: size,
    ...(page > 0 ? { offset: page * size } : {}),
  };
}

/** The query counting every record of a list, under the same filters as its pages. */
export function countQuery(model: string, spec?: ListSpec | null, filters?: QueryFilter[]): QueryDescriptor {
  const all = listFilters(spec, filters);
  return { source: model, ...(all.length ? { filters: all } : {}), select: ["count(*) as n"] };
}

/** The same query under what the person looks for in `fields`, as its source can read it. */
export function searchedQuery(query: QueryDescriptor, source: Pick<DataSource, "searches">, fields: readonly string[] | undefined, typed: string): QueryDescriptor {
  const text = typed.trim();
  if (!text || !fields?.length) return query;
  if (source.searches) return { ...query, search: { text, fields: [...fields] } };
  return { ...query, filters: [...(query.filters ?? []), { field: fields[0], operator: "contains", value: text }] };
}

/** The number a count query answers. */
export function countOf(result: QueryResult): number | undefined {
  const n = Number(result.items[0]?.n);
  return Number.isFinite(n) ? n : undefined;
}

export const keyOf = (row: Row, key: RowKey = "id"): string =>
  typeof key === "function" ? key(row) : String(row[key] ?? "");

/** The keys selected once `key` is toggled: alone in a single selection, added or removed in a multiple one. */
export function toggleSelection(selected: string[], key: string, mode: Selectable): string[] {
  if (mode === "none") return selected;
  const on = selected.includes(key);
  if (mode === "single") return on ? [] : [key];
  return on ? selected.filter((k) => k !== key) : [...selected, key];
}

/** How much of a page is selected. */
export function selectionState(selected: string[], keys: string[]): "none" | "some" | "all" {
  const chosen = keys.filter((k) => selected.includes(k)).length;
  if (chosen === 0) return "none";
  return chosen === keys.length ? "all" : "some";
}

/** Every record of the page selected, or none of them when they all were. */
export function toggleAll(selected: string[], keys: string[]): string[] {
  if (selectionState(selected, keys) === "all") return selected.filter((k) => !keys.includes(k));
  return [...selected, ...keys.filter((k) => !selected.includes(k))];
}

export const isSortable = (column: Column, all = false): boolean => column.sortable ?? all;

/** The direction a list is sorted by a field, when it is its first order term. */
export function sortDirOf(order: OrderTerm[] | undefined, field: string): OrderDir | undefined {
  const first = order?.[0];
  return first?.field === field ? first.dir : undefined;
}

/** The order once a header is clicked: by that field ascending, or the other way when it already sorts the list. */
export function nextOrder(order: OrderTerm[] | undefined, field: string): OrderTerm[] {
  const dir = sortDirOf(order, field);
  return [{ field, dir: dir === "asc" ? "desc" : "asc" }];
}

const isBlank = (v: unknown) => v === null || v === undefined || v === "";

function compareValues(a: unknown, b: unknown, locale?: string): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), formatLocale(locale), { numeric: true, sensitivity: "base" });
}

/** Rows given to a list, in an order: blanks last whichever the direction. */
export function sortRows(rows: Row[], order: OrderTerm[] | undefined, locale?: string): Row[] {
  if (!order?.length) return rows;
  return [...rows].sort((x, y) => {
    for (const { field, dir } of order) {
      const a = x[field];
      const b = y[field];
      if (isBlank(a) || isBlank(b)) {
        if (isBlank(a) !== isBlank(b)) return isBlank(a) ? 1 : -1;
        continue;
      }
      const c = compareValues(a, b, locale);
      if (c !== 0) return dir === "desc" ? -c : c;
    }
    return 0;
  });
}

/** The menu of a record: the actions that apply to it, the destructive ones last. */
export function actionsFor(actions: ListAction[] | undefined, row: Row): ListAction[] {
  const own = (actions ?? []).filter((a) => !a.when || a.when(row));
  return [...own.filter((a) => !a.danger), ...own.filter((a) => a.danger)];
}

/** A filter a list offers on one field: its choices, or the values of the given rows. */
export interface ListFacet {
  field: string;
  label?: Label | string;
  options?: { value: string; label?: Label | string }[];
}

export interface FacetOption {
  value: string;
  label: string;
  /** The records left with this value under the other filters, when the rows are given. */
  count?: number;
}

const folded = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** The text of a value as a search matches it. */
const searchText = (value: unknown): string => (value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value));

/** Whether a record holds every word of `text` in one of `fields`, ignoring case and accents. */
export function matchesSearch(row: Row, fields: string[], text: string): boolean {
  const words = folded(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = folded(fields.map((f) => searchText(row[f])).join(" "));
  return words.every((w) => hay.includes(w));
}

/** Whether a record has the value chosen for each facet; an empty choice keeps every record. */
export function matchesFacets(row: Row, chosen: Record<string, string>): boolean {
  return Object.entries(chosen).every(([field, value]) => value === "" || searchText(row[field]) === value);
}

/**
 * The choices of a facet with their counts among `rows`, which already pass the other
 * filters; without set choices, the values found in `every` row, else in `rows`.
 */
export function facetOptions(facet: ListFacet, rows: Row[] | undefined, locale?: string, every?: Row[]): FacetOption[] {
  const named = (label: Label | string | undefined, value: string) =>
    typeof label === "string" ? label : label ? labelOf(label, locale, value) : value;
  const counts = new Map<string, number>();
  for (const row of rows ?? []) {
    const value = searchText(row[facet.field]);
    if (value !== "") counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  if (facet.options) {
    return facet.options.map((o) => ({ value: o.value, label: named(o.label, o.value), count: rows ? (counts.get(o.value) ?? 0) : undefined }));
  }
  const values = new Set(counts.keys());
  for (const row of every ?? []) {
    const value = searchText(row[facet.field]);
    if (value !== "") values.add(value);
  }
  return [...values]
    .sort((a, b) => a.localeCompare(b, formatLocale(locale)))
    .map((value) => ({ value, label: value, count: rows ? (counts.get(value) ?? 0) : undefined }));
}

/** The records of a page in words, "11–20 of 42", or `undefined` when the total is unknown. */
export function rangeText(page: number, size: number, shown: number, total: number | undefined, locale?: string): string | undefined {
  if (total === undefined) return undefined;
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min(total, page * size + shown);
  const n = (v: number) => v.toLocaleString(formatLocale(locale));
  return wordsFor(locale).range.replace("{from}", n(from)).replace("{to}", n(to)).replace("{n}", n(total));
}

/** The index of the last page, when the total is known. */
export const lastPage = (total: number, size: number): number => Math.max(0, Math.ceil(total / size) - 1);

export function sameOrder(a: OrderTerm[] | undefined, b: OrderTerm[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((t, i) => t.field === b[i].field && t.dir === b[i].dir);
}

/** The most records an export reads. */
export const EXPORT_LIMIT = 10000;
const EXPORT_PAGE = 200;

export type ExportFormat = "csv" | "json";

/**
 * Every record of a list under its filters and order, page after page, at most
 * `limit`: a page shorter than asked ends it only when the source gives no total,
 * as a route may answer fewer than asked.
 */
export async function allRows(
  source: DataSource,
  model: string,
  spec?: ListSpec | null,
  options: { filters?: QueryFilter[]; order?: OrderTerm[]; limit?: number } = {},
): Promise<Row[]> {
  const limit = options.limit ?? EXPORT_LIMIT;
  const rows: Row[] = [];
  for (;;) {
    const size = Math.min(EXPORT_PAGE, limit - rows.length);
    if (size <= 0) break;
    const query = { ...listQuery(model, spec, { size, filters: options.filters, order: options.order }), offset: rows.length };
    const page = await source.query(query);
    rows.push(...page.items.slice(0, size));
    if (page.items.length === 0) break;
    if (page.total !== undefined ? rows.length >= page.total : page.items.length < size) break;
  }
  return rows;
}

const quoted = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/**
 * Records as a file: CSV of the shown values under the columns' labels, opened
 * as is by spreadsheets, or JSON of the values of the columns.
 */
export function exportText(rows: Row[], columns: Column[], format: ExportFormat, locale?: string): string {
  if (format === "json") {
    return JSON.stringify(
      rows.map((row) => Object.fromEntries(columns.map((c) => [c.field, row[c.field] ?? null]))),
      null,
      2,
    );
  }
  const shown = (row: Row, c: Column) => {
    const value = row[c.field];
    return value === null || value === undefined || value === "" ? "" : formatValue(value, c.format, locale);
  };
  const lines = [columns.map((c) => quoted(c.label)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => quoted(shown(row, c))).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
