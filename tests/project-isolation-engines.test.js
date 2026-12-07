'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaCompras = require('../compras.js');
const CasaArchModel = require('../arch-model.js');
const CasaCommandManager = require('../command-manager.js');
const CasaSelectionManager = require('../selection-manager.js');
const CasaSecurity = require('../project-security.js');
const CasaProjectStorage = require('../project-storage.js');
const { TemplateRegistry } = require('../template-registry.js');
const CasaComponentRegistry = require('../construction/component-registry.js');
const CasaAssemblyEngine = require('../construction/assembly-engine.js');
const CasaQuantityEngine = require('../engineering/quantity-engine.js');
const CasaCostEngine = require('../engineering/cost-engine.js');

const { ComponentRegistry } = CasaComponentRegistry;
const { AssemblyEngine } = CasaAssemblyEngine;

function createMockLocalStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
    },
    setItem(k, v) {
      store[k] = String(v);
    },
    removeItem(k) {
      delete store[k];
    },
  };
}

function makeStorageAdapter(mockLs) {
  return CasaProjectStorage.createStorageAdapter({
    indexedDB: null,
    localStorage: mockLs || createMockLocalStorage(),
    CasaData,
    CasaBudget,
    CasaSecurity,
    CasaArchModel,
    CasaQuantityEngine,
    CasaCostEngine,
    CasaComponentRegistry,
    CasaAssemblyEngine,
  });
}

function makeEngineeringContext() {
  const componentRegistry = new ComponentRegistry();
  const assemblyEngine = new AssemblyEngine({ componentRegistry });
  return { componentRegistry, assemblyEngine, archModelApi: CasaArchModel };
}

function buildRichFreeCadModel() {
  const proj = CasaArchModel.createGenericProject({
    name: 'Projeto Completo Teste',
    constructionSystem: 'alvenaria',
    site: {
      lot: { width: 12, length: 30, wallHeight: 2.2, streetOrientation: 'south' },
      placement: { x: 2, y: 5, rotationDeg: 0 },
    },
  });
  const lvlId = proj.levels[0].id;

  // Parede Drywall 5.0 m x 2.7 m = 13.5 m² brutos; porta 0.9 x 2.1 = 1.89 m²; líquida = 11.61 m²
  const dwWall = CasaArchModel.addWall(proj, lvlId, {
    id: 'w_dw_1',
    start: { x: 0, y: 0 },
    end: { x: 5, y: 0 },
    height: 2.7,
    thickness: 0.095,
    constructionSystemId: 'drywall',
    assemblyId: 'wall-drywall-standard',
    assemblyParams: { studProfileMm: 70, studSpacingM: 0.6, boardThicknessMm: 12.5, includeInsulation: true },
  });
  CasaArchModel.addOpening(proj, lvlId, {
    id: 'op_door_1',
    type: 'door',
    hostWallId: dwWall.id,
    position: 2.5,
    width: 0.9,
    height: 2.1,
    isExternal: false,
    label: 'Porta Interna',
  });

  // Parede Alvenaria 4.0 m x 2.8 m = 11.2 m² brutos; janela 1.5 x 1.2 = 1.8 m²; líquida = 9.4 m²
  const masWall = CasaArchModel.addWall(proj, lvlId, {
    id: 'w_mas_1',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 4 },
    height: 2.8,
    thickness: 0.17,
    constructionSystemId: 'alvenaria',
    assemblyId: 'wall-masonry-ceramic',
  });
  CasaArchModel.addOpening(proj, lvlId, {
    id: 'op_win_1',
    type: 'window',
    hostWallId: masWall.id,
    position: 2.0,
    width: 1.5,
    height: 1.2,
    sillHeight: 1.0,
    label: 'Janela Sala',
  });

  // Cômodo interno 4 x 3 = 12 m²
  CasaArchModel.addRoom(proj, lvlId, {
    id: 'rm_sala',
    name: 'Sala Estar',
    boundary: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 3 },
      { x: 0, y: 3 },
    ],
    floorMaterialId: 'porcelanato',
  });

  // Cômodo externo explícito (isExternal: true) 3 x 2 = 6 m²
  const extRoom = CasaArchModel.addRoom(proj, lvlId, {
    id: 'rm_varanda',
    name: 'Área Gourmet',
    boundary: [
      { x: 4, y: 0 },
      { x: 7, y: 0 },
      { x: 7, y: 2 },
      { x: 4, y: 2 },
    ],
    floorMaterialId: 'deck',
  });
  extRoom.isExternal = true;

  // Móveis
  CasaArchModel.addFurniture(proj, lvlId, {
    id: 'furn_sofa_1',
    type: 'sofa',
    label: 'Sofa Sala',
    position: { x: 1.5, y: 1.5 },
    dimensions: { w: 2.0, h: 0.9 },
  });
  CasaArchModel.addFurniture(proj, lvlId, {
    id: 'furn_mesa_1',
    type: 'table',
    label: 'Mesa Jantar',
    position: { x: 3.0, y: 2.0 },
    dimensions: { w: 1.6, h: 0.9 },
  });

  // Elementos externos do terreno
  CasaArchModel.addSiteElement(proj, {
    id: 'ext_gar_1',
    type: 'garage',
    label: 'Garagem Coberta',
    x: 1,
    y: 22,
    width: 3,
    length: 5,
  });
  CasaArchModel.addSiteElement(proj, {
    id: 'ext_sw_1',
    type: 'sidewalk',
    label: 'Calçada Frontal',
    x: 0,
    y: 28,
    width: 1.2,
    length: 10,
  });

  return proj;
}

