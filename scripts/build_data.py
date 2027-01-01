#!/usr/bin/env python3
"""Turns the published project files into the static data the site loads.

  python3 -m venv .venv && .venv/bin/pip install openpyxl shapely pyproj pillow
  .venv/bin/python scripts/build_data.py "<folder downloaded from Google Drive>"

Inputs   the KMZ (alignment V6, 19-Aug-2026) and the speed table (21-Aug-2026)
Also     AWS Terrain Tiles, to compare rail level with ground level
Outputs  packages/site/public/data/{route,overview,detail}.json
"""
import bisect, glob, json, math, os, statistics, sys, urllib.request, warnings, zipfile
from xml.etree import ElementTree as ET

import openpyxl
from PIL import Image
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, mapping
from shapely.ops import linemerge, polygonize, transform, unary_union

warnings.filterwarnings("ignore")
SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "packages/site/public/data")
CACHE = os.path.join(ROOT, "node_modules/.cache/dem")
STEP = 100  # metres between samples of the profile
DEM_Z = 13

K = "{http://www.opengis.net/kml/2.2}"
fwd = Transformer.from_crs(4326, 6372, always_xy=True).transform
inv = Transformer.from_crs(6372, 4326, always_xy=True).transform

# ---------------------------------------------------------------- KMZ helpers
kmz = glob.glob(SRC + "/**/*.kmz", recursive=True)[0]
root = ET.fromstring(zipfile.ZipFile(kmz).read("doc.kml"))


def coords(text):
    return [fwd(*map(float, c.split(",")[:2])) for c in text.split()]


def folder(name):
    return next(f for f in root.iter(K + "Folder") if f.findtext(K + "name") == name)


def lines(el):
    return [coords(x.findtext(K + "coordinates")) for x in el.iter(K + "LineString")]


def polys(el):
    out = []
    for p in el.iter(K + "Polygon"):
        ring = coords(p.find(f"{K}outerBoundaryIs/{K}LinearRing/{K}coordinates").text)
        if len(ring) > 3:
            out.append(Polygon(ring).buffer(0))
    return out


def merge(segs, tol=0.3):
    """CAD exports explode polylines into two-point pieces: glue them back."""
    ls = []
    for s in segs:
        r = [(round(x, 1), round(y, 1)) for x, y in s]
        r = [p for i, p in enumerate(r) if i == 0 or p != r[i - 1]]
        if len(r) > 1:
            ls.append(LineString(r))
    m = linemerge(ls) if len(ls) > 1 else ls[0]
    return m.simplify(tol)


# ------------------------------------------------------------------ alignment
chain = []
for p in folder("Cadenamientos").findall(K + "Placemark"):
    pt = p.find(K + "Point")
    if pt is not None:
        km, m = p.findtext(K + "name").split("+")
        chain.append((int(km) * 1000 + float(m), coords(pt.findtext(K + "coordinates"))[0]))
chain.sort()
END = chain[-1][0]
rough = LineString([q for _, q in chain])
axis_pm = next(p for p in folder("Trazo V6").findall(K + "Placemark") if "Central" in p.findtext(K + "name"))
verts = sorted((rough.project(Point(q)), q) for l in lines(axis_pm) for q in l)
pts = [verts[0][1]]
for _, q in verts:
    if math.dist(q, pts[-1]) > 0.5:
        pts.append(q)
axis = LineString(pts)
chain_s = [axis.project(Point(q)) for _, q in chain]
assert all(b > a for a, b in zip(chain_s, chain_s[1:]))


def interp(x, xs, ys):
    i = min(max(bisect.bisect(xs, x), 1), len(xs) - 1)
    return ys[i - 1] + (x - xs[i - 1]) / (xs[i] - xs[i - 1]) * (ys[i] - ys[i - 1])


pts_s = [axis.project(Point(q)) for q in pts]
chain_pk = [k for k, _ in chain]
pk_of = lambda xy: interp(axis.project(Point(xy)), chain_s, chain_pk)
at_pk = lambda pk: axis.interpolate(interp(pk, chain_pk, chain_s))


def sub_axis(a, b):
    s0, s1 = interp(a, chain_pk, chain_s), interp(b, chain_pk, chain_s)
    mid = [p for p, s in zip(pts, pts_s) if s0 < s < s1]
    return LineString([axis.interpolate(s0), *map(Point, mid), axis.interpolate(s1)])


# ---------------------------------------------------------------- speed table
wb = openpyxl.load_workbook(glob.glob(SRC + "/TABLA DE VELOCIDADES*.xlsx")[0], data_only=True)
elems = []
for r in wb["Horizontal"].iter_rows(values_only=True):
    if r[3] in ("RECTA", "CLOT.", "CIRC.") and isinstance(r[5], (int, float)):
        elems.append((r[5], r[4], r[3], r[9], r[12]))
el_pk = [e[0] for e in elems]
speeds, last = [], 200
for e in elems:
    last = e[4] if isinstance(e[4], (int, float)) else last
    speeds.append(last)
