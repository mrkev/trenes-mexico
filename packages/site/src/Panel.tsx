import { useState } from "react";
import { useNum, useT, type L } from "./i18n.ts";
import { SPEED_RAMP } from "./map.ts";
import { distance, fmtKm, fmtTime, pickRide, STATIONS, type Rides, type Route } from "./route.ts";
import { get, set, useStore, type LayerId } from "./store.ts";

const LAYERS: { id: LayerId; name: L; sw: string; hint?: L }[] = [
  { id: "stations", name: { es: "Estaciones", en: "Stations" }, sw: "sw-station" },
  { id: "speed", name: { es: "Velocidad de diseño", en: "Design speed" }, sw: "sw-speed" },
  { id: "sites", name: { es: "Talleres y edificios", en: "Depots and buildings" }, sw: "sw-site" },
  { id: "freight", name: { es: "Vías de Ferromex", en: "Ferromex tracks" }, sw: "sw-freight", hint: { es: "Vías de carga existentes. El tren va junto a ellas unos 91 km.", en: "Existing freight tracks. The new line runs beside them for about 91 km." } },
  { id: "row", name: { es: "Derecho de vía y predios", en: "Right of way and parcels" }, sw: "sw-row", hint: { es: "Acércate para ver la franja de terreno del proyecto.", en: "Zoom in to see the strip of land the project takes." } },
  { id: "munis", name: { es: "Municipios", en: "Municipalities" }, sw: "sw-muni" },
  { id: "crossings", name: { es: "Cruces vehiculares", en: "Road crossings" }, sw: "sw-cross", hint: { es: "Amarillo: puente vehicular. Blanco: paso existente.", en: "Yellow: road overpass. White: existing crossing." } },
  { id: "loops", name: { es: "Laderos propuestos", en: "Proposed passing loops" }, sw: "sw-loop", hint: { es: "Cuatro sitios donde un tren podría rebasar a otro.", en: "Four places where one train could overtake another." } },
  { id: "pk", name: { es: "Kilómetros", en: "Kilometre posts" }, sw: "sw-pk" },
];

export function Panel({ route, rides }: { route: Route; rides: Rides }) {
  const t = useT();
  const tab = useStore((s) => s.tab);
  const tabs: [typeof tab, L][] = [
    ["ride", { es: "Viajar", en: "Ride" }],
    ["layers", { es: "Capas", en: "Layers" }],
    ["near", { es: "¿Qué tan cerca?", en: "How close?" }],
  ];
  return (
    <aside className="panel">
      <h1>{t({ es: "El tren Irapuato–Guadalajara, kilómetro a kilómetro", en: "The Irapuato–Guadalajara train, kilometre by kilometre" })}</h1>
      <div className="tabs" role="tablist">
        {tabs.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => set({ tab: id })}>{t(name)}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "ride" && <RideTab route={route} rides={rides} />}
        {tab === "layers" && <LayersTab />}
        {tab === "near" && <NearTab route={route} />}
      </div>
    </aside>
  );
}