test('1. Projeto vazio retorna quantitativos zerados, orçamento vazio e catálogo de compras []', () => {
  const reg = new TemplateRegistry();
  const empty = reg.createEmpty({ name: 'Projeto Vazio' });
  assert.equal(empty.site, null);
  assert.equal(empty.levels[0].entities.walls.length, 0);
  assert.equal(empty.levels[0].entities.rooms.length, 0);

  const eng = makeEngineeringContext();
  const qty = CasaQuantityEngine.calculateProjectQuantities(empty, eng);
  assert.equal(qty.isEmpty, true);
  assert.equal(qty.site, null);
  assert.equal(qty.walls.length, 0);
  assert.equal(qty.rooms.length, 0);
  assert.equal(qty.openings.length, 0);
  assert.equal(qty.furniture.length, 0);
  assert.equal(qty.items.length, 0);
  assert.deepEqual(qty.summary, {
    wallsCount: 0,
    wallsTotalLengthM: 0,
    wallsGrossAreaM2: 0,
    wallsOpeningsAreaM2: 0,
    wallsNetAreaM2: 0,
    roomsCount: 0,
    internalRoomsCount: 0,
    externalRoomsCount: 0,
    totalFloorAreaM2: 0,
    internalAreaM2: 0,
    externalAreaM2: 0,
    totalPerimeterM: 0,
    internalPerimeterM: 0,
    openingsCount: 0,
    doorsCount: 0,
    windowsCount: 0,
    openingsTotalAreaM2: 0,
    furnitureCount: 0,
    hasSite: false,
    siteAreaM2: 0,
    sitePerimeterM: 0,
    siteElementsCount: 0,
    totalEstimatedWeightKg: 0,
    itemsCount: 0,
  });

  const cost = CasaCostEngine.estimateProjectCost(qty, eng.componentRegistry);
  assert.equal(cost.isEmpty, true);
  assert.equal(cost.grandTotal, 0);
  assert.equal(cost.totalMaterial, 0);
  assert.equal(cost.totalLabor, 0);
  assert.equal(cost.costPerM2, 0);
  assert.equal(cost.items.length, 0);
  assert.equal(cost.stages.length, 0);

  const comprasCatalog = CasaCompras.buildProjectComprasCatalog(qty, cost, {});
  assert.deepEqual(comprasCatalog, []);
});

