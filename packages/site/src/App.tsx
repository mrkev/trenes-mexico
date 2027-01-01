import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { Blocks } from "./Blocks.tsx";
import { BIDS, DOCS, DRIVE, HIGHLIGHTS, OPEN_QUESTIONS, REPO, SOURCES, TIMELINE } from "./content.ts";
import { pick, useNum, useT, type Lang } from "./i18n.ts";
import { createMap, TRANSIT, type MapApi } from "./map.ts";
import nearby from "./nearby.json";
import { Panel, RideStrip } from "./Panel.tsx";
import { Profile } from "./Profile.tsx";
import { fmtKm, fmtTime, pickRide, Route, STATIONS } from "./route.ts";
import { get, set, subscribe, useStore } from "./store.ts";

const setLang = (lang: Lang) => {
  set({ lang });
  try {
    localStorage.setItem("lang", lang);
  } catch {
    // not saved, still applied
  }
};

type Near = { lines: { r: string; stop: string; m: number }[]; buses: string[] };

/** Local transport within reach of a station. Built by scripts/build_transit.py. */
function Nearby({ id }: { id: string }) {
  const t = useT();
  const num = useNum();
  const near = (nearby as Record<string, Near>)[id];
  if (!near) return null;
  const n = near.buses.length;
  return (
    <div className="nearby">
      {near.lines.length > 0 && (
        <ul>
          {near.lines.map((l) => {
            const line = TRANSIT.find((x) => x.id === l.r)!;
            return (
              <li key={l.r}>
                <i style={{ background: line.color }} />
                <span><b>{line.name}</b> {t({ es: `a ${num(l.m)} m, parada ${l.stop}`, en: `${num(l.m)} m away, ${l.stop} stop` })}</span>
              </li>
            );
          })}
        </ul>
      )}
      {n > 0 && (
        <details>
          <summary>{n === 1 ? t({ es: "1 ruta de camión", en: "1 bus route" }) : t({ es: `${n} rutas de camión`, en: `${n} bus routes` })}</summary>
          {near.buses.join(", ")}
        </details>
      )}
    </div>
  );
}

export function App() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const [route, setRoute] = useState<Route | null>(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    fetch("data/route.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setRoute(new Route(d)))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = pick({ es: "Tren Irapuato–Guadalajara, kilómetro a kilómetro", en: "Irapuato–Guadalajara train, kilometre by kilometre" }, lang);
  }, [lang]);

  return (
    <>
      <header className="top" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
        <a href="#mapa" className="brand">Irapuato <i aria-hidden="true" /> Guadalajara</a>
        <nav id="menu" className={menu ? "open" : undefined} onClick={() => setMenu(false)}>
          <a href="#lugares">{t({ es: "Lugares", en: "Places" })}</a>
          <a href="#estaciones">{t({ es: "Estaciones", en: "Stations" })}</a>
          <a href="#senales">{t({ es: "Señales", en: "Signals" })}</a>
          <a href="#historia">{t({ es: "Historia", en: "Timeline" })}</a>
          <a href="#documentos">{t({ es: "Documentos", en: "Documents" })}</a>
          <a href="#acerca">{t({ es: "Acerca de", en: "About" })}</a>
        </nav>
        <button className="burger" aria-expanded={menu} aria-controls="menu" aria-label={t({ es: "Menú", en: "Menu" })} onClick={() => setMenu(!menu)}>
          <i />
        </button>
        <div className="seg lang" role="group" aria-label="Idioma / Language">
          <button aria-pressed={lang === "es"} onClick={() => setLang("es")} lang="es">ES</button>
          <button aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">EN</button>
        </div>
      </header>
      {failed && <p className="failed" role="alert">{t({ es: "No se pudieron cargar los datos del trazo. Recarga la página.", en: "The route data didn’t load. Reload the page." })}</p>}
      {route ? <Loaded route={route} /> : <div className="explorer" id="mapa" />}
    </>
  );
}

