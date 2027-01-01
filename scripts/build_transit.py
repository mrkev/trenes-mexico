#!/usr/bin/env python3
"""Local public transport around the stations, from Jalisco's official GTFS feed.

  curl -Lo gtfs.zip https://files.mobilitydatabase.org/mdb-3632/latest.zip
  .venv/bin/python scripts/build_transit.py gtfs.zip

Source   Secretaría de Transporte del Estado de Jalisco (SETRAN), feed mdb-3632
Outputs  packages/site/public/data/{transit,buses}.json and packages/site/src/nearby.json
"""
import collections, csv, io, json, os, re, sys, zipfile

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
RAIL_M, BUS_M = 1200, 500  # "close" to a train station, straight line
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
drawn = {line: cover(sids, 60, 3) for line, sids in sorted(groups.items())}
feats = []
for (i, n, c), g in drawn.items():
    props = dict(k="line", r=i, name=n, color=c, rail=n.startswith("Mi Tren"))
    if i == "L5":
        # It runs along the Periférico for 34 km. There it takes that line's exact path, and the
        # map draws it alongside, so neither hides the other at any zoom.
        ring = next(h for (j, _, _), h in drawn.items() if j == "MP")
        shared = []
        for part in getattr(ring, "geoms", [ring]):
            both = part.intersection(g.buffer(60))
            for x in getattr(both, "geoms", [both]):
                if x.length > 300:
                    ends = [part.project(Point(x.coords[e])) for e in (0, -1)]
                    shared.append(x if ends[0] < ends[1] else x.reverse())
        feats += [feat(x, **props, beside=True) for x in shared]
        g = g.difference(unary_union(shared).buffer(60, cap_style="flat"))
        print("shared km", [round(x.length / 1000, 1) for x in shared])
    feats.append(feat(g, **props))

patt = {t: (rid, sid) for rid, ps in patterns.items() for sid, (_, t) in ps.items()}
at = collections.defaultdict(set)  # stop -> routes
for st in rows("stop_times.txt"):
    if st["trip_id"] in patt:
        at[st["stop_id"]].add(patt[st["trip_id"]][0])
stops = [(s["stop_name"].strip(), Point(fwd(float(s["stop_lon"]), float(s["stop_lat"]))), at[s["stop_id"]])
         for s in rows("stops.txt") if s["stop_id"] in at]
stations = []  # one dot per line and station, though each direction has its own stop
for name, p, rids in stops:
    for line in sorted({mass(routes[x]) for x in rids if mass(routes[x])}):
        if not any(l == line and p.distance(q) < 150 for l, _, q in stations):
            stations.append((line, name, p))
ring_stops = [q for l, _, q in stations if l[0] == "MP"]
for l, n, p in stations:
    if l[0] == "L5" and any(p.distance(q) < 150 for q in ring_stops):
        continue  # shown by the Periférico dot, which carries both lines
    both = l[0] == "MP" and any(m[0] == "L5" and p.distance(q) < 150 for m, _, q in stations)
    feats.append(feat(p, k="stop", r="MP L5" if both else l[0], color="#12352a" if both else l[2], name=n, rail=l[1].startswith("Mi Tren")))
dump("transit", feats)
print(collections.Counter(l[1] for l, _, _ in stations))

# --------------------------------------------- what is close to each train station
src = open(os.path.join(ROOT, "packages/site/src/route.ts")).read()
near, close, reach = {}, set(), []
for sid, lon, lat in re.findall(r'\{ id: "([\w-]+)", name: "[^"]+", pk: \d+, lon: ([-\d.]+), lat: ([-\d.]+)', src):
    here = Point(fwd(float(lon), float(lat)))
    lines = {}
    for l, n, p in stations:
        d = here.distance(p)
        if d <= RAIL_M and d < lines.get(l[0], (1e9,))[0]:
            lines[l[0]] = (d, n)
    found = collections.defaultdict(lambda: 1e9)
    dots = []  # [point, name, routes], with the feed's duplicate stops joined
    for n, p, rids in stops:
        d = here.distance(p)
        if d <= BUS_M:
            buses_here = {x for x in rids if not mass(routes[x])}
            twin = next((q for q in dots if q[0].distance(p) < 20), None)
            if twin:
                twin[2].update(buses_here)
            elif buses_here:
                dots.append([p, n, buses_here])
            for x in rids:
                if not mass(routes[x]):
                    found[x] = min(found[x], d)
    close.update(found)
    if dots:
        reach.append(feat(LineString(here.buffer(BUS_M, 24).exterior), k="reach"))
    reach += [feat(p, k="stop", name=n, routes="|".join(sorted(x)), station=sid, m=round(here.distance(p) / 10) * 10) for p, n, x in dots]
    near[sid] = dict(lines=[dict(r=r, stop=n, m=round(d / 50) * 50) for r, (d, n) in sorted(lines.items(), key=lambda x: x[1][0])],
                     buses=sorted({routes[x]["route_short_name"].strip() or routes[x]["route_long_name"].strip() for x in found}))
    print(sid, near[sid], min((here.distance(p), n) for n, p, _ in stops))
assert len(near) == 10
json.dump({k: v for k, v in near.items() if v["lines"] or v["buses"]}, open(os.path.join(ROOT, "packages/site/src/nearby.json"), "w"), indent=1, ensure_ascii=False)

# -------------------- buses, only the routes that stop close to a train station
buses = list(reach)
for rid, r in routes.items():
    if rid not in close:
        continue
    ends = list(dict.fromkeys(h for h, _ in patterns[rid].values() if h))
    buses.append(feat(cover(patterns[rid], 25, 6), k="route", r=rid, name=(r["route_short_name"] or r["route_long_name"]).strip(),
                      ends=" – ".join(ends[:2]), city=CITY.get(r["agency_id"], "Guadalajara")))
dump("buses", buses)
print(collections.Counter(b["properties"].get("city", b["properties"]["k"]) for b in buses))
