'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaVerticalDatum = require('../geometry/vertical-datum.js');
globalThis.CasaVerticalDatum = CasaVerticalDatum;
const CasaFoundationGeometry = require('../geometry/foundation-geometry.js');
globalThis.CasaFoundationGeometry = CasaFoundationGeometry;
const CasaArchModel = require('../arch-model.js');
const CasaCommandManager = require('../command-manager.js');
const CasaSelectionManager = require('../selection-manager.js');
const CasaSecurity = require('../project-security.js');

test('1. Criação de fundações valida tipo, geometria e aplica defaults paramétricos', () => {
  const FG = CasaFoundationGeometry;

  const sapata = FG.createFoundation({ type: 'sapata', position: { x: 1, y: 2 } });
  assert.equal(sapata.type, 'sapata');
  assert.equal(sapata.dimensions.w, 0.60);
  assert.equal(sapata.dimensions.l, 0.60);
  assert.equal(sapata.dimensions.h, 0.40);
  assert.equal(sapata.reference, 'foundation_base');
  assert.equal(sapata.excavationDepth, 0.80);

  const baldrame = FG.createFoundation({
    type: 'baldrame',
    start: { x: 0, y: 0 },
    end: { x: 4, y: 0 },
    dimensions: { w: 0.20, h: 0.30 },
  });
  assert.equal(baldrame.type, 'baldrame');
  assert.equal(baldrame.reference, 'foundation_top');
  assert.ok(!baldrame.position);
  assert.equal(baldrame.start.x, 0);
  assert.equal(baldrame.end.x, 4);

  const bloco = FG.createFoundation({
    type: 'bloco',
    start: { x: 0, y: 0 },
    end: { x: 3, y: 0 },
  });
  assert.equal(bloco.type, 'bloco');

  assert.throws(() => FG.createFoundation({ type: 'sapata' }), /posição/i);
  assert.throws(() => FG.createFoundation({ type: 'baldrame', start: { x: 0, y: 0 }, end: { x: 0, y: 0 } }), /degenerada/i);
  assert.throws(() => FG.createFoundation({ type: 'invalido', position: { x: 0, y: 0 } }), /inválido/i);
  assert.throws(() => FG.createFoundation({ type: 'sapata', position: { x: 0, y: 0 }, dimensions: { w: 0 } }), /Largura/i);
});

test('2. Polígono de planta, área e quantitativos de concreto/escavação são determinísticos', () => {
  const FG = CasaFoundationGeometry;

  const sapata = FG.createFoundation({
    type: 'sapata',
    position: { x: 5, y: 5 },
    dimensions: { w: 0.80, l: 0.60, h: 0.40 },
    excavationDepth: 1.20,
    rebarKg: 22,
  });
  const poly = FG.computeFootprintPolygon(sapata);
  assert.equal(poly.length, 4);
  assert.equal(FG.computeFootprintArea(sapata), 0.48);

  const q = FG.computeFoundationQuantities(sapata);
  // 0.80 × 0.60 × 0.40 = 0.192 m³ de concreto
  assert.equal(q.concreteM3, 0.192);
  // (0.80 + 0.20) × (0.60 + 0.20) × 1.20 = 0.96 m³ de escavação
  assert.equal(q.excavationM3, 0.96);
  assert.equal(q.rebarKg, 22);

  const beam = FG.createFoundation({
    type: 'baldrame',
    start: { x: 0, y: 0 },
    end: { x: 5, y: 0 },
    dimensions: { w: 0.20, h: 0.30 },
    excavationDepth: 0.60,
  });
  assert.equal(FG.foundationLength(beam), 5);
  assert.equal(FG.computeFootprintArea(beam), 1);
  const bq = FG.computeFoundationQuantities(beam);
  assert.equal(bq.concreteM3, 0.3);
  assert.equal(bq.excavationM3, 1.2);

  const sum = FG.summarizeFoundations([sapata, beam]);
  assert.equal(sum.totals.count, 2);
  assert.equal(sum.totals.concreteM3, 0.492);
  assert.equal(sum.byType.sapata.count, 1);
  assert.equal(sum.byType.baldrame.count, 1);
});

test('3. Vertical Datum: fundação resolve yBot/yTop pelas referências do datum', () => {
  const FG = CasaFoundationGeometry;
  const datum = CasaVerticalDatum.createDefaultVerticalDatum({ tn: 0, nat: 0, npa: 0.50 });
  const level = CasaVerticalDatum.normalizeLevel({
    id: 'lvl_terreo',
    name: 'Térreo',
    elevation: 0,
    reference: 'NPA',
    height: 2.9,
  });

  const sapata = FG.createFoundation({
    type: 'sapata',
    position: { x: 0, y: 0 },
    dimensions: { w: 0.8, l: 0.8, h: 0.5 },
    reference: 'foundation_base',
  });
  const span = FG.resolveFoundationWorldY(sapata, level, datum);
  assert.equal(span.yBot, -0.80);
  assert.equal(span.yTop, -0.30);

  const pedestal = FG.createFoundation({
    type: 'pedestal',
    position: { x: 0, y: 0 },
    dimensions: { w: 0.25, l: 0.25, h: 3.55 },
    reference: 'foundation_top',
  });
  const pspan = FG.resolveFoundationWorldY(pedestal, level, datum);
  assert.equal(pspan.yBot, -0.15);
  assert.equal(pspan.yTop, 3.40);
});

