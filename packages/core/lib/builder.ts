import { edit, type SpecUpdate } from "./ops.js";
import type { CellKind, DashboardCell, DashboardPeriod, DashboardSpec, FieldMeta, ModelMeta, QueryFilter } from "./types.js";

export const CELL_KINDS: CellKind[] = ["count", "sum", "avg", "min", "max", "breakdown", "records", "text"];

const TEXT = { fr: "Texte", en: "Text" };

const NUMERIC = new Set(["integer", "float", "number", "money"]);

/**
 * The fields a kind of cell, or a measure of a breakdown, can compute on: the numbers people
 * enter for a sum, an average, a minimum or a maximum (an identifier or a computed number is
 * left out), choices or texts for a breakdown.
 */
export function fieldsFor(meta: ModelMeta, kind: string): FieldMeta[] {
  const shown = meta.fields.filter((f) => !f.sensitive);
  switch (kind) {
    case "sum":
    case "avg":
    case "min":
    case "max":
      return shown.filter((f) => NUMERIC.has(f.type) && !f.readonly);
    case "breakdown":
      return shown.filter((f) => f.type === "enum" || f.type === "boolean" || f.type === "text");
    default:
      return [];
  }
}

const MEASURED = new Set(["sum", "avg", "min", "max"]);

export const needsField = (kind: string) => MEASURED.has(kind) || kind === "breakdown";

/** The kinds of cell whose figures may read as durations or amounts. */
export const isFormatted = (kind: string) => MEASURED.has(kind) || kind === "breakdown";

const DEFAULT_SIZE: Record<string, [number, number]> = {
  count: [3, 2],
  sum: [3, 2],
  avg: [3, 2],
  min: [3, 2],
  max: [3, 2],
  breakdown: [6, 3],
  records: [6, 4],
  text: [4, 2],
};

/** The first place, row by row, where a cell of that size fits without covering another. */
export function freeSpot(cells: DashboardCell[], w: number, h: number, cols: number): { x: number; y: number } {
  const width = Math.min(w, cols);
  const covers = (x: number, y: number) =>
    cells.some((c) => x < c.x + c.w && c.x < x + width && y < c.y + c.h && c.y < y + h);
  for (let y = 0; ; y++) {
    for (let x = 0; x + width <= cols; x++) if (!covers(x, y)) return { x, y };
  }
}

const colsOf = (spec: DashboardSpec) => spec.grid?.cols ?? 12;

export function addCell(spec: DashboardSpec, kind: CellKind, meta?: ModelMeta): SpecUpdate<DashboardSpec> {
  const [w, h] = DEFAULT_SIZE[kind] ?? [3, 2];
  const field = meta && needsField(kind) ? fieldsFor(meta, kind)[0]?.name : undefined;
  return edit(spec, (draft) => {
    const at = freeSpot(draft.cells, w, h, colsOf(draft));
    draft.cells.push({
      kind,
      ...(field ? { field } : {}),
      ...(kind === "text" ? { text: { ...TEXT } } : {}),
      ...at,
      w: Math.min(w, colsOf(draft)),
      h,
    });
  });
}

export function removeCell(spec: DashboardSpec, index: number): SpecUpdate<DashboardSpec> {
  return edit(spec, (draft) => {
    draft.cells.splice(index, 1);
  });
}

/** Changes a cell; its geometry is kept inside the grid, and a field it cannot compute on is dropped. */
export function updateCell(
  spec: DashboardSpec,
  index: number,
  change: Partial<DashboardCell>,
  meta?: ModelMeta,
): SpecUpdate<DashboardSpec> {
  return edit(spec, (draft) => {
    const cell = { ...draft.cells[index], ...change };
    for (const key of Object.keys(change) as (keyof DashboardCell)[]) {
      if (change[key] === undefined) delete cell[key];
    }
    const cols = colsOf(draft);
    cell.w = Math.max(1, Math.min(Math.trunc(cell.w), cols));
    cell.h = Math.max(1, Math.trunc(cell.h));
    cell.x = Math.max(0, Math.min(Math.trunc(cell.x), cols - cell.w));
    cell.y = Math.max(0, Math.trunc(cell.y));
    if (meta && cell.field && needsField(cell.kind) && !fieldsFor(meta, cell.kind).some((f) => f.name === cell.field)) {
      const first = fieldsFor(meta, cell.kind)[0]?.name;
      if (first) cell.field = first;
      else delete cell.field;
    }
    if (meta && !cell.field && needsField(cell.kind)) {
      const first = fieldsFor(meta, cell.kind)[0]?.name;
      if (first) cell.field = first;
    }
    if (!needsField(cell.kind)) delete cell.field;
    if (cell.kind !== "breakdown") {
      delete cell.measure;
      delete cell.chart;
    } else if (cell.measure) {
      const measured = meta ? fieldsFor(meta, cell.measure.agg) : [];
      if (cell.measure.agg === "count" || (meta && measured.length === 0)) delete cell.measure;
      else if (meta && !measured.some((f) => f.name === cell.measure!.field))
        cell.measure = { agg: cell.measure.agg, field: measured[0].name };
    }
    if (cell.filters && cell.filters.length === 0) delete cell.filters;
    if (!isFormatted(cell.kind) || cell.format === "number") delete cell.format;
    if (cell.format !== "money") delete cell.currency;
    if (cell.kind === "text") {
      delete cell.filters;
      delete cell.filter;
      if (!cell.text || !Object.values(cell.text).some((t) => t.trim())) cell.text = { ...TEXT };
    } else delete cell.text;
    draft.cells[index] = cell;
  });
}

/** Sets the filters of every cell; none removes them. */
export function setFilters(spec: DashboardSpec, filters: QueryFilter[]): SpecUpdate<DashboardSpec> {
  return edit(spec, (draft) => {
    if (filters.length) draft.filters = filters;
    else delete draft.filters;
  });
}

/** Sets the common period of the cells; none removes it. */
export function setPeriod(spec: DashboardSpec, period: DashboardPeriod | undefined): SpecUpdate<DashboardSpec> {
  return edit(spec, (draft) => {
    if (period) draft.period = period;
    else delete draft.period;
  });
}

export function moveCell(spec: DashboardSpec, index: number, x: number, y: number): SpecUpdate<DashboardSpec> {
  return updateCell(spec, index, { x, y });
}

export function emptyDashboard(model?: string): DashboardSpec {
  return { ...(model ? { model } : {}), grid: { cols: 12 }, cells: [] };
}
