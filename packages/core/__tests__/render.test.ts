import { describe, expect, test } from "bun:test";
import {
  NO_VALUE,
  SpecHistory,
  boardColumns,
  cellFigure,
  cellQuery,
  cellShares,
  cellTitle,
  columnsOf,
  countOf,
  countQuery,
  isSortable,
  keyOf,
  linePoints,
  nextOrder,
  sameOrder,
  selectionState,
  sortDirOf,
  sortRows,
  actionsFor,
  lastPage,
  toggleAll,
  toggleSelection,
  totalText,
  pieSlices,
  edit,
  formData,
  formSpecOf,
  formatValue,
  labelOf,
  listQuery,
  moveValue,
  recordOf,
  setAt,
  type DashboardSpec,
  type ModelMeta,
} from "../lib/index.ts";

const meta: ModelMeta = {
  model: "shop.product",
  label: { fr: "Produit", en: "Product" },
  fields: [
    { name: "name", type: "text", label: { fr: "Nom", en: "Name" }, required: true },
    { name: "price", type: "money", label: { fr: "Prix" } },
    { name: "stock", type: "integer" },
    { name: "status", type: "enum", options: ["draft", { value: "live", label: { fr: "En ligne" } }] },
    { name: "launched", type: "date" },
    { name: "extra", type: "json" },
    { name: "secret", type: "text", sensitive: true },
    { name: "id", type: "integer", readonly: true },
  ],
};

describe("labels", () => {
  test("the locale, then French, then English, then any, then the fallback", () => {
    expect(labelOf({ fr: "Nom", en: "Name" }, "en")).toBe("Name");
    expect(labelOf({ fr: "Nom", en: "Name" }, "en-US")).toBe("Name");
    expect(labelOf({ fr: "Nom" }, "de")).toBe("Nom");
    expect(labelOf({ es: "Nombre" }, "de")).toBe("Nombre");
    expect(labelOf(undefined, "fr", "name")).toBe("name");
  });
});

