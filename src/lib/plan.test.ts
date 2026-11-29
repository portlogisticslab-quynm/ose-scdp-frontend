import { describe, expect, it } from "vitest";
import fx from "./replay.fixture.json";
import { endTime, stateAt } from "./replay";
import { BOX40, BOX_W, deckCells, halfBreadth, hullGeom, hullOutline } from "./plan";
import type { ScdpDoc, SimEvent } from "./types";

const doc = fx.doc as unknown as ScdpDoc;
const events = fx.events as SimEvent[];

describe("plan view of the ship alongside", () => {
  it("every slot footprint lies inside the deck outline", () => {
    const g = hullGeom(doc);
    for (const s of doc.slots) {
      const need = Math.abs(s.y_m) + BOX_W / 2;
      expect(halfBreadth(g, s.x_m - BOX40 / 2) >= need && halfBreadth(g, s.x_m + BOX40 / 2) >= need).toBe(true);
    }
    expect(g.xBow - g.xStern >= doc.vessel.loa_m - 1e-9).toBe(true);
    const o = hullOutline(g);
    expect(o[0][0]).toBe(g.xStern);
    expect(Math.max(...o.map((p) => p[0]))).toBe(g.xBow);
  });

  it("one cell per (bay,row); covers until opened, emptied at the end except the restowed box", () => {
    const pos = new Set(doc.slots.map((s) => `${s.bay}:${s.row}`));
    const c0 = deckCells(doc, stateAt(doc, events, 0));
    expect(c0.length).toBe(pos.size);
    const T = endTime(events);
    const end = deckCells(doc, stateAt(doc, events, T));
    expect(end.filter((c) => c.kind === "BOX" || c.kind === "HOLD_BOX").length).toBe(1);
    const restow = doc.containers.find((c) => c.action === "RESTOW_QUAY")!;
    expect(end.find((c) => c.container === restow.container_id)!.fill).toBe("#fb923c");
    for (const c of end) expect(c.kind === "BOX" || c.kind === "HOLD_BOX" || c.kind === "COVER" || c.kind === "HOLD_EMPTY" || c.kind === "EMPTY").toBe(true);
  });

  it("a box being lifted is yellow", () => {
    const lift = events.find((e) => e.type === "LIFT_OFF")!;
    const cells = deckCells(doc, stateAt(doc, events, lift.t_s));
    expect(cells.find((c) => c.container === lift.container)?.fill).toBe("#facc15");
  });
});
