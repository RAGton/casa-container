'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaArchModel = require('../arch-model.js');
const CasaCommandManager = require('../command-manager.js');
const { TemplateRegistry } = require('../template-registry.js');
const { ComponentRegistry, SCHEMA_VERSION: COMP_VER } = require('../construction/component-registry.js');
const { AssemblyEngine, SCHEMA_VERSION: ASM_VER } = require('../construction/assembly-engine.js');
const { calculateWallQuantities } = require('../engineering/quantity-engine.js');
const { estimateWallCost } = require('../engineering/cost-engine.js');

test('ComponentRegistry registra componentes reais sem inventar fabricante', () => {
  const reg = new ComponentRegistry();
  assert.equal(COMP_VER, '1.0.0');
  assert.ok(reg.has('dw-chapa-st-12_5'));
  assert.ok(reg.has('dw-montante-70'));
  assert.ok(reg.has('dw-guia-70'));
  assert.ok(reg.has('dw-la-vidro-50'));

  const chapa = reg.get('dw-chapa-st-12_5');
  assert.equal(chapa.manufacturer, null);
  assert.equal(chapa.unitCost.priceType, 'reference_estimate');
});

test('AssemblyEngine parametriza parede drywall e recalcula espessura e componentes', () => {
  const reg = new ComponentRegistry();
  const engine = new AssemblyEngine({ componentRegistry: reg });
  assert.equal(ASM_VER, '1.0.0');

  const asm70 = engine.resolveAssembly('wall-drywall-standard', { studProfileMm: 70, boardThicknessMm: 12.5, includeInsulation: true });
  assert.equal(asm70.computedThicknessM, 0.095);
  assert.ok(asm70.layers.some((l) => l.componentId === 'dw-la-vidro-50'));

  const asm90 = engine.resolveAssembly('wall-drywall-standard', { studProfileMm: 90, boardThicknessMm: 15, includeInsulation: false });
  assert.equal(asm90.computedThicknessM, 0.12);
  assert.equal(asm90.layers.some((l) => l.componentId === 'dw-la-vidro-50'), false);
});

test('QuantityEngine calcula área líquida, componentes, perdas, peso e reage ao espaçamento', () => {
  const reg = new ComponentRegistry();
  const engine = new AssemblyEngine({ componentRegistry: reg });
  const wall = CasaArchModel.createWall({
    id: 'w_dw_1',
    start: { x: 0, y: 0 },
    end: { x: 5, y: 0 },
    height: 2.7,
    thickness: 0.095,
  });
  const openings = [
    CasaArchModel.createOpening({ type: 'door', hostWallId: 'w_dw_1', position: 2.5, width: 0.9, height: 2.1 }),
  ];

  const asm60 = engine.resolveAssembly('wall-drywall-standard', { studProfileMm: 70, studSpacingM: 0.60, boardThicknessMm: 12.5 });
  const q60 = calculateWallQuantities(wall, openings, asm60, reg);
  assert.equal(q60.geometry.grossAreaM2, 13.5);
  assert.equal(q60.geometry.openingsAreaM2, 1.89);
  assert.equal(q60.geometry.netAreaM2, 11.61);

  const chapas60 = q60.items.find((i) => i.componentId === 'dw-chapa-st-12_5');
  assert.equal(chapas60.purchaseQuantity, 9);
  assert.ok(chapas60.formula.includes('11.61'));
  assert.ok(q60.totalWeightKg > 180);

  const mont60 = q60.items.find((i) => i.componentId === 'dw-montante-70');
  const asm40 = engine.resolveAssembly('wall-drywall-standard', { studProfileMm: 70, studSpacingM: 0.40, boardThicknessMm: 12.5 });
  const q40 = calculateWallQuantities(wall, openings, asm40, reg);
  const mont40 = q40.items.find((i) => i.componentId === 'dw-montante-70');

  assert.ok(mont40.studCount > mont60.studCount, 'Espaçamento 0,40 m deve exigir mais montantes que 0,60 m');
  assert.ok(q40.totalWeightKg > q60.totalWeightKg, 'Mais montantes aumentam peso total');
});

test('CostEngine calcula custo preliminar configurável e distingue fonte de preço', () => {
  const reg = new ComponentRegistry();
  const engine = new AssemblyEngine({ componentRegistry: reg });
  const wall = CasaArchModel.createWall({ id: 'w1', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, height: 2.7 });
  const asm = engine.resolveAssembly('wall-drywall-standard');
  const qty = calculateWallQuantities(wall, [], asm, reg);

  const costRef = estimateWallCost(qty, reg);
  assert.equal(costRef.isPreliminaryEstimate, true);
  assert.ok(costRef.materialTotal > 0);
  assert.ok(costRef.totalEstimatedCost > costRef.materialTotal);

  const costCustom = estimateWallCost(qty, reg, { customPrices: { 'dw-chapa-st-12_5': 100 }, includeLabor: false });
  const lineChapa = costCustom.lines.find((l) => l.componentId === 'dw-chapa-st-12_5');
  assert.equal(lineChapa.priceType, 'user_configured');
  assert.equal(lineChapa.unitPrice, 100);
  assert.equal(costCustom.laborTotal, 0);
});

test('Template Minha Casa Container vincula primeira parede drywall e CommandManager suporta Undo/Redo', () => {
  const regTpl = new TemplateRegistry();
  const tpl = regTpl.instantiate('minha-casa-container');
  const walls = tpl.levels[0].entities.walls;
  const dwWall = walls.find((w) => w.assemblyId === 'wall-drywall-standard');
  assert.ok(dwWall, 'Minha Casa Container deve possuir ao menos uma divisória drywall vinculada');

  const compReg = new ComponentRegistry();
  const asmEng = new AssemblyEngine({ componentRegistry: compReg });
  const cm = CasaCommandManager.createCommandManager();

  const origThick = dwWall.thickness;
  const res90 = asmEng.resolveAssembly('wall-drywall-standard', { studProfileMm: 90, boardThicknessMm: 15 });
  cm.execute(CasaCommandManager.createSetWallAssemblyCommand(tpl, dwWall.id, 'wall-drywall-standard', res90.params, res90.computedThicknessM));
  assert.equal(dwWall.thickness, 0.12);
  assert.equal(dwWall.assemblyParams.studProfileMm, 90);

  cm.undo();
  assert.equal(dwWall.thickness, origThick);
  assert.equal(dwWall.assemblyParams.studProfileMm, 48);
});
