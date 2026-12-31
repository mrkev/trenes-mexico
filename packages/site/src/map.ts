import type * as GeoJSON from "geojson";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { pick } from "./i18n.ts";
import { EXISTING_CROSSINGS, LOOPS, OVERPASSES, SITES, seek, STATIONS, type Route } from "./route.ts";
import { get, isNarrow, set, startPk, subscribe, type LayerId, type State } from "./store.ts";

// Bundled by Vite, so the worker and its shared chunk ship with the site.
maplibregl.setWorkerUrl(workerUrl);

const BASE = "https://tiles.openfreemap.org/styles/positron";
const RED = "#d92b2b";
export const SPEED_RAMP = ["#8fcfa9", "#63b184", "#3d9468", "#17704a", "#0b4029"];
export const BOUNDS: [[number, number], [number, number]] = [[-103.56, 20.5], [-101.28, 21.16]];

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[] = []): FC => ({ type: "FeatureCollection", features });
const point = (lon: number, lat: number, properties = {}): GeoJSON.Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates: [lon, lat] },
});
const line = (coordinates: [number, number][], properties = {}): GeoJSON.Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "LineString", coordinates },
});

const VISIBLE: Record<LayerId, string[]> = {
  speed: ["speed"],
  stations: [],
  sites: ["yard", "site"],
  munis: ["muni-line", "muni-label"],
  freight: ["freight", "freight-ties"],
  row: ["row", "row-freight", "parcel"],
  crossings: ["crossings"],
  loops: ["loops"],
  pk: ["pk", "pk-label"],
};

// Which side of its dot each station's name goes, so neighbours don't collide.
type Side = "top" | "bottom" | "left" | "right";
const SIDE: Record<string, Side> = { silao: "right", aeropuerto: "left", "san-francisco": "left", tepatitlan: "bottom", tlaquepaque: "bottom", guadalajara: "left" };
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;

export type MapApi = {
  flyTo(pk: number, zoom?: number): void;
  overview(): void;
  destroy(): void;
};