test('2. Projeto completo calcula áreas interna/externa, drywall + alvenaria, descontos de vãos, móveis e terreno', () => {
  const proj = buildRichFreeCadModel();
  const eng = makeEngineeringContext();
  const qty = CasaQuantityEngine.calculateProjectQuantities(proj, eng);

  assert.equal(qty.isEmpty, false);
  assert.equal(qty.summary.wallsCount, 2);
  assert.equal(qty.summary.wallsTotalLengthM, 9);
  assert.equal(qty.summary.wallsGrossAreaM2, 24.7);
  assert.equal(qty.summary.wallsOpeningsAreaM2, 3.69);
  assert.equal(qty.summary.wallsNetAreaM2, 21.01);

  const dwReport = qty.walls.find((w) => w.wallId === 'w_dw_1');
  assert.equal(dwReport.assemblyId, 'wall-drywall-standard');
  assert.equal(dwReport.geometry.grossAreaM2, 13.5);
  assert.equal(dwReport.geometry.openingsAreaM2, 1.89);
  assert.equal(dwReport.geometry.netAreaM2, 11.61);

  const masReport = qty.walls.find((w) => w.wallId === 'w_mas_1');
  assert.equal(masReport.assemblyId, 'wall-masonry-ceramic');
  assert.equal(masReport.geometry.grossAreaM2, 11.2);
  assert.equal(masReport.geometry.openingsAreaM2, 1.8);
  assert.equal(masReport.geometry.netAreaM2, 9.4);

  // Cômodos internos e externo
  assert.equal(qty.summary.roomsCount, 2);
  assert.equal(qty.summary.internalRoomsCount, 1);
  assert.equal(qty.summary.externalRoomsCount, 1);
  assert.equal(qty.summary.internalAreaM2, 12);
  assert.equal(qty.summary.externalAreaM2, 6);
  assert.equal(qty.summary.totalFloorAreaM2, 18);

  // Aberturas e móveis
  assert.equal(qty.summary.openingsCount, 2);
  assert.equal(qty.summary.doorsCount, 1);
  assert.equal(qty.summary.windowsCount, 1);
  assert.equal(qty.summary.openingsTotalAreaM2, 3.69);
  assert.equal(qty.summary.furnitureCount, 2);

  // Terreno e elementos externos
  assert.equal(qty.summary.hasSite, true);
  assert.equal(qty.summary.siteAreaM2, 360);
  assert.equal(qty.summary.sitePerimeterM, 84);
  assert.equal(qty.summary.siteElementsCount, 2);

  const byKey = new Map(qty.items.map((it) => [it.itemKey, it]));
  assert.ok(byKey.has('estrutura_paredes:dw-chapa-st-12_5'));
  assert.ok(byKey.has('estrutura_paredes:alv-bloco-ceramico-14'));
  assert.equal(byKey.get('terreno:site-limpeza-terreno').purchaseQuantity, 360);
  assert.equal(byKey.get('terreno:site-muro-alvenaria').grossQuantity, 184.8);
  assert.equal(byKey.get('terreno:site-garagem-coberta').grossQuantity, 15);
  assert.equal(byKey.get('terreno:site-calcada-concreto').grossQuantity, 12);
});

test('3. Alteração de preço em customPrices atualiza grandTotal imediatamente e marca priceType user_configured', () => {
  const proj = buildRichFreeCadModel();
  const eng = makeEngineeringContext();
  const qty = CasaQuantityEngine.calculateProjectQuantities(proj, eng);

  const baseCost = CasaCostEngine.estimateProjectCost(qty, eng.componentRegistry);
  const baseChapa = baseCost.items.find((i) => i.componentId === 'dw-chapa-st-12_5');
  assert.ok(baseChapa);
  assert.equal(baseChapa.priceType, 'reference_estimate');

  const newUnitPrice = 500;
  const customCost = CasaCostEngine.estimateProjectCost(qty, eng.componentRegistry, {
    customPrices: { 'dw-chapa-st-12_5': newUnitPrice },
  });
  const customChapa = customCost.items.find((i) => i.componentId === 'dw-chapa-st-12_5');
  assert.equal(customChapa.priceType, 'user_configured');
  assert.equal(customChapa.unitPrice, newUnitPrice);
  assert.equal(customChapa.source, 'Configurado pelo usuário');

  const expectedMatDelta = Math.round((customChapa.qty * newUnitPrice - baseChapa.materialVal) * 100) / 100;
  const expectedLaborDelta = Math.round(expectedMatDelta * 0.38 * 100) / 100;
  assert.equal(
    Math.round((customCost.grandTotal - baseCost.grandTotal) * 100) / 100,
    Math.round((expectedMatDelta + expectedLaborDelta) * 100) / 100
  );

  // Demais itens não alterados permanecem com estimativa de referência
  const blocoItem = customCost.items.find((i) => i.componentId === 'alv-bloco-ceramico-14');
  assert.equal(blocoItem.priceType, 'reference_estimate');
});

