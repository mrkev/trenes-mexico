import { useEffect, useRef, useState } from "react";
import { PARTS } from "./content.ts";
import { useT } from "./i18n.ts";

const N = 8;
const W = 960;
const B = W / N;
const LEN = 62;
const Y = 120;
type Train = { x: number; v: number };

const occupied = (x: number, i: number) => {
  const a = Math.floor((x - LEN) / B);
  const b = Math.floor(x / B);
  return i >= a && i <= b;
};

/** Toy model of fixed-block signalling: two trains, eight blocks. */
export function Blocks() {
  const t = useT();
  const [part, setPart] = useState("signal");
  const [held, setHeld] = useState(false);
  const [run, setRun] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [trains, setTrains] = useState<[Train, Train]>([{ x: 560, v: 70 }, { x: 150, v: 70 }]);
  const heldRef = useRef(held);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    heldRef.current = held;
  }, [held]);

  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let last = performance.now();
    let seen = true;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    if (root.current) io.observe(root.current);
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (seen)
        setTrains(([a, b]) => {
          const va = heldRef.current ? Math.max(0, a.v - 60 * dt) : Math.min(70, a.v + 35 * dt);
          // The rear train may run up to the start of the first occupied block.
          const limit = Math.floor((a.x - LEN) / B) * B - 14;
          const room = Math.max(0, limit - b.x);
          const vb = Math.min(b.v + 35 * dt, 78, Math.sqrt(2 * 45 * room));
          const next: [Train, Train] = [{ x: a.x + va * dt, v: va }, { x: b.x + vb * dt, v: vb }];
          // Both trains wrap together once the rear one has left the picture.
          return next[1].x - LEN > W ? [{ x: next[0].x - next[1].x, v: next[0].v }, { x: 0, v: next[1].v }] : next;
        });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [run]);

  const [a, b] = trains;
  const busy = Array.from({ length: N + 1 }, (_, i) => occupied(a.x, i) || occupied(b.x, i));
  const authority = Math.max(b.x, Math.min(W, Math.floor((a.x - LEN) / B) * B - 14));
  const sel = PARTS.find((p) => p.id === part)!;
  const hot = (id: string) => (part === id ? "part on" : "part");

  return (
    <div ref={root} className="blocks">
      <div className="scene">
        <svg viewBox={`0 0 ${W} 190`} role="img" aria-label={t({ es: "Dos trenes en la misma vía, separados por señales", en: "Two trains on one track, kept apart by signals" })}>
          {/* overpass with fallen-object detector */}
          <g className={hot("falling")}>
            <path d="M618 62H708V72H618ZM626 72V150M700 72V150" className="concrete" />
            <path d="M634 78L663 100L692 78" className="beam" />
          </g>
          {/* technical hut (interlocking) and control centre */}
          <g className={hot("interlocking")}><path d="M396 60h44v34h-44zM392 60l26-13 26 13" className="hut" /><path d="M418 94V150" className="wire" /></g>
          <g className={hot("control")}><path d="M30 18h74v46H30zM40 28h24v14H40zM70 28h24v14H70z" className="hut" /><path d="M104 40H418V47" className="wire" /></g>
          {busy.slice(0, N).map((o, i) => (
            <rect key={i} x={i * B + 2} y={150} width={B - 4} height={7} className={o ? "block busy" : "block"} />
          ))}
          <rect x={b.x} y={150} width={Math.max(0, authority - b.x)} height={7} className="authority" />
          <line x1={0} x2={W} y1={Y + 20} y2={Y + 20} className="railline" />
          {Array.from({ length: N }, (_, i) => {
            const c = busy[i] ? "red" : busy[i + 1] ? "yellow" : "green";
            return (
              <g key={i} transform={`translate(${i * B + 4} 0)`}>
                <g className={hot("signal")}>
                  <line x1={0} x2={0} y1={88} y2={Y + 20} className="post" />
                  <rect x={-7} y={60} width={14} height={36} rx={7} className="head" />
                  {["red", "yellow", "green"].map((k, j) => (
                    <circle key={k} cx={0} cy={68 + j * 10} r={4} className={`lamp ${k === c ? k : ""}`} />
                  ))}
                </g>
                <rect x={6} y={Y + 16} width={9} height={8} className={`counter ${hot("counter")}`} />
                <rect x={-22} y={Y + 21} width={12} height={5} className={`balise ${hot("balise")}`} />
              </g>
            );
          })}
          <g className={hot("hotbox")}><path d="M796 128h12v14h-12z" className="hotbox" /><path d="M796 130l-14-8M796 136l-14 0" className="beam" /></g>
          {[a, b].map((q, i) => (
            <g key={i} transform={`translate(${q.x - LEN} ${Y - 6})`} className={i ? "train rear" : "train front"}>
              <path d={`M4 0H${LEN - 16}Q${LEN - 2} 2 ${LEN} 20H0V4Q0 0 4 0Z`} />
              <path d={`M6 5H${LEN - 18}V11H6Z`} className="glass" />
            </g>
          ))}
        </svg>
      </div>
      <div className="row">
        <button className="primary" onClick={() => { setHeld(!held); setRun(true); }}>
          {held ? t({ es: "Dejar avanzar al tren rojo", en: "Let the red train go" }) : t({ es: "Detener el tren rojo", en: "Stop the red train" })}
        </button>
        <button onClick={() => setRun(!run)}>{run ? t({ es: "Pausar", en: "Pause" }) : t({ es: "Animar", en: "Animate" })}</button>
        <p className="fine">{t({ es: "El tren verde solo puede avanzar por la franja verde, que es su autorización de movimiento.", en: "The green train may only run along the green strip, which is its movement authority." })}</p>
      </div>
      <div className="parts">
        <div className="part-list">
          {PARTS.map((p) => (
            <button key={p.id} aria-pressed={part === p.id} onClick={() => setPart(p.id)}>{t(p.name)}</button>
          ))}
        </div>
        <div className="part-text" aria-live="polite">
          <h3>{t(sel.name)}</h3>
          <p>{t(sel.text)}</p>
          <p className="fine">{sel.ref}</p>
        </div>
      </div>
    </div>
  );
}
