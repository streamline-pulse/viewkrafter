import { labelOf, wordsFor } from "./i18n.js";
import { fieldOf } from "./list.js";
import type { KanbanSpec, ModelMeta, Row } from "./types.js";

/** The key of the column of the rows without a value. */
export const NO_VALUE = "__none__";

export interface BoardColumn {
  value: string;
  label: string;
  rows: Row[];
}

const keyOf = (value: unknown) => (value === null || value === undefined || value === "" ? NO_VALUE : String(value));

/** One column per choice of the `group_by` field, then the values met in the rows, then the rows without a value. */
export function boardColumns(meta: ModelMeta, spec: KanbanSpec, rows: Row[], locale?: string): BoardColumn[] {
  const field = fieldOf(meta, spec.group_by);
  const columns = new Map<string, BoardColumn>();
  for (const option of field?.options ?? []) {
    const value = typeof option === "string" ? option : option.value;
    const label = typeof option === "string" ? option : labelOf(option.label, locale, option.value);
    columns.set(value, { value, label, rows: [] });
  }
  for (const row of rows) {
    const key = keyOf(row[spec.group_by]);
    if (!columns.has(key) && key !== NO_VALUE) columns.set(key, { value: key, label: key, rows: [] });
    if (key === NO_VALUE && !columns.has(NO_VALUE))
      columns.set(NO_VALUE, { value: NO_VALUE, label: wordsFor(locale).none, rows: [] });
    columns.get(key)!.rows.push(row);
  }
  const none = columns.get(NO_VALUE);
  if (none) {
    columns.delete(NO_VALUE);
    columns.set(NO_VALUE, none);
  }
  return [...columns.values()];
}

/** The value a card takes when dropped on a column, or `undefined` when it does not move. */
export function moveValue(spec: KanbanSpec, row: Row, column: string): string | null | undefined {
  if (keyOf(row[spec.group_by]) === column) return undefined;
  return column === NO_VALUE ? null : column;
}
