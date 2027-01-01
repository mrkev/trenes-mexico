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
const BUS = "#4c8d2b";
/** Rail and bus rapid transit in Guadalajara, in the operators' own colours. */
export const TRANSIT: { id: string; name: string; short: string; color: string }[] = [
  { id: "L1", name: "Mi Tren Línea 1", short: "Línea 1", color: "#7a1f2b" },
  { id: "L2", name: "Mi Tren Línea 2", short: "Línea 2", color: "#007355" },
  { id: "L3", name: "Mi Tren Línea 3", short: "Línea 3", color: "#d71184" },
  { id: "L4", name: "Mi Tren Línea 4", short: "Línea 4", color: "#f08312" },
  { id: "MC", name: "Mi Macro Calzada", short: "Mi Macro Calzada", color: "#5909bd" },
  { id: "MP", name: "Mi Macro Periférico", short: "Mi Macro Periférico", color: "#5909bd" },
  { id: "L5", name: "Mi Macro Aeropuerto", short: "Mi Macro Aeropuerto", color: "#1291b8" },
];
const GDL: [[number, number], [number, number]] = [[-103.47, 20.53], [-103.24, 20.75]];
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
  stations: ["lot", "lot-line"],
  transit: ["transit-case", "transit", "transit-stop", "transit-label", "transit-stop-label"],
  buses: ["bus", "bus-hi-case", "bus-hi", "reach", "bus-stop", "bus-stop-label"],
  sites: ["yard", "site"],
  munis: ["muni-line", "muni-label"],
  freight: ["freight", "freight-ties"],
  row: ["row", "row-freight"],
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
    // Filled in the first time each layer is switched on.
    const gtfs = "Transporte público: SETRAN Jalisco";
    map.addSource("transit", { type: "geojson", data: fc(), attribution: gtfs });
    map.addSource("names", { type: "geojson", data: fc() });
    map.addSource("buses", { type: "geojson", data: fc(), attribution: gtfs });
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
    map.addLayer({ id: "lot", type: "fill", source: "detail", filter: k("lot"), minzoom: 11, paint: { "fill-color": "#0f8a6b", "fill-opacity": 0.28 } });
    map.addLayer({ id: "lot-line", type: "line", source: "detail", filter: k("parcel"), minzoom: 11, paint: { "line-color": "#0f8a6b", "line-width": 1.6 } });

    // Local public transport, below the train so the line stays on top.
    const round = { "line-cap": "round", "line-join": "round" } as const;
    map.addLayer({ id: "bus", type: "line", source: "buses", filter: k("route"), layout: round, paint: { "line-color": BUS, "line-width": w(8, 0.4, 12, 0.8, 16, 1.8), "line-opacity": 0.55 } });
    // Rail is drawn heavier than bus rapid transit. Where the airport line shares the Periférico
    // it is shifted sideways by its own width plus a hairline, in pixels, so both show at any zoom.
    const pair = (...stops: [zoom: number, rail: number, brt: number][]) =>
      w(...(stops.flatMap(([z, rail, brt]) => [z, ["case", ["get", "rail"], rail, brt]]) as number[]));
    const beside = w(...([[8, 1.8], [12, 2.6], [16, 4]].flatMap(([z, px]) => [z, ["case", ["has", "beside"], px, 0]]) as number[]));
    map.addLayer({ id: "transit-case", type: "line", source: "transit", filter: k("line"), layout: round, paint: { "line-color": "#fff", "line-offset": beside, "line-width": pair([8, 2.5, 1.6], [12, 6.5, 3.2], [16, 10, 5]) } });
    map.addLayer({ id: "transit", type: "line", source: "transit", filter: k("line"), layout: round, paint: { "line-color": ["get", "color"], "line-offset": beside, "line-opacity": ["case", ["get", "rail"], 1, 0.7], "line-width": pair([8, 1.5, 0.8], [12, 4, 1.6], [16, 7, 3]) } });
    map.addLayer({ id: "bus-hi-case", type: "line", source: "buses", filter: ["==", ["get", "r"], ""], layout: round, paint: { "line-color": "#fff", "line-width": w(8, 5, 12, 9, 16, 12) } });
    map.addLayer({ id: "bus-hi", type: "line", source: "buses", filter: ["==", ["get", "r"], ""], layout: round, paint: { "line-color": "#2c5f14", "line-width": w(8, 3, 12, 5, 16, 8) } });
    // Bus stops within 500 m of a train station, and the circle that says so.
    map.addLayer({ id: "reach", type: "line", source: "buses", filter: k("reach"), minzoom: 11.5, paint: { "line-color": "#2c5f14", "line-width": 1.4, "line-dasharray": [3, 3], "line-opacity": 0.7 } });
    map.addLayer({ id: "bus-stop", type: "circle", source: "buses", filter: k("stop"), minzoom: 13, paint: { "circle-radius": w(13, 1.8, 16, 4.5), "circle-color": "#fff", "circle-stroke-color": "#2c5f14", "circle-stroke-width": w(13, 1, 16, 2) } });
    map.addLayer({ id: "transit-stop", type: "circle", source: "transit", filter: k("stop"), minzoom: 11.5, paint: { "circle-radius": pair([11.5, 2, 1.4], [16, 6, 4.5]), "circle-color": "#fff", "circle-stroke-color": ["get", "color"], "circle-stroke-width": pair([11.5, 1.2, 0.8], [16, 3, 2]) } });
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
      map.addLayer({ id: "transit-stop-label", type: "symbol", source: "transit", filter: k("stop"), minzoom: 13.5, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-anchor": "left", "text-offset": [0.8, 0], "text-optional": true }, paint: { "text-color": "#12352a", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
      map.addLayer({ id: "pk-label", type: "symbol", source: "ov", filter: ["all", k("pk"), ["any", ["get", "major"], [">=", ["zoom"], 10]]] as unknown as maplibregl.FilterSpecification, layout: { "text-field": ["concat", "km ", ["to-string", ["get", "km"]]], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.3] }, paint: { "text-color": "#12352a", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
      map.addLayer({ id: "muni-label", type: "symbol", source: "ov", filter: k("muni"), layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: { "text-color": "#3b4a5c", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
    }
    if (glyphs) map.addLayer({ id: "bus-stop-label", type: "symbol", source: "buses", filter: k("stop"), minzoom: 15.5, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "left", "text-offset": [0.8, 0], "text-max-width": 9 }, paint: { "text-color": "#2c5f14", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
    map.addLayer({ id: "crossings", type: "circle", source: "extra", filter: ["in", ["get", "k"], ["literal", ["psv", "pve"]]], paint: { "circle-radius": w(6, 3, 12, 7), "circle-color": ["match", ["get", "k"], "psv", "#ffcf00", "#fff"], "circle-stroke-color": "#12352a", "circle-stroke-width": 1.5 } });

    if (glyphs) map.addLayer({ id: "transit-label", type: "symbol", source: "names", minzoom: 9.8, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-max-width": 99, "text-rotate": ["get", "turn"], "text-rotation-alignment": "map", "text-pitch-alignment": "map", "text-anchor": ["get", "anchor"], "text-offset": ["match", ["get", "anchor"], "top", ["literal", [0, 0.3]], ["literal", [0, -0.3]]], "text-allow-overlap": true }, paint: { "text-color": ["get", "color"], "text-halo-color": "#fff", "text-halo-width": 2 } });
    map.addLayer({ id: "spot-line", type: "line", source: "spot", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#12352a", "line-width": 2, "line-dasharray": [2, 1.5] } });
    map.addLayer({ id: "spot", type: "circle", source: "spot", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 7, "circle-color": "#0f6b45", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "cursor", type: "circle", source: "cursor", paint: { "circle-radius": 7, "circle-color": "#ffcf00", "circle-stroke-color": "#12352a", "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "train-case", type: "line", source: "train", layout: { "line-cap": "round" }, paint: { "line-color": "#fff", "line-width": w(8, 11, 16, 20) } });
    map.addLayer({ id: "train", type: "line", source: "train", layout: { "line-cap": "round" }, paint: { "line-color": "#12352a", "line-width": w(8, 7, 16, 14) } });

    map.on("moveend", nameLines);
    map.on("click", (e) => {
      if (get().tab === "near") {
        set({ spot: { lon: e.lngLat.lng, lat: e.lngLat.lat } });
        return;
      }
      const hit = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ["axis"] });
      if (hit.length) return seek(route, route.nearest(e.lngLat.lng, e.lngLat.lat).pk);
      showLines(e);
    });
    for (const l of ["bus", "bus-stop", "transit", "transit-stop"]) {
      map.on("mousemove", l, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
    }
    map.on("mousemove", "casing", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "casing", () => (map.getCanvas().style.cursor = ""));
    map.on("dragstart", () => get().playing && set({ follow: false }));
  }

  // ---- local public transport
  // One name per line: on a straight, uncrowded stretch in view, kept there while it stays in view.
  let lineShapes: GeoJSON.Feature[] = [];
  let naming = 0;
  type Name = { a: [number, number]; b: [number, number]; mid: [number, number]; zoom: number; beside: boolean };
  const names = new Map<string, Name>();
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = "bold 12px sans-serif";

  /** Rides move the map every frame, so wait a little and do it once. */
  function nameLines() {
    if (naming || !lineShapes.length || !get().layers.transit) return;
    naming = window.setTimeout(() => {
      naming = 0;
      if (!dead) placeNames();
    }, 200);
  }

  function placeNames() {
    const box = el.getBoundingClientRect();
    const panel = el.parentElement?.querySelector(".panel")?.getBoundingClientRect();
    const open = (x: number, y: number) =>
      x > 12 && y > 12 && x < box.width - 12 && y < box.height - 12 &&
      !(panel && x + box.left > panel.left - 12 && x + box.left < panel.right + 12 && y + box.top > panel.top - 12 && y + box.top < panel.bottom + 12);
    const taken = stationMarkers
      .filter((m) => m.getElement().isConnected)
      .map((m) => m.getElement().getBoundingClientRect())
      .map((r) => ({ x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top }));
    const zoom = map.getZoom();
    const view = map.getBounds();
    const step = 12; // px between the points tried
    const deg = (step * 360) / (512 * 2 ** zoom);
    const out: GeoJSON.Feature[] = [];
    if (zoom < 9.3) return names.clear();
    const train: { x: number; y: number }[] = [];
    for (let pk = 230000; pk <= route.length; pk += 100) {
      const q = route.at(pk);
      if (view.contains([q.lon, q.lat])) train.push(map.project([q.lon, q.lat]));
    }

    for (const l of TRANSIT) {
      const width = pen.measureText(l.short).width * 1.15;
      const n = Math.ceil(width / step);
      let best = names.get(l.id) ?? null;
      const ends = best && [map.project(best.a), map.project(best.b)];
      if (best && (Math.abs(best.zoom - zoom) > 0.4 || !ends!.every((p) => open(p.x, p.y)))) best = null;
      let top = -Infinity;
      if (!best)
        for (const f of lineShapes) {
          if (f.properties!.r !== l.id) continue;
          const beside = !!f.properties!.beside;
          const g = f.geometry as GeoJSON.LineString | GeoJSON.MultiLineString;
          for (const part of g.type === "LineString" ? [g.coordinates] : g.coordinates) {
            let run: { x: number; y: number; at: [number, number] }[] = [];
            const walk = (lon: number, lat: number) => {
              const p = view.contains([lon, lat]) ? map.project([lon, lat]) : null;
              if (!p || !open(p.x, p.y)) return void (run = []);
              run.push({ x: p.x, y: p.y, at: [lon, lat] });
              if (run.length <= n) return;
              const a = run[run.length - 1 - n];
              const mid = run[run.length - 1 - (n >> 1)];
              const chord = Math.hypot(p.x - a.x, p.y - a.y);
              // How far the line bows away from a straight label.
              const bow = Math.max(...run.slice(-1 - n).map((q) => Math.abs((p.x - a.x) * (a.y - q.y) - (a.x - q.x) * (p.y - a.y)))) / (chord || 1);
              const near = Math.min(...taken.map((t) => Math.hypot(t.x - mid.x, t.y - mid.y)), 999);
              const onTrain = train.some((t) => Math.hypot(t.x - mid.x, t.y - mid.y) < width / 2 + 12);
              const score = -bow / 2 - (onTrain ? 1.5 : 0) - (chord < width * 0.8 ? 5 : 0) - Math.max(0, 1 - near / 90) * 4 - Math.hypot(mid.x - box.width / 2, mid.y - box.height / 2) / box.width - (beside ? 0.5 : 0);
              if (score > top) {
                top = score;
                best = { a: a.at, b: [lon, lat], mid: mid.at, zoom, beside };
              }
            };
            for (let i = 1; i < part.length; i++) {
              const [x0, y0] = part[i - 1];
              const [x1, y1] = part[i];
              const k = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / deg));
              for (let j = 0; j < k; j++) walk(x0 + ((x1 - x0) * j) / k, y0 + ((y1 - y0) * j) / k);
            }
          }
        }
      if (!best) {
        names.delete(l.id);
        continue;
      }
      names.set(l.id, best);
      const a = maplibregl.MercatorCoordinate.fromLngLat(best.a);
      const b = maplibregl.MercatorCoordinate.fromLngLat(best.b);
      let turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      // Read left to right on screen, whichever way the map is turned.
      const flip = Math.cos(((turn - map.getBearing()) * Math.PI) / 180) < 0;
      if (flip) turn += 180;
      // The shared stretch has the airport line on the right and Periférico on the left.
      const right = best.beside;
      out.push(point(...best.mid, { name: l.short, color: l.color, turn, anchor: right !== flip && (right || l.id === "MP") ? "top" : "bottom" }));
      const m = map.project(best.mid);
      taken.push({ x: m.x, y: m.y });
    }
    src("names")?.setData(fc(out));
  }

  const fetched = new Set<string>();
  type Bus = { r: string; name: string; ends: string };
  const busRoutes = new Map<string, Bus>();
  function load(id: "transit" | "buses") {
    if (fetched.has(id)) return;
    fetched.add(id);
    fetch(`data/${id}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: FC) => {
        if (dead) return;
        src(id)?.setData(d);
        if (id === "transit") {
          lineShapes = d.features.filter((f) => f.properties?.k === "line");
          nameLines();
        }
        if (id === "buses") for (const f of d.features) if (f.properties?.k === "route") busRoutes.set(f.properties.r, f.properties as Bus);
      })
      // Switching the layer off and on tries again.
      .catch(() => fetched.delete(id));
  }

  let linesPopup: maplibregl.Popup | null = null;
  const highlight = (id: string) => {
    for (const l of ["bus-hi", "bus-hi-case"]) map.setFilter(l, ["==", ["get", "r"], id]);
  };
  /** Lists the lines that pass by a point. Picking a bus route draws all of it. */
  function showLines(e: maplibregl.MapMouseEvent) {
    const r = touch ? 12 : 6;
    const near = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ["transit-stop", "transit", "bus-stop", "bus"] });
    linesPopup?.remove();
    if (!near.length) return;
    const lang = get().lang;
    const box = document.createElement("div");
    box.className = "lines";
    // A train or bus stop under the finger wins. For a bus stop, list only what stops there.
    const stop = near.find((f) => f.layer.id === "transit-stop") ?? near.find((f) => f.layer.id === "bus-stop");
    const busStop = stop?.layer.id === "bus-stop" ? stop : undefined;
    if (stop) {
      const h = document.createElement("strong");
      h.textContent = stop.properties.name;
      box.append(h);
    }
    if (busStop) {
      const p = document.createElement("p");
      const station = STATIONS.find((x) => x.id === busStop.properties.station)?.name;
      const m = busStop.properties.m;
      p.textContent = pick({ es: `Parada a ${m} m de la estación ${station}, en línea recta.`, en: `Stop ${m} m from ${station} station, in a straight line.` }, lang);
      box.append(p);
    }
    const ul = document.createElement("ul");
    const add = (el: HTMLElement) => {
      const li = document.createElement("li");
      li.append(el);
      ul.append(li);
    };
    for (const l of TRANSIT) {
      if (!near.some((f) => f.source === "transit" && String(f.properties.r).split(" ").includes(l.id))) continue;
      const row = document.createElement("span");
      const dot = document.createElement("i");
      dot.style.background = l.color;
      row.append(dot, l.name);
      add(row);
    }
    const ids = busStop ? String(busStop.properties.routes).split("|") : near.filter((f) => f.layer.id === "bus").map((f) => String(f.properties.r));
    const buses = [...new Set(ids)].flatMap((id) => busRoutes.get(id) ?? []);
    buses.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
    for (const f of buses) {
      const b = document.createElement("button");
      const name = document.createElement("b");
      name.textContent = f.name;
      b.append(name, ` ${f.ends}`);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        const on = b.getAttribute("aria-pressed") !== "true";
        ul.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", String(on));
        highlight(on ? f.r : "");
      });
      add(b);
    }
    box.append(ul);
    if (buses.length > 1) {
      const p = document.createElement("p");
      p.textContent = pick({ es: "Elige una ruta para verla completa.", en: "Pick a route to see all of it." }, lang);
      ul.before(p);
    }
    linesPopup = new maplibregl.Popup({ maxWidth: "290px", focusAfterOpen: false }).setLngLat(e.lngLat).setDOMContent(box).addTo(map);
    linesPopup.on("close", () => highlight(""));
    if (buses.length === 1) ul.querySelector("button")?.click();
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
      for (const id of ["transit", "buses"] as const) if (s.layers[id]) load(id);
      nameLines();
      const local = (x: State) => x.layers.transit || x.layers.buses;
      if (prev && local(prev) !== local(s)) {
        linesPopup?.remove();
        // From far away the city is a speck, so go there.
        if (local(s) && map.getZoom() < 9.5 && !s.playing) {
          map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
          map.fitBounds(GDL, { padding: padding(0), pitch: 0, bearing: 0 });
        }
      }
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

  // The phone sheet opening or closing changes what is in view.
  const panelSize = new ResizeObserver(nameLines);
  const panelEl = el.parentElement?.querySelector(".panel");
  if (panelEl) panelSize.observe(panelEl);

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
      clearTimeout(naming);
      panelSize.disconnect();
      unsub();
      map.remove();
    },
  };
  return api;
}
