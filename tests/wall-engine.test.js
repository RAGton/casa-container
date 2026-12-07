const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaArchModel = require('../arch-model.js');
const CasaWallGeometry = require('../geometry/wall-geometry.js');
const CasaPlan2DGeometry = require('../geometry/plan2d-geometry.js');
const CasaSelectionManager = require('../selection-manager.js');
const CasaSnapEngine = require('../snap-engine.js');
const CasaCommandManager = require('../command-manager.js');
const CasaComponentRegistry = require('../construction/component-registry.js');
const CasaAssemblyEngine = require('../construction/assembly-engine.js');
const CasaQuantityEngine = require('../engineering/quantity-engine.js');
const CasaCostEngine = require('../engineering/cost-engine.js');
const CasaAITools = require('../ai/construction-tools.js');

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

test('1. Linha de referência, faces esquerda/direita e alinhamentos (center/interior/exterior)', () => {
  // Parede horizontal (0,0) -> (5,0), t = 0.20, u = (1,0), n = (0,1)
  const wCenter = { id: 'wc', start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, thickness: 0.20, alignment: 'center' };
  const bCenter = CasaWallGeometry.computeWallBasis(wCenter);
  assert.ok(Math.abs(bCenter.centerStart.y - 0) < 1e-6);
  assert.ok(Math.abs(bCenter.leftFace[0].y - 0.10) < 1e-6);
  assert.ok(Math.abs(bCenter.rightFace[0].y - (-0.10)) < 1e-6);

  // Alinhamento interior: face direita coincide com linha de referência (y=0), corpo desloca +t/2
  const wInt = { ...wCenter, id: 'wi', alignment: 'interior' };
  const bInt = CasaWallGeometry.computeWallBasis(wInt);
  assert.ok(Math.abs(bInt.rightFace[0].y - 0) < 1e-6);
  assert.ok(Math.abs(bInt.leftFace[0].y - 0.20) < 1e-6);
  assert.ok(Math.abs(bInt.centerStart.y - 0.10) < 1e-6);

  // Alinhamento exterior: face esquerda coincide com linha de referência (y=0), corpo desloca -t/2
  const wExt = { ...wCenter, id: 'we', alignment: 'exterior' };
  const bExt = CasaWallGeometry.computeWallBasis(wExt);
  assert.ok(Math.abs(bExt.leftFace[0].y - 0) < 1e-6);
  assert.ok(Math.abs(bExt.rightFace[0].y - (-0.20)) < 1e-6);
  assert.ok(Math.abs(bExt.centerStart.y - (-0.10)) < 1e-6);

  // Alterar espessura mantém linha de referência intacta e recalcula faces
  const bIntThick = CasaWallGeometry.computeWallBasis({ ...wInt, thickness: 0.40 });
  assert.deepEqual(bIntThick.refStart, { x: 0, y: 0 });
  assert.deepEqual(bIntThick.refEnd, { x: 5, y: 0 });
  assert.ok(Math.abs(bIntThick.rightFace[0].y - 0) < 1e-6);
  assert.ok(Math.abs(bIntThick.leftFace[0].y - 0.40) < 1e-6);
});

