const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaArchModel = require('../arch-model.js');
const CasaCommandManager = require('../command-manager.js');
const CasaTemplateRegistry = require('../template-registry.js');
const CasaComponentRegistry = require('../construction/component-registry.js');
const CasaAssemblyEngine = require('../construction/assembly-engine.js');
const CasaQuantityEngine = require('../engineering/quantity-engine.js');
const CasaCostEngine = require('../engineering/cost-engine.js');
const CasaMaterialIntelligence = require('../construction/material-intelligence.js');
const CasaCompras = require('../compras.js');
const CasaAITools = require('../ai/construction-tools.js');

function createStack() {
  const componentRegistry = new CasaComponentRegistry.ComponentRegistry();
  const assemblyEngine = new CasaAssemblyEngine.AssemblyEngine({ componentRegistry });
  return { componentRegistry, assemblyEngine };
}

test('Parede Drywall 5,00 × 2,70 m: composição, montantes, chapas, perdas, peso e premissas', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  const resolved = assemblyEngine.resolveAssembly('wall-drywall-standard', {
    studProfileMm: 70,
    studSpacingM: 0.60,
    boardThicknessMm: 12.5,
    layersPerSide: 1,
    boardType: 'st',
    boardOrientation: 'vertical',
    includeInsulation: true,
  });

  const wall = {
    id: 'w_5x27',
    start: { x: 0, y: 0 },
    end: { x: 5.0, y: 0 },
    height: 2.7,
    thickness: resolved.computedThicknessM,
    assemblyId: 'wall-drywall-standard',
    assemblyParams: resolved.params,
  };

  const q = CasaQuantityEngine.calculateWallQuantities(wall, [], resolved, componentRegistry);
  assert.equal(q.specificationSource, 'explicit');
  assert.equal(q.geometry.netAreaM2, 13.5);
  assert.equal(q.items.length, 8);

  const boards = q.items.find((i) => i.componentId === 'dw-chapa-st-12_5');
  const guides = q.items.find((i) => i.componentId === 'dw-guia-70');
  const studs = q.items.find((i) => i.componentId === 'dw-montante-70');
  assert.equal(boards.purchaseQuantity, 11);
  assert.equal(boards.wastePct, 0.1);
  assert.equal(boards.inputs.boardOrientation, 'vertical');
  assert.equal(guides.purchaseQuantity, 4);
  assert.equal(studs.studCount, 9);
  assert.equal(studs.purchaseQuantity, 9);
  assert.equal(q.totalWeightKg, 278.97);
  assert.ok(boards.formula && boards.assumptions.length > 0 && boards.unitMassSpec.value === 8.6);

  // Reduzir espaçamento 0.60 -> 0.40 aumenta montantes (9 -> 13)
  const resolved04 = assemblyEngine.resolveAssembly('wall-drywall-standard', { studSpacingM: 0.40 });
  const q04 = CasaQuantityEngine.calculateWallQuantities(wall, [], resolved04, componentRegistry);
  const studs04 = q04.items.find((i) => i.componentId === 'dw-montante-70');
  assert.equal(studs04.studCount, 13);
  assert.ok(q04.totalWeightKg > q.totalWeightKg);
});

test('Aberturas descontam área líquida e adicionam montantes de reforço', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  const resolved = assemblyEngine.resolveAssembly('wall-drywall-standard', { studSpacingM: 0.60 });
  const wall = {
    id: 'w_ops',
    start: { x: 0, y: 0 },
    end: { x: 5.0, y: 0 },
    height: 2.7,
    thickness: resolved.computedThicknessM,
    assemblyId: 'wall-drywall-standard',
    assemblyParams: resolved.params,
  };
  const openings = [
    { id: 'op1', hostWallId: 'w_ops', type: 'door', width: 0.9, height: 2.1, position: 1.5, sillHeight: 0 },
    { id: 'op2', hostWallId: 'w_ops', type: 'window', width: 1.5, height: 1.2, position: 3.5, sillHeight: 1.0 },
  ];
  const q = CasaQuantityEngine.calculateWallQuantities(wall, openings, resolved, componentRegistry);
  assert.equal(q.geometry.openingsAreaM2, 3.69);
  assert.equal(q.geometry.netAreaM2, 9.81);
  const studs = q.items.find((i) => i.componentId === 'dw-montante-70');
  assert.equal(studs.studCount, 13); // 9 base + 4 reforços (2 por vão)
});

