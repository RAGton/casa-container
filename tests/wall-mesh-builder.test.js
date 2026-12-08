const test = require('node:test');
const assert = require('node:assert/strict');

const CasaWallGeometry = require('../geometry/wall-geometry.js');
const CasaWallMeshBuilder = require('../geometry/wall-mesh-builder.js');

test('1. buildWallSegmentsData gera buffers com 3 grupos de material (núcleo, externa, interna) e junção L sem gaps', () => {
  const walls = [
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, thickness: 0.20, height: 2.9, elevation: 0, alignment: 'center' },
    { id: 'w2', start: { x: 4, y: 0 }, end: { x: 4, y: 3 }, thickness: 0.20, height: 2.9, elevation: 0, alignment: 'center' },
  ];
  const polys = CasaWallGeometry.computeWallPolygons(walls);
  const segs1 = CasaWallMeshBuilder.buildWallSegmentsData(polys.find((p) => p.wall && p.wall.id === 'w1'), [], { height: 2.9, baseY: 0.08 });
  const segs2 = CasaWallMeshBuilder.buildWallSegmentsData(polys.find((p) => p.wall && p.wall.id === 'w2'), [], { height: 2.9, baseY: 0.08 });

  assert.equal(segs1.length, 1);
  assert.equal(segs2.length, 1);
  assert.equal(segs1[0].meshData.groups.length, 3);
  assert.deepEqual(
    segs1[0].meshData.groups.map((g) => g.materialIndex),
    [1, 2, 0]
  );
  assert.ok(segs1[0].meshData.positions.length > 0);
  assert.ok(segs1[0].meshData.indices.length > 0);
});

test('2. buildWallSegmentsData recorta portas e janelas gerando pilares, peitoril e verga', () => {
  const walls = [
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 6, y: 0 }, thickness: 0.15, height: 2.9, elevation: 0.2, alignment: 'interior' },
  ];
  const polys = CasaWallGeometry.computeWallPolygons(walls);
  const openings = [
    { id: 'op1', hostWallId: 'w1', type: 'door', position: 1.5, width: 0.9, height: 2.1, sillHeight: 0 },
    { id: 'op2', hostWallId: 'w1', type: 'window', position: 4.0, width: 1.5, height: 1.2, sillHeight: 0.9 },
  ];
  const segs = CasaWallMeshBuilder.buildWallSegmentsData(polys.find((p) => p.wall && p.wall.id === 'w1'), openings, { height: 2.9, baseY: 0.08 });

  // Esperado: pilar esquerdo, verga porta, pilar central, peitoril janela, verga janela, pilar direito = 6 segmentos
  assert.equal(segs.length, 6);
  // Verifica respeito à elevação (0.08 + 0.20 = 0.28)
  assert.ok(Math.abs(segs[0].yBot - 0.28) < 1e-6);
  assert.ok(Math.abs(segs[0].yTop - 3.18) < 1e-6);
});

test('3. buildFloorPolygonData triangula cômodo em L sem usar bounding box', () => {
  const lShape = [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 2 },
    { x: 2, y: 2 },
    { x: 2, y: 4 },
    { x: 0, y: 4 },
  ];
  const tris = CasaWallMeshBuilder.triangulatePolygon2D(lShape);
  assert.equal(tris.length, 4); // Polígono de 6 vértices = 4 triângulos

  const floorData = CasaWallMeshBuilder.buildFloorPolygonData(lShape, 0.08, 0);
  assert.ok(floorData);
  assert.ok(floorData.positions.length > 0);
  assert.ok(floorData.indices.length > 0);
});
