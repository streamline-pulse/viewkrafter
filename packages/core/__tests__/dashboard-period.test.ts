import { describe, expect, test } from "bun:test";
import {
  addCell,
  deltaOf,
  durationText,
  emptyDashboard,
  figureText,
  periodFilters,
  radarPoints,
  ringSlices,
  setPeriod,
  updateCell,
  type Share,
} from "../lib/index.js";

const share = (value: string, count: number, part: number, scale: number): Share => ({
  value,
  label: value,
  count,
  figure: String(count),
  part,
  scale,
});

describe("figures", () => {
  test("a duration reads in its two largest units", () => {
    expect(durationText(0, "fr")).toBe("0 s");
    expect(durationText(45, "fr")).toBe("45 s");
    expect(durationText(3 * 86400 + 4 * 3600 + 120, "fr")).toBe("3 j 4 h");
    expect(durationText(2 * 3600 + 5 * 60, "en")).toBe("2 h 5 min");
    expect(durationText(86400 + 30, "en")).toBe("1 d");
  });

  test("an amount reads in its currency, or with two decimals", () => {
    expect(figureText(1500, "money", { currency: "EUR", locale: "en" })).toBe("€1,500.00");
    expect(figureText(12.5, "money", { locale: "en" })).toBe("12.50");
    expect(figureText(7, "duration", { locale: "fr" })).toBe("7 s");
    expect(figureText(2.345, undefined, { decimals: true, locale: "en" })).toBe("2.35");
  });

  test("a delta compares with the period before, when there was something", () => {
    expect(deltaOf(12, 10, "en")?.text).toBe("+20%");
    expect(deltaOf(5, 10, "en")?.part).toBe(-0.5);
    expect(deltaOf(5, 0, "en")).toBeNull();
  });
});

describe("period", () => {
  const today = new Date(2026, 11, 5, 15, 30);

  test("covers its days up to today included", () => {
    expect(periodFilters({ field: "created_at", days: 7 }, today)).toEqual([
      { field: "created_at", operator: "gte", value: "2026-11-29" },
      { field: "created_at", operator: "lt", value: "2026-12-06" },
    ]);
  });

  test("the period before has as many days, just before", () => {
    expect(periodFilters({ field: "created_at", days: 7 }, today, 1)).toEqual([
      { field: "created_at", operator: "gte", value: "2026-11-22" },
      { field: "created_at", operator: "lt", value: "2026-11-29" },
    ]);
  });

  test("no period, no filter", () => {
    expect(periodFilters(undefined, today)).toEqual([]);
  });

  test("is set and removed on the spec", () => {
    const set = setPeriod(emptyDashboard("case"), { field: "created_at", days: 30, compare: true }).spec;
    expect(set.period).toEqual({ field: "created_at", days: 30, compare: true });
    expect(setPeriod(set, undefined).spec.period).toBeUndefined();
  });
});

describe("charts", () => {
  test("a ring has a hole and one slice per share that weighs", () => {
    const slices = ringSlices([share("a", 3, 0.75, 1), share("b", 1, 0.25, 1 / 3), share("c", 0, 0, 0)]);
    expect(slices.map((s) => s.share.value)).toEqual(["a", "b"]);
    expect(slices[0].d).toContain("A 0.6 0.6");
    expect(ringSlices([share("all", 2, 1, 1)])[0].d.match(/M /g)?.length).toBe(2);
  });

  test("a radar has one axis per share, each at its scale", () => {
    const points = radarPoints([share("a", 4, 0.5, 1), share("b", 2, 0.25, 0.5), share("c", 2, 0.25, 0.5), share("d", 0, 0, 0)]);
    expect(points[0]).toMatchObject({ x: 0, y: -1, axisX: 0, axisY: -1 });
    expect(points[1]).toMatchObject({ x: 0.5, y: 0, axisX: 1, axisY: 0 });
    expect(points[3]).toMatchObject({ x: 0, y: 0 });
  });
});

describe("builder", () => {
  test("a text cell says something and keeps no field, filter or format", () => {
    const added = addCell(emptyDashboard("case"), "text").spec;
    expect(added.cells[0]).toMatchObject({ kind: "text", text: { fr: "Texte", en: "Text" }, w: 4, h: 2 });
    const cleared = updateCell(added, 0, { text: { fr: " " }, format: "duration", filters: [{ field: "a", operator: "eq", value: 1 }] }).spec;
    expect(cleared.cells[0].text).toEqual({ fr: "Texte", en: "Text" });
    expect(cleared.cells[0].format).toBeUndefined();
    expect(cleared.cells[0].filters).toBeUndefined();
  });

  test("a currency stays only with an amount", () => {
    const spec = { ...emptyDashboard("case"), cells: [{ kind: "sum" as const, field: "amount", x: 0, y: 0, w: 3, h: 2 }] };
    const money = updateCell(spec, 0, { format: "money", currency: "XOF" }).spec;
    expect(money.cells[0]).toMatchObject({ format: "money", currency: "XOF" });
    const plain = updateCell(money, 0, { format: "duration" }).spec;
    expect(plain.cells[0].format).toBe("duration");
    expect(plain.cells[0].currency).toBeUndefined();
  });
});
