import type { DashboardSpec, FieldMeta, FormSpec, KanbanSpec, Label, ListSpec, Selectable, ValidationResult, ViewError } from "./types.js";
import { validateView } from "./validate.js";

/**
 * A page written in JSON: what it holds, block by block. `PAGE_FORMAT` says what each part of it
 * takes; the check, the changes and an editor all read it, in JavaScript and in Rust.
 */

/** An expression of the templates: `record.status === 'open'`. */
export type Expression = string;

/** What the person can do: goes to `to`, sets values, deletes, or is told to the application. */
export interface PageAction {
  key: string;
  label: Label;
  icon?: string;
  tone?: "primary" | "danger";
  /** The right it needs. */
  needs?: string;
  /** Shown only when it holds. */
  when?: Expression;
  /** When it holds, the action shows but cannot be used: `why` says so. */
  blocked?: Expression;
  why?: Label;
  /** A page to open; `{field}` is replaced by the record's. */
  to?: string;
  /** Values given to the record. */
  set?: Record<string, unknown>;
  /** Deletes the record. */
  remove?: boolean;
  /** Asked before: the question, then what it does. */
  confirm?: Label;
  explain?: Label;
  /** Asked in a window before: a reason, a date. */
  ask?: PageField[];
  /** Told once it is done. */
  done?: Label;
}

/** A field a person fills. */
export interface PageField extends Omit<FieldMeta, "type"> {
  /** What it is made of; what the model says without it. */
  type?: string;
  help?: Label;
  when?: Expression;
  /** An element of the application that draws it: given `value` and `field`, it sends `change`. */
  tag?: string;
}

export interface PageFact {
  field: string;
  label?: Label;
  format?: string;
  when?: Expression;
}

export interface PageFacet {
  field: string;
  label?: Label;
  options?: FieldMeta["options"];
  as?: "tabs" | "select";
}

export interface PageTab {
  key: string;
  label: Label;
  needs?: string;
  when?: Expression;
  count?: Expression;
  blocks: PageBlock[];
}

export interface PageStep {
  key: string;
  label: Label;
  description?: Label;
  when?: Expression;
  fields?: PageField[];
  blocks?: PageBlock[];
}

export interface PageSection {
  key: string;
  label: Label;
  description?: Label;
  needs?: string;
  when?: Expression;
  fields: PageField[];
}

export interface PageCreation {
  label?: Label;
  /** The page of a long creation. */
  to?: string;
  /** The fields of a short one, in a window. */
  fields?: PageField[];
  done?: Label;
}

/** What every block may say. */
export interface PageBlockBase {
  /** Its name in the page: what a change aims at. */
  key?: string;
  label?: Label;
  needs?: string;
  when?: Expression;
}

export interface TextBlock extends PageBlockBase {
  kind: "text";
  text: Label;
}
export interface LinkBlock extends PageBlockBase {
  kind: "link";
  to: string;
}
export interface ElementBlock extends PageBlockBase {
  kind: "element";
  tag: string;
  props?: Record<string, unknown>;
  bind?: Record<string, Expression>;
}
export interface TemplateBlock extends PageBlockBase {
  kind: "template";
  template: string;
  props?: Record<string, unknown>;
  bind?: Record<string, Expression>;
}
export interface RecordParts {
  title?: Label;
  /** The field that holds its status. */
  status?: string;
  facts?: PageFact[];
  actions?: PageAction[];
  tabs?: PageTab[];
  /** The fields a window changes. */
  edit?: PageField[];
  /** What happened to it, under a tab. */
  history?: boolean;
  before?: PageBlock[];
  aside?: PageBlock[];
  after?: PageBlock[];
}
export interface ListBlock extends PageBlockBase {
  kind: "list";
  spec: ListSpec;
  /** The fields its search looks into; without them, no search. */
  search?: string[];
  facets?: PageFacet[];
  create?: PageCreation;
  /** How a record opens. */
  open?: "page" | "split" | "sheet" | "window";
  to?: string;
  record?: RecordParts;
  actions?: PageAction[];
  /** The menu of a record. */
  menu?: PageAction[];
  /** What is done to the records ticked. */
  bulk?: PageAction[];
  select?: Selectable;
  layout?: "table" | "grid";
  export?: boolean;
  empty?: Label;
  hint?: Label;
  /** Keeps what is sought, and the record that is open, in the address of the page. */
  address?: boolean;
  live?: string;
  before?: PageBlock[];
  after?: PageBlock[];
}
export interface KanbanBlock extends PageBlockBase {
  kind: "kanban";
  spec: KanbanSpec;
  to?: string;
}
export interface DashboardBlock extends PageBlockBase {
  kind: "dashboard";
  spec: DashboardSpec;
  to?: string;
}
export interface FormBlock extends PageBlockBase {
  kind: "form";
  spec: FormSpec;
  /** The record it changes; a new one without it. */
  of?: Expression;
  to?: string;
  done?: Label;
}
export interface RecordBlock extends PageBlockBase, RecordParts {
  kind: "record";
  model: string;
  of?: Expression;
  back?: string;
  /** Keeps the open tab in the address of the page. */
  address?: boolean;
  live?: string;
}
export interface StepsBlock extends PageBlockBase {
  kind: "steps";
  model?: string;
  steps: PageStep[];
  /** What was filled is shown again before it is sent. */
  summary?: boolean;
  submit?: Label;
  done?: Label;
  to?: string;
  back?: string;
  /** Keeps what is filled in this tab of the browser, under this name, until it is sent. */
  draft?: string;
}
export interface SettingsBlock extends PageBlockBase {
  kind: "settings";
  model: string;
  of?: Expression;
  sections: PageSection[];
}
export interface ColumnsBlock extends PageBlockBase {
  kind: "columns";
  blocks: PageBlock[];
}
export interface CardBlock extends PageBlockBase {
  kind: "card";
  description?: Label;
  blocks: PageBlock[];
}
export interface TabsBlock extends PageBlockBase {
  kind: "tabs";
  tabs: PageTab[];
}
/** A place another part of the application fills. */
export interface ZoneBlock extends PageBlockBase {
  kind: "zone";
  key: string;
  blocks?: PageBlock[];
}
/** A block the application draws itself: its kind is declared to the check. */
export interface OwnBlock extends PageBlockBase {
  kind: string & {};
  [property: string]: unknown;
}

