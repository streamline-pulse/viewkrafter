import { describe, expect, test } from "bun:test";
import { allRows, exportText, type Column, type DataSource, type QueryDescriptor, type Row } from "../lib/index.js";

const columns: Column[] = [
  { field: "name", label: "Nom", format: "text" },
  { field: "amount", label: "Montant", format: "number" },
  { field: "paid", label: "Payé", format: "boolean" },
];

function pagedSource(rows: Row[], options: { cap?: number; total?: boolean } = {}) {
  const asked: QueryDescriptor[] = [];
  const source: DataSource = {
    meta: async (model) => ({ model, fields: [] }),
    query: async (descriptor) => {
      asked.push(descriptor);
      const offset = descriptor.offset ?? 0;
      const limit = Math.min(descriptor.limit ?? 50, options.cap ?? Infinity);
      const items = rows.slice(offset, offset + limit);
      return options.total ? { items, total: rows.length } : { items };
    },
  };
  return { source, asked };
}

const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, name: `n${i}` }));

describe("export", () => {
  test("a CSV holds the labels and the shown values, quoted when needed", () => {
    const text = exportText(
      [
        { name: 'Awa "la grande", Diallo', amount: 15, paid: true },
        { name: "Bintou", amount: null, paid: false },
      ],
      columns,
      "csv",
      "fr",
    );
    expect(text.startsWith("﻿")).toBe(true);
    const lines = text.slice(1).split("\r\n");
    expect(lines[0]).toBe("Nom,Montant,Payé");
    expect(lines[1]).toBe('"Awa ""la grande"", Diallo",15,Oui');
    expect(lines[2]).toBe("Bintou,,Non");
  });

  test("a JSON holds the raw values of the columns only", () => {
    const text = exportText([{ name: "Awa", amount: 3, paid: true, secret: "x" }], columns, "json");
    expect(JSON.parse(text)).toEqual([{ name: "Awa", amount: 3, paid: true }]);
  });

  test("every page is read, even when the source answers fewer than asked", async () => {
    const { source, asked } = pagedSource(many(450), { cap: 100, total: true });
    const rows = await allRows(source, "case");
    expect(rows.length).toBe(450);
    expect(asked.map((q) => q.offset)).toEqual([0, 100, 200, 300, 400]);
  });

  test("without a total a short page is the last", async () => {
    const { source } = pagedSource(many(250));
    expect((await allRows(source, "case")).length).toBe(250);
  });

  test("an export stops at its limit", async () => {
    const { source } = pagedSource(many(500), { total: true });
    expect((await allRows(source, "case", null, { limit: 230 })).length).toBe(230);
  });
});