test('2. Polígonos reais e junções L, T e X (cruzamento) sem gaps', () => {
  // Junção em L no ponto (4,0): w1=(0,0)->(4,0), w2=(4,0)->(4,4)
  const lWalls = [
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, thickness: 0.20 },
    { id: 'w2', start: { x: 4, y: 0 }, end: { x: 4, y: 4 }, thickness: 0.20 },
  ];
  const lPolys = CasaWallGeometry.computeWallPolygons(lWalls);
  assert.equal(lPolys.length, 2);
  assert.ok(lPolys[0].polygon.length >= 4);
  assert.ok(lPolys[1].polygon.length >= 4);
  assert.equal(lPolys[0].endJointType, 'L');
  assert.equal(lPolys[1].startJointType, 'L');
  // Na quina L (4,0): face direita de w1 (eixo externo) encontra face direita de w2 em (4.10,-0.10)
  // e face esquerda de w1 encontra face esquerda de w2 em (3.90, 0.10)
  const w1EndR = lPolys[0].rightFace[1];
  const w2StartR = lPolys[1].rightFace[0];
  assert.ok(dist(w1EndR, w2StartR) < 1e-5, `Junção L externa desalinhada: ${JSON.stringify(w1EndR)} vs ${JSON.stringify(w2StartR)}`);
  const w1EndL = lPolys[0].leftFace[1];
  const w2StartL = lPolys[1].leftFace[0];
  assert.ok(dist(w1EndL, w2StartL) < 1e-5, `Junção L interna desalinhada: ${JSON.stringify(w1EndL)} vs ${JSON.stringify(w2StartL)}`);

  // Junção em T: w3 vertical termina exatamente na face superior (y = -0.10) da horizontal w1 (eixo em y=0, t=0.20)
  const tWalls = [
    { id: 'w1', start: { x: 0, y: 0 }, end: { x: 6, y: 0 }, thickness: 0.20 },
    { id: 'w3', start: { x: 3, y: -3 }, end: { x: 3, y: 0 }, thickness: 0.15 },
  ];
  const tPolys = CasaWallGeometry.computeWallPolygons(tWalls);
  assert.equal(tPolys[1].endJointType, 'T');
  assert.ok(Math.abs(tPolys[1].leftFace[1].y - (-0.10)) < 1e-5);
  assert.ok(Math.abs(tPolys[1].rightFace[1].y - (-0.10)) < 1e-5);

  // Cruzamento em X: wH atravessa wV em (3,3)
  const xWalls = [
    { id: 'wH', start: { x: 0, y: 3 }, end: { x: 6, y: 3 }, thickness: 0.20 },
    { id: 'wV', start: { x: 3, y: 0 }, end: { x: 3, y: 6 }, thickness: 0.20 },
  ];
  const xPolys = CasaWallGeometry.computeWallPolygons(xWalls);
  assert.equal(xPolys[0].crossings.length, 1);
  assert.ok(dist(xPolys[0].crossings[0].point, { x: 3, y: 3 }) < 1e-5);

  // Delegação em CasaPlan2DGeometry mantém compatibilidade
  const viaP2D = CasaPlan2DGeometry.computeWallPolygons(lWalls);
  assert.ok(dist(viaP2D[0].rightFace[1], w1EndR) < 1e-5);
});

test('3. Paralelismo, segmentos coincidentes e validação de geometria degenerada', () => {
  assert.equal(CasaWallGeometry.validateWallGeometry({ start: { x: 1, y: 1 }, end: { x: 1.01, y: 1 }, thickness: 0.15 }).ok, false);
  assert.equal(CasaWallGeometry.validateWallGeometry({ start: { x: 0, y: 0 }, end: { x: 2, y: 0 }, thickness: 0 }).ok, false);
  assert.equal(CasaWallGeometry.validateWallGeometry({ start: { x: 0, y: 0 }, end: { x: 2, y: 0 }, thickness: 5 }).ok, false);
  assert.equal(CasaWallGeometry.validateWallGeometry({ start: { x: 0, y: 0 }, end: { x: 2, y: 0 }, thickness: 0.15 }).ok, true);

  const a = { id: 'a', start: { x: 0, y: 0 }, end: { x: 4, y: 0 }, thickness: 0.15 };
  const b = { id: 'b', start: { x: 0, y: 2 }, end: { x: 4, y: 2 }, thickness: 0.15 };
  const c = { id: 'c', start: { x: 2, y: 0 }, end: { x: 6, y: 0 }, thickness: 0.15 };
  const parAB = CasaWallGeometry.areWallsParallel(a, b);
  assert.equal(parAB.parallel, true);
  assert.equal(parAB.collinear, false);
  assert.ok(Math.abs(parAB.distanceM - 2) < 1e-5);

  const coins = CasaWallGeometry.detectCoincidentSegments([a, b, c]);
  assert.equal(coins.length, 1);
  assert.equal(coins[0].overlapLengthM, 2);
});

