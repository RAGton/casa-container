'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');
const CasaSecurity = require('../project-security.js');
const CasaProjectStorage = require('../project-storage.js');

const TEMPLATE_PATH = path.join(__dirname, '..', 'templates', 'casa-container-v14-original.json');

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

function makeAdapter(mockLs) {
  return CasaProjectStorage.createStorageAdapter({
    indexedDB: null,
    localStorage: mockLs || createMockLocalStorage(),
    CasaData,
    CasaBudget,
    CasaSecurity,
  });
}

test('1 & 2 & 3. Criar, listar e abrir projeto com ID único e métricas da Casa Container', async () => {
  const storage = makeAdapter();
  const created = await storage.createProject({ name: 'Casa Campo MT' });
  assert.ok(created.id.startsWith('proj_'));
  assert.equal(created.name, 'Casa Campo MT');
  assert.equal(created.areaM2, 80.49);
  assert.equal(created.budgetBRL, 433725.45);

  const list = await storage.listProjects();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, created.id);

  const opened = await storage.getProject(created.id);
  assert.equal(opened.id, created.id);
  assert.deepEqual(opened.data.config, CasaData.DEFAULT_CONFIG);
});

test('4. Renomear projeto sanitizando entrada', async () => {
  const storage = makeAdapter();
  const p = await storage.createProject({ name: 'Projeto A' });
  const renamed = await storage.renameProject(p.id, '  Projeto B <script>  ');
  assert.equal(renamed.name, 'Projeto B script');

  await assert.rejects(() => storage.renameProject(p.id, '   '), /não pode estar vazio/);
});

test('5. Duplicar projeto gera novo ID único preservando dados', async () => {
  const storage = makeAdapter();
  const p = await storage.createProject({ name: 'Original' });
  await storage.updateProject(p.id, { finishLevel: 'alto' });

  const copy = await storage.duplicateProject(p.id);
  assert.notEqual(copy.id, p.id);
  assert.equal(copy.name, 'Original (Cópia)');
  assert.equal(copy.data.finishLevel, 'alto');
});

test('6. Excluir projeto remove do armazenamento e limpa activeProjectId', async () => {
  const storage = makeAdapter();
  const p = await storage.createProject({ name: 'Temporário' });
  await storage.setActiveProjectId(p.id);
  assert.equal(await storage.getActiveProjectId(), p.id);

  const removed = await storage.deleteProject(p.id);
  assert.equal(removed, true);
  assert.equal(await storage.getProject(p.id), null);
  assert.equal(await storage.getActiveProjectId(), null);
});

test('7 & 8. Exportar JSON e importar JSON válido (v2 e template v14)', async () => {
  const storage = makeAdapter();
  const p = await storage.createProject({ name: 'Exportável' });
  const exported = await storage.exportProjectJson(p.id);

  const imported = await storage.importProjectJson(exported, Buffer.byteLength(exported, 'utf8'));
  assert.notEqual(imported.id, p.id);
  assert.equal(imported.name, 'Exportável');
  assert.equal(imported.areaM2, 80.49);

  // Importa também o template oficial v14 preservado sem alterá-lo
  const tplRaw = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const importedTpl = await storage.importProjectJson(tplRaw, Buffer.byteLength(tplRaw, 'utf8'));
  assert.equal(importedTpl.areaM2, 80.49);
  assert.equal(importedTpl.budgetBRL, 433725.45);
});

test('9. Rejeitar JSON inválido ou fora do esquema', async () => {
  const storage = makeAdapter();
  await assert.rejects(() => storage.importProjectJson('{invalid json', 13), /JSON malformado/);
  await assert.rejects(() => storage.importProjectJson('', 0), /vazio/);
  await assert.rejects(() => storage.importProjectJson(JSON.stringify({ foo: 'bar' }), 15), /não corresponde/);
  await assert.rejects(
    () => storage.importProjectJson(JSON.stringify({ version: 'casa-container-v14', config: { leftQuartoLen: -5 } }), 80),
    /Parâmetro geométrico inválido/
  );
});

test('10. Rejeitar arquivo excessivamente grande', async () => {
  const storage = makeAdapter();
  const oversizedBytes = CasaSecurity.MAX_IMPORT_BYTES + 1024;
  await assert.rejects(
    () => storage.importProjectJson('{"version":"casa-container-v14"}', oversizedBytes),
    /excede o limite máximo/
  );
});

test('11. Impedir conteúdo malicioso (XSS e prototype pollution) e escapar HTML', async () => {
  const storage = makeAdapter();

  const xssPayload = JSON.stringify({
    version: 'casa-container-v14',
    name: '<script>alert(1)</script>',
    config: CasaData.DEFAULT_CONFIG,
  });
  await assert.rejects(() => storage.importProjectJson(xssPayload, xssPayload.length), /malicioso/);

  const protoPayload = '{"version":"casa-container-v14","__proto__":{"polluted":true}}';
  await assert.rejects(() => storage.importProjectJson(protoPayload, protoPayload.length), /Chave proibida/);

  const eventHandlerPayload = JSON.stringify({
    version: 'casa-container-v14',
    furniture: [{ id: 'f1', type: 'sofa', label: 'Sofá onerror=alert(1)', x: 1, y: 1, w: 2, h: 1, rot: 0 }],
  });
  await assert.rejects(() => storage.importProjectJson(eventHandlerPayload, eventHandlerPayload.length), /malicioso/);

  assert.equal(CasaSecurity.escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});

test('12. Recuperar projetos após recarregar aplicação e migrar v14 legado', async () => {
  const sharedLs = createMockLocalStorage({
    casa_container_v14: JSON.stringify({
      config: CasaData.DEFAULT_CONFIG,
      soilType: 'medio',
      floorSystem: 'painel_wall',
      finishLevel: 'medio',
    }),
  });

  // Primeira sessão: migra legado v14 e cria um segundo projeto
  const session1 = makeAdapter(sharedLs);
  const migratedList = await session1.listProjects();
  assert.equal(migratedList.length, 1);
  assert.equal(migratedList[0].areaM2, 80.49);

  const p2 = await session1.createProject({ name: 'Segundo Projeto' });
  await session1.setActiveProjectId(p2.id);

  // Segunda sessão simulando reload da página
  const session2 = makeAdapter(sharedLs);
  const reloadedList = await session2.listProjects();
  assert.equal(reloadedList.length, 2);
  assert.equal(await session2.getActiveProjectId(), p2.id);
});
