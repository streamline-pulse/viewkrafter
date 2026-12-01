import { formatLocale, labelOf, wordsFor } from "./i18n.js";
import { fieldOf, shownValue } from "./list.js";
import type { DashboardCell, ModelMeta, QueryDescriptor, QueryFilter, Row } from "./types.js";

function filtersOf(cell: DashboardCell): QueryFilter[] {
  return cell.filter ? [{ field: cell.filter.field, operator: "eq", value: cell.filter.value }] : [];
}

/** The query that feeds a cell. */
export function cellQuery(model: string, cell: DashboardCell, recentField = "created_at"): QueryDescriptor {
  const filters = filtersOf(cell);
  const base = { source: model, ...(filters.length ? { filters } : {}) };
  switch (cell.kind) {
    case "count":
      return { ...base, select: ["count(*) as n"] };
    case "sum":
    case "avg":
      return { ...base, select: [`${cell.kind}(${cell.field}) as n`] };
    case "breakdown":
      return { ...base, select: [cell.field!, "count(*) as n"], group_by: [cell.field!] };
    default:
      return { ...base, order_by: [{ field: recentField, dir: "desc" }], limit: 5 };
  }
}

/** The title of a cell: its label, or what it computes. */
export function cellTitle(meta: ModelMeta | null, cell: DashboardCell, locale?: string): string {
  const field = meta ? fieldOf(meta, cell.field) : undefined;
  const kind = wordsFor(locale).kinds[cell.kind] ?? cell.kind;
  const fallback = field ? `${kind} · ${labelOf(field.label, locale, field.name)}` : kind;
  return labelOf(cell.label ?? undefined, locale, fallback);
}

/** The single figure of a count, a sum or an average. */
export function cellFigure(meta: ModelMeta | null, cell: DashboardCell, rows: Row[], locale?: string): string {
  const n = rows[0]?.n;
  const number = typeof n === "number" ? n : Number(n ?? 0);
  const type = meta ? fieldOf(meta, cell.field)?.type : undefined;
  const decimals = cell.kind === "avg" || type === "money" || type === "float";
  return number.toLocaleString(formatLocale(locale), decimals ? { maximumFractionDigits: 2 } : undefined);
}

export interface Share {
  value: unknown;
  label: string;
  count: number;
  /** Between 0 and 1. */
  part: number;
}

/** The rows of a breakdown as shares of the total. */
export function cellShares(meta: ModelMeta | null, cell: DashboardCell, rows: Row[], locale?: string): Share[] {
  const total = rows.reduce((sum, r) => sum + Number(r.n ?? 0), 0) || 1;
  return rows.map((row) => {
    const value = row[cell.field!];
    const empty = value === null || value === undefined || value === "";
    return {
      value,
      label: empty ? wordsFor(locale).none : meta ? shownValue(meta, row, cell.field, locale) : String(value),
      count: Number(row.n ?? 0),
      part: Number(row.n ?? 0) / total,
    };
  });
}

/** The CSS grid placement of a cell. */
export function cellArea(cell: DashboardCell): { gridColumn: string; gridRow: string } {
  return { gridColumn: `${cell.x + 1} / span ${cell.w}`, gridRow: `${cell.y + 1} / span ${cell.h}` };
}