export type PageBlock =
  | TextBlock
  | LinkBlock
  | ElementBlock
  | TemplateBlock
  | ListBlock
  | KanbanBlock
  | DashboardBlock
  | FormBlock
  | RecordBlock
  | StepsBlock
  | SettingsBlock
  | ColumnsBlock
  | CardBlock
  | TabsBlock
  | ZoneBlock
  | OwnBlock;

export interface PageSpec {
  v?: 1;
  /** `<owner>.<name>`, by which others change it. */
  name?: string;
  route?: string;
  label?: Label | null;
  description?: Label;
  needs?: string;
  actions?: PageAction[];
  blocks: PageBlock[];
  aside?: PageBlock[];
}

/** What a property holds; `!` when it cannot be left out. */
type Rule = string;
type Rules = Record<string, Rule>;

const BLOCKS = "list:block";
const RECORD: Rules = {
  title: "label",
  status: "text",
  facts: "list:fact",
  actions: "list:action",
  tabs: "list:tab",
  edit: "list:field",
  history: "flag",
  after: BLOCKS,
  before: BLOCKS,
  aside: BLOCKS,
};
const DRAWN: Rules = { props: "props", bind: "bind" };

/** Everything a page may hold, part by part, then block by block. Written for Rust in `rust/src/page.json`. */
export const PAGE_FORMAT: { parts: Record<string, Rules>; blocks: Record<string, Rules>; names: Record<string, string> } = {
  parts: {
    page: { name: "template", route: "route", label: "label", description: "label", needs: "text", actions: "list:action", blocks: "list:block!", aside: BLOCKS },
    /** What every block may say. */
    block: { key: "key", label: "label", needs: "text", when: "expression" },
    action: {
      key: "key!", label: "label!", icon: "text", tone: "one:primary|danger", needs: "text", when: "expression", blocked: "expression", why: "label",
      to: "address", set: "object", remove: "flag", confirm: "label", explain: "label", ask: "list:field", done: "label",
    },
    field: {
      name: "text!", type: "text", label: "label", help: "label", required: "flag", readonly: "flag", sensitive: "flag", options: "options",
      when: "expression", tag: "tag",
    },
    fact: { field: "text!", label: "label", format: "text", when: "expression" },
    facet: { field: "text!", label: "label", options: "options", as: "one:tabs|select" },
    tab: { key: "key!", label: "label!", needs: "text", when: "expression", count: "expression", blocks: "list:block!" },
    step: { key: "key!", label: "label!", description: "label", when: "expression", fields: "list:field", blocks: BLOCKS },
    section: { key: "key!", label: "label!", description: "label", needs: "text", when: "expression", fields: "list:field!" },
    creation: { label: "label", to: "address", fields: "list:field", done: "label" },
    record: RECORD,
  },
  blocks: {
    text: { text: "label!" },
    link: { to: "address!" },
    element: { tag: "tag!", ...DRAWN },
    template: { template: "template!", ...DRAWN },
    list: {
      spec: "view:list!", search: "texts", facets: "list:facet", create: "part:creation", open: "one:page|split|sheet|window", to: "address",
      record: "part:record", actions: "list:action", menu: "list:action", bulk: "list:action", select: "one:none|single|multiple",
      layout: "one:table|grid", export: "flag", empty: "label", hint: "label", address: "flag", live: "text", after: BLOCKS, before: BLOCKS,
    },
    kanban: { spec: "view:kanban!", to: "address" },
    dashboard: { spec: "view:dashboard!", to: "address" },
    form: { spec: "view:form!", of: "expression", to: "address", done: "label" },
    record: { model: "text!", of: "expression", back: "address", address: "flag", live: "text", ...RECORD },
    steps: { model: "text", steps: "list:step!", summary: "flag", submit: "label", done: "label", to: "address", back: "address", draft: "text" },
    settings: { model: "text!", of: "expression", sections: "list:section!" },
    columns: { blocks: "list:block!" },
    card: { description: "label", blocks: "list:block!" },
    tabs: { tabs: "list:tab!" },
    zone: { key: "key!", blocks: BLOCKS },
  },
  /** What tells the parts of a list from one another. */
  names: { block: "key", action: "key", tab: "key", step: "key", section: "key", field: "name", fact: "field", facet: "field", column: "field", cell: "key" },
};