describe("lists", () => {
  test("every field but the sensitive ones without a spec", () => {
    const columns = columnsOf(meta, null, "en");
    expect(columns.map((c) => c.field)).not.toContain("secret");
    expect(columns[0]).toEqual({ field: "name", label: "Name", format: "text" });
    expect(columns.find((c) => c.field === "price")?.format).toBe("number");
  });

  test("the spec's columns, labels and formats", () => {
    const columns = columnsOf(
      meta,
      { model: "shop.product", columns: [{ field: "price", label: { en: "Cost" } }, { field: "secret" }, { field: "launched", format: "text" }] },
      "en",
    );
    expect(columns).toEqual([
      { field: "price", label: "Cost", format: "number" },
      { field: "launched", label: "launched", format: "text" },
    ]);
  });

  test("values in the locale", () => {
    expect(formatValue(true, "boolean", "en")).toBe("Yes");
    expect(formatValue(false, "boolean", "fr")).toBe("Non");
    expect(formatValue(null, "text")).toBe("—");
    expect(formatValue({ a: 1 }, "text")).toBe('{"a":1}');
    expect(formatValue("not a date", "date")).toBe("not a date");
  });

  test("a page keeps the filters with a value and the null checks", () => {
    const query = listQuery(
      "shop.product",
      {
        model: "shop.product",
        columns: [{ field: "name" }],
        filters: [
          { field: "status", operator: "ne", value: "draft" },
          { field: "category", operator: "eq" },
          { field: "archived_at", operator: "is_null", value: "ignored" },
        ],
        default_order: [{ field: "name", dir: "asc" }],
        pagination: { size: 20 },
      },
      { page: 2 },
    );
    expect(query).toEqual({
      source: "shop.product",
      filters: [
        { field: "status", operator: "ne", value: "draft" },
        { field: "archived_at", operator: "is_null" },
      ],
      order_by: [{ field: "name", dir: "asc" }],
      limit: 20,
      offset: 40,
    });
    expect(listQuery("shop.product")).toEqual({ source: "shop.product", order_by: [], limit: 50 });
  });

  test("the order the person chose replaces the spec's", () => {
    const spec = { model: "shop.product", columns: [{ field: "name" }], default_order: [{ field: "name", dir: "asc" as const }] };
    expect(listQuery("shop.product", spec, { order: [{ field: "price", dir: "desc" }] }).order_by).toEqual([
      { field: "price", dir: "desc" },
    ]);
    expect(listQuery("shop.product", spec).order_by).toEqual([{ field: "name", dir: "asc" }]);
    expect(listQuery("shop.product", { ...spec, pagination: { size: 10 } }, { size: 25, page: 2 })).toMatchObject({
      limit: 25,
      offset: 50,
    });
  });

  test("a header sorts ascending first, then the other way", () => {
    expect(nextOrder(undefined, "name")).toEqual([{ field: "name", dir: "asc" }]);
    expect(nextOrder([{ field: "name", dir: "asc" }], "name")).toEqual([{ field: "name", dir: "desc" }]);
    expect(nextOrder([{ field: "name", dir: "desc" }], "name")).toEqual([{ field: "name", dir: "asc" }]);
    expect(nextOrder([{ field: "name", dir: "desc" }], "price")).toEqual([{ field: "price", dir: "asc" }]);
    expect(sortDirOf([{ field: "name", dir: "desc" }], "name")).toBe("desc");
    expect(sortDirOf([{ field: "name", dir: "desc" }], "price")).toBeUndefined();
    expect(sameOrder([{ field: "a", dir: "asc" }], [{ field: "a", dir: "asc" }])).toBe(true);
    expect(sameOrder([{ field: "a", dir: "asc" }], [{ field: "a", dir: "desc" }])).toBe(false);
  });

  test("a column sorts when it says so, else when the list does", () => {
    const columns = columnsOf(
      meta,
      { model: "shop.product", columns: [{ field: "name" }, { field: "price", sortable: false }, { field: "stock", sortable: true }] },
      "en",
    );
    expect(columns[1]).toEqual({ field: "price", label: "Prix", format: "number", sortable: false });
    expect(columns.map((c) => isSortable(c))).toEqual([false, false, true]);
    expect(columns.map((c) => isSortable(c, true))).toEqual([true, false, true]);
  });

  test("the total counts under the filters of the pages", () => {
    const spec = { model: "shop.product", columns: [{ field: "name" }], filters: [{ field: "status", operator: "eq" as const, value: "live" }] };
    expect(countQuery("shop.product", spec, [{ field: "price", operator: "gt", value: 10 }])).toEqual({
      source: "shop.product",
      filters: [
        { field: "status", operator: "eq", value: "live" },
        { field: "price", operator: "gt", value: 10 },
      ],
      select: ["count(*) as n"],
    });
    expect(countOf({ items: [{ n: "12" }] })).toBe(12);
    expect(countOf({ items: [] })).toBeUndefined();
    expect(totalText(1, "en")).toBe("1 record");
    expect(totalText(1200, "en")).toBe("1,200 records");
    expect(totalText(3, "fr")).toBe("3 enregistrements");
  });

  test("a single selection keeps one key, a multiple one adds and removes", () => {
    expect(keyOf({ id: 7 })).toBe("7");
    expect(keyOf({ code: "A" }, "code")).toBe("A");
    expect(keyOf({ id: 1, folder: true }, (r) => (r.folder ? `f:${r.id}` : String(r.id)))).toBe("f:1");
    expect(toggleSelection(["1"], "2", "single")).toEqual(["2"]);
    expect(toggleSelection(["2"], "2", "single")).toEqual([]);
    expect(toggleSelection(["1"], "2", "multiple")).toEqual(["1", "2"]);
    expect(toggleSelection(["1", "2"], "1", "multiple")).toEqual(["2"]);
    expect(toggleSelection(["1"], "2", "none")).toEqual(["1"]);
  });

  test("select all takes every record of the page, or lets them all go", () => {
    expect(selectionState([], ["1", "2"])).toBe("none");
    expect(selectionState(["1"], ["1", "2"])).toBe("some");
    expect(selectionState(["2", "1"], ["1", "2"])).toBe("all");
    expect(toggleAll(["9", "1"], ["1", "2"])).toEqual(["9", "1", "2"]);
    expect(toggleAll(["9", "1", "2"], ["1", "2"])).toEqual(["9"]);
  });

  test("given rows sort by their values, blanks last both ways", () => {
    const rows = [{ n: "b", p: 10 }, { n: null, p: 2 }, { n: "a10", p: 1 }, { n: "a9", p: null }];
    expect(sortRows(rows, [{ field: "n", dir: "asc" }]).map((r) => r.n)).toEqual(["a9", "a10", "b", null]);
    expect(sortRows(rows, [{ field: "n", dir: "desc" }]).map((r) => r.n)).toEqual(["b", "a10", "a9", null]);
    expect(sortRows(rows, [{ field: "p", dir: "desc" }]).map((r) => r.p)).toEqual([10, 2, 1, null]);
    expect(sortRows(rows, undefined)).toBe(rows);
  });

  test("a record's menu keeps the actions that apply to it, the destructive ones last", () => {
    const actions = [
      { id: "trash", label: "Delete", danger: true },
      { id: "open", label: "Open" },
      { id: "access", label: "Access", when: (r: Record<string, unknown>) => Boolean(r.can_write) },
    ];
    expect(actionsFor(actions, { can_write: false }).map((a) => a.id)).toEqual(["open", "trash"]);
    expect(actionsFor(actions, { can_write: true }).map((a) => a.id)).toEqual(["open", "access", "trash"]);
    expect(actionsFor(undefined, {})).toEqual([]);
    expect(lastPage(0, 50)).toBe(0);
    expect(lastPage(100, 50)).toBe(1);
    expect(lastPage(101, 50)).toBe(2);
  });
});