vert = []
for r in wb["Vertical"].iter_rows(values_only=True):
    if isinstance(r[0], int) and isinstance(r[1], (int, float)):
        vert.append((r[1], r[6], r[7], r[13]))
gaps = [(a[0], a[2], b[1]) for a, b in zip(vert, vert[1:]) if abs(a[2] - b[1]) > 2e-4]
print("vertical points", len(vert), "grade discontinuities", gaps)

# Rail level: integrate the published grades (parabolic between tangents).
def grade_at(pk):
    i = bisect.bisect([v[0] for v in vert], pk)
    g = vert[0][1] if i == 0 else vert[i - 1][2]
    for v in vert[max(0, i - 1) : i + 1]:
        half = (v[3] or 0) / 2
        if half and abs(pk - v[0]) < half:
            return v[1] + (v[2] - v[1]) * (pk - (v[0] - half)) / (2 * half)
    return g


rel, z = {0: 0.0}, 0.0
for m in range(0, int(END), 10):
    z += grade_at(m + 5) * 10
    rel[m + 10] = z

# --------------------------------------------------------------------- ground
tiles = {}


def tile(x, y):
    if (x, y) not in tiles:
        os.makedirs(CACHE, exist_ok=True)
        f = f"{CACHE}/{DEM_Z}-{x}-{y}.png"
        if not os.path.exists(f):
            u = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{DEM_Z}/{x}/{y}.png"
            open(f, "wb").write(urllib.request.urlopen(u, timeout=60).read())
        tiles[x, y] = Image.open(f).convert("RGB").load()
    return tiles[x, y]


