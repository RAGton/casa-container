'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaArchModel = require('../arch-model.js');
const { TemplateRegistry } = require('../template-registry.js');
const CasaCommandManager = require('../command-manager.js');
const CasaSecurity = require('../project-security.js');
const CasaProjectStorage = require('../project-storage.js');

test('Projeto vazio mantém site = null sem dimensões arbitrárias', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Vazio' });
  assert.equal(proj.site, null);

  const reg = new TemplateRegistry();
  const empty = reg.createEmpty({ name: 'Novo Vazio' });
  assert.equal(empty.site, null);
  assert.equal(empty.levels[0].entities.walls.length, 0);
  assert.equal(empty.metadata.templateId, null);
});

test('Template minha-casa-container gera cópia profunda independente com IDs novos e únicos', () => {
  const reg = new TemplateRegistry();
  const tplMeta = reg.get('minha-casa-container');
  assert.ok(tplMeta);
  assert.equal(tplMeta.name, 'Minha Casa Container');
  assert.equal(tplMeta.recommendedConfig.suggestedLot.width, 10);
  assert.equal(tplMeta.recommendedConfig.suggestedLot.length, 50);

  const a = reg.instantiate('minha-casa-container', { name: 'Instância A' });
  const b = reg.instantiate('minha-casa-container', { name: 'Instância B', lotWidth: 14, lotLength: 32, streetOrientation: 'north' });

  // IDs distintos entre instâncias
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.levels[0].id, b.levels[0].id);
  assert.notEqual(a.levels[0].entities.rooms[0].id, b.levels[0].entities.rooms[0].id);
  assert.notEqual(a.levels[0].entities.walls[0].id, b.levels[0].entities.walls[0].id);
  assert.notEqual(a.site.elements[0].id, b.site.elements[0].id);

  // hostWallId das aberturas deve apontar para uma parede existente da própria instância
  const wallIdsA = new Set(a.levels[0].entities.walls.map((w) => w.id));
  for (const op of a.levels[0].entities.openings) {
    assert.ok(wallIdsA.has(op.hostWallId), 'Abertura deve referenciar novo hostWallId');
  }

  // Terreno customizado na instância B sem afetar A ou o template
  assert.equal(a.site.lot.width, 10);
  assert.equal(a.site.lot.length, 50);
  assert.equal(b.site.lot.width, 14);
  assert.equal(b.site.lot.length, 32);
  assert.equal(b.site.lot.streetOrientation, 'north');

  // Mutação em A não afeta B nem nova instância C
  a.levels[0].entities.rooms[0].name = 'ALTERADO';
  a.site.lot.width = 99;
  const c = reg.instantiate('minha-casa-container');
  assert.notEqual(c.levels[0].entities.rooms[0].name, 'ALTERADO');
  assert.equal(c.site.lot.width, 10);
  assert.equal(b.levels[0].entities.rooms.length, 14);
});

test('Bounding box com rotação e cálculo de recuos nas 4 orientações, limite exato e fora do lote', () => {
  // Retângulo local [0..4] x [0..2] (paredes com thickness 0.2 -> AABB local [-0.1..4.1] x [-0.1..2.1])
  // Usando cômodo puro [0..4] x [0..2] sem paredes para checagem exata de vértices
  const proj = CasaArchModel.createGenericProject({
    name: 'Teste Recuos',
    site: {
      lot: { width: 10, length: 20, streetOrientation: 'south' },
      placement: { x: 2, y: 5, rotationDeg: 0 },
    },
  });
  const lvlId = proj.levels[0].id;
  CasaArchModel.addRoom(proj, lvlId, {
    name: 'Sala',
    boundary: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }],
  });

  // Orientação south (frente em y = 20): bounds [2..6] x [5..7]
  let sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.withinLot, true);
  assert.equal(sb.back, 5);   // northDist = 5
  assert.equal(sb.front, 13); // southDist = 20 - 7 = 13
  assert.equal(sb.left, 2);   // westDist = 2
  assert.equal(sb.right, 4);  // eastDist = 10 - 6 = 4

  // Orientação north (frente em y = 0)
  CasaArchModel.updateSiteLot(proj, { streetOrientation: 'north' });
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.front, 5);
  assert.equal(sb.back, 13);
  assert.equal(sb.left, 4);
  assert.equal(sb.right, 2);

  // Orientação east (frente em x = 10)
  CasaArchModel.updateSiteLot(proj, { streetOrientation: 'east' });
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.front, 4);
  assert.equal(sb.back, 2);
  assert.equal(sb.left, 13);
  assert.equal(sb.right, 5);

  // Orientação west (frente em x = 0)
  CasaArchModel.updateSiteLot(proj, { streetOrientation: 'west' });
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.front, 2);
  assert.equal(sb.back, 4);
  assert.equal(sb.left, 5);
  assert.equal(sb.right, 13);

  // Rotação 90 graus em torno de (0,0): [0..4]x[0..2] -> [-2..0]x[0..4]; com placement (4, 5) -> [2..4]x[5..9]
  CasaArchModel.updateSiteLot(proj, { streetOrientation: 'south' });
  CasaArchModel.setBuildingPlacement(proj, { x: 4, y: 5, rotationDeg: 90 });
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.bounds.minX, 2);
  assert.equal(sb.bounds.maxX, 4);
  assert.equal(sb.bounds.minY, 5);
  assert.equal(sb.bounds.maxY, 9);
  assert.equal(sb.withinLot, true);

  // Exatamente sobre os limites do lote (10x20): [0..10]x[0..20]
  CasaArchModel.setBuildingPlacement(proj, { x: 0, y: 0, rotationDeg: 0 });
  proj.levels[0].entities.rooms[0].boundary = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 }];
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.withinLot, true);
  assert.equal(sb.front, 0);
  assert.equal(sb.back, 0);
  assert.equal(sb.left, 0);
  assert.equal(sb.right, 0);

  // Parcialmente fora do lote
  CasaArchModel.setBuildingPlacement(proj, { x: -1, y: 0, rotationDeg: 0 });
  sb = CasaArchModel.computeSetbacks(proj);
  assert.equal(sb.withinLot, false);
  assert.equal(sb.left, -1);
});

