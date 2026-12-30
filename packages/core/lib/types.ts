/** A text in several languages, keyed by locale: `{ "fr": "Titre", "en": "Title" }`. */
export type Label = Record<string, string>;

export type ViewType = "list" | "form" | "kanban" | "dashboard" | "page" | "block";

export type ColumnFormat = "text" | "date" | "datetime" | "number" | "boolean";

export type FilterOperator =
  | "eq"
  | "ne"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in"
  | "is_null"
  | "not_null";

export type OrderDir = "asc" | "desc";

export interface OrderTerm {
  /** The field it is sorted by. */
  field: string;
  /** From the smallest up, or from the largest down. */
  dir: OrderDir;
}

export interface ListColumn {
  /** The field of the record it shows. */
  field: string;
  /** What it is called; the label of the field without it. */
  label?: Label;
  /** How it reads; the type of the field without it. */
  format?: ColumnFormat;
  /** Its header sorts the list; when absent, the list's `sortable` decides. */
  sortable?: boolean;
}

/** How a list draws its records: rows of a table, or cards of a grid. */
export type ListLayout = "table" | "grid";

export type ListDensity = "comfortable" | "compact";

/** How many records a list lets the person select. */
export type Selectable = "none" | "single" | "multiple";

/** The field that tells the records apart, or a function giving the key of a record. */
export type RowKey = string | ((row: Row) => string);

/** An entry of the menu of a record. */
export interface ListAction {
  id: string;
  label: Label | string;
  /** A name the host's `renderIcon` draws. */
  icon?: string;
  /** Destructive: drawn last, set apart. */
  danger?: boolean;
  /** The records it applies to; all when absent. */
  when?: (row: Row) => boolean;
  /** A link rather than an event: the address for a record, opened in a new tab. */
  href?: (row: Row) => string | undefined;
}

export interface ListFilter {
  /** The field it looks at. */
  field: string;
  /** How the field is compared. */
  operator: FilterOperator;
  /** What it is compared to. */
  value?: unknown;
  /** What it is called on the screen. */
  label?: Label;
}

export interface ListSpec {
  /** The version of the format: 1. */
  v?: 1;
  /** The model of the records: `shop.order`. */
  model: string;
  /** The columns, in order. */
  columns: ListColumn[];
  /** What the list keeps, whatever the person looks for. */
  filters?: ListFilter[];
  /** The order before the person sorts. */
  default_order?: OrderTerm[];
  /** How many records a page shows. */
  pagination?: { size: number };
}

export type SubmitAction = "save" | "save_and_new" | "save_and_close" | "cancel";

export type FormLayoutEntry =
  | { group: Label; fields: string[] }
  | { field: string; widget?: string };

export interface FormSpec {
  /** The version of the format: 1. */
  v?: 1;
  /** The model of the record: `shop.order`. */
  model: string;
  /** The fields, one by one or in groups. */
  layout: FormLayoutEntry[];
  /** The name of the rules that check it. */
  validation?: string;
  /** Its buttons. */
  submit_actions?: SubmitAction[];
}

export interface KanbanSpec {
  /** The version of the format: 1. */
  v?: 1;
  /** The model of the records: `shop.order`. */
  model: string;
  /** The field that gives the columns. */
  group_by: string;
  /** The fields a card shows. */
  card: { title: string; subtitle?: string };
}

/** What a cell computes over the records it covers. */
export type MeasureKind = "count" | "sum" | "avg" | "min" | "max";

export type CellKind = MeasureKind | "breakdown" | "records" | "text";

/** How a breakdown is drawn. */
export type ChartForm = "bar" | "line" | "area" | "pie" | "donut" | "radar" | "table";

/** How the figures of a cell read: plain numbers, durations given in seconds, or amounts of `currency`. */
export type FigureFormat = "number" | "duration" | "money";

/** What a breakdown computes per group: a count, or an aggregate of `field`. */
export interface CellMeasure {
  /** What is computed. */
  agg: MeasureKind;
  /** The field it computes on; none for a count. */
  field?: string;
}

