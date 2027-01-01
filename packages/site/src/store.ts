import { useSyncExternalStore } from "react";
import type { Lang } from "./i18n.ts";

export type LayerId =
  | "speed"
  | "stations"
  | "transit"
  | "buses"
  | "sites"
  | "munis"
  | "freight"
  | "row"
  | "crossings"
  | "loops"
  | "pk";

export type State = {
  lang: Lang;
  /** Cursor along the line, metres from km 0 */
  pk: number;
  tab: "ride" | "layers" | "near";
  playing: boolean;
  /** Seconds since departure in the simulated ride */
  rideTime: number;
  rate: number;
  express: boolean;
  /** Riding from Zapopan to Irapuato */
  back: boolean;
  follow: boolean;
  satellite: boolean;
  terrain: boolean;
  layers: Record<LayerId, boolean>;
  /** Point picked with the "how close" tool */
  spot: { lon: number; lat: number } | null;
};

const fromHash = () => {
  const km = Number(/km=([\d.]+)/.exec(location.hash)?.[1]);
  return Number.isFinite(km) ? Math.min(Math.max(km, 0), 284.7) * 1000 : null;
};

export const startPk = fromHash();

let state: State = {
  lang: navigator.language.toLowerCase().startsWith("es") ? "es" : "en",
  pk: startPk ?? 0,
  tab: "ride",
  playing: false,
  rideTime: 0,
  rate: 30,
  express: false,
  back: false,
  follow: true,
  satellite: false,
  terrain: true,
  layers: {
    speed: false,
    stations: true,
    transit: false,
    buses: false,
    sites: true,
    munis: false,
    freight: false,
    row: false,
    crossings: false,
    loops: false,
    pk: true,
  },
  spot: null,
};
try {
  const saved = localStorage.getItem("lang");
  if (saved === "es" || saved === "en") state.lang = saved;
} catch {
  // private mode: the browser language is fine
}

const subs = new Set<() => void>();
export const get = () => state;
export const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
/** Phone and tablet layout: the panel becomes a sheet and rides go full screen. */
export const NARROW = "(max-width: 900px)";
export const isNarrow = () => matchMedia(NARROW).matches;

export const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** Select primitives or stable references only. */
export const useStore = <T,>(sel: (s: State) => T): T =>
  useSyncExternalStore(subscribe, () => sel(state));
