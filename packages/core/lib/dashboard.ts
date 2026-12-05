import { formatLocale, labelOf, wordsFor } from "./i18n.js";
import { fieldOf, shownValue } from "./list.js";
import type { DashboardCell, DashboardPeriod, FigureFormat, ModelMeta, QueryDescriptor, QueryFilter, Row } from "./types.js";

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

const UNITS: [number, "day" | "hour" | "minute" | "second"][] = [
  [86400, "day"],
  [3600, "hour"],
  [60, "minute"],
  [1, "second"],
];

/** A duration given in seconds, in its two largest units: `3 j 4 h`, `12 min`. */
export function durationText(seconds: number, locale?: string): string {
  const units = wordsFor(locale).units;
  const sign = seconds < 0 ? "-" : "";
  let rest = Math.round(Math.abs(seconds));
  if (rest === 0) return `0 ${units.second}`;
  const parts: string[] = [];
  for (const [size, unit] of UNITS) {
    const count = Math.floor(rest / size);
    if (count > 0 && parts.length < 2) parts.push(`${count.toLocaleString(formatLocale(locale))} ${units[unit]}`);
    else if (parts.length) break;
    rest -= count * size;
  }
  return sign + parts.join(" ");
}

/** A figure as its cell reads it: a number, a duration in seconds, or an amount. */
export function figureText(
  n: number,
  format: FigureFormat | undefined,
  options: { decimals?: boolean; currency?: string; locale?: string } = {},
): string {
  const tag = formatLocale(options.locale);
  if (format === "duration") return durationText(n, options.locale);
  if (format === "money") {
    if (options.currency) {
      try {
        return n.toLocaleString(tag, { style: "currency", currency: options.currency });
      } catch {
        return `${n.toLocaleString(tag, { maximumFractionDigits: 2 })} ${options.currency}`;
      }
    }
    return n.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return n.toLocaleString(tag, options.decimals ? { maximumFractionDigits: 2 } : undefined);
}

const numberOf = (n: unknown) => {
  const number = typeof n === "number" ? n : Number(n ?? 0);
  return Number.isFinite(number) ? number : 0;
};

function figureOf(meta: ModelMeta | null, cell: DashboardCell, agg: string, field: string | undefined, n: unknown, locale?: string): string {
  const type = meta ? fieldOf(meta, field)?.type : undefined;
  const decimals = agg === "avg" || type === "money" || type === "float";
  return figureText(numberOf(n), cell.format, { decimals, currency: cell.currency, locale });
}

/** The number a figure cell computed. */
export const cellNumber = (rows: Row[]): number => numberOf(rows[0]?.n);

/** The single figure of a count, a sum, an average, a minimum or a maximum. */
export function cellFigure(meta: ModelMeta | null, cell: DashboardCell, rows: Row[], locale?: string): string {
  return figureOf(meta, cell, cell.kind, cell.field, rows[0]?.n, locale);
}

const day = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/**
 * The filters of a period on its field: its `days` up to today included, or,
 * `shift` periods back, the same number of days before them.
 */
export function periodFilters(period: DashboardPeriod | undefined, today = new Date(), shift = 0): QueryFilter[] {
  if (!period) return [];
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1 - shift * period.days);
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - period.days);
  return [
    { field: period.field, operator: "gte", value: day(start) },
    { field: period.field, operator: "lt", value: day(end) },
  ];
}

export interface Delta {
  /** The change against the earlier figure, as a share of it. */
  part: number;
  /** The change as shown: `+12,5 %`. */
  text: string;
}

/** How a figure moved since the period before; nothing when there was nothing to compare with. */
export function deltaOf(current: number, previous: number, locale?: string): Delta | null {
  if (!Number.isFinite(previous) || previous === 0) return null;
  const part = (current - previous) / Math.abs(previous);
  const text = part.toLocaleString(formatLocale(locale), {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  return { part, text };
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
      figure: figureOf(meta, cell, measure.agg, measure.field, numbers[i], locale),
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

const round = (n: number) => Math.round(n * 10000) / 10000 || 0;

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

/** The slices of a ring, its hole `inner` of the radius, one per share that weighs something. */
export function ringSlices(shares: Share[], inner = 0.6): Slice[] {
  const at = (turn: number, r: number) => {
    const angle = turn * 2 * Math.PI;
    return `${round(Math.sin(angle) * r)} ${round(-Math.cos(angle) * r)}`;
  };
  let start = 0;
  return shares
    .filter((share) => share.part > 0)
    .map((share) => {
      const end = start + share.part;
      const d =
        share.part >= 0.9999
          ? `M 0 -1 A 1 1 0 1 1 0 1 A 1 1 0 1 1 0 -1 Z M 0 ${-inner} A ${inner} ${inner} 0 1 0 0 ${inner} A ${inner} ${inner} 0 1 0 0 ${-inner} Z`
          : `M ${at(start, 1)} A 1 1 0 ${share.part > 0.5 ? 1 : 0} 1 ${at(end, 1)} L ${at(end, inner)} A ${inner} ${inner} 0 ${share.part > 0.5 ? 1 : 0} 0 ${at(start, inner)} Z`;
      start = end;
      return { share, d };
    });
}

/** The corners of a radar of radius 1, one axis per share from the top, clockwise, each at its scale. */
export function radarPoints(shares: Share[]): { x: number; y: number; axisX: number; axisY: number; share: Share }[] {
  return shares.map((share, i) => {
    const angle = (i / Math.max(shares.length, 1)) * 2 * Math.PI;
    const axisX = round(Math.sin(angle));
    const axisY = round(-Math.cos(angle));
    return { x: round(axisX * share.scale), y: round(axisY * share.scale), axisX, axisY, share };
  });
}

/** The CSS grid placement of a cell. */
export function cellArea(cell: DashboardCell): { gridColumn: string; gridRow: string } {
  return { gridColumn: `${cell.x + 1} / span ${cell.w}`, gridRow: `${cell.y + 1} / span ${cell.h}` };
}
