import type { ValidationResult, ViewError } from "./types.js";

export const SUPPORTED_VERSION = 1;

export const COLUMN_FORMATS = ["text", "date", "datetime", "number", "boolean"] as const;
export const FILTER_OPERATORS = [
  "eq",
  "ne",
  "contains",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "is_null",
  "not_null",
] as const;
export const SUBMIT_ACTIONS = ["save", "save_and_new", "save_and_close", "cancel"] as const;
export const MEASURES = ["count", "sum", "avg", "min", "max"] as const;
export const CHART_FORMS = ["bar", "line", "area", "pie", "donut", "radar", "table"] as const;
export const FIGURE_FORMATS = ["number", "duration", "money"] as const;
export const MAX_PERIOD_DAYS = 3660;
const CURRENCY = /^[A-Z]{3}$/;
const ORDER_DIRS = ["asc", "desc"];
const MAX_PAGE_SIZE = 500;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isFilled = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";
const isInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

class Collector {
  readonly errors: ViewError[] = [];
  push(code: string, path: string, message: string) {
    this.errors.push({ code, path, message });
  }
}

/** The fields a list or a form spec refers to, each once, in order. */
export function specFieldRefs(viewType: string, spec: unknown): string[] {
  const fields: string[] = [];
  const push = (value: unknown) => {
    if (isFilled(value) && !fields.includes(value)) fields.push(value);
  };
  if (!isObject(spec)) return fields;
  const array = (value: unknown) => (Array.isArray(value) ? value : []);
  if (viewType === "list") {
    for (const column of array(spec.columns)) push(isObject(column) ? column.field : undefined);
    for (const filter of array(spec.filters)) push(isObject(filter) ? filter.field : undefined);
    for (const term of array(spec.default_order)) push(isObject(term) ? term.field : undefined);
  } else if (viewType === "form") {
    for (const entry of array(spec.layout)) {
      if (!isObject(entry)) continue;
      if ("group" in entry) array(entry.fields).forEach(push);
      else if ("field" in entry) push(entry.field);
    }
  }
  return fields;
}

/** Checks a view spec against the rules shared by every ViewKrafter implementation. */
export function validateView(viewType: string, spec: unknown): ValidationResult {
  const out = new Collector();
  if (!isObject(spec)) {
    return { ok: false, errors: [{ code: "vk.not_object", path: "$", message: "a view spec must be a JSON object" }] };
  }
  if ("v" in spec && spec.v !== SUPPORTED_VERSION) {
    out.push("vk.unsupported_version", "$.v", `only spec version ${SUPPORTED_VERSION} is supported`);
  }
  switch (viewType) {
    case "list":
      validateList(spec, out);
      break;
    case "form":
      validateForm(spec, out);
      break;
    case "kanban":
      validateKanban(spec, out);
      break;
    case "dashboard":
      validateDashboard(spec, out);
      break;
    case "portal_page":
      validatePortalPage(spec, out);
      break;
    case "block":
      break;
    default:
      out.push("vk.unknown_view_type", "$", `unknown view type: ${viewType}`);
  }
  return out.errors.length === 0 ? { ok: true } : { ok: false, errors: out.errors };
}

function requireModel(spec: Json, out: Collector) {
  if (!isFilled(spec.model)) out.push("vk.missing_model", "$.model", "a non-empty `model` string is required");
}

function validateLabel(path: string, value: unknown, out: Collector) {
  const valid =
    isObject(value) && Object.keys(value).length > 0 && Object.values(value).every((v) => typeof v === "string");
  if (!valid) out.push("vk.invalid_label", path, "a label is a non-empty map of locale to string");
}

function validateFilters(filters: unknown, at: string, out: Collector) {
  if (!Array.isArray(filters)) {
    out.push("vk.filters_not_array", at, "`filters` is an array");
    return;
  }
  filters.forEach((filter, i) => {
    const path = `${at}[${i}]`;
    if (!isObject(filter)) {
      out.push("vk.filter_not_object", path, "a filter is an object");
      return;
    }
    if (!isFilled(filter.field)) out.push("vk.filter_missing_field", path, "a filter requires a non-empty `field`");
    const message = `operator must be one of ${FILTER_OPERATORS.join(", ")}`;
    if (!("operator" in filter)) out.push("vk.filter_missing_operator", `${path}.operator`, message);
    else if (!(FILTER_OPERATORS as readonly unknown[]).includes(filter.operator))
      out.push("vk.filter_unknown_operator", `${path}.operator`, message);
  });
}

