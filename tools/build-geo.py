"""產生 japan.html 用的地理資料（data/geo/）。只有要改範圍或精細度時才需要重跑。

用法：python3 tools/build-geo.py <存放下載檔的資料夾>
需要：numpy、Pillow、shapely
來源：Natural Earth（公有領域）、Terrain Tiles on AWS（標示見 docs/JAPAN-GLOBE.md）
"""
import json, math, os, sys, urllib.request
import numpy as np
from PIL import Image
from shapely.geometry import shape, box
from shapely.ops import unary_union

CACHE = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'geo')
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'
# [西, 南, 東, 北]，js/trip/globe.js 從 meta.json 讀同一組數字
WIDE = (128.0, 30.0, 146.0, 46.0)
NEAR = (135.0, 34.0, 139.0, 38.0)
H_MAX = 3800.0


def fetch(url, name):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    return path


def features(name):
    with open(fetch(f'{NE}{name}.geojson', f'{name}.json')) as f:
        return json.load(f)['features']


def rings(geom, digits):
    """外環與內環都攤平成 [lon, lat, lon, lat, …]，畫布用 evenodd 填色。"""
    out = []
    for g in getattr(geom, 'geoms', [geom]):
        if g.geom_type != 'Polygon':
            continue
        for r in [g.exterior, *g.interiors]:
            flat = [round(v, digits) for xy in r.coords for v in xy[:2]]
            if len(flat) >= 8:
                out.append(flat)
    return out


def land(name, bbox, tol, digits, min_area=0.0):
    clip = box(*bbox)
    parts = [shape(f['geometry']).buffer(0).intersection(clip) for f in features(name)]
    polys = [p for g in parts for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area >= min_area]
    return rings(unary_union(polys).simplify(tol), digits)


def heights(bbox, w, h, z):
    west, south, east, north = bbox
    n = 2 ** z
    px = lambda lon: (lon + 180) / 360 * n * 256
    py = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256
    tx0, tx1 = int(px(west) // 256), int(px(east) // 256)
    ty0, ty1 = int(py(north) // 256), int(py(south) // 256)
    m = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            a = np.asarray(Image.open(fetch(f'{DEM}{z}/{tx}/{ty}.png', f'dem-{z}-{tx}-{ty}.png')).convert('RGB'), np.float32)
            m[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = \
                a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    m = np.maximum(m, 0)
    # 去掉來源圖磚的壞點：比周圍中位數高出太多的尖刺（例如富山灣上的假高塔）
    r = 6
    ring = np.stack([np.roll(m, (dy * r, dx * r), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx])
    med = np.median(ring, axis=0)
    m = np.where(m - med > 1500, med, m)
    cols = np.clip([px(west + (east - west) * i / (w - 1)) - tx0 * 256 for i in range(w)], 0, m.shape[1] - 1.01)
    rows = np.clip([py(north - (north - south) * j / (h - 1)) - ty0 * 256 for j in range(h)], 0, m.shape[0] - 1.01)
    c0, r0 = cols.astype(int), rows.astype(int)
    fc, fr = cols - c0, (rows - r0)[:, None]
    top = m[r0][:, c0] * (1 - fc) + m[r0][:, c0 + 1] * fc
    bot = m[r0 + 1][:, c0] * (1 - fc) + m[r0 + 1][:, c0 + 1] * fc
    v = top * (1 - fr) + bot * fr
    # 開根號編碼：低地解析度較高
    return np.round(np.sqrt(np.clip(v / H_MAX, 0, 1)) * 255).astype(np.uint8)


def main():
    os.makedirs(OUT, exist_ok=True)
    clip = box(*NEAR)
    lakes = [shape(f['geometry']).buffer(0).intersection(clip) for f in features('ne_10m_lakes')]
    pref = [shape(f['geometry']).buffer(0) for f in features('ne_10m_admin_1_states_provinces')
            if f['properties'].get('adm0_a3') == 'JPN']
    # 只留縣界（海岸線另外畫）：各縣外框扣掉全國外框
    coast = unary_union([p.buffer(0.002) for p in pref]).boundary.buffer(0.01)
    inner = unary_union([p.boundary for p in pref]).difference(coast).intersection(clip).simplify(0.004)
    borders = [[round(v, 3) for xy in g.coords for v in xy[:2]] for g in getattr(inner, 'geoms', [inner])
               if g.geom_type == 'LineString' and g.length > 0.02]
    data = {
        'world': land('ne_50m_land', (-180, -90, 180, 90), 0.08, 2, 0.05),
        'wide': land('ne_10m_land', WIDE, 0.008, 3, 0.0005),
        'near': land('ne_10m_land', NEAR, 0.002, 3),
        'japan': rings(unary_union(pref).simplify(0.02), 2),
        'lakes': rings(unary_union([g for g in lakes if not g.is_empty]), 3),
        'borders': borders,
    }
    json.dump(data, open(os.path.join(OUT, 'shapes.json'), 'w'), separators=(',', ':'))
    grids = {}
    for name, bbox, w, h, z in [('wide', WIDE, 361, 321, 6), ('near', NEAR, 641, 641, 8)]:
        heights(bbox, w, h, z).tofile(os.path.join(OUT, f'{name}.bin'))
        grids[name] = {'bbox': bbox, 'w': w, 'h': h}
    json.dump({'hMax': H_MAX, **grids}, open(os.path.join(OUT, 'meta.json'), 'w'))


main()