export interface DashboardCell {
  /** A figure, a breakdown, the last records or a text. */
  kind: CellKind | (string & {});
  /** Its title. */
  label?: Label | null;
  /** The field a measure computes on, or the field a breakdown groups by. */
  field?: string;
  /** A breakdown's measure per group; a count when absent. */
  measure?: CellMeasure;
  /** A breakdown's form; bars when absent. */
  chart?: ChartForm;
  /** How its figures read; numbers when absent. */
  format?: FigureFormat;
  /** The currency of a `money` figure, as ISO 4217 (`XOF`, `EUR`). */
  currency?: string;
  /** What a `text` cell says. */
  text?: Label | null;
  /** Narrow this cell to one value of a field. */
  filter?: { field: string; value: unknown };
  /** Narrow this cell, on top of the dashboard's `filters`. */
  filters?: QueryFilter[];
  /** Its first column, from 0. */
  x: number;
  /** Its first row, from 0. */
  y: number;
  /** How many columns it takes. */
  w: number;
  /** How many rows it takes. */
  h: number;
}

/** The days every cell covers, up to today, on a date field; with `compare`, figures set against the days before. */
export interface DashboardPeriod {
  /** The date it looks at. */
  field: string;
  /** How many days, up to today. */
  days: number;
  /** Sets each figure against the days before. */
  compare?: boolean;
}

export interface DashboardSpec {
  /** The version of the format: 1. */
  v?: 1;
  /** The model of the records: `shop.order`. */
  model?: string;
  /** Its title. */
  title?: Label;
  /** The grid its cells stand on. */
  grid?: { cols: number };
  /** Narrow every cell. */
  filters?: QueryFilter[];
  /** The common period of the cells, which the person may change. */
  period?: DashboardPeriod;
  /** The cells and their places. */
  cells: DashboardCell[];
}

/** A field of a model, as the application describes it. */
export interface FieldMeta {
  /** The field of the record. */
  name: string;
  /** What it is made of: `text`, `date`, `number`, `money`, `enum`… */
  type: string;
  /** What it is called on the screen. */
  label?: Label;
  /** It cannot be left empty. */
  required?: boolean;
  /** Shown, but not changed here. */
  readonly?: boolean;
  /** Never shown: a password, a secret. */
  sensitive?: boolean;
  /** The choices of an enum field. */
  options?: (string | { value: string; label?: Label })[];
}

export interface ModelMeta {
  model: string;
  label?: Label;
  fields: FieldMeta[];
  permissions?: Partial<Record<"read" | "create" | "update" | "delete", boolean>>;
}

export type Row = Record<string, unknown>;

export interface QueryFilter {
  /** The field it looks at. */
  field: string;
  /** How the field is compared. */
  operator: FilterOperator;
  /** What it is compared to. */
  value?: unknown;
}

/** What a view asks of its data source: no SQL, only declared fields. */
export interface QueryDescriptor {
  source: string;
  select?: string[];
  filters?: QueryFilter[];
  /** What the person looks for, in any of these fields: only asked of a source that says it `searches`. */
  search?: { text: string; fields: string[] };
  group_by?: string[];
  order_by?: OrderTerm[];
  limit?: number;
  offset?: number;
}

export interface QueryResult {
  items: Row[];
  total?: number;
}

/** The only link between the views and the application's data. */
export interface DataSource {
  query(descriptor: QueryDescriptor): Promise<QueryResult>;
  meta(model: string): Promise<ModelMeta>;
  /**
   * Whether `query` reads `search`: words looked for in several fields at once. Without it, what the
   * person types is asked as a filter on the first of the fields.
   */
  searches?: boolean;
  update?(model: string, id: unknown, values: Row): Promise<void>;
  /** Creates a record and gives it, or its id. */
  create?(model: string, values: Row): Promise<unknown>;
  remove?(model: string, id: unknown): Promise<void>;
  /** What happened to a record, the latest first. */
  history?(model: string, id: unknown): Promise<HistoryEntry[]>;
  subscribe?(topic: string, listener: (event: unknown) => void): () => void;
}

/** Something that happened to a record. */
export interface HistoryEntry {
  key?: string;
  /** What was done. */
  title: Label | string;
  /** When, as ISO 8601. */
  at?: string;
  /** By whom. */
  by?: string;
  /** Why, or what was said. */
  text?: Label | string;
  status?: string;
  tone?: string;
  icon?: string;
  /** What it changed. */
  changes?: { label: Label | string; before?: unknown; after?: unknown }[];
}

export interface ViewError {
  code: string;
  path: string;
  message: string;
}

export type ValidationResult = { ok: true } | { ok: false; errors: ViewError[] };
