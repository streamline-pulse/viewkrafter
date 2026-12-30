import { has, PAGE_FORMAT, PLACES, ruleOf, rulesOf, validatePage, type PageOptions } from "./page.js";

/**
 * Changes another part of the application makes to a page, by the names of what it holds: whole or
 * not at all. The same in Rust, `apply_changes`.
 */

/** One change: exactly one of `add`, `remove`, `move`, `set`, which names the kind of part. */
export interface PageChange {
  /** Adds a part. */
  add?: string;
  /** Removes a part. */
  remove?: string;
  /** Moves a part. */
  move?: string;
  /** Changes properties of a part. */
  set?: string;
  /** The name of the part it removes, moves or sets. */
  key?: string;
  /** The part it adds, or the properties it sets; `null` takes a property away. */
  value?: Record<string, unknown>;
  /** Where it goes: before or after the part of that name… */
  before?: string;
  /** The part of that name it follows. */
  after?: string;
  /** …or in a block, a tab, a step or a section, at the end. Also where `key` is sought. */
  into?: string;
  /** Which list of `into`, when it has several: `aside`, `menu`. */
  place?: string;
}

export type ChangeCode = "bad_change" | "not_found" | "ambiguous" | "duplicate" | "invalid";

/** Why changes do not apply. */
export class PageChangeError extends Error {
  constructor(
    readonly code: ChangeCode,
    message: string,
    /** Which change, from 0; -1 when each one applies and the page they give is not one. */
    readonly at: number,
    /** The closest name there is, when one looks like a typo. */
    readonly near?: string,
  ) {
    super(message);
  }
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** A list of parts, where it stands. */
interface Held {
  /** The key of what holds it; that of the page is empty. */
  owner: string;
  place: string;
  part: string;
  holder: Json;
}

const VIEW_LISTS: Record<string, [property: string, part: string]> = { list: ["columns", "column"], dashboard: ["cells", "cell"] };

/** The lists of parts a part may hold, whether they are there or not, and those of what they hold. */
function listsOf(part: string, value: Json, owner: string): Held[] {
  const out: Held[] = [];
  const inside: Held[] = [];
  const later: Held[] = [];
  const { rules } = rulesOf(part, value);
  for (const [place, rule] of Object.entries(rules)) {
    const { kind, of } = ruleOf(rule);
    if (kind === "view" && VIEW_LISTS[of] && isObject(value[place])) {
      const [property, held] = VIEW_LISTS[of];
      inside.push({ owner, place: property, part: held, holder: value[place] });
    } else if (kind === "part" && isObject(value[place])) {
      inside.push(...listsOf(of, value[place], owner));
    } else if (kind === "list") {
      out.push({ owner, place, part: of, holder: value });
      const items = value[place];
      if (Array.isArray(items)) for (const item of items) if (isObject(item)) later.push(...listsOf(of, item, PLACES.includes(of) ? String(item.key ?? "") : owner));
    }
  }
  return [...out, ...inside, ...later];
}

const nameOf = (part: string, value: unknown): string | undefined => {
  const name = isObject(value) ? value[PAGE_FORMAT.names[part]] : undefined;
  return typeof name === "string" ? name : undefined;
};
const itemsOf = (held: Held): unknown[] => {
  const items = held.holder[held.place];
  return Array.isArray(items) ? items : [];
};

/** How many letters to change to go from one name to the other. */
function distance(a: string, b: string): number {
  const to = Array.from(b);
  let row = Array.from({ length: to.length + 1 }, (_, i) => i);
  Array.from(a).forEach((letter, i) => {
    const next = [i + 1];
    to.forEach((other, j) => next.push(Math.min(row[j] + (letter === other ? 0 : 1), row[j + 1] + 1, next[j] + 1)));
    row = next;
  });
  return row[to.length];
}

/** The closest of `names`, when it is close enough to be a typo. */
export function closestName(wanted: string, names: Iterable<string>): string | undefined {
  const limit = Math.max(1, Math.floor(Array.from(wanted).length / 3));
  let best: [far: number, name: string] | undefined;
  for (const name of names) {
    const far = distance(wanted, name);
    if (name === wanted || far > limit) continue;
    if (!best || far < best[0] || (far === best[0] && name < best[1])) best = [far, name];
  }
  return best?.[1];
}

/** A copy whose lists of parts can be changed; what a part holds beside them stays the same object. */
function copied(part: string, value: Json): Json {
  const out = { ...value };
  const { rules } = rulesOf(part, value);
  for (const [name, rule] of Object.entries(rules)) {
    const { kind, of } = ruleOf(rule);
    const held = value[name];
    if (kind === "list" && Array.isArray(held)) out[name] = held.map((item) => (isObject(item) ? copied(of, item) : item));
    else if (kind === "part" && isObject(held)) out[name] = copied(of, held);
    else if (kind === "view" && isObject(held)) {
      const property = VIEW_LISTS[of]?.[0];
      out[name] = property && Array.isArray(held[property]) ? { ...held, [property]: held[property].map((item: unknown) => (isObject(item) ? { ...item } : item)) } : { ...held };
    }
  }
  return out;
}

const VERBS = ["add", "remove", "move", "set"] as const;

/** The changes made to `root`: a page, or one block of it (`part` is then `block`). It is left as it was. */
export function applyChanges<T extends object>(root: T, changes: readonly PageChange[], part: "page" | "block" = "page"): T {
  const out = copied(part, root as unknown as Json);
  changes.forEach((change, at) => apply(out, part, change, at));
  return out as T;
}

/** `applyChanges`, then the check of what it gives: what does not make a page is refused whole. */
export function changedPage<T extends object>(page: T, changes: readonly PageChange[], options: PageOptions = {}): T {
  const out = applyChanges(page, changes);
  const read = validatePage(out, options);
  if (!read.ok) throw new PageChangeError("invalid", `${read.errors[0].path}: ${read.errors[0].message}`, -1);
  return out;
}

function apply(root: Json, rootPart: string, change: PageChange, at: number): void {
  const fail = (code: ChangeCode, message: string, near?: string): never => {
    throw new PageChangeError(code, near ? `${message} (the closest is ${near})` : message, at, near);
  };
  if (!isObject(change)) fail("bad_change", "a change is an object");
  const verbs = VERBS.filter((verb) => change[verb] !== undefined);
  if (verbs.length !== 1) fail("bad_change", "give exactly one of add, remove, move, set");
  const verb = verbs[0];
  const part = change[verb] as string;
  const { key, value, before, after, into, place } = change;
  if (part !== "page" && !(typeof part === "string" && has(PAGE_FORMAT.names, part))) fail("bad_change", `a page holds no ${String(part)}`);
  if ([before, after].filter((v) => v !== undefined).length > 1) fail("bad_change", "give one of before, after");
  /** The name of what is changed, when it is one block. */
  const home = rootPart === "block" && typeof root.key === "string" ? root.key : "";
  const placed = before !== undefined || after !== undefined;

  if (verb === "set") {
    if (placed) fail("bad_change", "set changes in place: no before nor after");
    if (!isObject(value)) fail("bad_change", "set needs a `value` that is an object");
  } else if (part === "page") fail("bad_change", "the page itself is only set");
  if (verb === "add") {
    if (key !== undefined) fail("bad_change", "add takes its name from its `value`, not `key`");
    if (nameOf(part, value) === undefined) fail("bad_change", `the ${part} it adds has no ${PAGE_FORMAT.names[part]}`);
  } else if (value !== undefined && verb !== "set") fail("bad_change", `${verb} takes no \`value\``);
  if (part === "page") {
    if (key !== undefined || into !== undefined) fail("bad_change", "set on the page takes no `key` nor `into`");
    return assign(root, rootPart, value!, undefined);
  }
  if (verb !== "add" && typeof key !== "string") fail("bad_change", `${verb} needs the \`key\` it aims at`);
  if (verb === "remove" && placed) fail("bad_change", "remove goes nowhere: no before nor after");
  if (verb === "move" && !placed && into === undefined) fail("bad_change", "move needs before, after or into");

  /** The names a change may aim at to go into: blocks, tabs, steps and sections. */
  const keys = () => [home, ...listsOf(rootPart, root, home).flatMap((l) => (PLACES.includes(l.part) ? itemsOf(l).flatMap((item) => nameOf(l.part, item) ?? []) : []))].filter(Boolean);
  /** Where parts of this kind stand, in `into` when it is said. */
  const lists = (within: string | undefined): Held[] => {
    const every = listsOf(rootPart, root, home);
    if (within === undefined) return every.filter((l) => l.part === part && (place === undefined || l.place === place));
    const known = keys();
    if (!known.includes(within)) fail("not_found", `nothing is named ${within}`, closestName(within, known));
    const own = every.filter((l) => l.owner === within && l.part === part && (place === undefined || l.place === place));
    if (!own.length) fail("bad_change", `${within} holds no ${place ?? part}`);
    return own;
  };
  /** The part of that name, and where it stands. */
  const find = (name: string, within: string | undefined): { held: Held; index: number } => {
    const among = lists(within);
    const found = among.flatMap((held) => itemsOf(held).flatMap((item, index) => (nameOf(part, item) === name ? [{ held, index }] : [])));
    if (!found.length) fail("not_found", `no ${part} ${name}`, closestName(name, among.flatMap((held) => itemsOf(held).flatMap((item) => nameOf(part, item) ?? []))));
    if (found.length > 1) fail("ambiguous", `several ${part}s are named ${name}: say into which`);
    return found[0];
  };
  /** The list the part goes in, and at which index. */
  const target = (): { held: Held; index: number } => {
    if (placed) {
      const beside = find((before ?? after)!, into);
      return { held: beside.held, index: beside.index + (after !== undefined ? 1 : 0) };
    }
    const among = lists(into);
    // Without `into`: that of the page or of the block itself first, else the only one there is.
    const own = among.filter((l) => into === undefined ? l.holder === root : l.owner === into);
    const candidates = own.length ? own : among;
    if (!candidates.length) fail("not_found", `the page has no place for a ${part}`);
    if (!own.length && candidates.length > 1) fail("ambiguous", `several places hold a ${part}: say into which`);
    return { held: candidates[0], index: itemsOf(candidates[0]).length };
  };
  const insert = (item: unknown) => {
    const { held, index } = target();
    const name = nameOf(part, item)!;
    const taken = PLACES.includes(part) ? keys().includes(name) : itemsOf(held).some((other) => nameOf(part, other) === name);
    if (taken) fail("duplicate", `there is a ${part} ${name} already`);
    const items = itemsOf(held);
    held.holder[held.place] = [...items.slice(0, index), item, ...items.slice(index)];
  };
  const take = (name: string, within: string | undefined): unknown => {
    const { held, index } = find(name, within);
    const items = itemsOf(held);
    held.holder[held.place] = items.filter((_, i) => i !== index);
    return items[index];
  };

  switch (verb) {
    case "add":
      return insert(copied(part, value!));
    case "remove":
      take(key!, into);
      return;
    case "move": {
      // Sought in the whole page: `into` and `place` say where it goes.
      const every = listsOf(rootPart, root, home).filter((l) => l.part === part);
      const found = every.flatMap((held) => itemsOf(held).flatMap((item, index) => (nameOf(part, item) === key ? [{ held, index }] : [])));
      const near = into === undefined ? found : found.filter((f) => f.held.owner === into);
      const from = near.length === 1 ? near[0] : found.length === 1 ? found[0] : undefined;
      if (!found.length) fail("not_found", `no ${part} ${key}`, closestName(key!, every.flatMap((held) => itemsOf(held).flatMap((item) => nameOf(part, item) ?? []))));
      if (!from) return fail("ambiguous", `several ${part}s are named ${key}: say into which`);
      const items = itemsOf(from.held);
      from.held.holder[from.held.place] = items.filter((_, i) => i !== from.index);
      return insert(items[from.index]);
    }
    case "set": {
      const { held, index } = find(key!, into);
      return assign(itemsOf(held)[index] as Json, part, value!, PAGE_FORMAT.names[part]);
    }
  }

  function assign(on: Json, of: string, next: Json, name: string | undefined): void {
    const { rules } = rulesOf(of, on);
    // By name, so that JavaScript and Rust tell the same mistake first.
    for (const property of Object.keys(next).sort()) {
      const given = next[property];
      if (property === name || (of === "block" && property === "kind")) fail("bad_change", `set does not change the ${property} of a ${of}`);
      if (has(rules, property) && ruleOf(rules[property]).kind === "list") fail("bad_change", `\`${property}\` holds parts: add, remove or move them`);
      if (given === null) delete on[property];
      else on[property] = given;
    }
  }
}