test('CostEngine diferencia 4 fontes de preço, mão de obra configurável, bySystem, byWall e não inventa preço', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  componentRegistry.register({
    id: 'custom-sem-preco',
    name: 'Componente sem cotação',
    category: 'drywall',
    unit: 'un',
    commercialUnit: 'un',
    commercialPackSize: 1,
    unitCost: null,
  });
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Custos' });
  const lvl = proj.levels[0];
  lvl.entities.walls.push({
    id: 'w1',
    start: { x: 0, y: 0 },
    end: { x: 5, y: 0 },
    height: 2.7,
    thickness: 0.095,
    constructionSystemId: 'drywall',
    assemblyId: 'wall-drywall-standard',
    assemblyParams: { studProfileMm: 70, studSpacingM: 0.60 },
  });
  lvl.entities.furniture.push({
    id: 'f1',
    type: 'bed',
    label: 'Cama Solteiro',
    position: { x: 2, y: 2 },
    rotation: 0,
    dimensions: { w: 1.0, h: 2.0 },
  });

  const pq = CasaQuantityEngine.calculateProjectQuantities(proj, { componentRegistry, assemblyEngine, archModelApi: CasaArchModel });
  const cost = CasaCostEngine.estimateProjectCost(pq, componentRegistry, {
    customPrices: {
      'estrutura_paredes:dw-chapa-st-12_5': 60,
      'estrutura_paredes:dw-montante-70': { amount: 39.5, priceType: 'commercial_source', source: 'Distribuidor BR Teste', supplier: 'Distribuidora A', consultedAt: '2026-12-07' },
    },
  });

  const chapa = cost.items.find((i) => i.componentId === 'dw-chapa-st-12_5');
  const mont = cost.items.find((i) => i.componentId === 'dw-montante-70');
  const guia = cost.items.find((i) => i.componentId === 'dw-guia-70');
  const cama = cost.items.find((i) => i.componentId === 'mob-item-generico');

  assert.equal(chapa.priceType, 'user_configured');
  assert.equal(mont.priceType, 'commercial_source');
  assert.equal(mont.supplier, 'Distribuidora A');
  assert.equal(guia.priceType, 'reference_estimate');
  assert.equal(cama.priceType, 'unknown');
  assert.equal(cama.unitPrice, 0);
  assert.equal(cost.unknownPriceCount, 1);
  assert.equal(cost.byWall.length, 1);
  assert.equal(cost.bySystem.length, 1);
});

test('Procurement: Compras consolida componentes repetidos de múltiplas paredes com embalagem e pendência de fornecedor', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Compras' });
  const lvl = proj.levels[0];
  lvl.entities.walls.push(
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, height: 2.7, thickness: 0.095, constructionSystemId: 'drywall', assemblyId: 'wall-drywall-standard', assemblyParams: { studSpacingM: 0.6 } },
    { id: 'w2', start: { x: 0, y: 0 }, end: { x: 0, y: 5 }, height: 2.7, thickness: 0.095, constructionSystemId: 'drywall', assemblyId: 'wall-drywall-standard', assemblyParams: { studSpacingM: 0.6 } }
  );

  const pq = CasaQuantityEngine.calculateProjectQuantities(proj, { componentRegistry, assemblyEngine, archModelApi: CasaArchModel });
  const cost = CasaCostEngine.estimateProjectCost(pq, componentRegistry, {});
  const catalog = CasaCompras.buildProjectComprasCatalog(pq, cost, {});

  const estCat = catalog.find((c) => c.cat.id === 'estrutura_paredes');
  assert.ok(estCat);
  const chapas = estCat.itens.find((i) => i.id === 'estrutura_paredes:dw-chapa-st-12_5');
  assert.ok(chapas);
  assert.equal(chapas.packCount, 21); // ceil(59.4 / 2.88) = 21 chapas consolidadas
  assert.equal(chapas.requiredQty, 59.4);
  assert.equal(chapas.commercialPack, 'chapa (2.88 m²)');
  assert.equal(chapas.supplier, null);
  assert.equal(chapas.supplierUrl, null);
});

