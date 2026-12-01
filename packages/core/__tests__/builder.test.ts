import { expect, test } from "bun:test";
import {
  SpecHistory,
  addCell,
  emptyDashboard,
  fieldsFor,
  freeSpot,
  moveCell,
  removeCell,
  updateCell,
  validateView,
  type DashboardSpec,
  type ModelMeta,
} from "../lib/index.ts";

const meta: ModelMeta = {
  model: "shop.order",
  fields: [
    { name: "id", type: "integer", readonly: true },
    { name: "ref", type: "text" },
    { name: "total", type: "money" },
    { name: "status", type: "enum", options: ["new", "paid"] },
    { name: "token", type: "text", sensitive: true },
  ],
};

test("each kind computes on the fields it can", () => {
  expect(fieldsFor(meta, "sum").map((f) => f.name)).toEqual(["total"]);
  expect(fieldsFor(meta, "breakdown").map((f) => f.name)).toEqual(["ref", "status"]);
  expect(fieldsFor(meta, "count")).toEqual([]);
});

test("a new cell takes the first free place, row by row", () => {
  const cells = [{ kind: "count", x: 0, y: 0, w: 6, h: 2 }];
  expect(freeSpot(cells, 6, 2, 12)).toEqual({ x: 6, y: 0 });
  expect(freeSpot(cells, 8, 2, 12)).toEqual({ x: 0, y: 2 });
});

test("a dashboard built cell by cell, undone and redone", () => {
  const history = new SpecHistory<DashboardSpec>();
  let spec = emptyDashboard("shop.order");
  for (const kind of ["count", "sum", "breakdown"] as const) {
    const update = addCell(spec, kind, meta);
    history.record(update);
    spec = update.spec;
  }
  expect(spec.cells).toEqual([
    { kind: "count", x: 0, y: 0, w: 3, h: 2 },
    { kind: "sum", field: "total", x: 3, y: 0, w: 3, h: 2 },
    { kind: "breakdown", field: "ref", x: 6, y: 0, w: 6, h: 3 },
  ]);
  expect(validateView("dashboard", spec)).toEqual({ ok: true });

  const moved = moveCell(spec, 0, 20, -4);
  expect(moved.spec.cells[0]).toMatchObject({ x: 9, y: 0 });
  const retyped = updateCell(moved.spec, 1, { kind: "breakdown" }, meta);
  expect(retyped.spec.cells[1]).toMatchObject({ kind: "breakdown", field: "ref" });
  const counted = updateCell(retyped.spec, 1, { kind: "count" }, meta);
  expect(counted.spec.cells[1].field).toBeUndefined();
  const relabeled = updateCell(counted.spec, 1, { label: { fr: "Commandes" } });
  expect(relabeled.spec.cells[1].label).toEqual({ fr: "Commandes" });

  history.record(moved);
  history.record(retyped);
  const removed = removeCell(retyped.spec, 2);
  history.record(removed);
  expect(removed.spec.cells).toHaveLength(2);
  let back = history.undo(removed.spec)!;
  expect(back.cells).toHaveLength(3);
  back = history.undo(back)!;
  expect(back.cells[1].kind).toBe("sum");
  expect(history.redo(back)!.cells[1].kind).toBe("breakdown");
});
