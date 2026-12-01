import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { specFieldRefs, validateView } from "../lib/index.ts";

interface Case {
  name: string;
  view_type: string;
  spec: unknown;
  expect: "ok" | string[];
}

const { cases } = JSON.parse(readFileSync(join(import.meta.dir, "../../../parity/cases.json"), "utf8")) as {
  cases: Case[];
};

describe("parity with every implementation", () => {
  test("enough cases", () => expect(cases.length).toBeGreaterThanOrEqual(20));

  for (const c of cases) {
    test(c.name, () => {
      const verdict = validateView(c.view_type, c.spec);
      if (c.expect === "ok") {
        expect(verdict).toEqual({ ok: true });
      } else {
        expect(verdict.ok).toBe(false);
        const codes = verdict.ok ? [] : verdict.errors.map((e) => e.code).sort();
        expect(codes).toEqual([...c.expect].sort());
      }
    });
  }
});

test("field refs cover lists and forms", () => {
  const list = {
    model: "shop.product",
    columns: [{ field: "name" }, { field: "price" }],
    filters: [{ field: "category", operator: "eq" }],
    default_order: [{ field: "name", dir: "asc" }],
  };
  expect(specFieldRefs("list", list)).toEqual(["name", "price", "category"]);
  const form = {
    model: "shop.product",
    layout: [{ group: { en: "Main" }, fields: ["name", "price"] }, { field: "notes" }],
  };
  expect(specFieldRefs("form", form)).toEqual(["name", "price", "notes"]);
  expect(specFieldRefs("dashboard", list)).toEqual([]);
});