test('4. Construtores de criação: comprimento+ângulo, retângulo, paralela por offset e continuação', () => {
  const byLA = CasaWallGeometry.buildWallFromLengthAngle({ x: 1, y: 2 }, 5, 90);
  assert.ok(Math.abs(byLA.end.x - 1) < 1e-3);
  assert.ok(Math.abs(byLA.end.y - 7) < 1e-3);

  const rect = CasaWallGeometry.buildRectangleWalls({ x: 0, y: 0 }, { x: 4, y: 3 }, { thickness: 0.20, alignment: 'interior', constructionSystemId: 'concreto' });
  assert.equal(rect.length, 4);
  assert.equal(rect[0].alignment, 'interior');
  assert.equal(rect[0].constructionSystemId, 'concreto');
  assert.ok(dist(rect[0].start, { x: 0, y: 0 }) < 1e-6);
  assert.ok(dist(rect[1].end, { x: 4, y: 3 }) < 1e-6);
  assert.ok(dist(rect[3].end, { x: 0, y: 0 }) < 1e-6);

  const par = CasaWallGeometry.buildParallelWall({ start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, thickness: 0.15, height: 2.9 }, 1.5, -1);
  assert.ok(Math.abs(par.start.y - (-1.5)) < 1e-5);
  assert.ok(Math.abs(par.end.y - (-1.5)) < 1e-5);

  const cont = CasaWallGeometry.buildWallContinuation(rect[0], 'end', { x: 4, y: -3 });
  assert.deepEqual(cont.start, rect[0].end);
  assert.deepEqual(cont.end, { x: 4, y: -3 });
});

test('5. Edição paramétrica completa + sistemas construtivos (concreto/vidro/personalizado) + Undo/Redo', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Paredes Paramétricas' });
  const lvlId = proj.levels[0].id;
  const cm = CasaCommandManager.createCommandManager();

  cm.execute(CasaCommandManager.createAddWallCommand(proj, lvlId, {
    start: { x: 0, y: 0 },
    end: { x: 4, y: 0 },
    thickness: 0.15,
    height: 2.9,
    elevation: 0,
    alignment: 'center',
    constructionSystemId: 'concreto',
  }, CasaArchModel));

  const w = proj.levels[0].entities.walls[0];
  assert.equal(w.constructionSystemId, 'concreto');
  assert.equal(w.alignment, 'center');
  assert.equal(w.elevation, 0);

  // Editar espessura, altura, elevação, alinhamento e comprimento preservando ponto start (referência)
  cm.execute(CasaCommandManager.createResizeEntityCommand(proj, { entityType: 'wall', entityId: w.id, levelId: lvlId }, {
    thickness: 0.25,
    height: 3.4,
    elevation: 0.2,
    alignment: 'exterior',
    length: 5.5,
  }, CasaArchModel));

  assert.equal(w.thickness, 0.25);
  assert.equal(w.height, 3.4);
  assert.equal(w.elevation, 0.2);
  assert.equal(w.alignment, 'exterior');
  assert.deepEqual(w.start, { x: 0, y: 0 });
  assert.ok(Math.abs(w.end.x - 5.5) < 1e-6);

  // Atualizar acabamentos e propriedades estruturais
  cm.execute(CasaCommandManager.createUpdateEntityCommand(proj, { entityType: 'wall', entityId: w.id, levelId: lvlId }, {
    finishInteriorId: 'reboco',
    finishExteriorId: 'concreto-aparente',
    structural: { loadBearing: true, insulationType: 'EPS 30mm' },
  }));
  assert.equal(w.finishInteriorId, 'reboco');
  assert.equal(w.structural.loadBearing, true);
  assert.equal(w.structural.insulationType, 'EPS 30mm');

  // Undo completo restaura estado anterior
  cm.undo();
  assert.equal(w.structural.loadBearing, false);
  cm.undo();
  assert.equal(w.thickness, 0.15);
  assert.equal(w.alignment, 'center');
  assert.ok(Math.abs(w.end.x - 4) < 1e-6);
  cm.redo();
  assert.equal(w.thickness, 0.25);
});

