import { useEffect, useRef, useState } from "react";
import { useNum, useT, type L } from "./i18n.ts";
import { SPEED_RAMP, TRANSIT } from "./map.ts";
import { distance, fmtKm, fmtTime, pickRide, STATIONS, type Route } from "./route.ts";
import { get, isNarrow, set, useStore, type LayerId } from "./store.ts";

const LAYERS: { id: LayerId; name: L; sw: string; hint?: L }[] = [
  { id: "stations", name: { es: "Estaciones", en: "Stations" }, sw: "sw-station", hint: { es: "De cerca, el área verde es el predio de cada estación según los planos.", en: "Zoom in and the green area is each station’s lot, as drawn in the plans." } },
  { id: "transit", name: { es: "Tren ligero y Mi Macro", en: "Light rail and Mi Macro (BRT)" }, sw: "sw-transit" },
  { id: "buses", name: { es: "Camiones que conectan", en: "Connecting buses" }, sw: "sw-bus", hint: { es: "Solo las rutas con parada a menos de 500 m de una estación del tren, el círculo punteado. De cerca, cada punto es una parada. Tócalo para ver sus rutas. Falta Guanajuato, donde no encontramos datos abiertos completos.", en: "Only routes with a stop within 500 m of a train station, the dashed circle. Zoom in and each dot is a stop. Tap one to see its routes. Guanajuato is missing because we found no complete open data there." } },
  { id: "speed", name: { es: "Velocidad de diseño", en: "Design speed" }, sw: "sw-speed" },
  { id: "sites", name: { es: "Talleres y edificios", en: "Depots and buildings" }, sw: "sw-site" },
  { id: "freight", name: { es: "Vías de Ferromex", en: "Ferromex tracks" }, sw: "sw-freight", hint: { es: "Vías de carga existentes. El tren va junto a ellas unos 91 km.", en: "Existing freight tracks. The new line runs beside them for about 91 km." } },
  { id: "row", name: { es: "Derecho de vía", en: "Right of way" }, sw: "sw-row", hint: { es: "Acércate para ver la franja de terreno del proyecto.", en: "Zoom in to see the strip of land the project takes." } },
  { id: "munis", name: { es: "Municipios", en: "Municipalities" }, sw: "sw-muni" },
  { id: "crossings", name: { es: "Cruces vehiculares", en: "Road crossings" }, sw: "sw-cross", hint: { es: "Amarillo: puente vehicular. Blanco: paso existente.", en: "Yellow: road overpass. White: existing crossing." } },
  { id: "loops", name: { es: "Laderos propuestos", en: "Proposed passing loops" }, sw: "sw-loop", hint: { es: "Cuatro sitios donde un tren podría rebasar a otro.", en: "Four places where one train could overtake another." } },
  { id: "pk", name: { es: "Kilómetros", en: "Kilometre posts" }, sw: "sw-pk" },
];

const NAMES = {
  pause: { es: "Pausar", en: "Pause" },
  again: { es: "Viajar otra vez", en: "Ride again" },
  resume: { es: "Seguir", en: "Resume" },
  board: { es: "Subir al tren", en: "Board the train" },
  off: { es: "Bajar", en: "Get off" },
};
const RATES = [1, 10, 30, 90];

