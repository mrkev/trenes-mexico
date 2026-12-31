import type { L } from "./i18n.ts";
import { get, set } from "./store.ts";

type Raw = {
  stats: {
    length: number;
    curves: number;
    minRadius: number;
    straight: number;
    viaduct: number;
    viaducts: number;
    longestViaduct: number;
    freightKm: number;
    longestStraight: number;
  };
  munis: string[];
  viaducts: [number, number][];
  pk: number[];
  lon: number[];
  lat: number[];
  rail: number[];
  ground: number[];
  speed: number[];
  radius: number[];
  grade: number[];
  muni: number[];
};

export type Station = {
  id: string;
  name: string;
  pk: number;
  lon: number;
  lat: number;
  kind: L;
  demand: L;
  build: L;
  note?: L;
};

const HIGH = { es: "Alta", en: "High" };
const MID = { es: "Media", en: "Medium" };
const LOW = { es: "Baja", en: "Low" };
const TERM = { es: "Terminal", en: "Terminus" };
const GROUND = { es: "A nivel", en: "At grade" };
const VIA = { es: "En viaducto", en: "On viaduct" };
const ST = { es: "Estación", en: "Station" };
const PA = { es: "Paradero", en: "Stop" };

// Position: KMZ. Kind: track schematic S03. Demand and build: Anexo Esquemático V02, p. 7.
export const STATIONS: Station[] = [
  { id: "silao", name: "Silao", pk: 29798, lon: -101.431544, lat: 20.936547, kind: PA, demand: MID, build: GROUND },
  { id: "aeropuerto", name: "Aeropuerto", pk: 36936, lon: -101.471288, lat: 20.988541, kind: PA, demand: MID, build: GROUND, note: { es: "Junto al Aeropuerto Internacional de Guanajuato.", en: "Next to Guanajuato International Airport." } },
  { id: "leon", name: "León", pk: 63094, lon: -101.689599, lat: 21.092061, kind: ST, demand: HIGH, build: VIA },
  { id: "san-francisco", name: "San Francisco del Rincón", pk: 84470, lon: -101.855621, lat: 20.996837, kind: PA, demand: LOW, build: VIA, note: { es: "La última parada en Guanajuato.", en: "The last stop in Guanajuato." } },
  { id: "capilla", name: "Capilla de Guadalupe", pk: 172122, lon: -102.582165, lat: 20.860595, kind: PA, demand: LOW, build: GROUND, note: { es: "Llega tras 88 km sin paradas, el tramo más largo. Junto se planea la base de mantenimiento.", en: "Comes after 88 km with no stops, the longest gap. The maintenance base is planned next to it." } },
  { id: "tepatitlan", name: "Tepatitlán de Morelos", pk: 195711, lon: -102.789218, lat: 20.835874, kind: ST, demand: MID, build: GROUND, note: { es: "El esquema de vía pide revisar el anteproyecto: hay dos aparatos de vía sobre viaducto, “lo cual no es recomendable”.", en: "The track schematic asks for a design review here: two sets of points sit on a viaduct, which it calls not advisable." } },
  { id: "zapotlanejo", name: "Zapotlanejo", pk: 233891, lon: -103.073934, lat: 20.637401, kind: PA, demand: MID, build: GROUND },
  { id: "tlaquepaque", name: "Tlaquepaque", pk: 257688, lon: -103.282356, lat: 20.623986, kind: PA, demand: HIGH, build: VIA, note: { es: "El esquema de vía la llama “Tonalá-Tlaquepaque”.", en: "The track schematic calls it “Tonalá-Tlaquepaque”." } },
  { id: "guadalajara", name: "Guadalajara Centro", pk: 268031, lon: -103.361192, lat: 20.659662, kind: ST, demand: HIGH, build: VIA },
  { id: "zapopan", name: "Zapopan", pk: 278235, lon: -103.449942, lat: 20.697632, kind: ST, demand: TERM, build: GROUND, note: { es: "Fin del servicio. La vía sigue 6.5 km más, hacia una futura conexión con Tepic.", en: "End of the service. The track carries on for 6.5 km, towards a future link to Tepic." } },
];
export const TERMINUS = STATIONS[STATIONS.length - 1];
/** Where the line begins; its station belongs to the Querétaro–Irapuato section. */
const IRAPUATO = { name: "Irapuato", pk: 0 };