test('6. Operações Move, Rotate, Duplicate, Split, Merge, Trim, Extend, Delete + proteção de aberturas', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Operacoes Paredes' });
  const lvlId = proj.levels[0].id;
  const lvl = proj.levels[0];
  const sel = CasaSelectionManager.createSelectionManager();
  const cm = CasaCommandManager.createCommandManager();

  // Criar parede horizontal de 0..6 com porta em position = 1.5 (width 0.9 -> [1.05, 1.95])
  cm.execute(CasaCommandManager.createAddWallCommand(proj, lvlId, {
    start: { x: 0, y: 0 },
    end: { x: 6, y: 0 },
    thickness: 0.15,
    height: 2.9,
  }, CasaArchModel));
  const wMain = lvl.entities.walls[0];
  cm.execute(CasaCommandManager.createAddOpeningCommand(proj, lvlId, {
    type: 'door',
    hostWallId: wMain.id,
    position: 1.5,
    width: 0.9,
    height: 2.1,
  }, CasaArchModel));

  // Tentar dividir exatamente sobre a porta (x=1.5) -> deve falhar explicitamente
  assert.throws(() => {
    cm.execute(CasaCommandManager.createSplitWallCommand(proj, lvlId, wMain.id, { x: 1.5, y: 0 }, CasaArchModel, CasaWallGeometry));
  }, /vão|abertura/i);

  // Tentar encurtar abaixo da porta -> deve falhar explicitamente
  assert.throws(() => {
    cm.execute(CasaCommandManager.createResizeEntityCommand(proj, { entityType: 'wall', entityId: wMain.id, levelId: lvlId }, { length: 1.8 }, CasaArchModel));
  }, /abertura|limite|fora/i);

  // Dividir em ponto livre (x=3.5) -> cria 2 segmentos, porta permanece no segmento esquerdo
  cm.execute(CasaCommandManager.createSplitWallCommand(proj, lvlId, wMain.id, { x: 3.5, y: 0 }, CasaArchModel, CasaWallGeometry));
  assert.equal(lvl.entities.walls.length, 2);
  const wLeft = lvl.entities.walls[0];
  const wRight = lvl.entities.walls[1];
  assert.equal(lvl.entities.openings[0].hostWallId, wLeft.id);
  assert.ok(Math.abs(dist(wLeft.start, wLeft.end) - 3.5) < 1e-4);
  assert.ok(Math.abs(dist(wRight.start, wRight.end) - 2.5) < 1e-4);

  // Unir novamente os 2 segmentos -> 1 parede com porta preservada
  cm.execute(CasaCommandManager.createMergeWallsCommand(proj, lvlId, wLeft.id, wRight.id, CasaArchModel, CasaWallGeometry));
  assert.equal(lvl.entities.walls.length, 1);
  assert.equal(lvl.entities.openings.length, 1);
  assert.equal(lvl.entities.openings[0].hostWallId, lvl.entities.walls[0].id);

  const wMerged = lvl.entities.walls[0];
  // Rotacionar 90° em torno do centro e desfazer
  cm.execute(CasaCommandManager.createRotateWallCommand(proj, lvlId, wMerged.id, 90, 'center', CasaWallGeometry));
  assert.ok(Math.abs(wMerged.start.x - 3) < 1e-3);
  cm.undo();
  assert.ok(Math.abs(wMerged.start.y - 0) < 1e-3);

  // Mover seleção + Trim/Extend com parede limite
  sel.select({ entityType: 'wall', entityId: wMerged.id, levelId: lvlId }, false);
  cm.execute(CasaCommandManager.createMoveEntityCommand(proj, sel, { dx: 1, dy: 2 }));
  assert.deepEqual(wMerged.start, { x: 1, y: 2 });
  assert.deepEqual(wMerged.end, { x: 7, y: 2 });

  // Criar parede vertical limite em x=5 (y de 0..6) e aparar ponta direita (x=7) da horizontal
  cm.execute(CasaCommandManager.createAddWallCommand(proj, lvlId, {
    start: { x: 5, y: 0 },
    end: { x: 5, y: 6 },
    thickness: 0.15,
  }, CasaArchModel));
  const wBound = lvl.entities.walls[1];
  cm.execute(CasaCommandManager.createTrimExtendWallCommand(proj, lvlId, wMerged.id, wBound.id, { x: 6.5, y: 2 }, 'trim', CasaArchModel, CasaWallGeometry));
  assert.ok(Math.abs(wMerged.end.x - 5) < 1e-3);

  // Criar outra parede limite em x=8 e estender até x=8
  cm.execute(CasaCommandManager.createAddWallCommand(proj, lvlId, {
    start: { x: 8, y: 0 },
    end: { x: 8, y: 6 },
    thickness: 0.15,
  }, CasaArchModel));
  const wBoundFar = lvl.entities.walls[2];
  cm.execute(CasaCommandManager.createTrimExtendWallCommand(proj, lvlId, wMerged.id, wBoundFar.id, { x: 4.9, y: 2 }, 'extend', CasaArchModel, CasaWallGeometry));
  assert.ok(Math.abs(wMerged.end.x - 8) < 1e-3);
});

