// Pure geometry for the plan view of the ship alongside (no React here, so it can be tested).
// Ship coordinates: x forward from AP, y to port. The hull outline is schematic (no lines plan in scdp-input/0.1):
// transom stern, parallel body long enough for every bay, a pointed bow – sized from LOA, LBP, beam and the slots.
import type { ReplayState } from "./replay";
import type { Container, ScdpDoc } from "./types";

export const BOX40 = 12.192, BOX20 = 6.058, BOX_W = 2.438;

export interface HullGeom {
  xStern: number; xBow: number; xParAft: number; xParFwd: number; half: number;
  house: { x0: number; x1: number } | null;   // accommodation block (aft), when there is room behind the last bay
  breakwater: number;                          // x of the breakwater just forward of the first bay
}

const boxLen = (c?: Container) => (c && c.length_ft < 40 ? BOX20 : BOX40);

export function hullGeom(doc: ScdpDoc): HullGeom {
  const v = doc.vessel as ScdpDoc["vessel"] & { lbp_m?: number };
  const loa = v.loa_m, lbp = v.lbp_m ?? loa * 0.94, half = v.beam_m / 2;
  const xs = doc.slots.map((s) => s.x_m);
  const cargoAft = Math.min(...xs) - BOX40 / 2, cargoFwd = Math.max(...xs) + BOX40 / 2;
  let xStern = -(loa - lbp) * 0.35;
  const sternRun = 0.1 * loa;                                  // stern lines up to full breadth
  if (cargoAft < xStern + sternRun) xStern = cargoAft - sternRun;
  const xParAft = xStern + sternRun;
  const xParFwd = Math.max(xStern + 0.66 * loa, cargoFwd + 2);
  const xBow = Math.max(xStern + loa, xParFwd + 0.14 * loa);
  const room = cargoAft - (xStern + 0.03 * loa);
  const house = room >= 8 ? { x0: xStern + 0.03 * loa, x1: Math.min(cargoAft - 1.5, xStern + 0.03 * loa + 14) } : null;
  return { xStern, xBow, xParAft, xParFwd, half, house, breakwater: cargoFwd + 1.2 };
}

/** Half breadth of the deck outline at x (0 outside the hull). */
export function halfBreadth(g: HullGeom, x: number): number {
  if (x < g.xStern || x > g.xBow) return 0;
  if (x < g.xParAft) return g.half * (0.8 + 0.2 * Math.sqrt((x - g.xStern) / (g.xParAft - g.xStern)));
  if (x <= g.xParFwd) return g.half;
  const t = (x - g.xParFwd) / (g.xBow - g.xParFwd);
  return g.half * (1 - Math.pow(t, 1.7));
}

/** Closed deck outline (port side forward, then starboard back) in ship coordinates. */
export function hullOutline(g: HullGeom, n = 48): [number, number][] {
  const xs: number[] = [];
  for (let i = 0; i <= n; i++) xs.push(g.xStern + ((g.xBow - g.xStern) * i) / n);
  return [...xs.map((x) => [x, halfBreadth(g, x)] as [number, number]),
    ...xs.slice().reverse().map((x) => [x, -halfBreadth(g, x)] as [number, number])];
}

export type CellKind = "BOX" | "COVER" | "HOLD_BOX" | "HOLD_EMPTY" | "EMPTY";
export interface DeckCell { key: string; bay: number; row: number; x: number; y: number; len: number; kind: CellKind;
  fill: string; stroke: string; cover?: string; container?: string }

export function boxColour(c: Container, status: string | undefined): { fill: string; stroke: string } {
  if (status === "LIFTED" || status === "ON_TRUCK") return { fill: "#facc15", stroke: "#a16207" };
  if (c.action === "STAY") return { fill: "#cbd5e1", stroke: "#94a3b8" };
  if (c.action.startsWith("RESTOW")) return { fill: "#fb923c", stroke: "#c2410c" };
  return { fill: "#3b82f6", stroke: "#1d4ed8" };
}

/** What is seen from above in every (bay, row) position: the top box on deck, else the hatch cover,
 *  else (cover off) the top box in the hold or the empty hold. Same colours as the 2D bay plan. */
export function deckCells(doc: ScdpDoc, state?: ReplayState): DeckCell[] {
  const onShip = new Map<string, Container>();                  // slot -> box now in it
  for (const c of doc.containers) {
    const b = state?.boxes[c.container_id];
    const st = b?.status ?? "ON_SHIP";
    if (st === "ON_SHIP" || st === "LIFTED") onShip.set(b?.slot ?? c.slot_id, c);
  }
  const pos = new Map<string, typeof doc.slots>();
  for (const s of doc.slots) {
    const k = `${s.bay}:${s.row}`;
    pos.set(k, [...(pos.get(k) ?? []), s]);
  }
  const cells: DeckCell[] = [];
  for (const [k, ss] of pos) {
    const deck = ss.filter((s) => s.deck === "DECK").sort((a, b) => b.tier - a.tier);
    const hold = ss.filter((s) => s.deck === "HOLD").sort((a, b) => b.tier - a.tier);
    const ref = deck[0] ?? hold[0];
    const cover = ref.hatch_cover_id ?? hold[0]?.hatch_cover_id;
    const base = { key: k, bay: ref.bay, row: ref.row, x: ref.x_m, y: ref.y_m, cover };
    const top = deck.find((s) => onShip.has(s.slot_id));
    if (top) {
      const c = onShip.get(top.slot_id)!;
      cells.push({ ...base, len: boxLen(c), kind: "BOX", container: c.container_id,
        ...boxColour(c, state?.boxes[c.container_id]?.status) });
      continue;
    }
    const hs = cover ? state?.hatches[cover] ?? "CLOSED" : null;
    if (hold.length && hs && hs !== "OPEN") {
      cells.push({ ...base, len: BOX40, kind: "COVER", fill: "#64748b", stroke: "#475569" });
      continue;
    }
    const htop = hold.find((s) => onShip.has(s.slot_id));
    if (htop) {
      const c = onShip.get(htop.slot_id)!;
      const col = boxColour(c, state?.boxes[c.container_id]?.status);
      cells.push({ ...base, len: boxLen(c), kind: "HOLD_BOX", container: c.container_id, fill: col.fill, stroke: "#0f172a" });
    } else if (hold.length) {
      cells.push({ ...base, len: BOX40, kind: "HOLD_EMPTY", fill: "#1e293b", stroke: "#0f172a" });
    } else {
      cells.push({ ...base, len: BOX40, kind: "EMPTY", fill: "transparent", stroke: "#cbd5e1" });
    }
  }
  return cells;
}