export type Sample = {
  lon: number;
  lat: number;
  rail: number;
  ground: number;
  speed: number;
  radius: number;
  grade: number;
  muni: string;
  viaduct: boolean;
};

export const OPERATING_MAX = 160;
const ACCEL = 0.5; // m/s², our assumption
const DWELL = 90; // s, our assumption

export class Route {
  readonly raw: Raw;
  readonly length: number;
  readonly rides: Rides;
  constructor(raw: Raw) {
    this.raw = raw;
    this.length = raw.stats.length;
    this.rides = makeRides(this);
  }

  private locate(pk: number): [number, number] {
    const p = Math.min(Math.max(pk, 0), this.length);
    const i = Math.min(Math.floor(p / 100), this.raw.pk.length - 2);
    return [i, (p - this.raw.pk[i]) / (this.raw.pk[i + 1] - this.raw.pk[i])];
  }

  at(pk: number): Sample {
    const r = this.raw;
    const [i, f] = this.locate(pk);
    const mix = (a: number[]) => a[i] + (a[i + 1] - a[i]) * f;
    return {
      lon: mix(r.lon),
      lat: mix(r.lat),
      rail: mix(r.rail),
      ground: mix(r.ground),
      grade: mix(r.grade),
      speed: r.speed[i],
      radius: r.radius[i],
      muni: r.munis[r.muni[i]],
      viaduct: r.viaducts.some(([a, b]) => pk >= a && pk <= b),
    };
  }

  /** Coordinates between two chainages, for drawing. */
  slice(a: number, b: number): [number, number][] {
    const out: [number, number][] = [];
    const p = (pk: number) => {
      const s = this.at(pk);
      out.push([s.lon, s.lat]);
    };
    p(a);
    for (let k = Math.ceil((a + 1) / 100) * 100; k < b; k += 100) p(k);
    p(b);
    return out;
  }

  /** Closest point of the line to a place, straight-line distance in metres. */
  nearest(lon: number, lat: number) {
    const { lon: X, lat: Y, pk } = this.raw;
    const kx = 111320 * Math.cos((lat * Math.PI) / 180);
    const ky = 110700;
    let best = { d: Infinity, pk: 0 };
    for (let i = 0; i < X.length - 1; i++) {
      const ax = (X[i] - lon) * kx;
      const ay = (Y[i] - lat) * ky;
      const dx = (X[i + 1] - X[i]) * kx;
      const dy = (Y[i + 1] - Y[i]) * ky;
      const u = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(ax + u * dx, ay + u * dy);
      if (d < best.d) best = { d, pk: pk[i] + u * (pk[i + 1] - pk[i]) };
    }
    return best;
  }
}

export const distance = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

/**
 * A simple run simulation: the train goes as fast as the published speed table
 * allows, capped at the 160 km/h operating maximum, with constant acceleration
 * and braking. It is an estimate made for this site, not an official timetable.
 */
export class Ride {
  readonly total: number;
  readonly stops: { station: { name: string; pk: number }; arrive: number }[] = [];
  readonly back: boolean;
  private readonly t: number[] = [0];
  private readonly v: number[] = [];
  private readonly wait: number[] = [];