test('4. Isolamento de checklist (data.compras.items) entre Projeto A e Projeto B via storage adapter', async () => {
  const sharedLs = createMockLocalStorage();
  const storage = makeStorageAdapter(sharedLs);
  const eng = makeEngineeringContext();
  const modelA = buildRichFreeCadModel();
  const modelB = buildRichFreeCadModel();

  const pA = await storage.createProject({
    name: 'Projeto A',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: modelA },
  });
  const pB = await storage.createProject({
    name: 'Projeto B',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: modelB },
  });

  await storage.updateProject(pA.id, {
    compras: {
      items: {
        'estrutura_paredes:dw-chapa-st-12_5': { status: 'comprado', qtd: 10, preco: 85, pago: 850, nota: 'NF A-100' },
      },
    },
  });
  await storage.updateProject(pB.id, {
    compras: {
      items: {
        'estrutura_paredes:dw-chapa-st-12_5': { status: 'pendente', qtd: 4, preco: 92, pago: 0, nota: 'Cotação B' },
      },
    },
  });

  const reloadedStorage = makeStorageAdapter(sharedLs);
  const loadedA = await reloadedStorage.getProject(pA.id);
  const loadedB = await reloadedStorage.getProject(pB.id);

  assert.equal(loadedA.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].status, 'comprado');
  assert.equal(loadedA.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].pago, 850);
  assert.equal(loadedA.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].nota, 'NF A-100');

  assert.equal(loadedB.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].status, 'pendente');
  assert.equal(loadedB.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].pago, 0);
  assert.equal(loadedB.data.compras.items['estrutura_paredes:dw-chapa-st-12_5'].nota, 'Cotação B');

  const qtyA = CasaQuantityEngine.calculateProjectQuantities(loadedA.data.archModel, eng);
  const costA = CasaCostEngine.estimateProjectCost(qtyA, eng.componentRegistry);
  const catA = CasaCompras.buildProjectComprasCatalog(qtyA, costA, loadedA.data.compras.items);
  const catB = CasaCompras.buildProjectComprasCatalog(qtyA, costA, loadedB.data.compras.items);

  const itemA = catA.flatMap((c) => c.itens).find((i) => i.id === 'estrutura_paredes:dw-chapa-st-12_5');
  const itemB = catB.flatMap((c) => c.itens).find((i) => i.id === 'estrutura_paredes:dw-chapa-st-12_5');
  assert.equal(itemA.status, 'comprado');
  assert.equal(itemA.custoPago, 850);
  assert.equal(itemB.status, 'pendente');
  assert.equal(itemB.custoPago, 0);
});