export function Panel({ route }: { route: Route }) {
  const t = useT();
  const tab = useStore((s) => s.tab);
  // Only the phone layout looks at this: a sheet that is either open or peeking.
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const drag = useRef({ on: false, y: 0, dy: 0 });

  // Map credits sit just above the sheet, whatever its height.
  useEffect(() => {
    const el = panel.current!;
    const ro = new ResizeObserver(() => el.parentElement!.style.setProperty("--sheet", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const release = () => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    panel.current!.style.transform = "";
    if (d.dy < -30) setOpen(true);
    if (d.dy > 30) setOpen(false);
  };
  const tabs: [typeof tab, L][] = [
    ["ride", { es: "Viajar", en: "Ride" }],
    ["layers", { es: "Capas", en: "Layers" }],
    ["near", { es: "¿Qué tan cerca?", en: "How close?" }],
  ];
  return (
    <aside ref={panel} className={`panel ${open ? "" : "peek"} ${tab === "near" ? "short" : ""}`}>
      <div
        className="grip"
        onPointerDown={(e) => {
          if (!isNarrow()) return;
          drag.current = { on: true, y: e.clientY, dy: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.on) return;
          d.dy = e.clientY - d.y;
          panel.current!.style.transform = `translateY(${Math.max(open ? 0 : -24, open ? d.dy : Math.min(d.dy, 24))}px)`;
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={() => {
          if (Math.abs(drag.current.dy) < 6) setOpen(!open);
          drag.current.dy = 0;
        }}
      >
        <button className="handle" aria-expanded={open} aria-label={t({ es: "Mostrar más opciones", en: "Show more options" })} />
        <h1>{t({ es: "El tren Irapuato–Guadalajara, kilómetro a kilómetro", en: "The Irapuato–Guadalajara train, kilometre by kilometre" })}</h1>
      </div>
      <div className="tabs" role="tablist">
        {tabs.map(([id, name]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              set({ tab: id });
              setOpen(id !== "ride" || tab !== "ride" || !open);
            }}
          >
            {t(name)}
          </button>
        ))}
      </div>
      <div role="tabpanel" className={tab === "ride" ? undefined : "more"}>
        {tab === "ride" && <RideTab route={route} open={open} toggle={() => setOpen(!open)} />}
        {tab === "layers" && <LayersTab />}
        {tab === "near" && <NearTab route={route} />}
      </div>
    </aside>
  );
}

function useRide(route: Route) {
  const playing = useStore((s) => s.playing);
  const rideTime = useStore((s) => s.rideTime);
  const express = useStore((s) => s.express);
  const back = useStore((s) => s.back);
  const ride = pickRide(route.rides, { back, express });
  const now = ride.state(rideTime);
  const next = ride.stops.find((s) => s.arrive > rideTime);
  const started = rideTime > 0;
  const done = rideTime >= ride.total;

  const go = () => {
    if (playing) return set({ playing: false });
    document.getElementById("mapa")?.scrollIntoView();
    // Pick the ride up from wherever the cursor is.
    const at = get().pk;
    const atEnd = back ? at < 1000 : at > 277000;
    const from = done || (!started && atEnd) ? 0 : started ? rideTime : ride.timeAt(at);
    set({ rideTime: Math.max(from, 0.01), playing: true, follow: true, satellite: true, terrain: true });
  };
  /** Switch service or direction without moving the train. */
  const change = (to: { express?: boolean; back?: boolean }) => {
    const r = pickRide(route.rides, { back, express, ...to });
    set({ ...to, rideTime: started ? Math.max(0.01, r.timeAt(now.pk)) : 0 });
  };
  const name = playing ? NAMES.pause : done ? NAMES.again : started ? NAMES.resume : NAMES.board;
  return { playing, rideTime, express, back, ride, now, next, started, name, go, change, off: () => set({ playing: false, rideTime: 0 }) };
}

function Hud({ route, r }: { route: Route; r: ReturnType<typeof useRide> }) {
  const t = useT();
  const num = useNum();
  return (
    <div className="hud">
      <div className="speedo"><b>{num(r.now.kmh)}</b> km/h</div>
      <dl>
        <div><dt>{t({ es: "Próxima", en: "Next" })}</dt><dd>{r.next ? r.next.station.name : t({ es: "Fin del viaje", en: "End of the line" })}</dd></div>
        <div><dt>{t({ es: "Llega en", en: "Arrives in" })}</dt><dd>{r.next ? fmtTime(r.next.arrive - r.rideTime) : "–"}</dd></div>
        <div><dt>{t({ es: "Pendiente", en: "Gradient" })}</dt><dd>{num(route.at(r.now.pk).grade, 1)}%</dd></div>
      </dl>
    </div>
  );
}

/** Controls for the full-screen ride on phones. */
export function RideStrip({ route }: { route: Route }) {
  const t = useT();
  const rate = useStore((s) => s.rate);
  const r = useRide(route);
  return (
    <div className="strip">
      <Hud route={route} r={r} />
      <div className="row">
        <button className="primary" onClick={r.go}>{t(r.name)}</button>
        <button
          aria-label={t({ es: `Velocidad de la simulación: ×${rate}. Cambiar`, en: `Playback speed: ×${rate}. Change` })}
          onClick={() => set({ rate: RATES[(RATES.indexOf(rate) + 1) % RATES.length] })}
        >
          ×{rate}
        </button>
        <button onClick={() => r.change({ back: !r.back })}>{t({ es: "Dar vuelta", en: "Turn around" })}</button>
        <button onClick={r.off}>{t(NAMES.off)}</button>
      </div>
    </div>
  );
}

function RideTab({ route, open, toggle }: { route: Route; open: boolean; toggle: () => void }) {
  const t = useT();
  const rate = useStore((s) => s.rate);
  const follow = useStore((s) => s.follow);
  const r = useRide(route);
  const { back, express, change } = r;
  return (
    <>
      {!r.started ? (
        <p className="more">
          {t({
            es: `Un tren de pasajeros de 285 km, 10 estaciones y hasta 160 km/h, todavía sin construir. Súbete a una simulación hecha con los planos oficiales. Para salir de otro punto, elígelo en el perfil de abajo.`,
            en: `A 285 km passenger line with 10 stations and trains at up to 160 km/h, not built yet. Hop on a simulation built from the official plans. To start somewhere else, pick a point on the profile below.`,
          })}
        </p>
      ) : (
        <Hud route={route} r={r} />
      )}
      <div className="row">
        <button className="primary" onClick={r.go}>{t(r.name)}</button>
        {r.started && <button onClick={r.off}>{t(NAMES.off)}</button>}
        {r.playing && !follow && <button onClick={() => set({ follow: true })}>{t({ es: "Seguir al tren", en: "Follow the train" })}</button>}
        <button className="narrow" onClick={toggle}>{open ? t({ es: "Menos", en: "Less" }) : t({ es: "Opciones", en: "Options" })}</button>
      </div>
      <div className="more">
        <div className="row">
          <div className="seg" role="group" aria-label={t({ es: "Dirección", en: "Direction" })}>
            <button aria-pressed={!back} onClick={() => back && change({ back: false })}>{t({ es: "A Guadalajara", en: "To Guadalajara" })}</button>
            <button aria-pressed={back} onClick={() => !back && change({ back: true })}>{t({ es: "A Irapuato", en: "To Irapuato" })}</button>
          </div>
        </div>
        <div className="row">
          <div className="seg" role="group" aria-label={t({ es: "Servicio", en: "Service" })}>
            <button aria-pressed={!express} onClick={() => change({ express: false })}>{t({ es: "Con paradas", en: "All stops" })}</button>
            <button aria-pressed={express} onClick={() => change({ express: true })}>{t({ es: "Directo", en: "Non-stop" })}</button>
          </div>
          <div className="seg" role="group" aria-label={t({ es: "Velocidad de la simulación", en: "Playback speed" })}>
            {RATES.map((x) => (
              <button key={x} title={x === 1 ? t({ es: "Tiempo real", en: "Real time" }) : undefined} aria-pressed={rate === x} onClick={() => set({ rate: x })}>×{x}</button>
            ))}
          </div>
        </div>
        <p className="fine">
          {t({
            es: `×1 es tiempo real. Viaje completo: ${fmtTime(r.ride.total)}. Es un cálculo de este sitio, no un horario oficial: velocidades de la tabla publicada con tope de 160 km/h, aceleración de 0.5 m/s² y paradas de 90 segundos.`,
            en: `×1 is real time. Full trip: ${fmtTime(r.ride.total)}. This is our own estimate, not an official timetable: published speed table capped at 160 km/h, acceleration of 0.5 m/s² and 90-second stops.`,
          })}
        </p>
      </div>
    </>
  );
}

function LayersTab() {
  const t = useT();
  const layers = useStore((s) => s.layers);
  const satellite = useStore((s) => s.satellite);
  const terrain = useStore((s) => s.terrain);
  return (
    <>
      <div className="row">
        <div className="seg" role="group" aria-label={t({ es: "Fondo", en: "Base map" })}>
          <button aria-pressed={!satellite} onClick={() => set({ satellite: false })}>{t({ es: "Mapa", en: "Map" })}</button>
          <button aria-pressed={satellite} onClick={() => set({ satellite: true })}>{t({ es: "Satélite", en: "Satellite" })}</button>
        </div>
        <label className="check"><input type="checkbox" checked={terrain} onChange={(e) => set({ terrain: e.target.checked })} />{t({ es: "Relieve 3D", en: "3D terrain" })}</label>
      </div>
      <ul className="layers">
        {LAYERS.map((l) => (
          <li key={l.id}>
            <label className="check">
              <input type="checkbox" checked={layers[l.id]} onChange={(e) => set({ layers: { ...layers, [l.id]: e.target.checked } })} />
              <i className={`sw ${l.sw}`} />
              {t(l.name)}
            </label>
            {layers[l.id] && l.hint && <p className="fine">{t(l.hint)}</p>}
            {layers.transit && l.id === "transit" && (
              <ul className="key">
                {TRANSIT.map((x) => <li key={x.id}><i style={{ background: x.color }} />{x.name}</li>)}
              </ul>
            )}
            {layers.speed && l.id === "speed" && (
              <div className="ramp">
                {["<80", "80", "120", "160", "200"].map((x, i) => (
                  <span key={x}><i style={{ background: SPEED_RAMP[i] }} />{x}</span>
                ))}
                <span>km/h</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="fine">{t({ es: "El borde oscuro de la línea marca los viaductos. De cerca aparecen las vías, andenes y cambios del plano original.", en: "Dark edges on the line mark viaducts. Zoom in for the tracks, platforms and switches from the original drawing." })}</p>
    </>
  );
}

function NearTab({ route }: { route: Route }) {
  const t = useT();
  const num = useNum();
  const spot = useStore((s) => s.spot);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const fmt = (m: number) => (m < 1000 ? `${num(Math.round(m / 10) * 10)} m` : `${num(m / 1000, 1)} km`);
  const locate = () => {
    setErr(false);
    if (!navigator.geolocation) return setErr(true);
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(false);
        set({ spot: { lon: p.coords.longitude, lat: p.coords.latitude } });
      },
      () => {
        setBusy(false);
        setErr(true);
      },
      { timeout: 15000 },
    );
  };
  const n = spot && route.nearest(spot.lon, spot.lat);
  const st = spot && [...STATIONS].sort((a, b) => distance(a, spot) - distance(b, spot))[0];
  return (
    <>
      <p className={spot ? "wide" : undefined}>{t({ es: "Toca cualquier punto del mapa para medir su distancia a la vía.", en: "Tap anywhere on the map to measure how far it is from the track." })}</p>
      <div className="row">
        <button className="primary" onClick={locate} disabled={busy}>{busy ? t({ es: "Buscando…", en: "Locating…" }) : t({ es: "Usar mi ubicación", en: "Use my location" })}</button>
        {spot && <button onClick={() => set({ spot: null })}>{t({ es: "Borrar", en: "Clear" })}</button>}
      </div>
      {err && <p role="alert">{t({ es: "No pudimos obtener tu ubicación. Toca el mapa para elegir un punto.", en: "We couldn't get your location. Tap the map to pick a point." })}</p>}
      {n && st && (
        <dl className="near">
          <div><dt>{t({ es: "A la vía", en: "To the track" })}</dt><dd>{fmt(n.d)}</dd></div>
          <div><dt>{t({ es: "Punto más cercano", en: "Closest point" })}</dt><dd>km {fmtKm(n.pk)}</dd></div>
          <div><dt>{t({ es: "Estación más cercana", en: "Closest station" })}</dt><dd>{st.name}, {fmt(distance(st, spot))}</dd></div>
        </dl>
      )}
      <p className={spot ? "fine wide" : "fine"}>{t({ es: "Distancias en línea recta al trazo V6, que puede cambiar. Tu ubicación no sale de tu navegador.", en: "Straight-line distances to alignment V6, which may change. Your location never leaves your browser." })}</p>
    </>
  );
}
