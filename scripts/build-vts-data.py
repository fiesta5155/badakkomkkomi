"""Development only: pip install pyshp shapely pyproj openpyxl; see docs/VTS_LAYER.md.
Usage: python scripts/build-vts-data.py path/to/source.zip [identical-second.zip]
Never writes to the supplied archives. No SHP/CRS processing ships to the app.
"""
import hashlib
import io
import json
import re
import sys
import zipfile
from pathlib import Path

import numpy as np
import openpyxl
import pyproj
import shapefile
import shapely
from shapely.geometry import mapping, shape
from shapely.ops import polygonize, transform, unary_union

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/data/vts'
OUT.mkdir(parents=True, exist_ok=True)
source = Path(sys.argv[1])
digest = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
if len(sys.argv) > 2:
    assert digest(source) == digest(Path(sys.argv[2])), 'Archives differ; review before replacing the source'
archive = zipfile.ZipFile(source)
def member(ext):
    return archive.read(next(n for n in archive.namelist() if n.endswith(ext) and '~$' not in n))

crs = pyproj.CRS.from_wkt(member('.prj').decode())
assert crs.to_epsg() == 5179
encoding = member('.cpg').decode().strip()
assert encoding.upper() == 'EUC-KR'
reader = shapefile.Reader(shp=io.BytesIO(member('.shp')), dbf=io.BytesIO(member('.dbf')), encoding='cp949')
records = [r.as_dict() for r in reader.records()]
original = [shape(s.__geo_interface__) for s in reader.shapes()]
assert len(records) == len(original) == 40 and len({r['gid'] for r in records}) == 40
repairs = []
geometries = []
for row, geom in zip(records, original):
    if not geom.is_valid:
        repaired = shapely.make_valid(geom)
        assert repaired.geom_type in ('Polygon', 'MultiPolygon')
        repairs.append({'gid': row['gid'], 'reason': shapely.is_valid_reason(geom),
                        'areaDeltaM2': repaired.area - geom.area, 'method': 'GEOS make_valid (no buffering, no dropped parts)'})
        geom = repaired
    geometries.append(geom)

# Node the entire boundary network once, including existing overlaps. Simplify a
# non-overlapping face coverage, then reconstruct each original feature using its
# unchanged face membership. Shared edges are simplified ONCE, never independently.
faces = list(polygonize(unary_union([g.boundary for g in geometries])))
assert shapely.coverage_is_valid(faces)
memberships = [[j for j, face in enumerate(faces) if g.covers(face.representative_point())] for g in geometries]
def parts(g):
    return list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
def signature(g):
    return (len(parts(g)), sum(len(p.interiors) for p in parts(g)))
def boundary_index(g):
    segments = []
    for ring in shapely.get_parts(g.boundary):
        xy = shapely.get_coordinates(ring)
        segments.extend(np.stack((xy[:-1], xy[1:]), axis=1))
    return shapely.STRtree(shapely.linestrings(segments))
indexes = [boundary_index(g) for g in geometries]
def deviation(a, b, index):
    # Same discrete Hausdorff definition, indexed instead of an O(n*m) scan.
    distance = boundary_index(b).query_nearest(shapely.points(shapely.get_coordinates(a)), return_distance=True, all_matches=False)[1]
    reverse_distance = index.query_nearest(shapely.points(shapely.get_coordinates(b)), return_distance=True, all_matches=False)[1]
    return float(max(distance.max(), reverse_distance.max()))
attempts = []
for tolerance in (10, 5, 2, 1, .5):
    candidate_faces = shapely.coverage_simplify(faces, tolerance)
    assert shapely.coverage_is_valid(candidate_faces)
    light = [unary_union([candidate_faces[j] for j in ids]) for ids in memberships]
    # Noding can numerically absorb a sub-micrometre component created by fixing
    # the source self-crossing. Preserve that entire small source feature exactly.
    for i, row in enumerate(records):
        if any(repair['gid']==row['gid'] for repair in repairs):
            light[i] = geometries[i]
    deviations = [deviation(a, b, idx) for a, b, idx in zip(geometries, light, indexes)]
    attempts.append({'toleranceM': tolerance, 'maxHausdorffM': max(deviations)})
    print('Candidate', tolerance, 'deviation', max(deviations), 'topology differences',
          [(records[i]['gid'], signature(a), signature(b)) for i, (a,b) in enumerate(zip(light,geometries)) if signature(a)!=signature(b)], flush=True)
    if max(deviations) <= 10 and all(a.is_valid and signature(a) == signature(b) for a, b in zip(light, geometries)):
        break
else:
    raise AssertionError('No topology-preserving candidate meets the 10m displacement limit')
for i, a in enumerate(geometries):
    assert light[i].is_valid and signature(a) == signature(light[i])
    for j in range(i):
        # Existing overlaps remain overlaps; simplification must not invent one.
        assert (a.intersection(geometries[j]).area > .01) == (light[i].intersection(light[j]).area > .01)