describe("kanban", () => {
  const spec = { model: "shop.product", group_by: "status", card: { title: "name" } };
  const rows = [
    { id: 1, status: "live" },
    { id: 2, status: null },
    { id: 3, status: "archived" },
    { id: 4, status: "draft" },
  ];

  test("the choices first, the values met next, no value last", () => {
    const columns = boardColumns(meta, spec, rows, "fr");
    expect(columns.map((c) => [c.value, c.label, c.rows.map((r) => r.id)])).toEqual([
      ["draft", "draft", [4]],
      ["live", "En ligne", [1]],
      ["archived", "archived", [3]],
      [NO_VALUE, "Sans valeur", [2]],
    ]);
  });

  test("a card dropped on its own column does not move", () => {
    expect(moveValue(spec, rows[0], "live")).toBeUndefined();
    expect(moveValue(spec, rows[0], "draft")).toBe("draft");
    expect(moveValue(spec, rows[0], NO_VALUE)).toBeNull();
    expect(moveValue(spec, rows[1], NO_VALUE)).toBeUndefined();
  });
});

describe("dashboards", () => {
  test("each kind of cell has its query", () => {
    expect(cellQuery("m", { kind: "count", x: 0, y: 0, w: 1, h: 1, filter: { field: "status", value: "live" } })).toEqual({
      source: "m",
      filters: [{ field: "status", operator: "eq", value: "live" }],
      select: ["count(*) as n"],
    });
    expect(cellQuery("m", { kind: "avg", field: "price", x: 0, y: 0, w: 1, h: 1 }).select).toEqual(["avg(price) as n"]);
    expect(cellQuery("m", { kind: "breakdown", field: "status", x: 0, y: 0, w: 1, h: 1 }).group_by).toEqual(["status"]);
    expect(cellQuery("m", { kind: "records", x: 0, y: 0, w: 1, h: 1 }).limit).toBe(5);
  });

  test("titles, figures and shares", () => {
    const cell = { kind: "sum", field: "price", x: 0, y: 0, w: 1, h: 1 };
    expect(cellTitle(meta, cell, "fr")).toBe("Total · Prix");
    expect(cellTitle(meta, { ...cell, label: { en: "Revenue" } }, "en")).toBe("Revenue");
    expect(cellFigure(meta, cell, [{ n: 1234.567 }], "en")).toBe("1,234.57");
    const shares = cellShares(meta, { kind: "breakdown", field: "status", x: 0, y: 0, w: 1, h: 1 }, [
      { status: "live", n: 3 },
      { status: null, n: 1 },
    ], "en");
    expect(shares.map((s) => [s.label, s.count, s.part])).toEqual([
      ["En ligne", 3, 0.75],
      ["No value", 1, 0.25],
    ]);
  });

  test("minimums, maximums and measures per group", () => {
    const at = { x: 0, y: 0, w: 1, h: 1 };
    expect(cellQuery("m", { kind: "min", field: "price", ...at }).select).toEqual(["min(price) as n"]);
    expect(cellQuery("m", { kind: "max", field: "price", ...at }).select).toEqual(["max(price) as n"]);
    expect(cellTitle(meta, { kind: "max", field: "price", ...at }, "fr")).toBe("Maximum · Prix");
    const grouped = { kind: "breakdown", field: "status", measure: { agg: "sum" as const, field: "price" }, ...at };
    expect(cellQuery("m", grouped)).toEqual({
      source: "m",
      select: ["status", "sum(price) as n"],
      group_by: ["status"],
    });
    expect(cellTitle(meta, grouped, "fr")).toBe("Répartition · status · Total Prix");
    expect(cellQuery("m", { ...grouped, measure: { agg: "count" } }).select).toEqual(["status", "count(*) as n"]);
    expect(cellQuery("m", { ...grouped, chart: "line" }).order_by).toEqual([{ field: "status", dir: "asc" }]);
    const shares = cellShares(meta, grouped, [
      { status: "live", n: 30.5 },
      { status: "draft", n: 10 },
    ], "en");
    expect(shares.map((s) => [s.count, s.figure, s.scale])).toEqual([
      [30.5, "30.5", 1],
      [10, "10", 10 / 30.5],
    ]);
  });

  test("the dashboard's filters narrow every cell, before its own", () => {
    const scope = [{ field: "stock", operator: "gt" as const, value: 0 }];
    const cell = {
      kind: "count",
      filter: { field: "status", value: "live" },
      filters: [{ field: "launched", operator: "not_null" as const }],
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    };
    expect(cellQuery("m", cell, "created_at", scope).filters).toEqual([
      { field: "stock", operator: "gt", value: 0 },
      { field: "status", operator: "eq", value: "live" },
      { field: "launched", operator: "not_null" },
    ]);
  });

  test("pies and lines", () => {
    const share = (count: number, part: number) => ({ value: count, label: "", count, figure: "", part, scale: 0 });
    const slices = pieSlices([share(1, 0.25), share(3, 0.75), share(0, 0)]);
    expect(slices.map((s) => s.d)).toEqual(["M 0 0 L 0 -1 A 1 1 0 0 1 1 0 Z", "M 0 0 L 1 0 A 1 1 0 1 1 0 -1 Z"]);
    expect(pieSlices([share(2, 1)])[0].d).toContain("A 1 1 0 1 1 0 1");
    expect(linePoints([share(0, 0), share(5, 0), share(10, 0)], 100, 50).map((p) => [p.x, p.y])).toEqual([
      [0, 50],
      [50, 25],
      [100, 0],
    ]);
  });
});

