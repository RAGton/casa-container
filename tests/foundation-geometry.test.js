const test = require('node:test');
const assert = require('node:assert/strict');

const CasaVerticalDatum = require('../geometry/vertical-datum.js');
globalThis.CasaVerticalDatum = CasaVerticalDatum;
const CasaFoundationGeometry = require('../geometry/foundation-geometry.js');

test('1. Sapata quadrada e retangular: criação, polígono e quantitativos', () => {
  const sq = CasaFoundationGeometry.createFoundation({
    type: 'sapata',
    position: { x: 2, y: 3 },
    dimensions: { w: 0.80, l: 0.80, h: 0.45 },
  });
  assert.equal(sq.type, 'sapata');
  assert.equal(CasaFoundationGeometry.computeFootprintArea(sq), 0.64);
  const qSq = CasaFoundationGeometry.computeFoundationQuantities(sq);
  assert.equal(qSq.concreteM3, 0.288);

  const rect = CasaFoundationGeometry.createFoundation({
    type: 'sapata',
    position: { x: 5, y: 3 },
    dimensions: { w: 0.60, l: 1.20, h: 0.50 },
  });
  assert.equal(CasaFoundationGeometry.computeFootprintArea(rect), 0.72);
  const qRect = CasaFoundationGeometry.computeFoundationQuantities(rect);
  assert.equal(qRect.concreteM3, 0.36);
});

test('2. Bloco, baldrame e pedestal: criação, comprimento e quantitativos', () => {
  const bloco = CasaFoundationGeometry.createFoundation({
    type: 'bloco',
    start: { x: 0, y: 0 },
    end: { x: 1, y: 0 },
    dimensions: { w: 0.30, h: 0.40 },
  });
  assert.equal(CasaFoundationGeometry.foundationLength(bloco), 1);
  assert.equal(CasaFoundationGeometry.computeFoundationQuantities(bloco).concreteM3, 0.12);

  const baldrame = CasaFoundationGeometry.createFoundation({
    type: 'baldrame',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 4 },
    dimensions: { w: 0.20, h: 0.30 },
  });
  assert.equal(CasaFoundationGeometry.foundationLength(baldrame), 4);
  assert.equal(CasaFoundationGeometry.computeFoundationQuantities(baldrame).concreteM3, 0.24);

  const pedestal = CasaFoundationGeometry.createFoundation({
    type: 'pedestal',
    position: { x: 2, y: 3 },
    dimensions: { w: 0.25, l: 0.25, h: 0.60 },
  });
  assert.equal(CasaFoundationGeometry.computeFoundationQuantities(pedestal).concreteM3, 0.036);
});

test('3. Integração com CasaVerticalDatum e referências negativas/inexistentes', () => {
  const datum = CasaVerticalDatum.createDefaultVerticalDatum({ tn: 0, nat: 0, npa: 0.50 });
  const level = CasaVerticalDatum.normalizeLevel({ id: 'lvl_terreo', elevation: 0, reference: 'NPA' });

  const sapata = CasaFoundationGeometry.createFoundation({
    type: 'sapata',
    position: { x: 1, y: 1 },
    dimensions: { w: 0.60, l: 0.60, h: 0.40 },
    reference: 'foundation_base',
  });
  const ySpan = CasaFoundationGeometry.resolveFoundationWorldY(sapata, level, datum);
  assert.equal(ySpan.yBot, -0.80);
  assert.equal(ySpan.yTop, -0.40);

  // Referência inexistente cai em fallback seguro (0 ou nível) sem NaN
  const badRef = CasaFoundationGeometry.createFoundation({
    type: 'pedestal',
    position: { x: 1, y: 1 },
    dimensions: { w: 0.25, l: 0.25, h: 0.50 },
    reference: 'ref_inexistente',
  });
  const badY = CasaFoundationGeometry.resolveFoundationWorldY(badRef, level, datum);
  assert.ok(Number.isFinite(badY.yBot));
  assert.ok(Number.isFinite(badY.yTop));
});

test('4. Validação rejeita dimensões negativas/inválidas e segmentos degenerados', () => {
  assert.throws(() => CasaFoundationGeometry.createFoundation({
    type: 'sapata',
    position: { x: 0, y: 0 },
    dimensions: { w: -0.5, l: 0.6, h: 0.4 },
  }));

  assert.throws(() => CasaFoundationGeometry.createFoundation({
    type: 'baldrame',
    start: { x: 1, y: 1 },
    end: { x: 1, y: 1 },
    dimensions: { w: 0.2, h: 0.3 },
  }));
});