export async function createMap(el: HTMLElement, route: Route, onReady: () => void): Promise<MapApi> {
  let style: StyleSpecification;
  let glyphs = true;
  try {
    const r = await fetch(BASE);
    if (!r.ok) throw new Error(String(r.status));
    style = await r.json();
  } catch {
    // Base map down: the line and the satellite layer still work without it.
    glyphs = false;
    style = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#e9eeec" } }] };
  }

  const touch = matchMedia("(pointer: coarse)").matches;
  const map = new maplibregl.Map({
    container: el,
    style,
    bounds: BOUNDS,
    fitBoundsOptions: { padding: padding() },
    maxPitch: 75,
    attributionControl: { compact: true },
    cooperativeGestures: touch,
  });
  let bearing: number | null = null;
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  map.addControl(new maplibregl.ScaleControl({}), "bottom-right");
  // On phones the credits start folded behind their "i" button.
  if (isNarrow()) map.once("load", () => el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
  // A new size (entering or leaving full screen) needs the chase camera framed again.
  map.on("resize", () => (bearing = null));
  if (import.meta.env.DEV) Object.assign(window, { map });

  // Zoomed far out (phones), minor stations shrink to a dot.
  const far = () => el.classList.toggle("far", map.getZoom() < 7.6);
  map.on("zoom", far);
  far();

  let ready = false;
  let dead = false;
  const src = (id: string) => map.getSource(id) as GeoJSONSource | undefined;

  map.on("load", async () => {
    const overview: FC = await fetch("data/overview.json").then((r) => r.json());
    if (dead) return;
    build(overview);
    ready = true;
    sync(get(), null);
    onReady();
    if (startPk !== null) api.flyTo(startPk);
    const detail: FC = await fetch("data/detail.json").then((r) => r.json());
    if (!dead) src("detail")?.setData(detail);
  });

  function build(overview: FC) {
    map.addSource("sat", {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 18,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    });
    const dem = {
      type: "raster-dem" as const,
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      encoding: "terrarium" as const,
      tileSize: 256,
      maxzoom: 13,
      attribution: "Terrain: Mapzen / AWS Terrain Tiles",
    };
    map.addSource("dem", dem);
    map.addSource("dem-shade", dem);
    map.addSource("ov", { type: "geojson", data: overview, attribution: "Trazo V6: ATTRAPI" });
    map.addSource("detail", { type: "geojson", data: fc() });
    map.addSource("extra", {
      type: "geojson",
      data: fc([
        ...OVERPASSES.map((k) => point(route.at(k).lon, route.at(k).lat, { k: "psv" })),
        ...EXISTING_CROSSINGS.map((k) => point(route.at(k).lon, route.at(k).lat, { k: "pve" })),
        ...LOOPS.map((k) => line(route.slice(k - 700, k + 700), { k: "loop" })),
      ]),
    });
    map.addSource("train", { type: "geojson", data: fc() });
    map.addSource("cursor", { type: "geojson", data: fc() });
    map.addSource("spot", { type: "geojson", data: fc() });

    // Under the base map's labels, so place names stay readable.
    const firstLabel = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const k = (v: string): maplibregl.FilterSpecification => ["==", ["get", "k"], v];
    const w = (...stops: number[]): maplibregl.ExpressionSpecification =>
      ["interpolate", ["linear"], ["zoom"], ...stops] as unknown as maplibregl.ExpressionSpecification;

    map.addLayer({ id: "sat", type: "raster", source: "sat", layout: { visibility: "none" } }, firstLabel);
    map.addLayer({ id: "shade", type: "hillshade", source: "dem-shade", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#4c6357" } }, firstLabel);
    map.addLayer({ id: "muni-line", type: "line", source: "ov", filter: k("muni"), paint: { "line-color": "#5b6b7d", "line-width": 1.2, "line-dasharray": [4, 2] } }, firstLabel);
    map.addLayer({ id: "row", type: "line", source: "detail", filter: k("row"), minzoom: 10, paint: { "line-color": "#b8860b", "line-width": w(10, 0.6, 16, 2) } });
    map.addLayer({ id: "row-freight", type: "line", source: "detail", filter: k("row-freight"), minzoom: 9, paint: { "line-color": "#7a5cc0", "line-width": w(9, 0.6, 16, 2) } });
    map.addLayer({ id: "parcel", type: "line", source: "detail", filter: k("parcel"), minzoom: 11, paint: { "line-color": "#0f8a6b", "line-width": 1.6 } });
    map.addLayer({ id: "freight", type: "line", source: "ov", filter: k("freight"), paint: { "line-color": "#6b5b45", "line-width": w(7, 1, 14, 2) } });
    map.addLayer({ id: "freight-ties", type: "line", source: "ov", filter: k("freight"), paint: { "line-color": "#6b5b45", "line-width": w(7, 4, 14, 8), "line-dasharray": [0.2, 2] } });

    // The line: white casing, viaduct "rails" either side, then the route itself.
    map.addLayer({ id: "casing", type: "line", source: "ov", filter: k("axis"), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": w(6, 6, 14, 12) } });
    map.addLayer({ id: "viaduct", type: "line", source: "ov", filter: k("viaduct"), maxzoom: 15, paint: { "line-color": "#12352a", "line-width": w(6, 6, 14, 11) } });
    map.addLayer({ id: "axis", type: "line", source: "ov", filter: k("axis"), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": RED, "line-width": w(6, 3, 14, 5), "line-opacity": w(15, 1, 16, 0.25) } });
    map.addLayer({ id: "speed", type: "line", source: "ov", filter: k("speed"), paint: { "line-color": ["match", ["get", "c"], 0, SPEED_RAMP[0], 1, SPEED_RAMP[1], 2, SPEED_RAMP[2], 3, SPEED_RAMP[3], SPEED_RAMP[4]], "line-width": w(6, 4, 14, 7) } });
    map.addLayer({ id: "loops", type: "line", source: "extra", filter: k("loop"), paint: { "line-color": "#7a5cc0", "line-width": w(6, 5, 14, 5), "line-gap-width": w(6, 4, 14, 8) } });

    // Track-level drawing, from the CAD linework in the KMZ.
    map.addLayer({ id: "site", type: "fill", source: "detail", filter: k("site"), paint: { "fill-color": "#7a5cc0", "fill-opacity": 0.25 } });
    map.addLayer({ id: "yard", type: "line", source: "detail", filter: k("yard"), minzoom: 12, paint: { "line-color": "#7a5cc0", "line-width": 1.2 } });
    map.addLayer({ id: "viaduct-outline", type: "line", source: "detail", filter: k("viaduct-outline"), minzoom: 14, paint: { "line-color": "#12352a", "line-width": 1 } });
    map.addLayer({ id: "platform", type: "fill", source: "detail", filter: k("platform"), minzoom: 13, paint: { "fill-color": "#ffcf00", "fill-outline-color": "#12352a" } });
    map.addLayer({ id: "platform-line", type: "line", source: "detail", filter: k("platform-line"), minzoom: 13, paint: { "line-color": "#12352a", "line-width": 1 } });
    map.addLayer({ id: "track", type: "line", source: "detail", filter: ["in", ["get", "k"], ["literal", ["track", "siding", "switch"]]], minzoom: 14.5, paint: { "line-color": ["match", ["get", "k"], "track", RED, "siding", "#12352a", "#b88a00"], "line-width": w(14, 1, 18, 3) } });

    map.addLayer({ id: "pk", type: "circle", source: "ov", filter: k("pk"), minzoom: 9, paint: { "circle-radius": 3, "circle-color": "#fff", "circle-stroke-color": "#12352a", "circle-stroke-width": 1.5 } });
    if (glyphs) {
      map.addLayer({ id: "pk-label", type: "symbol", source: "ov", filter: ["all", k("pk"), ["any", ["get", "major"], [">=", ["zoom"], 10]]] as unknown as maplibregl.FilterSpecification, layout: { "text-field": ["concat", "km ", ["to-string", ["get", "km"]]], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.3] }, paint: { "text-color": "#12352a", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
      map.addLayer({ id: "muni-label", type: "symbol", source: "ov", filter: k("muni"), layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: { "text-color": "#3b4a5c", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
    }
    map.addLayer({ id: "crossings", type: "circle", source: "extra", filter: ["in", ["get", "k"], ["literal", ["psv", "pve"]]], paint: { "circle-radius": w(6, 3, 12, 7), "circle-color": ["match", ["get", "k"], "psv", "#ffcf00", "#fff"], "circle-stroke-color": "#12352a", "circle-stroke-width": 1.5 } });

    map.addLayer({ id: "spot-line", type: "line", source: "spot", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#12352a", "line-width": 2, "line-dasharray": [2, 1.5] } });
    map.addLayer({ id: "spot", type: "circle", source: "spot", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 7, "circle-color": "#0f6b45", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "cursor", type: "circle", source: "cursor", paint: { "circle-radius": 7, "circle-color": "#ffcf00", "circle-stroke-color": "#12352a", "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "train-case", type: "line", source: "train", layout: { "line-cap": "round" }, paint: { "line-color": "#fff", "line-width": w(8, 11, 16, 20) } });
    map.addLayer({ id: "train", type: "line", source: "train", layout: { "line-cap": "round" }, paint: { "line-color": "#12352a", "line-width": w(8, 7, 16, 14) } });

    map.on("click", (e) => {
      if (get().tab === "near") {
        set({ spot: { lon: e.lngLat.lng, lat: e.lngLat.lat } });
        return;
      }
      const hit = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ["axis"] });
      if (hit.length) seek(route, route.nearest(e.lngLat.lng, e.lngLat.lat).pk);
    });
    map.on("mousemove", "casing", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "casing", () => (map.getCanvas().style.cursor = ""));
    map.on("dragstart", () => get().playing && set({ follow: false }));
  }

  // ---- HTML markers
  const popups: maplibregl.Popup[] = [];
  const stationMarkers = STATIONS.map((s) => {
    const b = document.createElement("button");
    b.className = "plate";
    b.textContent = s.name;
    b.setAttribute("aria-label", s.name);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      seek(route, s.pk);
      if (!get().playing) api.flyTo(s.pk);
    });
    const side = s.id === "guadalajara" && el.clientWidth < 600 ? "bottom" : (SIDE[s.id] ?? "top");
    b.classList.add(`at-${side}`);
    if (!["leon", "guadalajara"].includes(s.id)) b.classList.add("minor");
    return new maplibregl.Marker({ element: b, anchor: OPPOSITE[side] }).setLngLat([s.lon, s.lat]);
  });
  const siteMarkers = SITES.map((s) => {
    const b = document.createElement("button");
    b.className = "site-dot";
    const popup = new maplibregl.Popup({ offset: 12, maxWidth: "260px" });
    popups.push(popup);
    return new maplibregl.Marker({ element: b }).setLngLat([s.lon, s.lat]).setPopup(popup);
  });

  function labelSites(lang: State["lang"]) {
    SITES.forEach((s, i) => {
      const div = document.createElement("div");
      const h = document.createElement("strong");
      h.textContent = pick(s.name, lang);
      const p = document.createElement("p");
      p.textContent = pick(s.text, lang);
      div.append(h, p);
      popups[i].setDOMContent(div);
      const el = siteMarkers[i].getElement();
      el.title = pick(s.name, lang);
      el.setAttribute("aria-label", pick(s.name, lang));
    });
  }

  // ---- state -> map
  function sync(s: State, prev: State | null) {
    if (!ready) return;
    const ch = <K extends keyof State>(k: K) => !prev || prev[k] !== s[k];
    if (ch("lang")) labelSites(s.lang);
    if (ch("satellite")) {
      map.setLayoutProperty("sat", "visibility", s.satellite ? "visible" : "none");
      map.setLayoutProperty("shade", "visibility", s.satellite ? "none" : "visible");
    }
    if (ch("terrain")) map.setTerrain(s.terrain ? { source: "dem", exaggeration: 1.4 } : null);
    if (ch("layers")) {
      for (const id of Object.keys(VISIBLE) as LayerId[])
        for (const l of VISIBLE[id])
          if (map.getLayer(l)) map.setLayoutProperty(l, "visibility", s.layers[id] ? "visible" : "none");
      for (const m of stationMarkers) if (s.layers.stations) m.addTo(map); else m.remove();
      for (const m of siteMarkers) if (s.layers.sites) m.addTo(map); else m.remove();
    }
    if (ch("spot")) {
      if (s.spot) {
        const n = route.at(route.nearest(s.spot.lon, s.spot.lat).pk);
        src("spot")?.setData(fc([line([[s.spot.lon, s.spot.lat], [n.lon, n.lat]]), point(s.spot.lon, s.spot.lat)]));
        const b = new maplibregl.LngLatBounds([s.spot.lon, s.spot.lat], [s.spot.lon, s.spot.lat]).extend([n.lon, n.lat]);
        map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        map.fitBounds(b, { padding: padding(60), maxZoom: 14, pitch: 0, bearing: 0 });
      } else src("spot")?.setData(fc());
    }
    if (ch("playing") && !s.playing) bearing = null;
    if (touch && ch("rideTime")) {
      // Full-screen rides have no page to scroll, so one finger can move the map.
      if (s.rideTime > 0 && isNarrow()) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
    }
    if (ch("pk") || ch("playing") || ch("back") || ch("rideTime")) {
      const p = route.at(s.pk);
      const riding = s.playing || s.rideTime > 0;
      src("train")?.setData(riding ? fc([line(s.back ? route.slice(s.pk, Math.min(route.length, s.pk + 200)) : route.slice(Math.max(0, s.pk - 200), Math.max(s.pk, 1)))]) : fc());
      src("cursor")?.setData(riding ? fc() : fc([point(p.lon, p.lat)]));
      if (s.playing && s.follow) {
        const dir = s.back ? -1 : 1;
        const a = route.at(s.pk - 300 * dir);
        const b = route.at(s.pk + 900 * dir);
        const want = (Math.atan2((b.lon - a.lon) * Math.cos((p.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;
        if (bearing === null) {
          bearing = want;
          map.jumpTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 14.2), pitch: 62, bearing, padding: padding() });
        } else {
          bearing += (((want - bearing + 540) % 360) - 180) * 0.06;
          map.jumpTo({ center: [p.lon, p.lat], bearing });
        }
      }
    }
    if (ch("follow") && s.follow) bearing = null;
  }

  let last = get();
  const unsub = subscribe(() => {
    const s = get();
    const p = last;
    last = s;
    sync(s, p);
  });

  /** Leaves room for the floating panel on wide screens. */
  function padding(extra = 30) {
    const panel = el.parentElement?.querySelector<HTMLElement>(".panel");
    const wide = !isNarrow();
    // On phones the panel covers the bottom of the map, or its left side in landscape.
    const beside = !wide && !!panel && panel.offsetWidth < el.clientWidth * 0.7;
    const left = wide ? 460 : beside ? panel.offsetWidth + 100 : 30;
    const sheet = wide || beside || !panel ? 0 : Math.min(panel.offsetHeight, el.clientHeight * 0.45);
    return { top: 40 + extra, bottom: 20 + extra + sheet, left: left + extra, right: 40 + extra };
  }

  const api: MapApi = {
    flyTo(pk, zoom = 14) {
      const s = route.at(pk);
      map.flyTo({ center: [s.lon, s.lat], zoom, pitch: 50, bearing: 0, padding: padding(), duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2500 });
    },
    overview() {
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      map.fitBounds(BOUNDS, { padding: padding(), pitch: 0, bearing: 0 });
    },
    destroy() {
      dead = true;
      unsub();
      map.remove();
    },
  };
  return api;
}
