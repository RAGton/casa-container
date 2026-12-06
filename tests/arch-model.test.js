'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaSecurity = require('../project-security.js');
const CasaProjectStorage = require('../project-storage.js');
const CasaArchModel = require('../arch-model.js');
const CasaSelectionManager = require('../selection-manager.js');
const CasaSnapEngine = require('../snap-engine.js');

test('Criação de projeto genérico, paredes, cômodos e cálculo de área/perímetro', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Casa Alvenaria' });
  const lvlId = proj.levels[0].id;

  const w1 = CasaArchModel.addWall(proj, lvlId, { start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, thickness: 0.15 });
  const w2 = CasaArchModel.addWall(proj, lvlId, { start: { x: 5, y: 0 }, end: { x: 5, y: 4 }, thickness: 0.15 });
  assert.ok(w1.id && w2.id);

  assert.throws(() => CasaArchModel.addWall(proj, lvlId, { start: { x: 1, y: 1 }, end: { x: 1, y: 1 } }), /mínimo/);

  const room = CasaArchModel.addRoom(proj, lvlId, {
    name: 'Sala Retangular',
    boundary: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }],
  });
  assert.equal(room.floorArea, 20);
  assert.equal(room.perimeter, 18);

  const summary = CasaArchModel.getProjectSummary(proj);
  assert.equal(summary.totalFloorArea, 20);
  assert.equal(summary.wallsCount, 2);
  assert.equal(summary.roomsCount, 1);
});

test('Aberturas vinculadas a paredes hospedeiras e validação de relações', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Aberturas' });
  const lvlId = proj.levels[0].id;
  const wall = CasaArchModel.addWall(proj, lvlId, { start: { x: 0, y: 0 }, end: { x: 4, y: 0 } });

  const door = CasaArchModel.addOpening(proj, lvlId, { type: 'door', hostWallId: wall.id, position: 2.0, width: 0.90 });
  assert.equal(door.hostWallId, wall.id);
  assert.equal(door.sillHeight, 0);

  assert.throws(
    () => CasaArchModel.addOpening(proj, lvlId, { type: 'window', hostWallId: 'parede_inexistente' }),
    /Parede hospedeira não encontrada/
  );

  const check = CasaArchModel.validateArchitecturalProject(proj);
  assert.equal(check.ok, true);
});

test('SelectionManager: selecionar, múltipla, mover, atualizar e excluir em cascata', () => {
  const proj = CasaArchModel.createSampleGenericBuilding('Teste Seleção');
  const lvl = proj.levels[0];
  const sel = CasaSelectionManager.createSelectionManager();

  const wN = lvl.entities.walls.find((w) => w.id === 'w_n');
  const fSofa = lvl.entities.furniture.find((f) => f.id === 'f_sofa');

  sel.select({ entityType: 'wall', entityId: wN.id, levelId: lvl.id });
  assert.equal(sel.isSelected(wN.id), true);

  sel.toggle({ entityType: 'furniture', entityId: fSofa.id, levelId: lvl.id });
  assert.equal(sel.getSelected().length, 2);

  const moved = sel.moveSelected(proj, { dx: 1.5, dy: 0.5 });
  assert.equal(moved, 2);
  assert.equal(wN.start.x, 1.5);
  assert.equal(fSofa.position.x, 3.3);

  sel.updateSelectedProperties(proj, { height: 3.2 });
  assert.equal(wN.height, 3.2);

  // Excluir parede w_n deve remover a janela win_sala vinculada a ela
  sel.select({ entityType: 'wall', entityId: wN.id, levelId: lvl.id });
  const deleted = sel.deleteSelected(proj);
  assert.equal(deleted, 1);
  assert.equal(lvl.entities.openings.some((o) => o.hostWallId === wN.id), false);
});