function validateList(spec: Json, out: Collector) {
  requireModel(spec, out);

  const columnFields: string[] = [];
  if (Array.isArray(spec.columns) && spec.columns.length > 0) {
    spec.columns.forEach((column, i) => {
      const path = `$.columns[${i}]`;
      if (!isObject(column)) {
        out.push("vk.column_not_object", path, "a column is an object");
        return;
      }
      if (isFilled(column.field)) columnFields.push(column.field);
      else out.push("vk.column_missing_field", path, "a column requires a non-empty `field`");
      if ("label" in column) validateLabel(`${path}.label`, column.label, out);
      if ("format" in column && !(COLUMN_FORMATS as readonly unknown[]).includes(column.format)) {
        out.push("vk.unknown_column_format", `${path}.format`, `format must be one of ${COLUMN_FORMATS.join(", ")}`);
      }
    });
  } else {
    out.push("vk.empty_columns", "$.columns", "a list requires at least one column");
  }

  if ("filters" in spec) validateFilters(spec.filters, "$.filters", out);

  if ("default_order" in spec) {
    if (Array.isArray(spec.default_order)) {
      spec.default_order.forEach((term, i) => {
        const path = `$.default_order[${i}]`;
        if (!isObject(term)) {
          out.push("vk.order_not_object", path, "an order term is an object");
          return;
        }
        if (isFilled(term.field)) {
          if (!columnFields.includes(term.field))
            out.push("vk.order_field_not_in_columns", `${path}.field`, "an order term must reference a listed column");
        } else {
          out.push("vk.order_missing_field", path, "an order term requires a non-empty `field`");
        }
        if (!ORDER_DIRS.includes(term.dir as string))
          out.push("vk.order_invalid_dir", `${path}.dir`, "dir must be asc or desc");
      });
    } else {
      out.push("vk.order_not_array", "$.default_order", "`default_order` is an array");
    }
  }

  if ("pagination" in spec) {
    const size = isObject(spec.pagination) ? spec.pagination.size : undefined;
    if (!(isInteger(size) && size >= 1 && size <= MAX_PAGE_SIZE)) {
      out.push(
        "vk.invalid_page_size",
        "$.pagination.size",
        `page size must be an integer between 1 and ${MAX_PAGE_SIZE}`,
      );
    }
  }
}

function checkLayoutField(path: string, field: unknown, seen: string[], out: Collector) {
  if (!isFilled(field)) {
    out.push("vk.layout_missing_field", path, "a layout entry requires a non-empty field name");
  } else if (seen.includes(field)) {
    out.push("vk.duplicate_field", path, `field ${field} appears twice in the layout`);
  } else {
    seen.push(field);
  }
}

function validateForm(spec: Json, out: Collector) {
  requireModel(spec, out);
  const seen: string[] = [];

  if (Array.isArray(spec.layout) && spec.layout.length > 0) {
    spec.layout.forEach((entry, i) => {
      const path = `$.layout[${i}]`;
      if (!isObject(entry)) {
        out.push("vk.layout_not_object", path, "a layout entry is an object");
        return;
      }
      if ("group" in entry) {
        validateLabel(`${path}.group`, entry.group, out);
        if (Array.isArray(entry.fields) && entry.fields.length > 0) {
          entry.fields.forEach((field, j) => checkLayoutField(`${path}.fields[${j}]`, field, seen, out));
        } else {
          out.push("vk.group_missing_fields", `${path}.fields`, "a group requires a non-empty `fields` array");
        }
      } else if ("field" in entry) {
        checkLayoutField(`${path}.field`, entry.field, seen, out);
        if ("widget" in entry && !isFilled(entry.widget))
          out.push("vk.invalid_widget", `${path}.widget`, "a widget is a non-empty string");
      } else {
        out.push("vk.layout_missing_field", path, "a layout entry is either a group or a field");
      }
    });
  } else {
    out.push("vk.missing_layout", "$.layout", "a form requires a non-empty `layout` array");
  }

  if ("validation" in spec) {
    const prefix = "formkrafter:";
    const valid = typeof spec.validation === "string" && spec.validation.startsWith(prefix) && spec.validation.length > prefix.length;
    if (!valid) out.push("vk.invalid_validation_ref", "$.validation", "a validation reference starts with `formkrafter:`");
  }

  if ("submit_actions" in spec) {
    if (Array.isArray(spec.submit_actions) && spec.submit_actions.length > 0) {
      spec.submit_actions.forEach((action, i) => {
        if (!(SUBMIT_ACTIONS as readonly unknown[]).includes(action)) {
          out.push(
            "vk.unknown_submit_action",
            `$.submit_actions[${i}]`,
            `submit action must be one of ${SUBMIT_ACTIONS.join(", ")}`,
          );
        }
      });
    } else {
      out.push("vk.invalid_submit_actions", "$.submit_actions", "`submit_actions` is a non-empty array");
    }
  }
}

function validateKanban(spec: Json, out: Collector) {
  requireModel(spec, out);
  if (!isFilled(spec.group_by)) out.push("vk.missing_group_by", "$.group_by", "a kanban requires a non-empty `group_by`");
  if (!(isObject(spec.card) && isFilled(spec.card.title)))
    out.push("vk.missing_card_title", "$.card.title", "a kanban card requires a non-empty `title`");
}