test('MaterialIntelligence compara 4 soluções de cobertura e prioriza por perfil sem apenas preço inicial', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  const rec = CasaMaterialIntelligence.recommendByPriority('cobertura', 'conforto_termoacustico', {
    componentRegistry,
    assemblyEngine,
    areaM2: 80,
  });
  assert.equal(rec.rankedOptions.length, 4);
  assert.equal(rec.recommended.id, 'painel_termoacustico');
  const ceramic = rec.rankedOptions.find((o) => o.id === 'telha_ceramica');
  assert.equal(ceramic.weightKgM2, 42);
  assert.ok(ceramic.limitations.length > 0);
});

test('AI Tools executam motores determinísticos, exigem aprovação explícita e suportam Undo/Redo via CommandManager', () => {
  const { componentRegistry, assemblyEngine } = createStack();
  const proj = CasaTemplateRegistry.buildContainerTemplateSnapshot ? JSON.parse(JSON.stringify(CasaTemplateRegistry.buildContainerTemplateSnapshot())) : null;
  assert.ok(proj);
  const cm = CasaCommandManager.createCommandManager();

  const ctx = {
    archModel: proj,
    componentRegistry,
    assemblyEngine,
    quantityEngine: CasaQuantityEngine,
    costEngine: CasaCostEngine,
    materialIntelligence: CasaMaterialIntelligence,
    commandManager: cm,
    commandApi: CasaCommandManager,
    archModelApi: CasaArchModel,
    comprasApi: CasaCompras,
  };

  // Parede original sem composição explícita em Minha Casa Container é identificada como hipótese
  const wOrig = CasaAITools.executeTool('inspect_wall', { wallId: 'w_left_out' }, ctx);
  assert.equal(wOrig.specificationSource, 'inferred_hypothesis');

  // Pesquisa comercial sem fonte live nunca inventa links
  const resProd = CasaAITools.executeTool('research_product', { componentId: 'dw-chapa-st-12_5', region: 'MT' }, ctx);
  assert.equal(resProd.status, 'pending_commercial_research');
  assert.deepEqual(resProd.links, []);

  // Proposta de alteração não muta antes de aprovação explícita
  const targetWall = proj.levels[0].entities.walls[1];
  const proposal = CasaAITools.executeTool('create_wall_assembly', {
    wallId: targetWall.id,
    assemblyId: 'wall-drywall-standard',
    params: { studSpacingM: 0.4, studProfileMm: 70 },
  }, ctx);
  assert.equal(proposal.requiresApproval, true);
  assert.equal(proposal.approved, false);
  assert.equal(targetWall.assemblyId, null);

  assert.throws(() => CasaAITools.applyApprovedProposal(proposal, ctx), /aprovação explícita/i);

  // Após aprovação explícita, aplica via CommandManager e aceita Undo/Redo
  proposal.approved = true;
  const applied = CasaAITools.applyApprovedProposal(proposal, ctx);
  assert.equal(applied.applied, true);
  assert.equal(targetWall.assemblyId, 'wall-drywall-standard');
  assert.equal(targetWall.assemblyParams.studSpacingM, 0.4);

  cm.undo();
  assert.equal(targetWall.assemblyId, null);
  cm.redo();
  assert.equal(targetWall.assemblyId, 'wall-drywall-standard');

  // Lista de compras via AI Tool
  const list = CasaAITools.executeTool('generate_purchase_list', {}, ctx);
  assert.ok(list.itemsCount > 0);
});

test('Compatibilidade integral com Casa Container v14 preservada', () => {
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
