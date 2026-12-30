/** The pages JavaScript and Rust judge alike: `bun run parity` writes them again. */
import { expect, test } from "bun:test";
import { checkExpression } from "../../templates/lib/expressions.ts";
import { applyChanges, changedPage, PAGE_FORMAT, PageChangeError, validatePage } from "../lib/index.ts";
import { changes, spoils, whole } from "./pages.ts";

const root = `${import.meta.dir}/../../..`;
type Told = [code: string, path: string, message: string];

/** What is told of a page; the words of the reader of expressions are its own. */
function told(page: unknown): Told[] {
  const read = validatePage(page, { expression: (source) => (checkExpression(source) === null ? null : "?") });
  return read.ok ? [] : read.errors.map((e) => [e.code, e.path, e.message]);
}

/** Every value of the page, by the way to it. */
function* places(value: unknown, at: (string | number)[] = []): Generator<(string | number)[]> {
  if (at.length) yield at;
  if (value && typeof value === "object") for (const [key, held] of Object.entries(value)) yield* places(held, [...at, Array.isArray(value) ? Number(key) : key]);
}
function replaced(value: unknown, [key, ...rest]: (string | number)[], by: unknown): unknown {
  const out = (Array.isArray(value) ? [...value] : { ...(value as object) }) as Record<string | number, unknown>;
  out[key] = rest.length ? replaced(out[key], rest, by) : by;
  return out;
}
const at = (value: unknown, way: (string | number)[]) => way.reduce<unknown>((v, key) => (v as Record<string | number, unknown>)[key], value);

function outcome(on: object, list: Parameters<typeof applyChanges>[1]): unknown {
  try {
    return "blocks" in on ? changedPage(on, list) : applyChanges(on, list, "block");
  } catch (e) {
    if (!(e instanceof PageChangeError)) throw e;
    return { error: e.code, at: e.at, message: e.message };
  }
}

const spoiled = [...places(whole)].flatMap((way) => spoils(at(whole, way)).map((by) => [way, by, told(replaced(whole, way, by))]));
const lines = (of: unknown[]) => `[\n${of.map((line) => `    ${JSON.stringify(line)}`).join(",\n")}\n  ]`;
const files: Record<string, string> = {
  "rust/src/page.json": `${JSON.stringify(PAGE_FORMAT, null, 2)}\n`,
  "parity/pages.json": `{
  "about": "Written by \`bun run parity\` in \`packages/core\`. \`page\` is accepted. \`spoiled\`: \`[way, value, errors]\`, the same page with the value at \`way\` replaced; an error is \`[code, path, message]\`. \`changes\`: \`[name, page or block, changes, what comes out]\`.",
  "page": ${JSON.stringify(whole)},
  "spoiled": ${lines(spoiled)},
  "changes": ${lines(changes.map(([name, on, list]) => [name, on, list, outcome(on, list)]))}
}
`,
};

test("a page with everything is one", () => expect(told(whole)).toEqual([]));

test.each(Object.keys(files))("%s follows the code", async (path) => {
  if (process.env.WRITE) await Bun.write(`${root}/${path}`, files[path]);
  expect(await Bun.file(`${root}/${path}`).text()).toBe(files[path]);
});

test("changes leave the page they are given as it was", () => {
  const before = JSON.stringify(changes.map(([, on]) => on));
  for (const [, on, list] of changes) outcome(on, list);
  expect(JSON.stringify(changes.map(([, on]) => on))).toBe(before);
});

test("what the format does not know is kept", () => {
  const out = changedPage(whole, [{ set: "block", key: "hello", value: { colour: "red" } }]) as typeof whole;
  expect(out).toEqual({ ...whole, blocks: [{ ...whole.blocks[0], colour: "red" }, ...whole.blocks.slice(1)] } as never);
});

test("what a block of the application binds is read", () => {
  const page = { blocks: [{ kind: "document", bind: { order: "record", other: "a +" } }] };
  const read = validatePage(page, { kinds: ["document"], expression: checkExpression });
  expect(read).toMatchObject({ ok: false, errors: [{ code: "vk.invalid_expression", path: "$.blocks[0].bind.other" }] });
});

test("a kind of the application is said", () => {
  const page = { blocks: [{ kind: "tracking", code: 3 }] };
  expect(told(page)).toEqual([["vk.unknown_block_kind", "$.blocks[0].kind", "unknown kind of block: tracking"]]);
  expect(validatePage(page, { kinds: ["tracking"] })).toEqual({ ok: true });
});
