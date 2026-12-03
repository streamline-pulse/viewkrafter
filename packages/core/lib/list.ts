import { formatLocale, labelOf, wordsFor } from "./i18n.js";
import type { ColumnFormat, FieldMeta, ListSpec, ModelMeta, QueryDescriptor, QueryFilter } from "./types.js";

export const DEFAULT_PAGE_SIZE = 50;

export interface Column {
  field: string;
  label: string;
  format: ColumnFormat;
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

/** The query of a page of a list: its fixed filters with a value, its order, its page size. */
export function listQuery(
  model: string,
  spec?: ListSpec | null,
  options: { page?: number; filters?: QueryFilter[] } = {},
): QueryDescriptor {
  const size = spec?.pagination?.size ?? DEFAULT_PAGE_SIZE;
  const fixed = (spec?.filters ?? [])
    .filter((f) => !needsValue(f) || f.value !== undefined)
    .map(({ field, operator, value }) => (needsValue({ field, operator }) ? { field, operator, value } : { field, operator }));
  const filters = [...fixed, ...(options.filters ?? [])];
  const page = Math.max(0, options.page ?? 0);
  return {
    source: model,
    ...(filters.length ? { filters } : {}),
    order_by: spec?.default_order ?? [],
    limit: size,
    ...(page > 0 ? { offset: page * size } : {}),
  };
}