/** Blocks, tabs, steps and sections have one name each in the whole page: a change aims at them. */
export const PLACES = ["block", "tab", "step", "section"];

export interface PageOptions {
  /** The kinds of blocks the application draws itself. */
  kinds?: readonly string[];
  /** Says what is wrong in an expression: `checkExpression` of the templates. Without it, any text is one. */
  expression?: (source: string) => string | null;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isFilled = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
/** Whether a record has the property itself. */
export const has = (record: object, name: string): boolean => Object.prototype.hasOwnProperty.call(record, name);
const isAbsent = (value: unknown) => value === undefined || value === null;

const KEY = /^[A-Za-z0-9_-]+$/;
const TAG = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;
const TEMPLATE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+$/;
/** An address of the application, or of the web: never one that runs code. */
const ADDRESS = /^(\/|#|\?|https?:\/\/|mailto:|tel:)/;

/** What a rule asks, without its mark: `['list:block', true]` for `list:block!`. */
export function ruleOf(rule: string): { kind: string; of: string; required: boolean } {
  const required = rule.endsWith("!");
  const bare = required ? rule.slice(0, -1) : rule;
  const at = bare.indexOf(":");
  return at < 0 ? { kind: bare, of: "", required } : { kind: bare.slice(0, at), of: bare.slice(at + 1), required };
}

/** The rules of a part, those of its kind too when it is a block: `known` is false when its kind is not of the format. A column or a cell has none: its view checks it. */
export function rulesOf(part: string, value: Json): { rules: Rules; known: boolean } {
  if (part !== "block") return { rules: PAGE_FORMAT.parts[part] ?? {}, known: true };
  const own = typeof value.kind === "string" && has(PAGE_FORMAT.blocks, value.kind) ? PAGE_FORMAT.blocks[value.kind] : undefined;
  return { rules: { ...PAGE_FORMAT.parts.block, ...own }, known: own !== undefined };
}

class Check {
  readonly errors: ViewError[] = [];
  private readonly keys = new Set<string>();

  constructor(private readonly options: PageOptions) {}

  push(code: string, path: string, message: string) {
    this.errors.push({ code, path, message });
  }

  part(part: string, value: unknown, path: string) {
    if (!isObject(value)) {
      this.push("vk.not_object", path, `a ${part} is an object`);
      return;
    }
    if (part === "block" && !isFilled(value.kind)) {
      this.push("vk.missing_kind", `${path}.kind`, "a block requires a non-empty `kind`");
      return;
    }
    const { rules, known } = rulesOf(part, value);
    if (!known && !this.options.kinds?.includes(value.kind as string))
      this.push("vk.unknown_block_kind", `${path}.kind`, `unknown kind of block: ${String(value.kind)}`);
    if (PLACES.includes(part) && typeof value.key === "string") {
      if (this.keys.has(value.key)) this.push("vk.duplicate_key", `${path}.key`, `the key ${value.key} is used twice in the page`);
      this.keys.add(value.key);
    }
    // In the order of the format, whatever the page has.
    for (const [name, rule] of Object.entries(rules)) this.property(rule, value[name], name, `${path}.${name}`);
    if (part === "action" && !isAbsent(value.blocked) && isAbsent(value.why))
      this.push("vk.missing_property", `${path}.why`, "an action that may be blocked says `why`");
  }

  private property(rule: string, value: unknown, name: string, path: string) {
    const { kind, of, required } = ruleOf(rule);
    if (isAbsent(value)) {
      if (!required) return;
      if (kind === "tag") this.push("vk.invalid_element_tag", path, TAG_MESSAGE);
      else if (rule === "list:block!") this.push("vk.missing_blocks", path, "a non-empty `blocks` array is required");
      else this.push("vk.missing_property", path, `\`${name}\` is required`);
      return;
    }
    const wrong = (message: string, code = "vk.invalid_property") => this.push(code, path, message);
    switch (kind) {
      case "text":
        if (!isFilled(value)) wrong(`\`${name}\` is a non-empty string`);
        break;
      case "key":
        if (!(typeof value === "string" && KEY.test(value))) wrong("a key is made of letters, digits, `-` and `_`");
        break;
      case "label":
        if (!(isObject(value) && Object.keys(value).length > 0 && Object.values(value).every((v) => typeof v === "string")))
          wrong("a label is a non-empty map of locale to string", "vk.invalid_label");
        break;
      case "flag":
        if (typeof value !== "boolean") wrong(`\`${name}\` is a boolean`);
        break;
      case "texts":
        if (!(Array.isArray(value) && value.length > 0 && value.every(isFilled))) wrong(`\`${name}\` is a non-empty array of names`);
        break;
      case "object":
        if (!isObject(value)) wrong(`\`${name}\` is an object`);
        break;
      case "props":
        if (!isObject(value)) wrong("the `props` of a block is an object", "vk.invalid_element_props");
        break;
      case "route":
        if (!(typeof value === "string" && value.startsWith("/"))) wrong("a `route` starts with `/`", "vk.invalid_route");
        break;
      case "address":
        if (!(typeof value === "string" && ADDRESS.test(value))) wrong("an address starts with `/`, `#`, `?`, `http://`, `https://`, `mailto:` or `tel:`");
        break;
      case "tag":
        if (!(typeof value === "string" && TAG.test(value))) wrong(TAG_MESSAGE, "vk.invalid_element_tag");
        break;
      case "template":
        if (!(typeof value === "string" && TEMPLATE.test(value))) wrong("a name is written `<owner>.<name>`");
        break;
      case "expression":
        this.expression(value, path);
        break;
      case "bind":
        if (!isObject(value)) wrong("`bind` is an object of expressions");
        // By name, so that JavaScript and Rust tell them in one order.
        else for (const key of Object.keys(value).sort()) this.expression(value[key], `${path}.${key}`);
        break;
      case "one":
        if (!of.split("|").includes(value as string)) wrong(`\`${name}\` is one of ${of.split("|").join(", ")}`);
        break;
      case "options":
        if (!(Array.isArray(value) && value.length > 0 && value.every((o) => isFilled(o) || (isObject(o) && typeof o.value === "string"))))
          wrong("`options` is a non-empty array of values, or of `{ value, label }`");
        break;
      case "view": {
        const read = validateView(of, value);
        if (!read.ok) for (const error of read.errors) this.errors.push({ ...error, path: path + error.path.slice(1) });
        break;
      }
      case "part":
        this.part(of, value, path);
        break;
      case "list":
        this.list(of, value, required, path);
        break;
    }
  }

  private expression(value: unknown, path: string) {
    if (!isFilled(value)) {
      this.push("vk.invalid_expression", path, "an expression is a non-empty string");
      return;
    }
    const wrong = this.options.expression?.(value);
    if (wrong) this.push("vk.invalid_expression", path, wrong);
  }

  private list(part: string, value: unknown, required: boolean, path: string) {
    const blocks = part === "block" && required;
    if (!Array.isArray(value) || (required && value.length === 0)) {
      this.push(blocks ? "vk.missing_blocks" : "vk.invalid_property", path, blocks ? "a non-empty `blocks` array is required" : `${required ? "a non-empty" : "an"} array of ${part} is expected`);
      return;
    }
    const by = PAGE_FORMAT.names[part];
    const names = new Set<unknown>();
    value.forEach((item, i) => {
      const at = `${path}[${i}]`;
      this.part(part, item, at);
      if (PLACES.includes(part) || !isObject(item) || typeof item[by] !== "string") return;
      if (names.has(item[by])) this.push("vk.duplicate_key", `${at}.${by}`, `the ${part} ${item[by]} is there twice`);
      names.add(item[by]);
    });
  }
}

const TAG_MESSAGE = "an element block requires a custom element `tag` (lowercase, with a hyphen)";

/** Checks a page: the same errors, in the same order, as `validate_page` in Rust. What the format does not know is kept and not told. */
export function validatePage(spec: unknown, options: PageOptions = {}): ValidationResult {
  const check = new Check(options);
  if (isObject(spec) && "v" in spec && spec.v !== 1) check.push("vk.unsupported_version", "$.v", "only spec version 1 is supported");
  check.part("page", spec, "$");
  return check.errors.length === 0 ? { ok: true } : { ok: false, errors: check.errors };
}