test('5. Isolamento de orçamento (customPrices, actualSpent, finishLevel) e cálculo independente em listProjects()', async () => {
  const storage = makeStorageAdapter();
  const eng = makeEngineeringContext();
  const modelA = buildRichFreeCadModel();
  const modelB = buildRichFreeCadModel();

  const pA = await storage.createProject({
    name: 'Orçamento A',
    constructionSystem: 'alvenaria',
    data: {
      projectMode: 'free_cad',
      archModel: modelA,
      finishLevel: 'economico',
      customPrices: { 'dw-chapa-st-12_5': 60 },
      actualSpent: { '2': 1500 },
    },
  });
  const pB = await storage.createProject({
    name: 'Orçamento B',
    constructionSystem: 'alvenaria',
    data: {
      projectMode: 'free_cad',
      archModel: modelB,
      finishLevel: 'alto',
      customPrices: { 'dw-chapa-st-12_5': 260 },
      actualSpent: { '2': 9800 },
    },
  });

  const expectedCostA = CasaCostEngine.estimateProjectCost(
    CasaQuantityEngine.calculateProjectQuantities(modelA, eng),
    eng.componentRegistry,
    { finishLevel: 'economico', customPrices: { 'dw-chapa-st-12_5': 60 } }
  );
  const expectedCostB = CasaCostEngine.estimateProjectCost(
    CasaQuantityEngine.calculateProjectQuantities(modelB, eng),
    eng.componentRegistry,
    { finishLevel: 'alto', customPrices: { 'dw-chapa-st-12_5': 260 } }
  );

  let listed = await storage.listProjects();
  let itemA = listed.find((p) => p.id === pA.id);
  let itemB = listed.find((p) => p.id === pB.id);

  assert.equal(itemA.areaM2, 12);
  assert.equal(itemB.areaM2, 12);
  assert.equal(itemA.budgetBRL, expectedCostA.grandTotal);
  assert.equal(itemB.budgetBRL, expectedCostB.grandTotal);
  assert.notEqual(itemA.budgetBRL, itemB.budgetBRL);
  assert.deepEqual(itemA.data.actualSpent, { '2': 1500 });
  assert.deepEqual(itemB.data.actualSpent, { '2': 9800 });

  // Atualizar Projeto A não altera métricas nem parâmetros do Projeto B
  const updatedA = await storage.updateProject(pA.id, {
    finishLevel: 'medio',
    customPrices: { 'dw-chapa-st-12_5': 400 },
    actualSpent: { '2': 2200 },
  });
  assert.notEqual(updatedA.budgetBRL, itemA.budgetBRL);

  listed = await storage.listProjects();
  itemA = listed.find((p) => p.id === pA.id);
  itemB = listed.find((p) => p.id === pB.id);

  assert.equal(itemA.budgetBRL, updatedA.budgetBRL);
  assert.equal(itemA.data.finishLevel, 'medio');
  assert.deepEqual(itemA.data.actualSpent, { '2': 2200 });

  assert.equal(itemB.budgetBRL, expectedCostB.grandTotal);
  assert.equal(itemB.data.finishLevel, 'alto');
  assert.deepEqual(itemB.data.customPrices, { 'dw-chapa-st-12_5': 260 });
  assert.deepEqual(itemB.data.actualSpent, { '2': 9800 });
});

test('6. Isolamento entre ownerId (local_default vs novo owner via createOwner + setActiveOwner)', async () => {
  const storage = makeStorageAdapter();
  assert.equal(await storage.getActiveOwnerId(), CasaProjectStorage.DEFAULT_OWNER_ID);

  const projOwner1 = await storage.createProject({ name: 'Casa Perfil Padrão' });
  await storage.setActiveProjectId(projOwner1.id);
  assert.equal(await storage.getActiveProjectId(), projOwner1.id);
  assert.equal((await storage.listProjects()).length, 1);

  const owner2 = await storage.createOwner('Arquiteta Convidada');
  assert.ok(owner2.id.startsWith('usr_'));
  await storage.setActiveOwner(owner2.id);
  assert.equal(await storage.getActiveOwnerId(), owner2.id);

  // Perfil 2 não enxerga projetos nem activeProjectId do Perfil 1
  assert.deepEqual(await storage.listProjects(), []);
  assert.equal(await storage.getProject(projOwner1.id), null);
  assert.equal(await storage.getActiveProjectId(), null);
  await assert.rejects(() => storage.setActiveProjectId(projOwner1.id), /não pertence ao perfil ativo/);
  await assert.rejects(() => storage.updateProject(projOwner1.id, { finishLevel: 'alto' }), /Projeto não encontrado/);
  assert.equal(await storage.deleteProject(projOwner1.id), false);

  const projOwner2 = await storage.createProject({ name: 'Casa Perfil 2' });
  await storage.setActiveProjectId(projOwner2.id);
  const listOwner2 = await storage.listProjects();
  assert.equal(listOwner2.length, 1);
  assert.equal(listOwner2[0].id, projOwner2.id);
  assert.equal(listOwner2[0].ownerId, owner2.id);
  assert.equal(await storage.getActiveProjectId(), projOwner2.id);

  // Retorna ao perfil padrão e confirma que ambos os estados permaneceram intactos
  await storage.setActiveOwner(CasaProjectStorage.DEFAULT_OWNER_ID);
  const listOwner1 = await storage.listProjects();
  assert.equal(listOwner1.length, 1);
  assert.equal(listOwner1[0].id, projOwner1.id);
  assert.equal(await storage.getProject(projOwner2.id), null);
  assert.equal(await storage.getActiveProjectId(), projOwner1.id);
});

