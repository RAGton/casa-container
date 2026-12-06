'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaArchModel = require('../arch-model.js');
const CasaSelectionManager = require('../selection-manager.js');
const CasaCommandManager = require('../command-manager.js');

test('CommandManager: execute, undo, redo de parede, cômodo e abertura', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste CMD' });
  const lvlId = proj.levels[0].id;
  const cmdMgr = CasaCommandManager.createCommandManager({ maxHistory: 20 });

  const cWall = CasaCommandManager.createAddWallCommand(proj, lvlId, { start: { x: 0, y: 0 }, end: { x: 5, y: 0 } }, CasaArchModel);
  cmdMgr.execute(cWall);
  assert.equal(proj.levels[0].entities.walls.length, 1);
  assert.equal(cmdMgr.canUndo(), true);

  const cDoor = CasaCommandManager.createAddOpeningCommand(proj, lvlId, { type: 'door', hostWallId: cWall.wall.id, position: 2.5 }, CasaArchModel);
  cmdMgr.execute(cDoor);
  assert.equal(proj.levels[0].entities.openings.length, 1);

  cmdMgr.undo();
  assert.equal(proj.levels[0].entities.openings.length, 0);
  assert.equal(cmdMgr.canRedo(), true);

  cmdMgr.undo();
  assert.equal(proj.levels[0].entities.walls.length, 0);

  cmdMgr.redo();
  assert.equal(proj.levels[0].entities.walls.length, 1);
  cmdMgr.redo();
  assert.equal(proj.levels[0].entities.openings.length, 1);
});

test('CommandManager: runTransaction com rollback atômico em caso de falha', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste TX' });
  const lvlId = proj.levels[0].id;
  const cmdMgr = CasaCommandManager.createCommandManager();

  const cWall = CasaCommandManager.createAddWallCommand(proj, lvlId, { start: { x: 0, y: 0 }, end: { x: 4, y: 0 } }, CasaArchModel);
  const failingCmd = {
    execute() { throw new Error('Falha simulada'); },
    undo() {},
  };

  assert.throws(() => cmdMgr.runTransaction([cWall, failingCmd], { origin: 'ai' }), /Falha simulada/);
  assert.equal(proj.levels[0].entities.walls.length, 0);
  assert.equal(cmdMgr.canUndo(), false);
});

test('CommandManager: exclusão de parede selecionada restaura parede e abertura no undo', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Delete' });
  const lvlId = proj.levels[0].id;
  const sel = CasaSelectionManager.createSelectionManager();
  const cmdMgr = CasaCommandManager.createCommandManager();

  const cWall = CasaCommandManager.createAddWallCommand(proj, lvlId, { start: { x: 0, y: 0 }, end: { x: 4, y: 0 } }, CasaArchModel);
  cmdMgr.execute(cWall);
  const cDoor = CasaCommandManager.createAddOpeningCommand(proj, lvlId, { type: 'door', hostWallId: cWall.wall.id, position: 2 }, CasaArchModel);
  cmdMgr.execute(cDoor);

  sel.select({ entityType: 'wall', entityId: cWall.wall.id, levelId: lvlId });
  const cDel = CasaCommandManager.createDeleteSelectedCommand(proj, sel);
  cmdMgr.execute(cDel);
  assert.equal(proj.levels[0].entities.walls.length, 0);
  assert.equal(proj.levels[0].entities.openings.length, 0);

  cmdMgr.undo();
  assert.equal(proj.levels[0].entities.walls.length, 1);
  assert.equal(proj.levels[0].entities.openings.length, 1);
});

test('Missão 06: detecção de cômodos fechados, validação de colisão de aberturas e novos comandos', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Planta Completa' });
  const lvl = proj.levels[0];
  const sel = CasaSelectionManager.createSelectionManager();
  const cmdMgr = CasaCommandManager.createCommandManager();

  // 4 paredes conectadas formando retângulo 5x4m (20 m²)
  const wallsInput = [
    { start: { x: 0, y: 0 }, end: { x: 5, y: 0 } },
    { start: { x: 5, y: 0 }, end: { x: 5, y: 4 } },
    { start: { x: 5, y: 4 }, end: { x: 0, y: 4 } },
    { start: { x: 0, y: 4 }, end: { x: 0, y: 0 } },
  ];
  const wallCmds = wallsInput.map((w) => CasaCommandManager.createAddWallCommand(proj, lvl.id, w, CasaArchModel));
  cmdMgr.runTransaction(wallCmds, { description: 'Perímetro 5x4' });

  const detected = CasaArchModel.detectClosedRoomsFromWalls(lvl);
  assert.equal(detected.length, 1);
  assert.equal(detected[0].floorArea, 20);
  assert.equal(detected[0].perimeter, 18);

  // Polígono auto-intersectante inválido deve ser rejeitado
  const crossCheck = CasaArchModel.isValidPolygon([
    { x: 0, y: 0 }, { x: 4, y: 4 }, { x: 4, y: 0 }, { x: 0, y: 4 },
  ]);
  assert.equal(crossCheck.ok, false);

  // Porta e janela válidas + colisão/fora dos limites rejeitados
  const w0 = lvl.entities.walls[0];
  cmdMgr.execute(CasaCommandManager.createAddOpeningCommand(proj, lvl.id, {
    type: 'door', hostWallId: w0.id, position: 1.5, width: 0.9, validatePlacement: true,
  }, CasaArchModel));
  assert.throws(() => CasaArchModel.createOpening({
    type: 'window', hostWallId: w0.id, position: 1.6, width: 1.2, validatePlacement: true,
  }, lvl), /Colisão/);
  assert.throws(() => CasaArchModel.createOpening({
    type: 'window', hostWallId: w0.id, position: 4.8, width: 1.2, strictBounds: true, validatePlacement: true,
  }, lvl), /fora dos limites/);

  // move_entity, resize_entity, update_entity, duplicate_entity, set_material
  sel.select({ entityType: 'wall', entityId: w0.id, levelId: lvl.id });
  cmdMgr.execute(CasaCommandManager.createResizeEntityCommand(proj, { entityType: 'wall', entityId: w0.id, levelId: lvl.id }, { thickness: 0.20 }, CasaArchModel));
  assert.equal(w0.thickness, 0.20);
  cmdMgr.execute(CasaCommandManager.createSetMaterialCommand(proj, { entityType: 'wall', entityId: w0.id, levelId: lvl.id }, 'tijolo_aparente'));
  assert.equal(w0.materialId, 'tijolo_aparente');
  cmdMgr.execute(CasaCommandManager.createDuplicateEntityCommand(proj, sel, { dx: 0, dy: 2 }, CasaArchModel));
  assert.equal(lvl.entities.walls.length, 5);
  cmdMgr.undo();
  assert.equal(lvl.entities.walls.length, 4);

  // split_wall e merge_walls preservando aberturas
  const splitCmd = CasaCommandManager.createSplitWallCommand(proj, lvl.id, w0.id, { x: 2.5, y: 0 }, CasaArchModel);
  cmdMgr.execute(splitCmd);
  assert.equal(lvl.entities.walls.length, 5);
  assert.equal(lvl.entities.openings[0].hostWallId, splitCmd.walls[0].id);

  const mergeCmd = CasaCommandManager.createMergeWallsCommand(proj, lvl.id, splitCmd.walls[0].id, splitCmd.walls[1].id, CasaArchModel);
  cmdMgr.execute(mergeCmd);
  assert.equal(lvl.entities.walls.length, 4);
  assert.equal(lvl.entities.openings[0].hostWallId, mergeCmd.mergedWall.id);
});
