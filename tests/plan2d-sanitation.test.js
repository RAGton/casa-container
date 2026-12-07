const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaArchModel = require('../arch-model.js');
const TemplateRegistry = require('../template-registry.js').TemplateRegistry;
const P2D = require('../geometry/plan2d-geometry.js');

test('fromLegacyV14: zero paredes diagonais, zero aberturas inválidas e 45 móveis com categoria preservada', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  const arch = CasaArchModel.fromLegacyV14(layout, CasaData.DEFAULT_CONFIG);
  const lvl = arch.levels[0];

  // 1. Nenhuma parede diagonal indevida
  for (const w of lvl.entities.walls) {
    const dx = Math.abs(w.end.x - w.start.x);
    const dy = Math.abs(w.end.y - w.start.y);
    assert.ok(dx < 1e-6 || dy < 1e-6, `Parede ${w.id} não pode ser diagonal (${dx} x ${dy})`);
  }

  // 2. Todas as 27 aberturas válidas dentro dos limites e com mesma orientação da parede hospedeira
  assert.equal(lvl.entities.openings.length, layout.doors.length + layout.windows.length);
  for (const op of lvl.entities.openings) {
    const chk = CasaArchModel.validateOpeningPlacement(lvl, op, op.id);
    assert.equal(chk.ok, true, `Abertura ${op.id} inválida: ${chk.error}`);
    const host = lvl.entities.walls.find((w) => w.id === op.hostWallId);
    assert.ok(host, `Parede hospedeira ausente para ${op.id}`);
  }

  // 3. Portas especiais preservam estilo e paredes corretas (sem arco 3,50 m fora da casa)
  const opSalaDiv = lvl.entities.openings.find((o) => o.id === 'd_sala_divisoria');
  assert.equal(opSalaDiv.openingStyle, 'sliding');
  assert.equal(opSalaDiv.hostWallId, 'w_sf_divisoria');
  assert.ok(opSalaDiv.width <= 3.2);

  const opBox = lvl.entities.openings.find((o) => o.id === 'd_box_cabine');
  assert.equal(opBox.openingStyle, 'sliding');
  assert.equal(opBox.hostWallId, 'w_box_glass');

  const opRecEsq = lvl.entities.openings.find((o) => o.id === 'd_recepcao_esq');
  const opRecDir = lvl.entities.openings.find((o) => o.id === 'd_recepcao_dir');
  assert.equal(opRecEsq.openingStyle, 'open_pass');
  assert.equal(opRecDir.openingStyle, 'open_pass');
  assert.equal(opRecEsq.hostWallId, 'w_sf_recep_div');
  assert.equal(opRecDir.hostWallId, 'w_sf_recep_div');

  const opCloset = lvl.entities.openings.find((o) => o.id === 'd_suite_closet');
  assert.equal(opCloset.openingStyle, 'pocket');

  // 4. Todos os móveis preservam kind semântico
  assert.equal(lvl.entities.furniture.length, layout.defaultFurniture.length);
  for (const f of lvl.entities.furniture) {
    assert.notEqual(f.type, 'custom', `Móvel ${f.id} perdeu sua categoria`);
    assert.ok(f.modelId && f.modelId !== 'custom');
  }
});

test('computeWallPolygons: junções L e T fecham faces sem gaps nem extensões arbitrárias', () => {
  const reg = new TemplateRegistry();
  const proj = reg.instantiateTemplate('minha-casa-container', { Data: CasaData, ArchModel: CasaArchModel });
  const walls = proj.levels[0].entities.walls;
  const polys = P2D.computeWallPolygons(walls);
  assert.equal(polys.length, walls.length);

  // Container esquerdo deve fechar exatamente em X:[0..2.44], Y:[0..12.19]
  const leftContainerPolys = polys.slice(0, 4);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of leftContainerPolys) {
    assert.equal(p.polygon.length, 4);
    for (const v of p.polygon) {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
  }
  assert.ok(Math.abs(minX - 0) < 0.002);
  assert.ok(Math.abs(maxX - 2.44) < 0.002);
  assert.ok(Math.abs(minY - 0) < 0.002);
  assert.ok(Math.abs(maxY - 12.19) < 0.002);

  // Divisória interna horizontal encosta na face interna direita (2.34) via encontro em T (não vaza além)
  const intWallPoly = polys.find((p) => p.wall.assemblyId === 'wall-drywall-standard');
  assert.ok(intWallPoly);
  assert.equal(intWallPoly.startJointType, 'T');
  assert.equal(intWallPoly.endJointType, 'T');
  assert.ok(Math.max(...intWallPoly.polygon.map((v) => v.x)) <= 2.341);
  assert.ok(Math.min(...intWallPoly.polygon.map((v) => v.x)) >= 0.099);
});

test('computeOpeningGeometry, orientação de texto e LOD por zoom', () => {
  const hWall = { id: 'wh', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, thickness: 0.15 };
  const vWall = { id: 'wv', start: { x: 0, y: 0 }, end: { x: 0, y: 4 }, thickness: 0.10 };

  const swRightDown = P2D.computeOpeningGeometry({ id: 'd1', type: 'door', openingStyle: 'swing', swingDir: 'right-down', position: 2, width: 0.9 }, hWall);
  assert.equal(swRightDown.style, 'swing');
  assert.ok(swRightDown.swing.openNormal.y > 0.9, 'porta abre para baixo (+Y)');

  const swLeftUp = P2D.computeOpeningGeometry({ id: 'd2', type: 'door', openingStyle: 'swing', swingDir: 'left-up', position: 2, width: 0.8 }, vWall);
  assert.equal(swLeftUp.style, 'swing');
  assert.ok(swLeftUp.swing.openNormal.x < -0.9, 'porta abre para esquerda (-X)');

  const sliding = P2D.computeOpeningGeometry({ id: 'd3', type: 'door', openingStyle: 'sliding', position: 2, width: 1.6 }, hWall);
  assert.equal(sliding.style, 'sliding');
  assert.equal(sliding.swing, undefined);

  // Nenhum ângulo normalizado fica invertido (>90 ou <=-90)
  for (const a of [0, 45, 90, 135, 180, 225, 270, -179, -90]) {
    const n = P2D.normalizeUprightAngle(a);
    assert.ok(n > -90 && n <= 90, `Ângulo ${a} normalizado para ${n} fora de (-90, 90]`);
  }
  assert.equal(P2D.computeCounterRotation(180), 180);
  assert.equal(P2D.computeCounterRotation(0), 0);

  // LOD por pxPerMeter
  assert.equal(P2D.computeZoomLod(12).tier, 'lot');
  assert.equal(P2D.computeZoomLod(40).tier, 'building');
  assert.equal(P2D.computeZoomLod(95).tier, 'detail');

  // Regressão v14 preservada
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  const footings = CasaData.computeFootings(layout, 'medio');
  const budget = CasaBudget.computeBudget(layout, footings, {
    floorSystem: 'painel_wall',
    finishLevel: 'medio',
    includeWalls: true,
    includeGarage: true,
    includeLabor: true,
    includeFurniture: true,
    includeAutomation: true,
  });
  assert.equal(layout.summary.coveredInternalArea, 80.49);
  assert.equal(budget.grandTotal, 433725.45);
});