test('7. Duplicação, exportação JSON, importação JSON e persistência preservam data.compras e archModel e rejeitam payloads inválidos', async () => {
  const sharedLs = createMockLocalStorage();
  const storage = makeStorageAdapter(sharedLs);
  const model = buildRichFreeCadModel();
  const comprasSeed = {
    items: {
      'terreno:site-limpeza-terreno': {
        status: 'comprado',
        qtd: 360,
        preco: 7.5,
        pago: 2700,
        nota: 'Serviço concluído',
      },
    },
  };

  const orig = await storage.createProject({
    name: 'Casa Exportação Completo',
    constructionSystem: 'alvenaria',
    data: {
      projectMode: 'free_cad',
      archModel: model,
      compras: comprasSeed,
    },
  });

  // Duplicação com IDs independentes
  const copy = await storage.duplicateProject(orig.id);
  assert.notEqual(copy.id, orig.id);
  assert.equal(copy.name, 'Casa Exportação Completo (Cópia)');
  assert.deepEqual(copy.data.compras, comprasSeed);
  assert.equal(copy.data.archModel.levels[0].entities.walls.length, 2);
  assert.equal(copy.data.archModel.site.lot.width, 12);

  // Exportação + Importação JSON
  const exportedJson = await storage.exportProjectJson(orig.id);
  const imported = await storage.importProjectJson(exportedJson, Buffer.byteLength(exportedJson, 'utf8'));
  assert.notEqual(imported.id, orig.id);
  assert.notEqual(imported.id, copy.id);
  assert.deepEqual(imported.data.compras, comprasSeed);
  assert.equal(imported.data.archModel.levels[0].entities.rooms.length, 2);
  assert.equal(imported.data.archModel.site.elements.length, 2);

  // Persistência em nova instância de storage
  const storageReloaded = makeStorageAdapter(sharedLs);
  const persisted = await storageReloaded.getProject(imported.id);
  assert.ok(persisted);
  assert.deepEqual(persisted.data.compras, comprasSeed);
  assert.equal(persisted.data.archModel.levels[0].entities.furniture.length, 2);

  // Rejeição de payloads inválidos por CasaSecurity
  const invalidComprasPayload = JSON.stringify({
    schemaVersion: '2.0.0',
    name: 'Inválido Compras',
    data: {
      projectMode: 'free_cad',
      archModel: model,
      compras: { items: { item1: 'nao-e-objeto' } },
    },
  });
  assert.equal(CasaSecurity.validateProjectPayload(invalidComprasPayload).ok, false);
  await assert.rejects(
    () => storage.importProjectJson(invalidComprasPayload, Buffer.byteLength(invalidComprasPayload, 'utf8')),
    /inválido/
  );

  const invalidSitePayload = JSON.stringify({
    schemaVersion: '2.0.0',
    name: 'Inválido Site',
    data: {
      projectMode: 'free_cad',
      archModel: Object.assign({}, model, { site: { lot: { width: 0, length: 30 } } }),
    },
  });
  assert.equal(CasaSecurity.validateProjectPayload(invalidSitePayload).ok, false);

  const protoPayload = '{"schemaVersion":"2.0.0","__proto__":{"admin":true},"data":{"projectMode":"free_cad","archModel":null}}';
  assert.equal(CasaSecurity.validateProjectPayload(protoPayload).ok, false);

  const xssPayload = JSON.stringify({
    schemaVersion: '2.0.0',
    name: 'XSS <script>alert(1)</script>',
    data: { projectMode: 'free_cad', archModel: model },
  });
  assert.equal(CasaSecurity.validateProjectPayload(xssPayload).ok, false);
});