test('7. SnapEngine ortho, Assembly/Quantity para concreto/vidro e compatibilidade abertura + alinhamento', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste Motores' });
  const lvl = proj.levels[0];
  lvl.entities.walls.push(
    CasaArchModel.createWall({ start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, thickness: 0.20, height: 3.0, alignment: 'interior', constructionSystemId: 'concreto' }),
    CasaArchModel.createWall({ start: { x: 0, y: 4 }, end: { x: 4, y: 4 }, thickness: 0.05, height: 2.8, constructionSystemId: 'vidro' })
  );

  // Snap ortho força múltiplo de 45° quando draftStart fornecido
  const snap = CasaSnapEngine.createSnapEngine({ grid: false, endpoint: false, midpoint: false, intersection: false, ortho: true });
  const snappedOrtho = snap.snapPoint({ x: 3.0, y: 0.35 }, lvl, { pxPerMeter: 100, draftStart: { x: 0, y: 0 } });
  assert.equal(snappedOrtho.type, 'ortho');
  assert.equal(snappedOrtho.point.y, 0);

  // Geometria de abertura acompanha linha central deslocada (+0.10m) da parede com alinhamento interior
  const op = CasaArchModel.createOpening({ type: 'door', hostWallId: lvl.entities.walls[0].id, position: 2.0, width: 0.9 });
  const og = CasaPlan2DGeometry.computeOpeningGeometry(op, lvl.entities.walls[0]);
  assert.ok(Math.abs(og.center.y - 0.10) < 1e-5);

  // AssemblyEngine + QuantityEngine para concreto e vidro
  const reg = new CasaComponentRegistry.ComponentRegistry();
  const asm = new CasaAssemblyEngine.AssemblyEngine({ componentRegistry: reg });
  const resConc = asm.resolveAssembly(asm.getDefaultAssemblyForSystem('concreto'));
  const qtyConc = CasaQuantityEngine.calculateWallQuantities(lvl.entities.walls[0], [], resConc, reg);
  assert.ok(qtyConc.items.some((i) => i.componentId === 'conc-usinado-fck25-m3' && i.grossQuantity >= 2.0));
  assert.ok(qtyConc.totalWeightKg > 4500);

  const resGlass = asm.resolveAssembly(asm.getDefaultAssemblyForSystem('vidro'));
  const qtyGlass = CasaQuantityEngine.calculateWallQuantities(lvl.entities.walls[1], [], resGlass, reg);
  assert.ok(qtyGlass.items.some((i) => i.componentId === 'vid-temperado-10mm-m2'));
});

test('8. CasaAITools opera paredes pelo mesmo motor transacional com aprovação e Undo/Redo', () => {
  const proj = CasaArchModel.createGenericProject({ name: 'Teste AI Walls' });
  const cm = CasaCommandManager.createCommandManager();
  const reg = new CasaComponentRegistry.ComponentRegistry();
  const asm = new CasaAssemblyEngine.AssemblyEngine({ componentRegistry: reg });

  const ctx = {
    archModel: proj,
    archModelApi: CasaArchModel,
    wallGeometryApi: CasaWallGeometry,
    assemblyEngine: asm,
    componentRegistry: reg,
    quantityEngine: CasaQuantityEngine,
    costEngine: CasaCostEngine,
    commandManager: cm,
    commandApi: CasaCommandManager,
  };

  // Criar retângulo via IA (proposta -> aprovação explícita -> aplicação)
  const rectRes = CasaAITools.executeTool('create_wall_rectangle', {
    p1: { x: 0, y: 0 },
    p2: { x: 5, y: 4 },
    thickness: 0.15,
    constructionSystemId: 'alvenaria',
  }, ctx);
  assert.equal(rectRes.requiresApproval, true);
  assert.equal(rectRes.approved, false);
  rectRes.approved = true;
  CasaAITools.applyApprovedProposal(rectRes, ctx);
  assert.equal(proj.levels[0].entities.walls.length, 4);

  // Inspecionar geometria
  const firstWallId = proj.levels[0].entities.walls[0].id;
  const insp = CasaAITools.executeTool('inspect_wall_geometry', { wallId: firstWallId }, ctx);
  assert.equal(insp.wallId, firstWallId);
  assert.equal(insp.lengthM, 5);
  assert.ok(insp.polygon.length >= 4);

  // Dividir e desfazer via IA
  const splitRes = CasaAITools.executeTool('split_wall', { wallId: firstWallId, splitPoint: { x: 2.5, y: 0 } }, ctx);
  assert.equal(splitRes.requiresApproval, true);
  splitRes.approved = true;
  CasaAITools.applyApprovedProposal(splitRes, ctx);
  assert.equal(proj.levels[0].entities.walls.length, 5);

  cm.undo();
  assert.equal(proj.levels[0].entities.walls.length, 4);
});