function Loaded({ route }: { route: Route }) {
  const t = useT();
  const num = useNum();
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<MapApi | null>(null);
  const [ready, setReady] = useState(false);
  const riding = useStore((s) => s.rideTime > 0);
  const lost = useStore((s) => s.playing && !s.follow);

  useEffect(() => {
    let gone = false;
    createMap(el.current!, route, () => setReady(true)).then((m) => {
      if (gone) m.destroy();
      else api.current = m;
    });
    return () => {
      gone = true;
      api.current?.destroy();
      api.current = null;
    };
  }, [route]);

  // The ride clock
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const s = get();
      if (!s.playing) {
        raf = 0;
        return;
      }
      const ride = pickRide(route.rides, s);
      const time = Math.min(ride.total, s.rideTime + (Math.min(100, now - last) / 1000) * s.rate);
      last = now;
      set({ rideTime: time, pk: ride.state(time).pk, playing: time < ride.total });
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (get().playing && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const un = subscribe(wake);
    wake();
    return () => {
      un();
      cancelAnimationFrame(raf);
    };
  }, [route]);

  // Shareable position: #km=195.7
  useEffect(() => {
    let timer = 0;
    let pk = get().pk;
    const un = subscribe(() => {
      const s = get();
      if (s.pk === pk || s.playing) return;
      pk = s.pk;
      clearTimeout(timer);
      timer = window.setTimeout(() => history.replaceState(null, "", `#km=${(pk / 1000).toFixed(1)}`), 400);
    });
    return () => {
      un();
      clearTimeout(timer);
    };
  }, []);

  const go = (pk: number, zoom?: number) => {
    set({ pk, playing: false, rideTime: 0 });
    api.current?.flyTo(pk, zoom);
    document.getElementById("mapa")?.scrollIntoView();
  };
  const st = route.raw.stats;
  const max = Math.max(...BIDS.map((b) => b.amount));

  return (
    <main>
      <section className={riding ? "explorer riding" : "explorer"} id="mapa">
        <div className="stage">
          <div ref={el} className="map" role="region" aria-label={t({ es: "Mapa del trazo", en: "Route map" })} />
          {!ready && <p className="loading">{t({ es: "Cargando el trazo…", en: "Loading the route…" })}</p>}
          <button className="whole" onClick={() => api.current?.overview()}>{t({ es: "Ver toda la línea", en: "See the whole line" })}</button>
          {lost && <button className="refollow" onClick={() => set({ follow: true })}>{t({ es: "Seguir al tren", en: "Follow the train" })}</button>}
          <Panel route={route} />
        </div>
        {riding && <RideStrip route={route} />}
        <Profile route={route} />
      </section>

      <section className="intro">
        <p className="lead">
          {t({
            es: `El gobierno de México planea una línea nueva de doble vía entre Irapuato y Zapopan, y con ella un viaje en tren de la Ciudad de México a Guadalajara en poco más de cuatro horas. La obra aún no empieza. Este mapa se hizo con los planos que la agencia de trenes, ATTRAPI, compartió con las empresas que compitieron por instalar las señales.`,
            en: `Mexico's government plans a new double-track line between Irapuato and Zapopan, and with it a train trip from Mexico City to Guadalajara in a little over four hours. Construction hasn't started. This map is built from the plans that the rail agency, ATTRAPI, shared with the companies bidding to install the signals.`,
          })}
        </p>
        <dl className="facts">
          <div><dt>{t({ es: "de línea", en: "of line" })}</dt><dd>{num(st.length / 1000, 1)} km</dd></div>
          <div><dt>{t({ es: `en ${st.viaducts} viaductos`, en: `on ${st.viaducts} viaducts` })}</dt><dd>{num(st.viaduct / 1000, 1)} km</dd></div>
          <div><dt>{t({ es: "curvas", en: "curves" })}</dt><dd>{st.curves}</dd></div>
          <div><dt>{t({ es: "municipios", en: "municipalities" })}</dt><dd>{route.raw.munis.length}</dd></div>
          <div><dt>{t({ es: "entre trenes, como mínimo", en: "minimum gap between trains" })}</dt><dd>5 min</dd></div>
        </dl>
      </section>

      <section id="lugares">
        <h2>{t({ es: "Seis lugares que vale la pena ver", en: "Six places worth a look" })}</h2>
        <div className="places">
          {HIGHLIGHTS.map((h) => (
            <button key={h.pk} className="place" onClick={() => go(h.pk, h.zoom)}>
              <Sketch route={route} pk={h.pk} />
              <span className="fig">{t(h.fig)}</span>
              <strong>{t(h.title)}</strong>
              <span>{t(h.text)}</span>
              <span className="goto">{t({ es: "Ver en el mapa", en: "See on the map" })}, km {num(h.pk / 1000, 1)}</span>
            </button>
          ))}
        </div>
        <p className="fine">{t({ es: "Los dibujos muestran 10 km de vía (rojo) y terreno (gris) alrededor de cada punto, con la altura exagerada. Las alturas salen de integrar las pendientes publicadas y compararlas con un modelo del terreno, así que son aproximadas, con unos 10 metros de margen.", en: "The sketches show 10 km of track (red) and ground (grey) around each point, with height exaggerated. Heights come from adding up the published gradients and comparing them with a terrain model, so they are approximate, give or take some 10 metres." })}</p>
      </section>

      <section id="estaciones">
        <h2>{t({ es: "Las diez estaciones", en: "The ten stations" })}</h2>
        <div className="scroll">
          <table className="stations">
            <thead>
              <tr>
                <th>{t({ es: "Estación", en: "Station" })}</th>
                <th>km</th>
                <th>{t({ es: "Tiempo estimado*", en: "Estimated time*" })}</th>
                <th>{t({ es: "Tipo", en: "Type" })}</th>
                <th>{t({ es: "Demanda", en: "Demand" })}</th>
                <th>{t({ es: "Construcción", en: "Build" })}</th>
              </tr>
            </thead>
            <tbody>
              {STATIONS.map((s, i) => (
                <tr key={s.id}>
                  <th scope="row">
                    <button onClick={() => go(s.pk, 14.8)}>{s.name}</button>
                    {s.note && <small>{t(s.note)}</small>}
                    <Nearby id={s.id} />
                  </th>
                  <td className="n" data-label="km">{fmtKm(s.pk)}</td>
                  <td className="n" data-label={t({ es: "Tiempo*", en: "Time*" })}>{fmtTime(route.rides.out.all.stops[i].arrive)}</td>
                  <td data-label={t({ es: "Tipo", en: "Type" })}>{t(s.kind)}</td>
                  <td data-label={t({ es: "Demanda", en: "Demand" })}>{t(s.demand)}</td>
                  <td data-label={t({ es: "Construcción", en: "Build" })}>{t(s.build)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fine">{t({ es: "* Desde el km 0, a la salida de Irapuato, con todas las paradas. Cálculo de este sitio. La estación de Irapuato pertenece al tramo Querétaro–Irapuato.", en: "* From km 0, just outside Irapuato, calling at every stop. Our own estimate. Irapuato station itself belongs to the Querétaro–Irapuato section." })}</p>
        <p className="fine">{t({ es: "El transporte cercano viene de los datos de la Secretaría de Transporte de Jalisco. Incluye tren ligero y Mi Macro a menos de 1.2 km en línea recta, y camiones a menos de 500 m. En las estaciones de Guanajuato no lo mostramos porque no encontramos datos abiertos completos.", en: "Nearby transport comes from Jalisco’s transport ministry. It covers light rail and Mi Macro within 1.2 km in a straight line, and buses within 500 m. The Guanajuato stations show none because we found no complete open data there." })}</p>
      </section>

      <section id="senales">
        <h2>{t({ es: "Cómo se evita un choque", en: "How collisions are prevented" })}</h2>
        <p className="body">
          {t({ es: "La licitación detrás de ", en: "The tender behind " })}
          <a href="#documentos">{t({ es: "los documentos que usa este sitio", en: "the documents this site uses" })}</a>
          {t({ es: " no es para poner rieles, sino para el sistema que mantiene separados a los trenes. Detén el primer tren y mira qué hace el segundo.", en: " isn't for laying track, but for the system that keeps trains apart. Stop the first train and watch what the second one does." })}
        </p>
        <Blocks />
      </section>

      <section id="ofertas">
        <h2>{t({ es: "Quién lo instalará", en: "Who will install it" })}</h2>
        <p className="body">{t({ es: "Seis competidores ofrecieron un precio por los sistemas de señalización, telecomunicaciones y control. Ganó CAF, con la segunda oferta más baja. El precio y la calidad técnica valían 50 puntos cada uno.", en: "Six bidders named a price for the signalling, telecoms and control systems. CAF won with the second-lowest offer. Price and technical quality were worth 50 points each." })}</p>
        <table className="bids">
          <caption>{t({ es: "Ofertas en millones de pesos, IVA incluido", en: "Bids in millions of pesos, VAT included" })}</caption>
          <tbody>
            {BIDS.map((b) => (
              <tr key={b.amount} className={b.won ? "won" : ""}>
                <th scope="row">{t(b.name)}{b.won && <em>{t({ es: "Ganador", en: "Winner" })}</em>}</th>
                <td><i style={{ width: `${(b.amount / max) * 100}%` }} /><span>{num(b.amount)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="fine">
          {t({ es: "Fuente: ", en: "Source: " })}<a href={TIMELINE[6].src}>Correo</a>{t({ es: ", con el acta de apertura del 12 de noviembre de 2026. Este contrato es una parte pequeña del costo total anunciado, de 127,486 millones de pesos.", en: ", citing the bid-opening record of 12 November 2026. This contract is a small part of the announced total cost of 127,486 million pesos." })}
        </p>
      </section>

      <section id="historia">
        <h2>{t({ es: "Qué ha pasado y qué falta", en: "What has happened and what is next" })}</h2>
        <ol className="timeline">
          {TIMELINE.map((e) => (
            <li key={e.title.es} className={e.future ? "future" : ""}>
              <time>{t(e.date)}</time>
              <div>
                <h3>{t(e.title)}</h3>
                <p>{t(e.text)} <a href={e.src}>{t({ es: "Fuente", en: "Source" })}</a></p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="dudas">
        <h2>{t({ es: "Lo que todavía no cuadra", en: "What doesn't add up yet" })}</h2>
        <div className="qa">
          {OPEN_QUESTIONS.map((q) => (
            <div key={q.q.es}><h3>{t(q.q)}</h3><p>{t(q.a)}</p></div>
          ))}
        </div>
      </section>

      <section id="documentos">
        <h2>{t({ es: "Lee los documentos originales", en: "Read the original documents" })}</h2>
        <p className="body">
          {t({ es: "Todos están en español en la carpeta pública de la licitación. Los términos de referencia citan también los anexos 3 y 6, que no están en ella.", en: "They are all in Spanish, in the tender's public folder. The terms of reference also cite annexes 3 and 6, which are not in it." })}
        </p>
        <p><a className="primary" href={DRIVE}>{t({ es: "Abrir la carpeta en Google Drive", en: "Open the folder in Google Drive" })}</a></p>
        <ul className="docs">
          {DOCS.map((d) => (
            <li key={d.name}><a href={d.url}>{d.name}</a><small>{t(d.size)}</small><p>{t(d.text)}</p></li>
          ))}
        </ul>
      </section>

      <section id="fuentes">
        <h2>{t({ es: "Fuentes para seguir investigando", en: "Sources for digging further" })}</h2>
        {SOURCES.map((g) => (
          <div key={g.group.es}>
            <h3>{t(g.group)}</h3>
            <ul className="docs">
              {g.items.map((s) => (
                <li key={s.url}><a href={s.url}>{s.name}</a><p>{t(s.text)}</p></li>
              ))}
            </ul>
          </div>
        ))}
        <h3>{t({ es: "Datos de este sitio", en: "This site's data" })}</h3>
        <p className="body">
          {t({ es: "Descarga lo que procesamos: ", en: "Download what we processed: " })}
          <a href="data/overview.json" download="irapuato-guadalajara.geojson">{t({ es: "trazo en GeoJSON", en: "route as GeoJSON" })}</a>, <a href="data/route.json" download>{t({ es: "perfil cada 100 m en JSON", en: "profile every 100 m as JSON" })}</a>.{" "}
          <a href={REPO}>{t({ es: "Código y método en GitHub", en: "Code and method on GitHub" })}</a>.
        </p>
      </section>

      <section id="acerca">
        <h2>{t({ es: "Quién hizo este sitio", en: "Who made this site" })}</h2>
        <p className="body">
          {t({ es: "Soy Kevin Chavez, ingeniero de software en Guadalajara. Hice este sitio como pasatiempo, por curiosidad y por el gusto que me da este proyecto.", en: "I'm Kevin Chavez, a software engineer in Guadalajara. I made this site as a hobby, out of curiosity and appreciation for the project." })}
        </p>
        <p className="body">
          {t({ es: "¿Encontraste un error o tienes un comentario? ", en: "Found a mistake, or have a comment? " })}
          <a href={`${REPO}/issues`}>{t({ es: "Escríbelo en los issues de GitHub", en: "Post it on GitHub issues" })}</a>.
        </p>
        <p className="links">
          <a href="https://aykev.dev">aykev.dev</a>
          <a href="https://twitter.com/aykev">Twitter: @aykev</a>
          <a href="https://github.com/mrkev">GitHub: @mrkev</a>
        </p>
      </section>

      <footer>
        <p>{t({ es: "Sitio independiente, sin relación con ATTRAPI ni con el gobierno de México. Los planos son preliminares y pueden cambiar. Información al 31 de diciembre de 2026.", en: "An independent site, not affiliated with ATTRAPI or the Mexican government. The plans are preliminary and may change. Information as of 31 December 2026." })}</p>
      </footer>
    </main>
  );
}

/** Small side view of the 10 km around a point. */
function Sketch({ route, pk }: { route: Route; pk: number }) {
  const r = route.raw;
  const a = Math.round(Math.min(Math.max(pk - 5000, 0), route.length - 10000) / 100);
  const idx = Array.from({ length: 101 }, (_, i) => a + i);
  const all = idx.flatMap((i) => [r.rail[i], r.ground[i]]);
  const mid = (Math.max(...all) + Math.min(...all)) / 2;
  const span = Math.max(150, Math.max(...all) - Math.min(...all));
  const y = (v: number) => (38 - ((v - mid) / span) * 60).toFixed(1);
  const d = (arr: number[]) => idx.map((i, j) => `${j ? "L" : "M"}${300 - j * 3} ${y(arr[i])}`).join("");
  const x = (300 - (pk / 100 - a) * 3).toFixed(1);
  return (
    <svg viewBox="0 0 300 76" className="sketch" aria-hidden="true" preserveAspectRatio="none">
      <path d={`${d(r.ground)}L0 76L300 76Z`} className="ground" />
      <line x1={x} x2={x} y1={0} y2={76} className="cursor" />
      <path d={d(r.rail)} className="rail" />
    </svg>
  );
}
