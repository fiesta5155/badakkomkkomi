import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { MapLayerConfig } from '../types/config.ts';
import type { SpatialFeature, SpatialFeatureCollection } from '../types/spatialLayer.ts';
import { editedSpatialProperty, isEditableMapFeature, isFeatureIdentityProperty, spatialFeatureDetails } from '../services/spatialFeatureEditing.ts';

const layer: MapLayerConfig = { id: 'private', name: '개인 레이어', url: '', color: '#123456', visible: true };
const feature = (type: SpatialFeature['geometry']['type'], properties: SpatialFeature['properties'] = {}): SpatialFeature =>
  ({ type: 'Feature', geometry: { type, coordinates: [] }, properties });

test('protected area shows ordered formatted rows and keeps every original property', () => {
  const source = JSON.parse(readFileSync('public/data/layers/protected_area.geojson', 'utf8')) as SpatialFeatureCollection;
  const first = source.features[0];
  const original = structuredClone(first);
  const result = spatialFeatureDetails('protected_area', first);
  assert.equal(result.heading, first.properties.name);
  assert.equal(result.code, first.properties.코드명);
  assert.equal(result.status, first.properties.상태);
  assert.deepEqual(result.primary.map(row => row.label), ['명칭', '보호대상', '입지', '유형', '지정일', '만료연도', '고시면적', '주소', '관리', '관리기관']);
  assert.equal(result.primary.find(row => row.key === '지정일')?.value, '2007.12.31.');
  assert.equal(result.primary.find(row => row.key === '만료년')?.value, '2026년');
  assert.equal(result.primary.find(row => row.key === '고시면')?.value, '48,288');
  assert.deepEqual(result.raw.map(row => row.key), Object.keys(first.properties));
  assert.equal(result.raw.find(row => row.key === '지정일')?.value, '20071231');
  assert.deepEqual(first, original);
});

test('private properties keep their original names and formats and identifiers are protected', () => {
  const point = feature('Point', { 만료년: 2035, name: '자유 입력', notes: ['a', 'b'], checked: false });
  const result = spatialFeatureDetails('private', point);
  assert.deepEqual(result.primary.map(row => [row.label, row.value]), [
    ['만료년', '2035'], ['name', '자유 입력'], ['notes', '["a","b"]'], ['checked', 'false'],
  ]);
  assert.deepEqual(editedSpatialProperty(point.properties.notes, '["c"]'), ['c']);
  assert.equal(editedSpatialProperty(false, 'true'), true);
  assert.equal(editedSpatialProperty(2035, '2040'), 2040);
  assert.equal(isFeatureIdentityProperty('private', 'OBJECTID'), true);
  assert.equal(isFeatureIdentityProperty('private', '코드명'), false);
  assert.equal(isFeatureIdentityProperty('protected_area', '코드명'), true);
});

test('map editing includes private point and line geometry and preserves system layer restrictions', () => {
  for (const type of ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'] as const) {
    assert.equal(isEditableMapFeature(layer, feature(type)), true);
  }
  assert.equal(isEditableMapFeature({ ...layer, url: '/external.json' }, feature('Point')), false);
  assert.equal(isEditableMapFeature({ ...layer, url: '/external.json', sourceMeta: { originalFileName: 'my.geojson' } }, feature('Point')), true);
  assert.equal(isEditableMapFeature({ ...layer, id: 'protected_area', url: '/data/layers/protected_area.geojson' }, feature('Polygon')), true);
  for (const id of ['docking', 'vts', 'hazard', 'activity_permits', 'local_search_history']) {
    assert.equal(isEditableMapFeature({ ...layer, id }, feature('Polygon')), false);
  }
  assert.equal(isEditableMapFeature({ ...layer, isSystemLayer: true }, feature('Polygon')), false);
});