test('4. ArchModel: fundações persistem como entidades de nível e entram no resumo/validação', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Fundações' });
  const lvlId = proj.levels[0].id;

  const f = CasaArchModel.addFoundation(proj, lvlId, {
    type: 'sapata',
    label: 'Sapata A',
    position: { x: 1, y: 1 },
  });
  assert.ok(f.id);
  assert.equal(proj.levels[0].entities.foundations.length, 1);

  const b = CasaArchModel.addFoundation(proj, lvlId, {
    type: 'baldrame',
    start: { x: 0, y: 0 },
    end: { x: 4, y: 0 },
  });
  assert.equal(proj.levels[0].entities.foundations.length, 2);

  const summary = CasaArchModel.getProjectSummary(proj);
  assert.equal(summary.foundationsCount, 2);

  const check = CasaArchModel.validateArchitecturalProject(proj);
  assert.equal(check.ok, true);

  // Entidade inválida (posição corrompida) deve ser reportada na validação
  proj.levels[0].entities.foundations.push({ id: 'fnd_bad', type: 'sapata', dimensions: { w: 0.6, h: 0.4 } });
  const bad = CasaArchModel.validateArchitecturalProject(proj);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /Fundação/.test(e)));

  const removed = CasaArchModel.removeFoundation(proj, lvlId, b.id);
  assert.ok(removed);
  assert.equal(proj.levels[0].entities.foundations.length, 2);
});

test('5. Geração paramétrica a partir das paredes: sapatas nos extremos + vigas baldrame', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Geração Paramétrica' });
  const lvlId = proj.levels[0].id;
  CasaArchModel.addWall(proj, lvlId, { id: 'w1', start: { x: 0, y: 0 }, end: { x: 6, y: 0 }, thickness: 0.15 });
  CasaArchModel.addWall(proj, lvlId, { id: 'w2', start: { x: 0, y: 0 }, end: { x: 0, y: 4 }, thickness: 0.15 });

  const created = CasaArchModel.generateFoundationsFromWalls(proj, lvlId, { maxSpan: 3 });
  const sapatas = created.filter((f) => f.type === 'sapata');
  const baldrames = created.filter((f) => f.type === 'baldrame');

  // w1: 6 m com vãos de 3 m -> pontos em 0, 3, 6; w2: 4 m -> 0, 2 e 4 (o ponto 0 é compartilhado)
  assert.equal(sapatas.length, 5);
  assert.equal(baldrames.length, 4);

  const ids = new Set(created.map((f) => f.id));
  assert.equal(ids.size, created.length);
  assert.equal(CasaArchModel.getProjectSummary(proj).foundationsCount, created.length);
});

test('6. CommandManager: criar, mover, redimensionar e duplicar fundações com Undo/Redo', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Undo Fundações' });
  const lvlId = proj.levels[0].id;
  const cm = CasaCommandManager.createCommandManager({ maxHistory: 20 });
  const sel = CasaSelectionManager.createSelectionManager();

  const addCmd = CasaCommandManager.createAddFoundationCommand(proj, lvlId, {
    type: 'sapata',
    label: 'Sapata T1',
    position: { x: 2, y: 3 },
  });
  cm.execute(addCmd);
  assert.equal(proj.levels[0].entities.foundations.length, 1);
  const fid = proj.levels[0].entities.foundations[0].id;

  // Mover via CommandManager
  sel.select({ entityType: 'foundation', entityId: fid, levelId: lvlId });
  cm.execute(CasaCommandManager.createMoveEntityCommand(proj, sel, { dx: 1, dy: -0.5 }));
  assert.equal(proj.levels[0].entities.foundations[0].position.x, 3);
  assert.equal(proj.levels[0].entities.foundations[0].position.y, 2.5);

  // Undo do movimento
  cm.undo();
  assert.equal(proj.levels[0].entities.foundations[0].position.x, 2);
  assert.equal(proj.levels[0].entities.foundations[0].position.y, 3);

  // Redo
  cm.redo();
  assert.equal(proj.levels[0].entities.foundations[0].position.x, 3);

  // Redimensionar
  cm.execute(CasaCommandManager.createResizeEntityCommand(
    proj,
    { entityType: 'foundation', entityId: fid, levelId: lvlId },
    { w: 1.20, h: 0.60 }
  ));
  assert.equal(proj.levels[0].entities.foundations[0].dimensions.w, 1.20);
  assert.equal(proj.levels[0].entities.foundations[0].dimensions.h, 0.60);

  // Undo do redimensionamento
  cm.undo();
  assert.equal(proj.levels[0].entities.foundations[0].dimensions.w, 0.60);

  // Duplicar
  cm.execute(CasaCommandManager.createDuplicateEntityCommand(proj, sel, { dx: 2, dy: 0 }));
  assert.equal(proj.levels[0].entities.foundations.length, 2);

  // Undo da duplicação
  cm.undo();
  assert.equal(proj.levels[0].entities.foundations.length, 1);

  // Undo total da criação
  while (cm.canUndo()) cm.undo();
  assert.equal(proj.levels[0].entities.foundations.length, 0);
});

