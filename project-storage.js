/**
 * StorageAdapter Multi-Projeto (IndexedDB principal + fallback localStorage + migração v14)
 * Independente de DOM; testável em Node.js com dependências injetadas.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'arquiteto-virtual-projects-db';
  const DB_VERSION = 1;
  const STORE_PROJECTS = 'projects';
  const STORE_META = 'meta';
  const LS_PROJECTS_KEY = 'arquiteto_virtual_projects_v2';
  const LS_META_KEY = 'arquiteto_virtual_meta_v2';
  const LEGACY_V14_KEY = 'casa_container_v14';

  const SYSTEM_LABELS = {
    container_steel_frame: 'Container 40ft HC + Steel Frame',
    alvenaria: 'Alvenaria Convencional',
    steel_frame: 'Light Steel Frame',
    container: 'Container Marítimo',
  };

  function generateId() {
    const ts = Date.now().toString(36);
    const rnd = Math.random().toString(36).slice(2, 8);
    return `proj_${ts}_${rnd}`;
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createStorageAdapter(deps) {
    const d = deps || {};
    const idbFactory = d.indexedDB !== undefined ? d.indexedDB : (typeof root.indexedDB !== 'undefined' ? root.indexedDB : null);
    const ls = d.localStorage !== undefined ? d.localStorage : (typeof root.localStorage !== 'undefined' ? root.localStorage : null);
    const CasaDataRef = d.CasaData || root.CasaData;
    const CasaBudgetRef = d.CasaBudget || root.CasaBudget;
    const CasaSecurityRef = d.CasaSecurity || root.CasaSecurity;
    const CasaArchModelRef = d.CasaArchModel || root.CasaArchModel;

    let db = null;
    let useFallback = false;
    let memoryProjects = {};
    let memoryMeta = {};
    let initialized = false;

    function computeMetrics(data) {
      let areaM2 = 80.49;
      let budgetBRL = 433725.45;
      try {
        if (data && data.projectMode === 'free_cad' && data.archModel && CasaArchModelRef) {
          const sum = CasaArchModelRef.getProjectSummary(data.archModel);
          return { areaM2: sum.totalFloorArea || 0, budgetBRL: 0 };
        }
        if (CasaDataRef && typeof CasaDataRef.computeLayout === 'function') {
          const cfg = CasaDataRef.clampConfig(data.config || CasaDataRef.DEFAULT_CONFIG);
          const layout = CasaDataRef.computeLayout(cfg);
          areaM2 = layout && layout.summary ? layout.summary.coveredInternalArea : areaM2;
          if (CasaBudgetRef && typeof CasaBudgetRef.computeBudget === 'function') {
            const footings = CasaDataRef.computeFootings(layout, data.soilType || 'medio');
            const budget = CasaBudgetRef.computeBudget(layout, footings, Object.assign({
              floorSystem: data.floorSystem || 'painel_wall',
              finishLevel: data.finishLevel || 'medio',
              customPrices: data.customPrices || {},
            }, data.budgetOptions || {}));
            budgetBRL = budget && typeof budget.grandTotal === 'number' ? budget.grandTotal : budgetBRL;
          }
        }
      } catch (_) {
        // Mantém fallback seguro caso módulos de cálculo não estejam carregados
      }
      return { areaM2, budgetBRL };
    }

    function persistFallback() {
      if (!ls) return;
      try {
        ls.setItem(LS_PROJECTS_KEY, JSON.stringify(memoryProjects));
        ls.setItem(LS_META_KEY, JSON.stringify(memoryMeta));
      } catch (_) {}
    }

    function loadFallback() {
      if (!ls) return;
      try {
        const rawP = ls.getItem(LS_PROJECTS_KEY);
        memoryProjects = rawP ? JSON.parse(rawP) : {};
      } catch (_) {
        memoryProjects = {};
      }
      try {
        const rawM = ls.getItem(LS_META_KEY);
        memoryMeta = rawM ? JSON.parse(rawM) : {};
      } catch (_) {
        memoryMeta = {};
      }
    }

    async function idbGetAll(storeName) {
      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const items = [];
          const req = store.openCursor();
          req.onsuccess = () => {
            const cur = req.result;
            if (cur) {
              items.push(cur.value);
              cur.continue();
            } else {
              resolve(items);
            }
          };
          req.onerror = () => reject(req.error || new Error('Erro ao ler IndexedDB'));
        } catch (err) {
          reject(err);
        }
      });
    }

    async function idbPut(storeName, record) {
      if (useFallback) {
        if (storeName === STORE_PROJECTS) memoryProjects[record.id] = record;
        else memoryMeta[record.k] = record.v;
        persistFallback();
        return record;
      }
      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(record);
          tx.oncomplete = () => resolve(record);
          tx.onerror = () => reject(tx.error || new Error('Erro ao gravar no IndexedDB'));
        } catch (err) {
          reject(err);
        }
      });
    }

    async function idbDelete(storeName, key) {
      if (useFallback) {
        if (storeName === STORE_PROJECTS) delete memoryProjects[key];
        else delete memoryMeta[key];
        persistFallback();
        return;
      }
      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('Erro ao excluir no IndexedDB'));
        } catch (err) {
          reject(err);
        }
      });
    }

    function buildDefaultData() {
      const cfg = CasaDataRef && CasaDataRef.DEFAULT_CONFIG ? cloneJson(CasaDataRef.DEFAULT_CONFIG) : {};
      return {
        config: cfg,
        soilType: 'medio',
        floorSystem: 'painel_wall',
        finishLevel: 'medio',
        budgetOptions: {
          includeWalls: true,
          includeGarage: true,
          includeLabor: true,
          includeFurniture: true,
          includeAutomation: true,
        },
        customPrices: {},
        priceBaseVersion: CasaBudgetRef && CasaBudgetRef.PRICE_BASE ? CasaBudgetRef.PRICE_BASE.version : 'mt-2026-09c',
        customFurniture: false,
        furniture: null,
        stageStatus: {},
        actualSpent: {},
        monthlyBudget: 15000,
        solarHour: 10.5,
        northDeg: 0,
        constructionStage: 10,
        nightMode: false,
        palette: {
          container: '#cdc1a8',
          telhado: '#e9ecef',
          estrutura: '#1e242c',
          gesso: '#f4f1ea',
          paredeSF: '#e9e6df',
          piso: '#e6e1d7',
        },
      };
    }

    async function migrateLegacyV14IfEmpty() {
      const existing = Object.keys(memoryProjects);
      if (existing.length > 0 || !ls) return;
      try {
        const rawLegacy = ls.getItem(LEGACY_V14_KEY);
        if (!rawLegacy) return;
        const validated = CasaSecurityRef
          ? CasaSecurityRef.validateProjectPayload(rawLegacy, { CasaData: CasaDataRef })
          : { ok: true, project: { name: 'Casa Container (Migrado v14)', constructionSystem: 'container_steel_frame', data: JSON.parse(rawLegacy) } };
        if (validated.ok) {
          await createProject({
            name: 'Casa Container 40ft HC (Local v14)',
            constructionSystem: validated.project.constructionSystem,
            data: validated.project.data,
          });
        }
      } catch (_) {}
    }

    async function init() {
      if (initialized) return api;
      try {
        if (!idbFactory) throw new Error('IndexedDB indisponível');
        db = await new Promise((resolve, reject) => {
          const req = idbFactory.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            const database = req.result;
            if (!database.objectStoreNames.contains(STORE_PROJECTS)) {
              database.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
            }
            if (!database.objectStoreNames.contains(STORE_META)) {
              database.createObjectStore(STORE_META, { keyPath: 'k' });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('Falha ao abrir IndexedDB'));
          req.onblocked = () => reject(new Error('IndexedDB bloqueado'));
        });

        const [projs, metas] = await Promise.all([
          idbGetAll(STORE_PROJECTS),
          idbGetAll(STORE_META),
        ]);
        memoryProjects = {};
        for (const p of projs) memoryProjects[p.id] = p;
        memoryMeta = {};
        for (const m of metas) memoryMeta[m.k] = m.v;
      } catch (_) {
        useFallback = true;
        loadFallback();
      }

      initialized = true;
      await migrateLegacyV14IfEmpty();
      return api;
    }

    async function listProjects() {
      await init();
      return Object.values(memoryProjects)
        .map((p) => cloneJson(p))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    }

    async function getProject(id) {
      await init();
      const proj = memoryProjects[id];
      return proj ? cloneJson(proj) : null;
    }

    async function createProject(opts) {
      await init();
      const o = opts || {};
      const safeName = CasaSecurityRef
        ? (CasaSecurityRef.sanitizeText(o.name || 'Novo Projeto', CasaSecurityRef.MAX_NAME_LEN) || 'Novo Projeto')
        : String(o.name || 'Novo Projeto').slice(0, 120);
      const now = new Date().toISOString();
      const baseData = buildDefaultData();
      const mergedData = o.data ? Object.assign(baseData, cloneJson(o.data)) : baseData;
      const metrics = computeMetrics(mergedData);
      const sys = o.constructionSystem && SYSTEM_LABELS[o.constructionSystem]
        ? o.constructionSystem
        : 'container_steel_frame';

      const project = {
        schemaVersion: '2.0.0',
        id: generateId(),
        name: safeName,
        constructionSystem: sys,
        constructionSystemLabel: SYSTEM_LABELS[sys],
        areaM2: metrics.areaM2,
        budgetBRL: metrics.budgetBRL,
        createdAt: now,
        updatedAt: now,
        data: mergedData,
      };

      memoryProjects[project.id] = project;
      await idbPut(STORE_PROJECTS, project);
      return cloneJson(project);
    }

    async function updateProject(id, dataPatch, metaPatch) {
      await init();
      const existing = memoryProjects[id];
      if (!existing) throw new Error(`Projeto não encontrado: ${id}`);

      const updated = cloneJson(existing);
      if (dataPatch && typeof dataPatch === 'object') {
        updated.data = Object.assign({}, updated.data, cloneJson(dataPatch));
      }
      if (metaPatch && typeof metaPatch === 'object') {
        if (metaPatch.name !== undefined) {
          const cleanName = CasaSecurityRef
            ? CasaSecurityRef.sanitizeText(metaPatch.name, CasaSecurityRef.MAX_NAME_LEN)
            : String(metaPatch.name).trim().slice(0, 120);
          if (cleanName) updated.name = cleanName;
        }
        if (metaPatch.constructionSystem && SYSTEM_LABELS[metaPatch.constructionSystem]) {
          updated.constructionSystem = metaPatch.constructionSystem;
          updated.constructionSystemLabel = SYSTEM_LABELS[metaPatch.constructionSystem];
        }
      }

      const metrics = computeMetrics(updated.data);
      updated.areaM2 = metrics.areaM2;
      updated.budgetBRL = metrics.budgetBRL;
      updated.updatedAt = new Date().toISOString();

      memoryProjects[id] = updated;
      await idbPut(STORE_PROJECTS, updated);
      return cloneJson(updated);
    }

    async function renameProject(id, newName) {
      const clean = CasaSecurityRef
        ? CasaSecurityRef.sanitizeText(newName, CasaSecurityRef.MAX_NAME_LEN)
        : String(newName || '').trim().slice(0, 120);
      if (!clean) throw new Error('O nome do projeto não pode estar vazio.');
      return updateProject(id, null, { name: clean });
    }

    async function duplicateProject(id) {
      await init();
      const source = memoryProjects[id];
      if (!source) throw new Error(`Projeto não encontrado: ${id}`);
      return createProject({
        name: `${source.name} (Cópia)`,
        constructionSystem: source.constructionSystem,
        data: source.data,
      });
    }

    async function deleteProject(id) {
      await init();
      if (!memoryProjects[id]) return false;
      delete memoryProjects[id];
      await idbDelete(STORE_PROJECTS, id);
      if (memoryMeta.activeProjectId === id) {
        await setActiveProjectId(null);
      }
      return true;
    }

    async function exportProjectJson(id) {
      const proj = await getProject(id);
      if (!proj) throw new Error(`Projeto não encontrado: ${id}`);
      const payload = {
        schemaVersion: '2.0.0',
        version: 'casa-container-v14',
        exportedAt: new Date().toISOString(),
        name: proj.name,
        constructionSystem: proj.constructionSystem,
        data: proj.data,
      };
      return JSON.stringify(payload, null, 2);
    }

    async function importProjectJson(jsonStr, fileSizeBytes) {
      await init();
      if (!CasaSecurityRef) throw new Error('CasaSecurity não carregado.');
      const res = CasaSecurityRef.validateProjectPayload(jsonStr, {
        fileSizeBytes,
        CasaData: CasaDataRef,
      });
      if (!res.ok) {
        throw new Error(res.error);
      }
      return createProject({
        name: res.project.name,
        constructionSystem: res.project.constructionSystem,
        data: res.project.data,
      });
    }

    async function getActiveProjectId() {
      await init();
      return memoryMeta.activeProjectId || null;
    }

    async function setActiveProjectId(id) {
      await init();
      if (id === null || id === undefined) {
        delete memoryMeta.activeProjectId;
        await idbDelete(STORE_META, 'activeProjectId');
      } else {
        memoryMeta.activeProjectId = id;
        await idbPut(STORE_META, { k: 'activeProjectId', v: id });
      }
    }

    const api = {
      init,
      listProjects,
      getProject,
      createProject,
      updateProject,
      renameProject,
      duplicateProject,
      deleteProject,
      exportProjectJson,
      importProjectJson,
      getActiveProjectId,
      setActiveProjectId,
      isUsingFallback: () => useFallback,
    };
    return api;
  }

  const exported = {
    DB_NAME,
    DB_VERSION,
    SYSTEM_LABELS,
    createStorageAdapter,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.CasaProjectStorage = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
