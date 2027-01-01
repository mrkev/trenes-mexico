#!/usr/bin/env python3
"""Local public transport around the stations, from Jalisco's official GTFS feed.

  curl -Lo gtfs.zip https://files.mobilitydatabase.org/mdb-3632/latest.zip
  .venv/bin/python scripts/build_transit.py gtfs.zip

Source   Secretaría de Transporte del Estado de Jalisco (SETRAN), feed mdb-3632
Outputs  packages/site/public/data/{transit,buses}.json
"""
import collections, csv, io, json, os, sys, zipfile

from pyproj import Transformer
from shapely.geometry import LineString, Point, mapping
from shapely.ops import linemerge, transform, unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "packages/site/public/data")
Z = zipfile.ZipFile(sys.argv[1])
fwd = Transformer.from_crs(4326, 6372, always_xy=True).transform
inv = Transformer.from_crs(6372, 4326, always_xy=True).transform

# Rail and bus rapid transit, by route_id. Feeders and complementary routes count as buses.
MASS = {
    "MT_L1": ("L1", "Mi Tren Línea 1", "#7a1f2b"),
    "MT_L2": ("L2", "Mi Tren Línea 2", "#007355"),
    "MT_L3": ("L3", "Mi Tren Línea 3", "#d71184"),
    "MT_L4": ("L4", "Mi Tren Línea 4", "#f08312"),
    "MC-L1P": ("MC", "Mi Macro Calzada", "#5909bd"),
    "MC-L1E": ("MC", "Mi Macro Calzada", "#5909bd"),
    "MP-T01": ("MP", "Mi Macro Periférico", "#5909bd"),
    "MP-T02": ("MP", "Mi Macro Periférico", "#5909bd"),
    "MP-T03": ("MP", "Mi Macro Periférico", "#5909bd"),
    "MP-T04": ("MP", "Mi Macro Periférico", "#5909bd"),
}
AIRPORT = ("L5", "Mi Macro Aeropuerto", "#1291b8")
CITY = {"TEP": "Tepatitlán", "ZAP": "Zapotlanejo"}
SKIP = {"PV", "PVMT", "LGM"}  # Puerto Vallarta and Lagos de Moreno are not on the line


def rows(name):
    return csv.DictReader(io.TextIOWrapper(Z.open(name), "utf-8-sig"))


routes = {r["route_id"]: r for r in rows("routes.txt") if r["agency_id"] not in SKIP}
mass = lambda r: MASS.get(r["route_id"]) or (AIRPORT if r["agency_id"] == "MMA" else None)
missing = set(MASS) - set(routes)
assert not missing and any(r["agency_id"] == "MMA" for r in routes.values()), missing

shapes = collections.defaultdict(list)
for p in rows("shapes.txt"):
    shapes[p["shape_id"]].append((int(p["shape_pt_sequence"]), float(p["shape_pt_lon"]), float(p["shape_pt_lat"])))

patterns = collections.defaultdict(dict)  # route -> shape -> (headsign, one trip)
for t in rows("trips.txt"):
    if t["route_id"] in routes and t["shape_id"]:
        patterns[t["route_id"]].setdefault(t["shape_id"], (t["trip_headsign"].strip(), t["trip_id"]))


def shape(sid):
    return LineString([fwd(x, y) for _, x, y in sorted(shapes[sid])])


def cover(sids, gap, tol):
    """Draw each street once: keep only what runs further than `gap` from what is already drawn."""
    kept = None
    for l in sorted(map(shape, sids), key=lambda l: -l.length):
        new = l if kept is None else l.difference(kept.buffer(gap))
        parts = [g for g in getattr(new, "geoms", [new]) if g.length > 3 * gap or kept is None]
        if parts:
            kept = unary_union([*([kept] if kept is not None else []), *parts])
    m = linemerge(kept) if kept.geom_type == "MultiLineString" else kept
    return m.simplify(tol)


def feat(geom, **props):
    m = json.loads(json.dumps(mapping(transform(lambda x, y, z=None: inv(x, y), geom))), parse_float=lambda s: round(float(s), 5))
    return dict(type="Feature", properties=props, geometry=m)


def dump(name, feats):
    f = f"{OUT}/{name}.json"
    json.dump(dict(type="FeatureCollection", features=feats), open(f, "w"), separators=(",", ":"), ensure_ascii=False)
    print(name, len(feats), os.path.getsize(f) // 1024, "KB")


# ------------------------------------------------------------- rail and BRT
groups = collections.defaultdict(set)
for rid, r in routes.items():
    if mass(r):
        groups[mass(r)].update(patterns[rid])
feats = [feat(cover(sids, 60, 3), k="line", r=i, name=n, color=c) for (i, n, c), sids in sorted(groups.items())]

line_of_trip = {patterns[rid][s][1]: mass(r) for rid, r in routes.items() if mass(r) for s in patterns[rid]}
at = collections.defaultdict(set)
for st in rows("stop_times.txt"):
    if st["trip_id"] in line_of_trip:
        at[st["stop_id"]].add(line_of_trip[st["trip_id"]])
stations = []  # one dot per line and station, though each direction has its own stop
for s in rows("stops.txt"):
    for line in at.get(s["stop_id"], ()):
        p = Point(fwd(float(s["stop_lon"]), float(s["stop_lat"])))
        if not any(l == line and p.distance(q) < 150 for l, _, q in stations):
            stations.append((line, s["stop_name"].strip(), p))
feats += [feat(p, k="stop", r=l[0], line=l[1], color=l[2], name=n) for l, n, p in stations]
dump("transit", feats)
print(collections.Counter(l[1] for l, _, _ in stations))

# ------------------------------------------------------------------- buses
buses = []
for rid, r in routes.items():
    if mass(r) or not patterns[rid]:
        continue
    ends = list(dict.fromkeys(h for h, _ in patterns[rid].values() if h))
    buses.append(feat(cover(patterns[rid], 25, 6), r=rid, name=(r["route_short_name"] or r["route_long_name"]).strip(),
                      ends=" – ".join(ends[:2]), city=CITY.get(r["agency_id"], "Guadalajara")))
dump("buses", buses)
print(collections.Counter(b["properties"]["city"] for b in buses))