forward = pyproj.Transformer.from_crs(crs, 4326, always_xy=True)
reverse = pyproj.Transformer.from_crs(4326, crs, always_xy=True)
roundtrip = 0
for g in geometries:
    sample = shapely.get_coordinates(g)[::max(1, int(shapely.get_num_coordinates(g)) // 100)]
    for x, y in sample:
        lon, lat = forward.transform(x, y)
        xx, yy = reverse.transform(lon, lat)
        roundtrip = max(roundtrip, ((x-xx)**2+(y-yy)**2)**.5)
assert roundtrip < .001

channel_sources = {
 '군산': ('03', [12,71]), '목포': ('07', [14]), '진도': ('07',[67]), '신안': ('07',[13]),
 '제주': ('15',[9,12]), '서귀포': ('15',[14]), '여수': ('11',[12,67]),
 '장안': ('04',[67]), '보령': ('04',[69]), '대산': ('04',[12]), '평택': ('19',[10]),
 '인천': ('14',[14,68]), '완도': ('12',[10]), '울산': ('13',[14]), '부산': ('09',[9,12]),
 '부산신항': ('08',[10]), '포항': ('20',[12,10]), '경인연안': ('01',[71]), '경인': ('02',[9]),
 '태안연안': ('17',[9]), '여수연안': ('10',[71]), '통영연안': ('18',[69]),
 '마산': ('06',[14]), '옥포': ('06',[67]), '호산': ('05',[14]), '동해': ('05',[12]),
}
features = []
for row, g in zip(records, geometries):
    # korn_nm carries the CHANNEL and CALL NAME; excl_rgn is an exclusion note.
    match = re.search(r'(\d{1,2}(?:또는\d{1,2})*)([^\d]+?)\s*브이티에스', row['korn_nm'])
    assert match, row['korn_nm']
    channels = [int(x) for x in re.findall(r'\d+', match[1])]
    call = match[2].strip()
    verification = channel_sources.get(call)
    if verification:
        assert set(channels) <= set(verification[1])
    # Samcheonpo is present in the supplied official SHP but not in the current
    # national-center communication table. Retain source, never invent a replacement.
    wgs = transform(forward.transform, g)
    largest = max(parts(wgs), key=lambda p:p.area)
    anchor = shapely.maximum_inscribed_circle(largest, .0001).coords[0]
    assert largest.covers(shapely.Point(anchor))
    properties = {**row, 'name': row['korn_nm'], 'callName': call+' VTS', 'channels': channels,
                  'labelPoint': {'lng': anchor[0], 'lat': anchor[1]},
                  'communicationVerified': bool(verification),
                  'communicationSource': ('https://www.kcg.go.kr/kcg/si/sub/info.do?mi=2836&num='+verification[0]+'&page=2836') if verification else '',
                  'sourceDate': '2026-02-24'}
    features.append({'type':'Feature','id':'vts-'+str(row['gid']), 'properties':properties,'geometry':mapping(wgs),'bbox':list(wgs.bounds)})

def write(name, data):
    path = OUT / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    return path.stat().st_size
full = {'type':'FeatureCollection','name':'VTS 관제구역','features':features}
display_features = []
for f, g in zip(features, light):
    wgs = transform(forward.transform, g)
    # Reuse a point guaranteed inside BOTH resolutions, including exclusion holes.
    common = max(parts(shape(f['geometry']).intersection(wgs)), key=lambda p:p.area)
    anchor = shapely.maximum_inscribed_circle(common, .0001).coords[0]
    f['properties']['labelPoint'] = {'lng':anchor[0],'lat':anchor[1]}
    display_features.append({**f,'geometry':mapping(wgs),'bbox':list(wgs.bounds)})
display = {**full,'features':display_features}
for i, (precise, simplified) in enumerate(zip(features, display_features)):
    assert shape(precise['geometry']).is_valid and shape(simplified['geometry']).is_valid
    assert signature(shape(precise['geometry'])) == signature(shape(simplified['geometry']))
    assert all(precise['properties'][key]==value for key,value in records[i].items())
    assert precise['properties']==simplified['properties']
full_bytes = write('vts.full.geojson', full)
light_bytes = write('vts.display.geojson', display)
workbook = openpyxl.load_workbook(io.BytesIO(member('.xlsx')), read_only=True, data_only=True)
mapping_rows = [dict(zip(['number','sourceId','mappedId','meaning','type'], r[:5])) for r in workbook.worksheets[-1].values if isinstance(r[0], (int,float))]
stats = {'archiveSha256':digest(source), 'archiveBytes':source.stat().st_size,'shpBytes':len(member('.shp')),
         'sourceFileName':source.name,'crs':crs.to_string(),'encoding':encoding,'features':len(features),
         'sourceVertices':sum(len(s.points) for s in reader.shapes()),
         'preciseVertices':sum(int(shapely.get_num_coordinates(g)) for g in geometries),
         'displayVertices':sum(int(shapely.get_num_coordinates(g)) for g in light),
         'fullBytes':full_bytes,'displayBytes':light_bytes,'totalBytes':full_bytes+light_bytes,
         'attempts':attempts,'selectedToleranceM':tolerance,'maxHausdorffM':max(deviations),
         'roundtripErrorM':roundtrip,'repairs':repairs,'holes':sum(signature(g)[1] for g in geometries),
         'parts':sum(signature(g)[0] for g in geometries),'coverageFaces':len(faces),
         'fieldMapping':mapping_rows,'dbfFields':[list(f) for f in reader.fields[1:]],
         'verifiedFeatures':sum(bool(f['properties']['communicationVerified']) for f in features),
         'unverifiedCalls':sorted({f['properties']['callName'] for f in features if not f['properties']['communicationVerified']})}
(ROOT/'data/vts-build-audit.json').write_text(json.dumps(stats, ensure_ascii=False, indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:v for k,v in stats.items() if k not in ('fieldMapping','dbfFields')},ensure_ascii=False,indent=2))
