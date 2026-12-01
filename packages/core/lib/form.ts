import { labelOf } from "./i18n.js";
import type { FieldMeta, FormSpec, ModelMeta, Row } from "./types.js";

/**
 * A FormKrafter brick, as plain JSON: ViewKrafter composes FormKrafter by spec,
 * never by import, so a form view renders in any `<fk-form-render>`.
 */
export interface FormBrick {
  type: "input" | "panel" | "output";
  id: string;
  name: string;
  dataType?: string;
  configs?: Record<string, unknown>;
  validations?: { validator: string }[];
  children?: FormBrick[];
}

export interface FormSection {
  label?: string;
  fields: FieldMeta[];
}

/** The editable fields of a model, grouped as the form view lays them out. */
export function formSections(meta: ModelMeta, spec?: FormSpec | null, locale?: string): FormSection[] {
  const editable = meta.fields.filter((f) => !f.readonly);
  if (!spec) return [{ fields: editable }];
  const byName = new Map(editable.map((f) => [f.name, f]));
  const pick = (names: string[]) => names.map((n) => byName.get(n)).filter((f): f is FieldMeta => f !== undefined);
  return spec.layout
    .map((entry): FormSection =>
      "group" in entry ? { label: labelOf(entry.group, locale), fields: pick(entry.fields) } : { fields: pick([entry.field]) },
    )
    .filter((section) => section.fields.length > 0);
}

function widgetOf(spec: FormSpec | null | undefined, name: string): string | undefined {
  for (const entry of spec?.layout ?? []) if ("field" in entry && entry.field === name) return entry.widget;
  return undefined;
}

function brickOf(field: FieldMeta, locale: string | undefined, widget?: string): FormBrick {
  const label = labelOf(field.label, locale, field.name);
  const configs: Record<string, unknown> = { key: field.name, label };
  const validations = field.required && field.type !== "boolean" ? [{ validator: "required" }] : undefined;
  const brick = (id: string, dataType: string, extra: Record<string, unknown> = {}): FormBrick => ({
    type: "input",
    id: widget ?? id,
    name: label,
    dataType,
    configs: { ...configs, ...extra },
    ...(validations ? { validations } : {}),
  });
  if (field.sensitive) return brick("password", "string");
  switch (field.type) {
    case "boolean":
      return brick("checkbox", "boolean");
    case "integer":
      return brick("number", "integer");
    case "float":
    case "number":
    case "money":
      return brick("number", "number");
    case "date":
      return brick("date", "string");
    case "datetime":
      return brick("datetime", "string");
    case "time":
      return brick("time", "string");
    case "email":
      return brick("email", "string");
    case "url":
      return brick("url", "string");
    case "longtext":
    case "json":
      return brick("textarea", "string");
    case "enum": {
      const options = (field.options ?? []).map((o) =>
        typeof o === "string" ? { value: o, label: o } : { value: o.value, label: labelOf(o.label, locale, o.value) },
      );
      return options.length ? brick("select", "string", { optionsSource: "static", options }) : brick("text", "string");
    }
    default:
      return brick("text", "string");
  }
}

/** The FormKrafter spec of a form view: one brick per field, a group per section. */
export function formSpecOf(meta: ModelMeta, spec?: FormSpec | null, locale?: string): FormBrick {
  const children = formSections(meta, spec, locale).flatMap((section): FormBrick[] => {
    const bricks = section.fields.map((f) => brickOf(f, locale, widgetOf(spec, f.name)));
    return section.label
      ? [{ type: "panel", id: "group", name: section.label, configs: { label: section.label }, children: bricks }]
      : bricks;
  });
  return { type: "panel", id: "column", name: labelOf(meta.label, locale, meta.model), children };
}

/** The values of a record as the form's inputs expect them. */
export function formData(meta: ModelMeta, record?: Row | null): Row {
  const data: Row = {};
  for (const field of meta.fields) {
    const value = record?.[field.name];
    if (value === undefined || value === null) continue;
    switch (field.type) {
      case "date":
        data[field.name] = String(value).slice(0, 10);
        break;
      case "datetime":
        data[field.name] = String(value).slice(0, 16);
        break;
      case "json":
        data[field.name] = typeof value === "string" ? value : JSON.stringify(value, null, 2);
        break;
      default:
        data[field.name] = value;
    }
  }
  return data;
}

/** The record to save: the shown fields only, empty inputs left out, numbers and JSON parsed. */
export function recordOf(meta: ModelMeta, data: Row, spec?: FormSpec | null): Row {
  const record: Row = {};
  for (const section of formSections(meta, spec)) {
    for (const field of section.fields) {
      const raw = data[field.name];
      if (raw === undefined || raw === "" || raw === null) continue;
      record[field.name] = coerce(field, raw);
    }
  }
  return record;
}

function coerce(field: FieldMeta, raw: unknown): unknown {
  switch (field.type) {
    case "integer":
      return typeof raw === "number" ? Math.trunc(raw) : Number.parseInt(String(raw), 10);
    case "float":
    case "number":
    case "money":
      return typeof raw === "number" ? raw : Number.parseFloat(String(raw));
    case "json":
      return typeof raw === "string" ? JSON.parse(raw) : raw;
    case "datetime": {
      const date = new Date(String(raw));
      return Number.isNaN(date.getTime()) ? raw : date.toISOString();
    }
    default:
      return raw;
  }
}