  constructor(route: Route, express: boolean, back = false) {
    this.back = back;
    const end = Math.round(TERMINUS.pk / 100);
    // Everything below counts 100 m steps from wherever the train sets off.
    const step = (pk: number) => (back ? end - Math.round(pk / 100) : Math.round(pk / 100));
    const last = back ? IRAPUATO : TERMINUS;
    const lim = route.raw.speed
      .slice(0, end + 1)
      .map((s, i, all) => Math.min(OPERATING_MAX, s, all[Math.max(0, i - 1)]) / 3.6);
    if (back) lim.reverse();
    const halt = new Map<number, { name: string; pk: number }>();
    if (!express) for (const s of STATIONS) if (step(s.pk) > 0) halt.set(step(s.pk), s);
    halt.set(end, last);
    lim[0] = 0;
    for (const i of halt.keys()) lim[i] = 0;
    const v = [...lim];
    const dv = 2 * ACCEL * 100;
    for (let i = 1; i <= end; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + dv));
    for (let i = end - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + dv));
    this.v = v;
    for (let i = 0; i < end; i++) {
      const st = halt.get(i);
      this.wait[i] = st ? DWELL : 0;
      if (st) this.stops.push({ station: st, arrive: this.t[i] });
      this.t[i + 1] = this.t[i] + this.wait[i] + 200 / (v[i] + v[i + 1]);
    }
    this.stops.push({ station: last, arrive: this.t[end] });
    this.total = this.t[end];
  }

  /** Position (m) and speed (km/h) at a time since departure. */
  state(time: number) {
    const n = this.t.length - 1;
    const pk = (d: number) => (this.back ? n * 100 - d : d);
    if (time >= this.total) return { pk: pk(n * 100), kmh: 0 };
    let lo = 0;
    let hi = n;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.t[m] <= time) lo = m;
      else hi = m;
    }
    const dt = Math.max(0, time - this.t[lo] - this.wait[lo]);
    const [a, b] = [this.v[lo], this.v[lo + 1]];
    const acc = (b * b - a * a) / 200;
    return { pk: pk(lo * 100 + a * dt + (acc * dt * dt) / 2), kmh: (a + acc * dt) * 3.6 };
  }

  timeAt(pk: number) {
    const n = this.t.length - 1;
    const i = Math.min(Math.max(this.back ? n - pk / 100 : pk / 100, 0), n);
    const lo = Math.min(Math.floor(i), n - 1);
    return this.t[lo] + (this.t[lo + 1] - this.t[lo]) * (i - lo);
  }
}

/** Move to a point: the train if a ride is on, otherwise the marker. */
export function seek(route: Route, pk: number) {
  const s = get();
  if (s.rideTime <= 0) return set({ pk, playing: false });
  const ride = pickRide(route.rides, s);
  const rideTime = Math.max(0.01, ride.timeAt(pk));
  set({ rideTime, pk: ride.state(rideTime).pk });
}

export type Rides = Record<"out" | "back", { all: Ride; express: Ride }>;

const makeRides = (route: Route): Rides => ({
  out: { all: new Ride(route, false), express: new Ride(route, true) },
  back: { all: new Ride(route, false, true), express: new Ride(route, true, true) },
});

export const pickRide = (rides: Rides, s: { back: boolean; express: boolean }) =>
  rides[s.back ? "back" : "out"][s.express ? "express" : "all"];

export const fmtKm = (pk: number) =>
  `${Math.floor(pk / 1000)}+${String(Math.floor(pk % 1000)).padStart(3, "0")}`;

export const fmtTime = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};

/** Road crossings and proposed passing loops, read off track schematic S03. */
export const OVERPASSES = [2840, 7600, 8910, 30380, 32750, 39300, 41500, 41780, 43800, 49240, 52000, 56860, 68840, 207240, 213070, 220260];
export const EXISTING_CROSSINGS = [81440, 86790, 112910, 113790, 120440, 135040, 164690, 170420, 278420, 279440, 283280, 283900];
export const LOOPS = [15000, 113630, 142870, 214700];

export const SITES: { id: string; lon: number; lat: number; name: L; text: L }[] = [
  { id: "tyc", lon: -101.419585, lat: 20.893594, name: { es: "Talleres y cocheras", en: "Workshops and depot" }, text: { es: "El KMZ de agosto los pone aquí, en el km 25. El esquema de vía de septiembre los mueve al km 76, pasando León.", en: "August's KMZ puts them here, at km 25. September's track schematic moves them to km 76, beyond León." } },
  { id: "zr", lon: -101.635315, lat: 21.060266, name: { es: "Zona de repostaje", en: "Refuelling area" }, text: { es: "Para cargar combustible. El historial del esquema de vía registra su eliminación en una versión posterior.", en: "For taking on fuel. The track schematic’s change log records its removal in a later version." } },
  { id: "bm", lon: -102.594286, lat: 20.859204, name: { es: "Base de mantenimiento", en: "Maintenance base" }, text: { es: "Base para mantener la vía, junto a Capilla de Guadalupe.", en: "Base for maintaining the line, next to Capilla de Guadalupe." } },
  { id: "zica", lon: -103.444165, lat: 20.699409, name: { es: "ZICA y control de respaldo", en: "ZICA and backup control centre" }, text: { es: "Inspección y mantenimiento menor de trenes, y el centro de control de respaldo de la línea.", en: "Train inspection and light maintenance, plus the line’s backup control centre." } },
];