test('8. Undo/Redo de furniture e site_element via CasaCommandManager reflete nos quantitativos e custo', () => {
  const proj = buildRichFreeCadModel();
  const lvlId = proj.levels[0].id;
  const eng = makeEngineeringContext();
  const cm = CasaCommandManager.createCommandManager();
  const sel = CasaSelectionManager.createSelectionManager();
  const customPrices = {
    'mobiliario:sofa_sofa_sala': 2000,
    'mobiliario:sofa_sofa_retratil': 3500,
    'mobiliario:table_mesa_jantar': 1500,
  };

  const snap = () => {
    const qty = CasaQuantityEngine.calculateProjectQuantities(proj, eng);
    const cost = CasaCostEngine.estimateProjectCost(qty, eng.componentRegistry, { customPrices });
    return { qty, cost };
  };

  const initial = snap();
  assert.equal(initial.qty.summary.furnitureCount, 2);
  assert.equal(initial.qty.summary.siteElementsCount, 2);

  // 8a. Update furniture (label altera itemKey e custo)
  const furnRef = { entityType: 'furniture', entityId: 'furn_sofa_1', levelId: lvlId };
  cm.execute(CasaCommandManager.createUpdateEntityCommand(proj, furnRef, { label: 'Sofa Retratil' }));
  const afterUpdateFurn = snap();
  assert.ok(afterUpdateFurn.qty.items.some((i) => i.itemKey === 'mobiliario:sofa_sofa_retratil'));
  assert.equal(afterUpdateFurn.cost.grandTotal, initial.cost.grandTotal + 1500);

  cm.undo();
  const afterUndoUpdateFurn = snap();
  assert.ok(afterUndoUpdateFurn.qty.items.some((i) => i.itemKey === 'mobiliario:sofa_sofa_sala'));
  assert.equal(afterUndoUpdateFurn.cost.grandTotal, initial.cost.grandTotal);

  cm.redo();
  assert.equal(snap().cost.grandTotal, initial.cost.grandTotal + 1500);

  // 8b. Delete furniture selecionado via createDeleteSelectedCommand
  sel.select(furnRef);
  cm.execute(CasaCommandManager.createDeleteSelectedCommand(proj, sel));
  const afterDeleteFurn = snap();
  assert.equal(afterDeleteFurn.qty.summary.furnitureCount, 1);
  assert.equal(afterDeleteFurn.cost.grandTotal, initial.cost.grandTotal - 2000);

  cm.undo();
  assert.equal(snap().qty.summary.furnitureCount, 2);
  assert.equal(snap().cost.grandTotal, initial.cost.grandTotal + 1500);

  cm.redo();
  assert.equal(snap().qty.summary.furnitureCount, 1);
  assert.equal(snap().cost.grandTotal, initial.cost.grandTotal - 2000);

  // 8c. Update site_element (garagem 3x5 -> 4x6 = +9 m²)
  const beforeSiteUpdate = snap();
  cm.execute(CasaCommandManager.createUpdateSiteElementCommand(proj, 'ext_gar_1', { width: 4, length: 6 }, CasaArchModel));
  const afterSiteUpdate = snap();
  const garItemAfter = afterSiteUpdate.qty.items.find((i) => i.itemKey === 'terreno:site-garagem-coberta');
  assert.equal(garItemAfter.grossQuantity, 24);
  assert.ok(afterSiteUpdate.cost.grandTotal > beforeSiteUpdate.cost.grandTotal);

  cm.undo();
  const afterUndoSiteUpdate = snap();
  assert.equal(afterUndoSiteUpdate.qty.items.find((i) => i.itemKey === 'terreno:site-garagem-coberta').grossQuantity, 15);
  assert.equal(afterUndoSiteUpdate.cost.grandTotal, beforeSiteUpdate.cost.grandTotal);

  cm.redo();
  assert.equal(snap().cost.grandTotal, afterSiteUpdate.cost.grandTotal);

  // 8d. Remove site_element via createRemoveSiteElementCommand
  cm.execute(CasaCommandManager.createRemoveSiteElementCommand(proj, 'ext_gar_1'));
  const afterRemoveSite = snap();
  assert.equal(afterRemoveSite.qty.summary.siteElementsCount, 1);
  assert.equal(afterRemoveSite.qty.items.some((i) => i.itemKey === 'terreno:site-garagem-coberta'), false);
  assert.ok(afterRemoveSite.cost.grandTotal < afterSiteUpdate.cost.grandTotal);

  cm.undo();
  const afterUndoRemoveSite = snap();
  assert.equal(afterUndoRemoveSite.qty.summary.siteElementsCount, 2);
  assert.equal(afterUndoRemoveSite.cost.grandTotal, afterSiteUpdate.cost.grandTotal);

  cm.redo();
  assert.equal(snap().qty.summary.siteElementsCount, 1);
  assert.equal(snap().cost.grandTotal, afterRemoveSite.cost.grandTotal);
});

test('9. Compatibilidade v14 intacta (80.49 m² e orçamento R$ 433.725,45)', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  assert.equal(layout.summary.coveredInternalArea, 80.49);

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
  assert.equal(budget.grandTotal, 433725.45);
});
