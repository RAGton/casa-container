const test = require('node:test');
const assert = require('node:assert/strict');

const CasaVerticalDatum = require('../geometry/vertical-datum.js');
globalThis.CasaVerticalDatum = CasaVerticalDatum;
const ArchModel = require('../arch-model.js');

test('1. createDefaultVerticalDatum cria referências TN, NAT, NPA, fundação e embasamento', () => {
  const datum = CasaVerticalDatum.createDefaultVerticalDatum({ tn: 0, nat: 0.10, npa: 0.50 });
  assert.equal(datum.references.TN.elevation, 0);
  assert.equal(datum.references.NAT.elevation, 0.10);
  assert.equal(datum.references.NPA.elevation, 0.50);
  assert.equal(datum.references.foundation_base.elevation, -0.70);
  assert.equal(datum.references.foundation_top.elevation, -0.05);
  assert.equal(datum.references.plinth_top.elevation, 0.50);
});

test('2. resolveLevelWorldElevation e resolveComponentWorldY suportam elevações negativas e pisos elevados', () => {
  const datum = CasaVerticalDatum.createDefaultVerticalDatum({ tn: 0, nat: 0, npa: 0.50 });
  const level = CasaVerticalDatum.normalizeLevel({
    id: 'lvl_terreo',
    name: 'Térreo',
    elevation: 0,
    reference: 'NPA',
    height: 2.9,
  });
  assert.equal(CasaVerticalDatum.resolveLevelWorldElevation(level, datum), 0.50);

  // Sapata enterrada referenciada à foundation_base (-0.80 m) com altura 0.50 m -> [-0.80, -0.30]
  const footingY = CasaVerticalDatum.resolveComponentWorldY(
    { reference: 'foundation_base', elevation: 0, height: 0.50 },
    level,
    datum
  );
  assert.equal(footingY.yBot, -0.80);
  assert.equal(footingY.yTop, -0.30);

  // Pilar do topo da fundação (-0.15 m) até topo do nível (0.50 + 2.90 = 3.40 m) -> altura 3.55 m
  const colY = CasaVerticalDatum.resolveComponentWorldY(
    { reference: 'foundation_top', elevation: 0, height: 3.55 },
    level,
    datum
  );
  assert.equal(colY.yBot, -0.15);
  assert.equal(colY.yTop, 3.40);
});

test('3. Migração segura: nível legado sem reference preserva elevation diretamente', () => {
  const datum = CasaVerticalDatum.createDefaultVerticalDatum({ npa: 0.50 });
  const legacyLevel = CasaVerticalDatum.normalizeLevel({ id: 'lvl_legacy', elevation: 0.50 });
  assert.equal(legacyLevel.reference, null);
  assert.equal(CasaVerticalDatum.resolveLevelWorldElevation(legacyLevel, datum), 0.50);
});

test('4. ArchModel preserva verticalDatum e propriedades de nível na serialização JSON', () => {
  const proj = ArchModel.createGenericProject({ name: 'Teste Níveis' });
  assert.ok(proj.verticalDatum);
  assert.equal(proj.levels[0].visible, true);
  assert.equal(proj.levels[0].type, 'architectural');

  const roundTrip = JSON.parse(JSON.stringify(proj));
  assert.deepEqual(roundTrip.verticalDatum, proj.verticalDatum);
  assert.equal(roundTrip.levels[0].order, 0);
});