function RideTab({ route, rides }: { route: Route; rides: Rides }) {
  const t = useT();
  const num = useNum();
  const { playing, rideTime, rate, express, back, follow } = {
    playing: useStore((s) => s.playing),
    rideTime: useStore((s) => s.rideTime),
    rate: useStore((s) => s.rate),
    express: useStore((s) => s.express),
    back: useStore((s) => s.back),
    follow: useStore((s) => s.follow),
  };
  const ride = pickRide(rides, { back, express });
  const now = ride.state(rideTime);
  const next = ride.stops.find((s) => s.arrive > rideTime);
  const started = rideTime > 0;
  const done = rideTime >= ride.total;

  const go = () => {
    if (playing) return set({ playing: false });
    // On phones the map is above this button.
    document.getElementById("mapa")?.scrollIntoView();
    // Pick the ride up from wherever the cursor is.
    const at = get().pk;
    const atEnd = back ? at < 1000 : at > 277000;
    const from = done || (!started && atEnd) ? 0 : started ? rideTime : ride.timeAt(at);
    set({ rideTime: Math.max(from, 0.01), playing: true, follow: true, satellite: true, terrain: true });
  };
  /** Switch service or direction without moving the train. */
  const change = (to: { express?: boolean; back?: boolean }) => {
    const r = pickRide(rides, { back, express, ...to });
    set({ ...to, rideTime: started ? r.timeAt(now.pk) : 0 });
  };

  return (
    <>
      {!started ? (
        <p>
          {t({
            es: `Un tren de pasajeros de 285 km, 10 estaciones y hasta 160 km/h, todavía sin construir. Súbete a una simulación hecha con los planos oficiales. Para salir de otro punto, elígelo en el perfil de abajo.`,
            en: `A 285 km passenger line with 10 stations and trains at up to 160 km/h, not built yet. Hop on a simulation built from the official plans. To start somewhere else, pick a point on the profile below.`,
          })}
        </p>
      ) : (
        <div className="hud">
          <div className="speedo"><b>{num(now.kmh)}</b> km/h</div>
          <dl>
            <div><dt>{t({ es: "Próxima", en: "Next" })}</dt><dd>{next ? next.station.name : t({ es: "Fin del viaje", en: "End of the line" })}</dd></div>
            <div><dt>{t({ es: "Llega en", en: "Arrives in" })}</dt><dd>{next ? fmtTime(next.arrive - rideTime) : "–"}</dd></div>
            <div><dt>{t({ es: "Pendiente", en: "Gradient" })}</dt><dd>{num(route.at(now.pk).grade, 1)}%</dd></div>
          </dl>
        </div>
      )}
      <div className="row">
        <button className="primary" onClick={go}>
          {playing ? t({ es: "Pausar", en: "Pause" }) : done ? t({ es: "Viajar otra vez", en: "Ride again" }) : started ? t({ es: "Seguir", en: "Resume" }) : t({ es: "Subir al tren", en: "Board the train" })}
        </button>
        {started && <button onClick={() => set({ playing: false, rideTime: 0 })}>{t({ es: "Bajar", en: "Get off" })}</button>}
        {playing && !follow && <button onClick={() => set({ follow: true })}>{t({ es: "Seguir al tren", en: "Follow the train" })}</button>}
      </div>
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
          {[1, 10, 30, 90].map((r) => (
            <button key={r} title={r === 1 ? t({ es: "Tiempo real", en: "Real time" }) : undefined} aria-pressed={rate === r} onClick={() => set({ rate: r })}>×{r}</button>
          ))}
        </div>
      </div>
      <p className="fine">
        {t({
          es: `×1 es tiempo real. Viaje completo: ${fmtTime(ride.total)}. Es un cálculo de este sitio, no un horario oficial: velocidades de la tabla publicada con tope de 160 km/h, aceleración de 0.5 m/s² y paradas de 90 segundos.`,
          en: `×1 is real time. Full trip: ${fmtTime(ride.total)}. This is our own estimate, not an official timetable: published speed table capped at 160 km/h, acceleration of 0.5 m/s² and 90-second stops.`,
        })}
      </p>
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
      <p className="fine">{t({ es: "El borde oscuro de la línea marca los viaductos. De cerca aparecen las vías, andenes y cambios del plano original. El mapa pega la línea al suelo, también donde irá en viaducto.", en: "Dark edges on the line mark viaducts. Zoom in for the tracks, platforms and switches from the original drawing. The map drapes the line over the ground, even where it will be on a viaduct." })}</p>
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
      <p>{t({ es: "Toca cualquier punto del mapa para medir su distancia a la vía.", en: "Tap anywhere on the map to measure how far it is from the track." })}</p>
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
      <p className="fine">{t({ es: "Distancias en línea recta al trazo V6, que puede cambiar. Tu ubicación no sale de tu navegador.", en: "Straight-line distances to alignment V6, which may change. Your location never leaves your browser." })}</p>
    </>
  );
}
