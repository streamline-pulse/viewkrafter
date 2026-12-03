/** A text in several languages, keyed by locale: `{ "fr": "Titre", "en": "Title" }`. */
export type Label = Record<string, string>;

export type ViewType = "list" | "form" | "kanban" | "dashboard" | "portal_page" | "block";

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
  field: string;
  dir: OrderDir;
}

export interface ListColumn {
  field: string;
  label?: Label;
  format?: ColumnFormat;
}

export interface ListFilter {
  field: string;
  operator: FilterOperator;
  value?: unknown;
  label?: Label;
}

export interface ListSpec {
  v?: 1;
  model: string;
  columns: ListColumn[];
  filters?: ListFilter[];
  default_order?: OrderTerm[];
  pagination?: { size: number };
}

export type SubmitAction = "save" | "save_and_new" | "save_and_close" | "cancel";

export type FormLayoutEntry =
  | { group: Label; fields: string[] }
  | { field: string; widget?: string };

export interface FormSpec {
  v?: 1;
  model: string;
  layout: FormLayoutEntry[];
  validation?: string;
  submit_actions?: SubmitAction[];
}

export interface KanbanSpec {
  v?: 1;
  model: string;
  group_by: string;
  card: { title: string; subtitle?: string };
}

export type CellKind = "count" | "sum" | "avg" | "breakdown" | "records";

export interface DashboardCell {
  kind: CellKind | (string & {});
  label?: Label | null;
  field?: string;
  filter?: { field: string; value: unknown };
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardSpec {
  v?: 1;
  model?: string;
  title?: Label;
  grid?: { cols: number };
  cells: DashboardCell[];
}

export interface PageBlock {
  kind: string;
  text?: Label | null;
  label?: Label | null;
  to?: string;
  model?: string;
  form?: string;
  /** An `element` block: the custom element the page places, given `props` as its properties. */
  tag?: string;
  /** What a kind of block needs beyond these. */
  props?: Record<string, unknown>;
}

export interface PortalPageSpec {
  v?: 1;
  route: string;
  label?: Label | null;
  blocks: PageBlock[];
}

/** A field of a model, as the application describes it. */
export interface FieldMeta {
  name: string;
  type: string;
  label?: Label;
  required?: boolean;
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
  field: string;
  operator: FilterOperator;
  value?: unknown;
}

/** What a view asks of its data source: no SQL, only declared fields. */
export interface QueryDescriptor {
  source: string;
  select?: string[];
  filters?: QueryFilter[];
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
  update?(model: string, id: unknown, values: Row): Promise<void>;
  subscribe?(topic: string, listener: (event: unknown) => void): () => void;
}

export interface ViewError {
  code: string;
  path: string;
  message: string;
}

export type ValidationResult = { ok: true } | { ok: false; errors: ViewError[] };