test('7. SelectionManager: seleção e movimentação de fundações', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Seleção Fundações' });
  const lvlId = proj.levels[0].id;
  const sel = CasaSelectionManager.createSelectionManager();

  const f = CasaArchModel.addFoundation(proj, lvlId, { type: 'sapata', position: { x: 5, y: 5 } });
  sel.select({ entityType: 'foundation', entityId: f.id, levelId: lvlId });
  assert.equal(sel.getSelected().length, 1);
  assert.equal(sel.getPrimary().entityType, 'foundation');

  const moved = sel.moveSelected(proj, { dx: 1, dy: 2 });
  assert.equal(moved, 1);
  assert.equal(proj.levels[0].entities.foundations[0].position.x, 6);
  assert.equal(proj.levels[0].entities.foundations[0].position.y, 7);

  assert.equal(sel.deleteSelected(proj), 1);
  assert.equal(proj.levels[0].entities.foundations.length, 0);
});

test('8. Compatibilidade v14: sapatas legadas viram entidades persistentes do ArchModel', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  const footings = CasaData.computeFootings(layout, 'medio');
  assert.ok(footings.list.length > 0);

  const arch = CasaArchModel.fromLegacyV14(layout, CasaData.DEFAULT_CONFIG);
  assert.equal(arch.levels[0].entities.foundations.length, 0);

  const archWithFound = CasaArchModel.fromLegacyV14(layout, Object.assign({}, CasaData.DEFAULT_CONFIG, { footings }));
  const founds = archWithFound.levels[0].entities.foundations;
  assert.equal(founds.length, footings.list.length);
  assert.equal(founds[0].type, 'sapata');
  assert.equal(founds[0].reference, 'foundation_base');
  assert.ok(Number.isFinite(founds[0].position.x));
  assert.ok(Number.isFinite(founds[0].position.y));

  // Compat v14: sem opções de fundações, o modelo e o orçamento permanecem intactos
  const summary = CasaArchModel.getProjectSummary(arch);
  assert.equal(summary.wallsCount, archWithFound.levels[0].entities.walls.length);
  assert.equal(summary.foundationsCount, 0);

  const budget = require('../budget.js').computeBudget(layout, footings, {});
  assert.equal(budget.items.length > 0, true);
});

test('9. Segurança: importação valida e sanitiza fundações', () => {
  const ok = CasaSecurity.validateProjectPayload({
    schemaVersion: '2.0.0',
    projectMode: 'free_cad',
    archModel: {
      id: 'arch_test',
      name: 'Teste',
      schemaVersion: '2.0.0',
      units: 'm',
      levels: [{
        id: 'lvl_1',
        name: 'Térreo',
        elevation: 0,
        height: 2.9,
        entities: {
          walls: [],
          rooms: [],
          openings: [],
          furniture: [],
          foundations: [{
            id: 'fnd_1',
            type: 'sapata',
            position: { x: 1, y: 2 },
            dimensions: { w: 0.6, l: 0.6, h: 0.4 },
            excavationDepth: 0.8,
            label: 'Sapata <b>1</b>',
          }],
        },
      }],
    },
  });
  assert.equal(ok.ok, true);
  const imported = ok.project.data.archModel;
  assert.equal(imported.levels[0].entities.foundations.length, 1);
  assert.equal(imported.levels[0].entities.foundations[0].label, 'Sapata b1/b');
  assert.equal(imported.levels[0].entities.foundations[0].type, 'sapata');

  const badType = CasaSecurity.validateProjectPayload({
    projectMode: 'free_cad',
    archModel: {
      levels: [{
        entities: {
          foundations: [{ id: 'f', type: 'alienigena', position: { x: 0, y: 0 } }],
        },
      }],
    },
  });
  assert.equal(badType.ok, false);

  const badCoord = CasaSecurity.validateProjectPayload({
    projectMode: 'free_cad',
    archModel: {
      levels: [{
        entities: {
          foundations: [{ id: 'f', type: 'sapata', position: { x: 'abc', y: 0 } }],
        },
      }],
    },
  });
  assert.equal(badCoord.ok, false);

  const badDims = CasaSecurity.validateProjectPayload({
    projectMode: 'free_cad',
    archModel: {
      levels: [{
        entities: {
          foundations: [{
            id: 'f',
            type: 'sapata',
            position: { x: 0, y: 0 },
            dimensions: { w: 0, h: 0.4 },
          }],
        },
      }],
    },
  });
  assert.equal(badDims.ok, false);
});
