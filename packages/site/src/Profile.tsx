import { useEffect, useMemo, useRef, useState } from "react";
import { useNum, useT } from "./i18n.ts";
import { fmtKm, OPERATING_MAX, seek, STATIONS, type Route } from "./route.ts";
import { useStore } from "./store.ts";

const TOP = 20;
const BOTTOM = 18;
const WINDOW = 10000;

/** The line seen from the side: a chart that doubles as a scrubber for the map. */
export function Profile({ route }: { route: Route }) {
  const t = useT();
  const num = useNum();
  const pk = useStore((s) => s.pk);
  const [mode, setMode] = useState<"elevation" | "speed">("elevation");
  const [close, setClose] = useState(false);
  const [w, setW] = useState(900);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const H = w < 600 ? 100 : 132;
  const L = route.length;
  // Zoomed in, the window follows the cursor in 100 m steps.
  const from = close ? Math.round(Math.min(Math.max(pk - WINDOW / 2, 0), L - WINDOW) / 100) * 100 : 0;
  const to = close ? from + WINDOW : L;

  const g = useMemo(() => {
    const r = route.raw;
    const i0 = Math.floor(from / 100);
    const i1 = Math.min(r.pk.length - 1, Math.ceil(to / 100));
    // West is left, as on the map, so km 0 (Irapuato) sits at the right.
    const x = (k: number) => ((to - k) / (to - from)) * w;
    let lo = 0;
    let hi = 210;
    if (mode === "elevation") {
      const vals = [...r.rail.slice(i0, i1 + 1), ...r.ground.slice(i0, i1 + 1)];
      lo = Math.min(...vals);
      hi = Math.max(...vals);
      const pad = Math.max(10, (hi - lo) * 0.08);
      lo -= pad;
      hi += pad;
    }
    const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM);
    const path = (a: number[], step = false) => {
      let d = "";
      for (let i = i0; i <= i1; i++) {
        const X = x(r.pk[i]).toFixed(1);
        const Y = y(a[i]).toFixed(1);
        d += i === i0 ? `M${X} ${Y}` : step ? `H${X}V${Y}` : `L${X} ${Y}`;
      }
      return d;
    };
    const step = close ? 20 : mode === "speed" ? 80 : H < 132 ? 400 : 200;
    const ticks: number[] = [];
    if (hi - lo < step * 6) for (let v = Math.ceil(lo / step) * step; v < hi; v += step) ticks.push(v);
    else for (let v = Math.ceil(lo / (step * 2)) * step * 2; v < hi; v += step * 2) ticks.push(v);
    const xt: number[] = [];
    const xs = close ? 2000 : w < 600 ? 100000 : 50000;
    for (let k = Math.ceil(from / xs) * xs; k <= to; k += xs) xt.push(k);
    const area = `${path(r.ground)}L${x(r.pk[i1])} ${H - BOTTOM}L${x(r.pk[i0])} ${H - BOTTOM}Z`;
    return { x, y, ticks, xt, area, rail: path(r.rail), speed: path(r.speed, true) };
  }, [route, from, to, w, H, mode, close]);

  const s = route.at(pk);
  const above = Math.round(s.rail - s.ground);
  const here = STATIONS.find((q) => Math.abs(q.pk - pk) < 400);
  const seekX = (clientX: number) => {
    const b = box.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - b.left) / b.width));
    seek(route, to - f * (to - from));
  };

  return (
    <div className="profile">
      <div className="profile-head">
        <p className="readout" aria-live="off">
          <b className="km">km {fmtKm(pk)}</b>
          <span>{here ? here.name : s.muni}</span>
          <span className="wide">{t({ es: "Vía a", en: "Track at" })} {num(s.rail)} m</span>
          <span>
            {s.viaduct ? `${t({ es: "viaducto", en: "viaduct" })}, ` : ""}
            {Math.abs(above) < 5
              ? t({ es: "al nivel del suelo", en: "at ground level" })
              : above > 0
                ? t({ es: `≈ ${above} m sobre el suelo`, en: `≈ ${above} m above ground` })
                : t({ es: `≈ ${-above} m bajo el suelo`, en: `≈ ${-above} m below ground` })}
          </span>
          <span className="wide">{t({ es: "diseño", en: "design" })} {num(s.speed)} km/h</span>
        </p>
        <div className="row">
        <div className="seg">
          <button aria-pressed={mode === "elevation"} onClick={() => setMode("elevation")}>{t({ es: "Altura", en: "Height" })}</button>
          <button aria-pressed={mode === "speed"} onClick={() => setMode("speed")}>{t({ es: "Velocidad", en: "Speed" })}</button>
        </div>
        <div className="seg">
          <button aria-pressed={close} onClick={() => setClose(!close)}><span className="wide">{t({ es: "Acercar a ", en: "Zoom to " })}</span>10 km</button>
        </div>
        </div>
      </div>
      <div
        ref={box}
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label={t({ es: "Posición en la línea", en: "Position along the line" })}
        aria-valuemin={0}
        aria-valuemax={Math.round(L / 1000)}
        aria-valuenow={Math.round(pk / 1000)}
        aria-valuetext={`km ${fmtKm(pk)}, ${s.muni}`}
        onPointerDown={(e) => {
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (!close) seekX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          if (close) seek(route, Math.min(L, Math.max(0, pk + (e.movementX / w) * WINDOW)));
          else seekX(e.clientX);
        }}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: 100, ArrowUp: 100, ArrowRight: -100, ArrowDown: -100, PageUp: 5000, PageDown: -5000 }[e.key];
          const next = e.key === "Home" ? 0 : e.key === "End" ? L : d ? pk + d * (e.shiftKey ? 10 : 1) : null;
          if (next === null) return;
          e.preventDefault();
          seek(route, Math.min(L, Math.max(0, next)));
        }}
      >
        <svg width={w} height={H} aria-hidden="true">
          {g.ticks.map((v) => (
            <g key={v}>
              <line x1={0} x2={w} y1={g.y(v)} y2={g.y(v)} className="grid" />
              <text x={4} y={g.y(v) - 3} className="tick">{num(v)} {mode === "speed" ? "km/h" : "m"}</text>
            </g>
          ))}
          {mode === "elevation" ? (
            <>
              <path d={g.area} className="ground" />
              {route.raw.viaducts.filter(([a, b]) => b > from && a < to).map(([a, b]) => (
                <rect key={a} x={g.x(Math.min(b, to))} width={Math.max(1.5, g.x(Math.max(a, from)) - g.x(Math.min(b, to)))} y={H - BOTTOM} height={5} className="via" />
              ))}
              <path d={g.rail} className="rail" />
            </>
          ) : (
            <>
              <path d={g.speed} className="speed" />
              <line x1={0} x2={w} y1={g.y(OPERATING_MAX)} y2={g.y(OPERATING_MAX)} className="cap" />
            </>
          )}
          {g.xt.map((k) => (
            <text key={k} x={g.x(k)} y={H - 1} className="tick" textAnchor={g.x(k) > w - 20 ? "end" : g.x(k) < 20 ? "start" : "middle"}>{k === 0 ? "km 0" : k / 1000}</text>
          ))}
          {STATIONS.filter((q) => q.pk >= from && q.pk <= to).map((q) => (
            <g key={q.id}>
              <line x1={g.x(q.pk)} x2={g.x(q.pk)} y1={TOP - 4} y2={H - BOTTOM} className="stop" />
              {(close || (w > 760 && !["aeropuerto", "tlaquepaque", "zapopan"].includes(q.id))) && (
                <text x={g.x(q.pk)} y={11} className="stop-name" textAnchor="middle">{q.name.replace(" del Rincón", "").replace(" de Morelos", "").replace(" de Guadalupe", "").replace(" Centro", "")}</text>
              )}
            </g>
          ))}
          <line x1={g.x(pk)} x2={g.x(pk)} y1={TOP - 6} y2={H - BOTTOM} className="cursor" />
          <circle cx={g.x(pk)} cy={mode === "elevation" ? g.y(s.rail) : g.y(s.speed)} r={5} className="cursor-dot" />
        </svg>
      </div>
      <p className="legend">
        {mode === "elevation" ? (
          <>
            <span><i className="l-rail" />{t({ es: "Vía", en: "Track" })}</span>
            <span><i className="l-ground" />{t({ es: "Terreno", en: "Ground" })}</span>
            <span><i className="l-via" />{t({ es: "Viaducto", en: "Viaduct" })}</span>
          </>
        ) : (
          <>
            <span><i className="l-speed" />{t({ es: "Velocidad de diseño", en: "Design speed" })}</span>
            <span><i className="l-cap" />{t({ es: "Máximo de operación, 160 km/h", en: "Operating maximum, 160 km/h" })}</span>
          </>
        )}
      </p>
    </div>
  );
}