def ground(lon, lat):
    n = 256 * 2**DEM_Z
    px = (lon + 180) / 360 * n - 0.5
    py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - 0.5
    x0, y0 = int(px), int(py)
    v = 0
    for dx in (0, 1):
        for dy in (0, 1):
            x, y = x0 + dx, y0 + dy
            r, g, b = tile(x // 256, y // 256)[x % 256, y % 256]
            w = (1 - abs(px - x)) * (1 - abs(py - y))
            v += w * (r * 256 + g + b / 256 - 32768)
    return v


# ------------------------------------------------------------- municipalities
MUNI = []
for p in folder("Municipios").findall(K + "Placemark"):
    d = {x.get("name"): x.text for x in p.iter(K + "SimpleData")}
    MUNI.append((d["NOMBRE"], d["ID"], unary_union(polys(p))))

# ------------------------------------------------------------------- viaducts
via = []
for f in folder("Viaductos").findall(K + "Folder"):
    k = [pk_of(q) for l in lines(f) for q in l]
    via.append((round(min(k)), round(max(k))))
via.sort()

# -------------------------------------------------------------------- freight
freight = {}
for p in folder("Planimetría").findall(K + "Placemark"):
    freight[p.findtext(K + "name")] = merge(lines(p), 1)
freight_all = unary_union(list(freight.values()))

# -------------------------------------------------------------------- profile
rows = []
for pk in [*range(0, int(END), STEP), int(END)]:
    p = at_pk(pk)
    lon, lat = inv(p.x, p.y)
    i = max(0, bisect.bisect(el_pk, pk) - 1)
    mu = next((j for j, m in enumerate(MUNI) if m[2].contains(p)), -1)
    if mu < 0:
        mu = min(range(len(MUNI)), key=lambda j: MUNI[j][2].distance(p))
    r10 = rel[min(pk // 10 * 10, max(rel))]
    rows.append(dict(pk=pk, lon=lon, lat=lat, rel=r10, g=ground(lon, lat), v=speeds[i],
                     r=abs(elems[i][3]) if elems[i][2] == "CIRC." and elems[i][3] else 0,
                     s=grade_at(pk), m=mu, f=freight_all.distance(p) < 60))
# The table has grades but no datum, so anchor it to the terrain (median offset).
off = statistics.median(r["g"] - r["rel"] for r in rows)
res = [r["rel"] + off - r["g"] for r in rows]
print("datum", round(off, 1), "rail-ground: median abs", round(statistics.median(map(abs, res)), 1),
      "min", round(min(res)), "max", round(max(res)))
for k in range(0, len(rows), 200):
    print("  km", k / 10, "median rail-ground", round(statistics.median(res[k : k + 200]), 1))

curves = [abs(e[3]) for e in elems if e[2] == "CIRC."]
stats = dict(
    length=END, curves=len(curves), minRadius=min(curves),
    straight=round(sum(e[1] for e in elems if e[2] == "RECTA")),
    viaduct=sum(b - a for a, b in via), viaducts=len(via), longestViaduct=max(b - a for a, b in via),
    maxGrade=max(max(abs(v[1]), abs(v[2])) for v in vert),
    freightKm=round(sum(r["f"] for r in rows) / 10, 1),
    longestStraight=max(e[1] for e in elems if e[2] == "RECTA"),
)
print(stats, via)
json.dump(dict(
    stats=stats, step=STEP, munis=[m[0] for m in MUNI], viaducts=via,
    pk=[r["pk"] for r in rows], lon=[round(r["lon"], 6) for r in rows], lat=[round(r["lat"], 6) for r in rows],
    rail=[round(r["rel"] + off, 1) for r in rows], ground=[round(r["g"], 1) for r in rows],
    speed=[r["v"] for r in rows], radius=[round(r["r"]) for r in rows],
    grade=[round(r["s"] * 100, 2) for r in rows], muni=[r["m"] for r in rows],
), open(f"{OUT}/route.json", "w"), separators=(",", ":"))

# -------------------------------------------------------------------- GeoJSON
def feat(geom, **props):
    g = transform(lambda x, y, z=None: inv(x, y), geom)
    m = json.loads(json.dumps(mapping(g)), parse_float=lambda s: round(float(s), 6))
    return dict(type="Feature", properties=props, geometry=m)


def dump(name, feats):
    f = f"{OUT}/{name}.json"
    json.dump(dict(type="FeatureCollection", features=feats), open(f, "w"), separators=(",", ":"), ensure_ascii=False)
    print(name, len(feats), os.path.getsize(f) // 1024, "KB")


ov = [feat(axis.simplify(0.5), k="axis")]
ov += [feat(sub_axis(a, b).simplify(0.5), k="viaduct", a=a, b=b) for a, b in via]
ov += [feat(m[2].simplify(40), k="muni", name=m[0], state="Guanajuato" if m[1][:2] == "11" else "Jalisco") for m in MUNI]
ov += [feat(g, k="freight", name=n) for n, g in freight.items()]
for k in range(0, int(END), 5000):
    ov.append(feat(at_pk(k), k="pk", km=k // 1000, major=k % 50000 == 0))
# speed classes, for colouring the line
cls = lambda v: 0 if v < 80 else 1 if v < 120 else 2 if v < 160 else 3 if v < 200 else 4
a = 0
for i in range(1, len(rows)):
    if i == len(rows) - 1 or cls(rows[i]["v"]) != cls(rows[a]["v"]):
        ov.append(feat(sub_axis(rows[a]["pk"], rows[i]["pk"]).simplify(1), k="speed", c=cls(rows[a]["v"])))
        a = i
dump("overview", ov)

de = []
for p in folder("Trazo V6").findall(K + "Placemark"):
    if "Central" not in p.findtext(K + "name"):
        de.append(feat(merge(lines(p), 0.15), k="track"))
for f in folder("Viaductos").findall(K + "Folder"):
    de.append(feat(merge(lines(f), 0.4), k="viaduct-outline"))
de.append(feat(merge(lines(folder("Cortavías")), 0.05), k="switch"))
de.append(feat(merge(lines(folder("AdVs")), 0.05), k="switch"))
de.append(feat(merge(lines(folder("Laderos")), 0.15), k="siding"))
de.append(feat(merge(lines(folder("Andenes")), 0.1), k="platform-line"))
de += [feat(g, k="platform") for g in polys(folder("Andenes"))]
de.append(feat(merge(lines(folder("Predios")), 0.3), k="parcel"))
# Station lots come as loose edges. Zapopan's is missing one side, closed here with a straight line.
edges = unary_union([LineString([(round(x, 1), round(y, 1)) for x, y in l]) for l in lines(folder("Predios"))])
lots = list(polygonize(edges))
rest = linemerge([g for g in edges.geoms if not any(p.boundary.buffer(0.5).contains(g) for p in lots)])
if rest.geom_type == "LineString" and len(rest.coords) > 3:
    lots.append(Polygon(rest.coords))
print("station lots, ha", [round(p.area / 1e4, 1) for p in lots])
de += [feat(p, k="lot") for p in lots]
for n in ("TyC", "ZR", "BdM", "ZICA"):
    de += [feat(g, k="site", site=n) for g in polys(folder(n)) if g.area > 3000]
    de.append(feat(merge([l for l in lines(folder(n)) if len(l) > 1 and LineString(l).length > 5], 0.2), k="yard", site=n))
for p in folder("DDV Concesionado").findall(K + "Placemark"):
    de.append(feat(merge(lines(p), 1), k="row-freight"))
de.append(feat(merge(lines(folder("Envolvente DDV")), 0.5), k="row"))
dump("detail", de)

pts_out = {}
for n in ("Estaciones - Paraderos", "TyC", "ZR", "BdM", "ZICA"):
    for p in folder(n).findall(K + "Placemark"):
        c = p.find(K + "Point")
        if c is not None:
            q = coords(c.findtext(K + "coordinates"))[0]
            lon, lat = inv(*q)
            pts_out[p.findtext(K + "name")] = (round(pk_of(q)), round(lon, 6), round(lat, 6))
print(json.dumps(pts_out, ensure_ascii=False))