function validateDashboard(spec: Json, out: Collector) {
  if (isObject(spec.grid) && "cols" in spec.grid) {
    const cols = spec.grid.cols;
    if (!(isInteger(cols) && cols >= 1 && cols <= 24))
      out.push("vk.invalid_grid_cols", "$.grid.cols", "grid cols must be an integer between 1 and 24");
  }
  if ("filters" in spec) validateFilters(spec.filters, "$.filters", out);
  if ("period" in spec) validatePeriod(spec.period, out);
  if (Array.isArray(spec.cells)) {
    spec.cells.forEach((cell, i) => {
      const path = `$.cells[${i}]`;
      if (!isObject(cell)) {
        out.push("vk.cell_not_object", path, "a cell is an object");
        return;
      }
      if (!isFilled(cell.kind)) out.push("vk.missing_kind", `${path}.kind`, "a cell requires a non-empty `kind`");
      for (const axis of ["x", "y", "w", "h"]) {
        const value = cell[axis];
        if (!(isInteger(value) && value >= 0))
          out.push("vk.cell_invalid_geometry", `${path}.${axis}`, "cell geometry is a non-negative integer");
      }
      if ("measure" in cell) validateMeasure(cell.measure, `${path}.measure`, out);
      if ("chart" in cell && !(CHART_FORMS as readonly unknown[]).includes(cell.chart))
        out.push("vk.unknown_chart", `${path}.chart`, `chart must be one of ${CHART_FORMS.join(", ")}`);
      if ("filters" in cell) validateFilters(cell.filters, `${path}.filters`, out);
      if ("format" in cell && !(FIGURE_FORMATS as readonly unknown[]).includes(cell.format))
        out.push("vk.unknown_format", `${path}.format`, `format must be one of ${FIGURE_FORMATS.join(", ")}`);
      if ("currency" in cell && !(typeof cell.currency === "string" && CURRENCY.test(cell.currency)))
        out.push("vk.invalid_currency", `${path}.currency`, "currency is an ISO 4217 code of three capital letters");
      if (cell.kind === "text" && !(isObject(cell.text) && Object.values(cell.text).some(isFilled)))
        out.push("vk.missing_text", `${path}.text`, "a text cell requires a `text` label");
    });
  } else {
    out.push("vk.missing_cells", "$.cells", "a dashboard requires a `cells` array");
  }
}

function validatePeriod(period: unknown, out: Collector) {
  if (!isObject(period)) {
    out.push("vk.invalid_period", "$.period", "a period is an object");
    return;
  }
  if (!isFilled(period.field)) out.push("vk.period_missing_field", "$.period.field", "a period requires a non-empty `field`");
  if (!(isInteger(period.days) && period.days >= 1 && period.days <= MAX_PERIOD_DAYS))
    out.push("vk.invalid_period_days", "$.period.days", `period days is an integer between 1 and ${MAX_PERIOD_DAYS}`);
  if ("compare" in period && typeof period.compare !== "boolean")
    out.push("vk.invalid_period_compare", "$.period.compare", "period compare is a boolean");
}

function validateMeasure(measure: unknown, path: string, out: Collector) {
  if (!isObject(measure)) {
    out.push("vk.invalid_measure", path, "a measure is an object");
    return;
  }
  if (!(MEASURES as readonly unknown[]).includes(measure.agg)) {
    out.push("vk.unknown_measure", `${path}.agg`, `agg must be one of ${MEASURES.join(", ")}`);
  } else if (measure.agg !== "count" && !isFilled(measure.field)) {
    out.push("vk.measure_missing_field", `${path}.field`, `a ${measure.agg} requires a non-empty \`field\``);
  }
}

/** A custom element name: lowercase, starting with a letter, with a hyphen. */
const ELEMENT_TAG = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

function validateElementBlock(block: Json, path: string, out: Collector) {
  if (!(typeof block.tag === "string" && ELEMENT_TAG.test(block.tag)))
    out.push("vk.invalid_element_tag", `${path}.tag`, "an element block requires a custom element `tag` (lowercase, with a hyphen)");
  if (block.props !== undefined && block.props !== null && !isObject(block.props))
    out.push("vk.invalid_element_props", `${path}.props`, "the `props` of an element block is an object");
}

function validatePortalPage(spec: Json, out: Collector) {
  if (!(typeof spec.route === "string" && spec.route.startsWith("/")))
    out.push("vk.invalid_route", "$.route", "a portal page requires a `route` starting with `/`");
  if (Array.isArray(spec.blocks) && spec.blocks.length > 0) {
    spec.blocks.forEach((block, i) => {
      if (!(isObject(block) && isFilled(block.kind)))
        out.push("vk.missing_kind", `$.blocks[${i}].kind`, "a block requires a non-empty `kind`");
      else if (block.kind === "element") validateElementBlock(block, `$.blocks[${i}]`, out);
    });
  } else {
    out.push("vk.missing_blocks", "$.blocks", "a portal page requires a non-empty `blocks` array");
  }
}