test('Comandos reversíveis de terreno, implantação e elementos externos com Undo/Redo', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Cmd Site' });
  const cm = CasaCommandManager.createCommandManager();

  cm.execute(CasaCommandManager.createSetSiteCommand(proj, {
    lot: { width: 12, length: 30, streetOrientation: 'south' },
    placement: { x: 2, y: 6, rotationDeg: 0 },
  }));
  assert.equal(proj.site.lot.width, 12);

  cm.execute(CasaCommandManager.createUpdateSiteLotCommand(proj, { width: 15, streetOrientation: 'east' }));
  assert.equal(proj.site.lot.width, 15);
  assert.equal(proj.site.lot.streetOrientation, 'east');

  cm.execute(CasaCommandManager.createSetPlacementCommand(proj, { x: 3.5, rotationDeg: 15 }));
  assert.equal(proj.site.placement.x, 3.5);
  assert.equal(proj.site.placement.rotationDeg, 15);

  const addElCmd = CasaCommandManager.createAddSiteElementCommand(proj, {
    type: 'garage', label: 'Garagem', x: 1, y: 22, width: 5.5, length: 6,
  });
  cm.execute(addElCmd);
  assert.equal(proj.site.elements.length, 1);

  cm.execute(CasaCommandManager.createUpdateSiteElementCommand(proj, addElCmd.element.id, { width: 6.2 }));
  assert.equal(proj.site.elements[0].width, 6.2);

  cm.execute(CasaCommandManager.createRemoveSiteElementCommand(proj, addElCmd.element.id));
  assert.equal(proj.site.elements.length, 0);

  // Undo até o estado inicial (site = null)
  cm.undo(); // restaura elemento removido
  assert.equal(proj.site.elements.length, 1);
  assert.equal(proj.site.elements[0].width, 6.2);
  cm.undo(); // restaura width 5.5
  assert.equal(proj.site.elements[0].width, 5.5);
  cm.undo(); // remove elemento
  assert.equal(proj.site.elements.length, 0);
  cm.undo(); // restaura placement
  assert.equal(proj.site.placement.x, 2);
  assert.equal(proj.site.placement.rotationDeg, 0);
  cm.undo(); // restaura lot 12 / south
  assert.equal(proj.site.lot.width, 12);
  assert.equal(proj.site.lot.streetOrientation, 'south');
  cm.undo(); // restaura site = null
  assert.equal(proj.site, null);

  // Redo completo
  while (cm.canRedo()) cm.redo();
  assert.equal(proj.site.lot.width, 15);
  assert.equal(proj.site.placement.x, 3.5);
  assert.equal(proj.site.elements.length, 0);
});

test('Persistência e validação de payload JSON preservam site e template', async () => {
  const CasaData = require('../data.js');
  const CasaBudget = require('../budget.js');
  const mem = new Map();
  const storage = CasaProjectStorage.createStorageAdapter({
    indexedDB: null,
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    },
    CasaData,
    CasaBudget,
    CasaSecurity,
  });

  const reg = new TemplateRegistry();
  const model = reg.instantiate('minha-casa-container', { name: 'Casa Persistida', lotWidth: 12, lotLength: 28 });

  const saved = await storage.createProject({
    name: model.name,
    constructionSystem: 'container_steel_frame',
    data: { projectMode: 'free_cad', archModel: model },
  });

  const loaded = await storage.getProject(saved.id);
  assert.equal(loaded.data.archModel.site.lot.width, 12);
  assert.equal(loaded.data.archModel.site.lot.length, 28);
  assert.equal(loaded.data.archModel.metadata.templateId, 'minha-casa-container');

  // Validação de importação JSON
  const check = CasaSecurity.validateProjectPayload(JSON.stringify(loaded));
  assert.equal(check.ok, true);
  assert.equal(check.project.data.archModel.site.lot.width, 12);

  // Rejeita lote inválido no JSON
  const bad = JSON.parse(JSON.stringify(loaded));
  bad.data.archModel.site.lot.width = -5;
  const badCheck = CasaSecurity.validateProjectPayload(JSON.stringify(bad));
  assert.equal(badCheck.ok, false);
});