describe("forms", () => {
  const spec = {
    model: "shop.product",
    layout: [{ group: { fr: "Général" }, fields: ["name", "price"] }, { field: "status" }, { field: "extra", widget: "code" }],
  };

  test("a FormKrafter spec, grouped as laid out", () => {
    const form = formSpecOf(meta, spec, "fr");
    expect(form.id).toBe("column");
    const [group, status, extra] = form.children!;
    expect(group).toMatchObject({ type: "panel", id: "group", configs: { label: "Général" } });
    expect(group.children![0]).toMatchObject({
      id: "text",
      configs: { key: "name", label: "Nom" },
      validations: [{ validator: "required" }],
    });
    expect(group.children![1]).toMatchObject({ id: "number", dataType: "number" });
    expect(status).toMatchObject({
      id: "select",
      configs: { options: [{ value: "draft", label: "draft" }, { value: "live", label: "En ligne" }] },
    });
    expect(extra.id).toBe("code");
  });

  test("without a spec, every editable field; a sensitive one as a password", () => {
    const form = formSpecOf(meta);
    const keys = form.children!.map((b) => b.configs?.key);
    expect(keys).not.toContain("id");
    expect(form.children!.find((b) => b.configs?.key === "secret")?.id).toBe("password");
  });

  test("values in and out of the inputs", () => {
    expect(formData(meta, { launched: "2026-11-30T10:00:00Z", extra: { a: 1 }, price: null })).toEqual({
      launched: "2026-11-30",
      extra: '{\n  "a": 1\n}',
    });
    expect(recordOf(meta, { name: "Lampe", price: "12.5", stock: "3", extra: '{"a":1}', status: "", id: 9 })).toEqual({
      name: "Lampe",
      price: 12.5,
      stock: 3,
      extra: { a: 1 },
    });
    expect(recordOf(meta, { name: "Lampe", price: "12.5" }, spec)).toEqual({ name: "Lampe", price: 12.5 });
  });
});

describe("ops", () => {
  const dashboard: DashboardSpec = { cells: [{ kind: "count", x: 0, y: 0, w: 3, h: 2 }] };

  test("an edit never touches the original and can be undone", () => {
    const update = edit(dashboard, (d) => {
      d.cells.push({ kind: "records", x: 3, y: 0, w: 9, h: 4 });
    });
    expect(dashboard.cells).toHaveLength(1);
    expect(update.spec.cells).toHaveLength(2);
    const history = new SpecHistory<DashboardSpec>();
    history.record(update);
    const resized = setAt(update.spec, "/cells/0/w", 6);
    history.record(resized);
    expect(resized.spec.cells[0].w).toBe(6);
    const back = history.undo(resized.spec)!;
    expect(back.cells[0].w).toBe(3);
    expect(history.undo(back)!.cells).toHaveLength(1);
    expect(history.canUndo).toBe(false);
    expect(history.redo(dashboard)!.cells).toHaveLength(2);
  });
});
