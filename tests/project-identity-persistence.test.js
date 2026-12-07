'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaArchModel = require('../arch-model.js');
const CasaSecurity = require('../project-security.js');
const CasaProjectStorage = require('../project-storage.js');
const { TemplateRegistry } = require('../template-registry.js');
const CasaComponentRegistry = require('../construction/component-registry.js');
const CasaAssemblyEngine = require('../construction/assembly-engine.js');
const CasaQuantityEngine = require('../engineering/quantity-engine.js');
const CasaCostEngine = require('../engineering/cost-engine.js');

function createPersistentLs(backing) {
  const store = backing || {};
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

function makeAdapter(ls) {
  return CasaProjectStorage.createStorageAdapter({
    indexedDB: null,
    localStorage: ls,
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

test('Cenário A + B: Projeto Zero vazio e Minha Casa Container preservam identidade após trocar e recarregar storage', async () => {
  const persistentStore = {};
  const tr = new TemplateRegistry();

  // Sessão 1: cria Projeto Zero (vazio) e Minha Casa Container
  const s1 = makeAdapter(createPersistentLs(persistentStore));
  const emptyModel = tr.createEmpty({ name: 'Projeto Zero', units: 'm' });
  const projZero = await s1.createProject({
    name: 'Projeto Zero',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: emptyModel },
  });

  const casaModel = tr.instantiateTemplate('minha-casa-container', { name: 'Minha Casa Container' });
  const projCasa = await s1.createProject({
    name: 'Minha Casa Container',
    constructionSystem: 'container_steel_frame',
    data: { projectMode: 'free_cad', archModel: casaModel },
  });

  await s1.setActiveProjectId(projZero.id);
  await s1.setActiveProjectId(projCasa.id);
  await s1.setActiveProjectId(projZero.id);

  // Recria o adapter simulando recarregar página / fechar e reabrir navegador
  const s2 = makeAdapter(createPersistentLs(persistentStore));
  await s2.init();

  const reloadedZero = await s2.getProject(projZero.id);
  const reloadedCasa = await s2.getProject(projCasa.id);

  assert.equal(reloadedZero.id, projZero.id);
  assert.equal(reloadedZero.data.projectMode, 'free_cad');
  assert.equal(reloadedZero.data.config, undefined);
  assert.equal(reloadedZero.data.archModel.site, null);
  assert.equal(reloadedZero.data.archModel.levels[0].entities.walls.length, 0);
  assert.equal(reloadedZero.areaM2, 0);
  assert.equal(reloadedZero.budgetBRL, 0);

  assert.equal(reloadedCasa.id, projCasa.id);
  assert.equal(reloadedCasa.data.archModel.levels[0].entities.walls.length, 25);
  assert.equal(reloadedCasa.data.archModel.levels[0].entities.rooms.length, 14);
  assert.ok(reloadedCasa.data.archModel.site && reloadedCasa.data.archModel.site.lot);
  assert.ok(reloadedCasa.areaM2 > 75);
});

test('Regras técnicas: recusa ID inexistente, fallback silencioso e downgrade de free_cad para v14', async () => {
  const persistentStore = {};
  const adapter = makeAdapter(createPersistentLs(persistentStore));
  const tr = new TemplateRegistry();

  const p = await adapter.createProject({
    name: 'Projeto Zero',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: tr.createEmpty({ name: 'Projeto Zero' }) },
  });

  assert.equal(await adapter.getProject('id_inexistente'), null);
  await assert.rejects(() => adapter.setActiveProjectId('id_inexistente'));
  await assert.rejects(
    () => adapter.updateProject(p.id, { projectMode: 'parametric_v14', config: CasaData.DEFAULT_CONFIG }),
    /Proteção de identidade/i
  );

  const preserved = await adapter.getProject(p.id);
  assert.equal(preserved.data.projectMode, 'free_cad');
  assert.equal(preserved.data.archModel.levels[0].entities.walls.length, 0);
});

test('Cenário C: 3 projetos independentes e 2 perfis locais (criação, abertura, duplicação, exclusão, recarga)', async () => {
  const persistentStore = {};
  const tr = new TemplateRegistry();
  const s1 = makeAdapter(createPersistentLs(persistentStore));

  // Perfil 1: default (2 projetos)
  const p1 = await s1.createProject({
    name: 'Projeto Zero',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: tr.createEmpty({ name: 'Projeto Zero' }) },
  });
  const p2 = await s1.createProject({
    name: 'Casa Container A',
    constructionSystem: 'container_steel_frame',
    data: { projectMode: 'free_cad', archModel: tr.instantiateTemplate('minha-casa-container', { name: 'Casa Container A' }) },
  });

  // Perfil 2: Arquiteto B (3º projeto independente)
  const ownerB = await s1.createOwner('Arquiteto B');
  await s1.setActiveOwner(ownerB.id);
  const model3 = CasaArchModel.createGenericProject({ name: 'Estúdio B' });
  CasaArchModel.addWall(model3, model3.levels[0].id, {
    start: { x: 0, y: 0 },
    end: { x: 4, y: 0 },
    height: 2.8,
    thickness: 0.14,
    constructionSystemId: 'alvenaria',
  });
  const p3 = await s1.createProject({
    name: 'Estúdio B',
    constructionSystem: 'alvenaria',
    data: { projectMode: 'free_cad', archModel: model3 },
  });

  // Duplicação e exclusão no Perfil B
  const p3Dup = await s1.duplicateProject(p3.id);
  assert.notEqual(p3Dup.id, p3.id);
  assert.equal((await s1.listProjects()).length, 2);
  assert.equal(await s1.getProject(p1.id), null); // Perfil B não enxerga p1
  await s1.deleteProject(p3Dup.id);
  assert.equal((await s1.listProjects()).length, 1);

  // Volta ao perfil default e simula reload do navegador
  await s1.setActiveOwner(CasaProjectStorage.DEFAULT_OWNER_ID);
  const s2 = makeAdapter(createPersistentLs(persistentStore));
  await s2.init();

  const defaultList = await s2.listProjects();
  assert.equal(defaultList.length, 2);
  assert.equal((await s2.getProject(p1.id)).data.archModel.levels[0].entities.walls.length, 0);
  assert.equal((await s2.getProject(p2.id)).data.archModel.levels[0].entities.walls.length, 25);

  await s2.setActiveOwner(ownerB.id);
  const bList = await s2.listProjects();
  assert.equal(bList.length, 1);
  assert.equal(bList[0].id, p3.id);
  assert.equal(bList[0].data.archModel.levels[0].entities.walls.length, 1);
});
