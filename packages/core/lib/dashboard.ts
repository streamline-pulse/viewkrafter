import { formatLocale, labelOf, wordsFor } from "./i18n.js";
import { fieldOf, shownValue } from "./list.js";
import type { DashboardCell, ModelMeta, QueryDescriptor, QueryFilter, Row } from "./types.js";

const AGGREGATES = new Set(["count", "sum", "avg", "min", "max"]);

/** The filters of a cell: the dashboard's first, then its own. */
export function cellFilters(cell: DashboardCell, scope: QueryFilter[] = []): QueryFilter[] {
  const own: QueryFilter[] = cell.filter ? [{ field: cell.filter.field, operator: "eq", value: cell.filter.value }] : [];
  return [...scope, ...own, ...(cell.filters ?? [])];
}

function measureOf(cell: DashboardCell): string {
  const measure = cell.measure;
  if (!measure || measure.agg === "count" || !measure.field) return "count(*) as n";
  return `${measure.agg}(${measure.field}) as n`;
}

/** The query that feeds a cell, narrowed by the dashboard's filters. */
export function cellQuery(
  model: string,
  cell: DashboardCell,
  recentField = "created_at",
  scope: QueryFilter[] = [],
): QueryDescriptor {
  const filters = cellFilters(cell, scope);
  const base = { source: model, ...(filters.length ? { filters } : {}) };
  if (cell.kind === "count") return { ...base, select: ["count(*) as n"] };
  if (AGGREGATES.has(cell.kind)) return { ...base, select: [`${cell.kind}(${cell.field}) as n`] };
  if (cell.kind === "breakdown") {
    const query: QueryDescriptor = { ...base, select: [cell.field!, measureOf(cell)], group_by: [cell.field!] };
    return cell.chart === "line" ? { ...query, order_by: [{ field: cell.field!, dir: "asc" }] } : query;
  }
  return { ...base, order_by: [{ field: recentField, dir: "desc" }], limit: 5 };
}

/** The title of a cell: its label, or what it computes. */
export function cellTitle(meta: ModelMeta | null, cell: DashboardCell, locale?: string): string {
  const kinds = wordsFor(locale).kinds;
  const named = (name: string | undefined) => {
    const field = meta ? fieldOf(meta, name) : undefined;
    return field ? labelOf(field.label, locale, field.name) : name;
  };
  const kind = kinds[cell.kind] ?? cell.kind;
  const group = named(cell.field);
  let fallback = group && meta && fieldOf(meta, cell.field) ? `${kind} · ${group}` : kind;
  const measure = cell.kind === "breakdown" ? cell.measure : undefined;
  if (measure && measure.agg !== "count" && measure.field) {
    fallback = `${fallback} · ${kinds[measure.agg] ?? measure.agg} ${named(measure.field)}`;
  }
  return labelOf(cell.label ?? undefined, locale, fallback);
}

function figureOf(meta: ModelMeta | null, agg: string, field: string | undefined, n: unknown, locale?: string): string {
  const number = typeof n === "number" ? n : Number(n ?? 0);
  const type = meta ? fieldOf(meta, field)?.type : undefined;
  const decimals = agg === "avg" || type === "money" || type === "float";
  return number.toLocaleString(formatLocale(locale), decimals ? { maximumFractionDigits: 2 } : undefined);
}

/** The single figure of a count, a sum, an average, a minimum or a maximum. */
export function cellFigure(meta: ModelMeta | null, cell: DashboardCell, rows: Row[], locale?: string): string {
  return figureOf(meta, cell.kind, cell.field, rows[0]?.n, locale);
}

export interface Share {
  value: unknown;
  label: string;
  /** The measure of the group: its count, or its sum, average, minimum or maximum. */
  count: number;
  /** The measure as shown, in the locale. */
  figure: string;
  /** Between 0 and 1: the share of the total. */
  part: number;
  /** Between 0 and 1: against the largest group. */
  scale: number;
}

/** The rows of a breakdown as shares of the total. */
export function cellShares(meta: ModelMeta | null, cell: DashboardCell, rows: Row[], locale?: string): Share[] {
  const measure = cell.measure?.field ? cell.measure : { agg: "count" as const, field: undefined };
  const numbers = rows.map((row) => {
    const n = Number(row.n ?? 0);
    return Number.isFinite(n) ? n : 0;
  });
  const total = numbers.reduce((sum, n) => sum + Math.abs(n), 0) || 1;
  const largest = Math.max(0, ...numbers.map(Math.abs)) || 1;
  return rows.map((row, i) => {
    const value = row[cell.field!];
    const empty = value === null || value === undefined || value === "";
    return {
      value,
      label: empty ? wordsFor(locale).none : meta ? shownValue(meta, row, cell.field, locale) : String(value),
      count: numbers[i],
      figure: figureOf(meta, measure.agg, measure.field, numbers[i], locale),
      part: Math.abs(numbers[i]) / total,
      scale: Math.abs(numbers[i]) / largest,
    };
  });
}

export interface Slice {
  share: Share;
  /** An SVG path in a box from -1 to 1, starting at the top, clockwise. */
  d: string;
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/** The slices of a pie, one per share that weighs something. */
export function pieSlices(shares: Share[]): Slice[] {
  const point = (turn: number) => {
    const angle = turn * 2 * Math.PI;
    return `${round(Math.sin(angle))} ${round(-Math.cos(angle))}`;
  };
  let start = 0;
  return shares
    .filter((share) => share.part > 0)
    .map((share) => {
      const end = start + share.part;
      const d =
        share.part >= 0.9999
          ? "M 0 -1 A 1 1 0 1 1 0 1 A 1 1 0 1 1 0 -1 Z"
          : `M 0 0 L ${point(start)} A 1 1 0 ${share.part > 0.5 ? 1 : 0} 1 ${point(end)} Z`;
      start = end;
      return { share, d };
    });
}

/** The points of a line in a `width` × `height` box, the largest measure at the top. */
export function linePoints(shares: Share[], width: number, height: number): { x: number; y: number; share: Share }[] {
  const low = Math.min(0, ...shares.map((s) => s.count));
  const high = Math.max(0, ...shares.map((s) => s.count));
  const span = high - low || 1;
  const step = shares.length > 1 ? width / (shares.length - 1) : 0;
  return shares.map((share, i) => ({
    x: round(shares.length > 1 ? i * step : width / 2),
    y: round(height - ((share.count - low) / span) * height),
    share,
  }));
}

/** The CSS grid placement of a cell. */
export function cellArea(cell: DashboardCell): { gridColumn: string; gridRow: string } {
  return { gridColumn: `${cell.x + 1} / span ${cell.w}`, gridRow: `${cell.y + 1} / span ${cell.h}` };
}
