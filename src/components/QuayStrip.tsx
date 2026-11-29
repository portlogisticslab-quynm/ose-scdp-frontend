// Plan view of the ship alongside, seen from above, to scale: deck outline (stern, parallel body, bow), accommodation
// aft, hatch covers, the top box of every stack, quay apron with crane rails, ship-to-shore cranes with their boom over
// the ship. It only redraws the state the event log gives at time t (Đề cương 9.2).
import { useMemo } from "react";
import { deckCells, hullGeom, hullOutline } from "../lib/plan";
import type { ReplayState } from "../lib/replay";
import { qcX } from "../lib/replay";
import { worldOfShip } from "../lib/scene";
import type { ScdpDoc, SimEvent } from "../lib/types";

const LEGEND: [string, string, string][] = [
  ["#3b82f6", "#1d4ed8", "dỡ"], ["#fb923c", "#c2410c", "restow"], ["#cbd5e1", "#94a3b8", "ở lại tàu"],
  ["#facc15", "#a16207", "đang nhấc"], ["#64748b", "#475569", "nắp hầm"], ["#1e293b", "#0f172a", "hầm trống (nắp mở)"],
];

export default function QuayStrip({ doc, state, events }: { doc: ScdpDoc; state?: ReplayState; events: SimEvent[] }) {
  const g = useMemo(() => hullGeom(doc), [doc]);
  const outline = useMemo(() => hullOutline(g), [g]);
  const cells = useMemo(() => deckCells(doc, state), [doc, state]);

  // scale: same metres per pixel along and across the ship (true plan proportions)
  const ends = [worldOfShip(doc, g.xStern, 0, 0)[0], worldOfShip(doc, g.xBow, 0, 0)[0], ...doc.quay_cranes.map((q) => q.initial_x_m)];
  const lo = Math.min(...ends) - 12, hi = Math.max(...ends) + 12;
  const W = 1000, k = (W - 20) / (hi - lo);
  const top = 30, shipH = 2 * g.half * k, quayY = top + shipH + 10, apron = 64, H = quayY + apron + 4;
  const X = (x: number) => 10 + (x - lo) * k;
  const yMid = top + g.half * k;
  // ship point → screen (z > 0 is towards the quay, drawn downwards)
  const P = (x: number, y: number): [number, number] => {
    const [wx, , wz] = worldOfShip(doc, x, y, 0);
    return [X(wx), yMid + wz * k];
  };
  const path = (pts: [number, number][]) => "M" + pts.map((p) => P(p[0], p[1]).map((v) => v.toFixed(1)).join(",")).join(" L") + " Z";
  const rect = (x0: number, x1: number, y0: number, y1: number) => path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

  const bays = [...new Map(doc.slots.filter((s) => s.bay % 2 === 0).map((s) => [s.bay, s.x_m])).entries()];
  const covers = (doc.hatch_covers ?? []).map((h) => {
    const ys = doc.slots.filter((s) => h.bays.includes(s.bay) && h.rows.includes(s.row)).map((s) => s.y_m);
    return ys.length ? { id: h.cover_id, x: h.x_m, y0: Math.min(...ys) - 1.6, y1: Math.max(...ys) + 1.6 } : null;
  }).filter(Boolean) as { id: string; x: number; y0: number; y1: number }[];
  const railA = quayY + 14, railB = quayY + apron - 12;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded border border-slate-200" style={{ background: "#bae6fd" }}>
        {/* quay apron, fender line, crane rails, bollards */}
        <rect x={0} y={quayY} width={W} height={H - quayY} fill="#e2e8f0" />
        <line x1={0} x2={W} y1={quayY} y2={quayY} stroke="#0f172a" strokeWidth={2} />
        {[railA, railB].map((y) => <line key={y} x1={0} x2={W} y1={y} y2={y} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="10 3" />)}
        {Array.from({ length: Math.floor(W / 45) }, (_, i) => (
          <circle key={i} cx={20 + i * 45} cy={quayY + 6} r={2.2} fill="#334155" />
        ))}
        <text x={6} y={H - 6} fontSize={10} fill="#475569">Bến · ray cẩu</text>

        {/* hull: deck outline, sheer line, accommodation, breakwater */}
        <path d={path(outline)} fill="#7f1d1d" stroke="#450a0a" strokeWidth={1.5} />
        <path d={path(outline.map(([x, y]) => [x, y * 0.94] as [number, number]))} fill="#e5e7eb" stroke="#9ca3af" strokeWidth={0.8} />
        {g.house && (
          <g>
            <path d={rect(g.house.x1 - 2.2, g.house.x1, -g.half * 0.99, g.half * 0.99)} fill="#f8fafc" stroke="#64748b" />
            <path d={rect(g.house.x0, g.house.x1, -g.half * 0.62, g.half * 0.62)} fill="#ffffff" stroke="#64748b" />
            <path d={rect(g.house.x0 + 1, g.house.x0 + 4.5, -2, 2)} fill="#1e3a8a" stroke="#0f172a" />
          </g>
        )}
        <path d={path([[g.breakwater, -g.half * 0.9], [g.breakwater + 4, 0], [g.breakwater, g.half * 0.9], [g.breakwater + 0.8, g.half * 0.9], [g.breakwater + 4.8, 0], [g.breakwater + 0.8, -g.half * 0.9]])}
          fill="#9ca3af" />
        {[-0.45, 0.45].map((f) => {
          const [cx, cy] = P(g.xParFwd + (g.xBow - g.xParFwd) * 0.35, g.half * f * 0.8);
          return <circle key={f} cx={cx} cy={cy} r={Math.max(2, 1.4 * k)} fill="#475569" />;
        })}

        {/* hatch coamings, then what is seen from above in each stack */}
        {covers.map((c) => <path key={c.id} d={rect(c.x - 6.6, c.x + 6.6, c.y0, c.y1)} fill="#94a3b8" stroke="#475569" strokeWidth={0.8} />)}
        {cells.map((c) => (
          <path key={c.key} d={rect(c.x - c.len / 2 + 0.1, c.x + c.len / 2 - 0.1, c.y - 1.15, c.y + 1.15)}
            fill={c.fill} stroke={c.stroke} strokeWidth={0.6} opacity={c.kind === "HOLD_BOX" ? 0.75 : 1} />
        ))}
        {bays.map(([b, x]) => {
          const [bx] = P(x, 0);
          return <text key={b} x={bx} y={top - 6} fontSize={10} textAnchor="middle" fill="#0f172a" fontWeight={600}>{String(b).padStart(2, "0")}</text>;
        })}
        <text x={W - 8} y={14} fontSize={10} textAnchor="end" fill="#334155">{doc.vessel.name} · LOA {doc.vessel.loa_m} m · B {doc.vessel.beam_m} m</text>

        {/* ship-to-shore cranes: portal on the rails, boom across the ship, trolley over the stack being worked */}
        {Object.keys(state?.qcs ?? {}).map((q) => {
          const x = X(state ? qcX(state, q, events) : 0);
          const busy = !!state?.qcs[q].task;
          const col = busy ? "#d97706" : "#64748b";
          const bw = Math.max(5, 2.6 * k);
          return (
            <g key={q}>
              <rect x={x - bw / 2} y={top - 2} width={bw} height={railB - top + 6} fill={col} opacity={0.28} />
              <line x1={x - bw / 2} x2={x - bw / 2} y1={top - 2} y2={railB + 4} stroke={col} strokeWidth={1.2} />
              <line x1={x + bw / 2} x2={x + bw / 2} y1={top - 2} y2={railB + 4} stroke={col} strokeWidth={1.2} />
              {[railA, railB].map((y) => <rect key={y} x={x - 9} y={y - 4} width={18} height={8} rx={1.5} fill={col} />)}
              {busy && <rect x={x - bw / 2 - 2} y={yMid - 5} width={bw + 4} height={10} fill="#f59e0b" stroke="#78350f" />}
              <rect x={x - 17} y={2} width={34} height={14} rx={2} fill={busy ? "#f59e0b" : "#94a3b8"} />
              <text x={x} y={12} fontSize={9} textAnchor="middle" fill="#fff" fontWeight={600}>{q}</text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
        {LEGEND.map(([f, s, l]) => (
          <span key={l} className="inline-flex items-center gap-1">
            <span className="inline-block h-3 w-5 rounded-sm border" style={{ background: f, borderColor: s }} />{l}
          </span>
        ))}
        <span>Nhìn từ trên xuống, đúng tỉ lệ; ô = container trên cùng của mỗi chồng. Hình dáng thân tàu là sơ đồ (chưa có bản vẽ đường hình).</span>
      </div>
    </div>
  );
}