test('SnapEngine: endpoint, midpoint, intersection, alignment, grid e tolerância por zoom', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Snap' });
  const lvl = proj.levels[0];
  CasaArchModel.addWall(proj, lvl.id, { id: 'w1', start: { x: 0, y: 0 }, end: { x: 4, y: 0 } });
  CasaArchModel.addWall(proj, lvl.id, { id: 'w2', start: { x: 2, y: -2 }, end: { x: 2, y: 2 } });

  const snap = CasaSnapEngine.createSnapEngine({ gridStep: 0.05 });
  assert.ok(snap.computeWorldTolerance(100) < snap.computeWorldTolerance(20));

  const sEnd = snap.snapPoint({ x: 4.05, y: 0.04 }, lvl, { toleranceM: 0.15 });
  assert.equal(sEnd.type, 'endpoint');
  assert.deepEqual(sEnd.point, { x: 4, y: 0 });

  const sInter = snap.snapPoint({ x: 2.04, y: 0.03 }, lvl, { toleranceM: 0.15 });
  assert.equal(sInter.type, 'intersection');
  assert.deepEqual(sInter.point, { x: 2, y: 0 });

  const sMid = snap.snapPoint({ x: 2.05, y: 0.04 }, { entities: { walls: [lvl.entities.walls[0]] } }, { toleranceM: 0.15 });
  assert.equal(sMid.type, 'midpoint');
  assert.deepEqual(sMid.point, { x: 2, y: 0 });

  snap.setEnabled('endpoint', false);
  snap.setEnabled('intersection', false);
  snap.setEnabled('midpoint', false);
  snap.setEnabled('alignment', false);
  const sGrid = snap.snapPoint({ x: 1.23, y: 2.48 }, lvl, { toleranceM: 0.15 });
  assert.equal(sGrid.type, 'grid');
  assert.deepEqual(sGrid.point, { x: 1.25, y: 2.5 });
});

test('Compatibilidade v14: conversão preserva 14 cômodos, 80.49 m², aberturas e móveis', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  const arch = CasaArchModel.fromLegacyV14(layout, {
    palette: { container: '#cdc1a8' },
  });

  const check = CasaArchModel.validateArchitecturalProject(arch);
  assert.equal(check.ok, true, check.errors.join('; '));
  assert.equal(arch.metadata.projectMode, 'parametric_v14');

  const lvl = arch.levels[0];
  assert.equal(lvl.entities.rooms.length, 14);
  assert.equal(lvl.entities.openings.length, layout.doors.length + layout.windows.length);
  assert.equal(lvl.entities.furniture.length, layout.defaultFurniture.length);
  assert.equal(arch.metadata.legacySummary.coveredInternalArea, 80.49);
});

test('Projeto free_cad vazio: sem paredes/cômodos/aberturas/móveis, persiste, duplica e exporta/importa vazio', async () => {
  const store = {};
  const mockLs = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };

  const makeStore = () => CasaProjectStorage.createStorageAdapter({
    indexedDB: null,
    localStorage: mockLs,
    CasaData,
    CasaBudget,
    CasaSecurity,
    CasaArchModel,
  });

  const s1 = makeStore();
  const emptyArch = CasaArchModel.createGenericProject({ name: 'Novo projeto' });
  const lvl = emptyArch.levels[0];
  assert.equal(lvl.entities.walls.length, 0);
  assert.equal(lvl.entities.rooms.length, 0);
  assert.equal(lvl.entities.openings.length, 0);
  assert.equal(lvl.entities.furniture.length, 0);

  const created = await s1.createProject({
    name: 'Novo projeto',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: emptyArch },
  });
  assert.equal(created.areaM2, 0);
  assert.equal(created.budgetBRL, 0);

  // Recarregamento mantém vazio
  const s2 = makeStore();
  const reopened = await s2.getProject(created.id);
  assert.equal(reopened.data.projectMode, 'free_cad');
  assert.equal(reopened.data.archModel.levels[0].entities.walls.length, 0);
  assert.equal(reopened.data.archModel.levels[0].entities.rooms.length, 0);
  assert.equal(reopened.data.archModel.levels[0].entities.openings.length, 0);
  assert.equal(reopened.data.archModel.levels[0].entities.furniture.length, 0);

  // Duplicação produz outro projeto vazio
  const dup = await s2.duplicateProject(created.id);
  assert.notEqual(dup.id, created.id);
  assert.equal(dup.data.archModel.levels[0].entities.walls.length, 0);
  assert.equal(dup.data.archModel.levels[0].entities.rooms.length, 0);

  // Exportação e importação preservam ausência de entidades
  const jsonStr = await s2.exportProjectJson(created.id);
  const imported = await s2.importProjectJson(jsonStr, Buffer.byteLength(jsonStr, 'utf8'));
  assert.equal(imported.data.projectMode, 'free_cad');
  assert.equal(imported.data.archModel.levels[0].entities.walls.length, 0);
  assert.equal(imported.data.archModel.levels[0].entities.rooms.length, 0);
  assert.equal(imported.data.archModel.levels[0].entities.openings.length, 0);
  assert.equal(imported.data.archModel.levels[0].entities.furniture.length, 0);
});
