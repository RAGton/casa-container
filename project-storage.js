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
  const DEFAULT_OWNER_ID = 'local_default';
  const DEFAULT_OWNER_NAME = 'Workspace Principal';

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

  function generateOwnerId() {
    const ts = Date.now().toString(36);
    const rnd = Math.random().toString(36).slice(2, 8);
    return `usr_${ts}_${rnd}`;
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
    const CasaQuantityEngineRef = d.CasaQuantityEngine || root.CasaQuantityEngine;
    const CasaCostEngineRef = d.CasaCostEngine || root.CasaCostEngine;
    const CasaComponentRegistryRef = d.CasaComponentRegistry || root.CasaComponentRegistry;
    const CasaAssemblyEngineRef = d.CasaAssemblyEngine || root.CasaAssemblyEngine;

    let cachedComponentRegistry = d.componentRegistry || null;
    let cachedAssemblyEngine = d.assemblyEngine || null;

    function getEngineeringDeps() {
      if (!cachedComponentRegistry && CasaComponentRegistryRef && typeof CasaComponentRegistryRef.ComponentRegistry === 'function') {
        cachedComponentRegistry = new CasaComponentRegistryRef.ComponentRegistry();
      }
      if (!cachedAssemblyEngine && CasaAssemblyEngineRef && typeof CasaAssemblyEngineRef.AssemblyEngine === 'function') {
        cachedAssemblyEngine = new CasaAssemblyEngineRef.AssemblyEngine({ componentRegistry: cachedComponentRegistry });
      }
      return {
        componentRegistry: cachedComponentRegistry,
        assemblyEngine: cachedAssemblyEngine,
      };
    }

    let db = null;
    let useFallback = false;
    let memoryProjects = {};
    let memoryMeta = {};
    let initialized = false;

    function getCurrentOwnerId() {
      return typeof memoryMeta.activeOwnerId === 'string' && memoryMeta.activeOwnerId
        ? memoryMeta.activeOwnerId
        : DEFAULT_OWNER_ID;
    }

    function getProjectOwnerId(proj) {
      return proj && typeof proj.ownerId === 'string' && proj.ownerId
        ? proj.ownerId
        : DEFAULT_OWNER_ID;
    }

    function isOwnedByCurrent(proj) {
      return Boolean(proj) && getProjectOwnerId(proj) === getCurrentOwnerId();
    }

    function ensureOwnersState() {
      if (!Array.isArray(memoryMeta.owners)) {
        memoryMeta.owners = [];
      }
      const hasDefault = memoryMeta.owners.some((o) => o && o.id === DEFAULT_OWNER_ID);
      if (!hasDefault) {
        memoryMeta.owners.unshift({
          id: DEFAULT_OWNER_ID,
          name: DEFAULT_OWNER_NAME,
          createdAt: new Date().toISOString(),
        });
      }
      const activeId = memoryMeta.activeOwnerId;
      if (!activeId || !memoryMeta.owners.some((o) => o && o.id === activeId)) {
        memoryMeta.activeOwnerId = DEFAULT_OWNER_ID;
      }
      // Migração transparente: projetos legados sem ownerId pertencem ao perfil padrão
      for (const pid of Object.keys(memoryProjects)) {
        const proj = memoryProjects[pid];
        if (proj && (!proj.ownerId || typeof proj.ownerId !== 'string')) {
          proj.ownerId = DEFAULT_OWNER_ID;
        }
      }
    }

    function computeMetrics(data) {
      if (data && data.projectMode === 'free_cad') {
        if (!data.archModel || typeof data.archModel !== 'object') {
          return { areaM2: 0, budgetBRL: 0 };
        }
        let areaM2 = 0;
        let budgetBRL = 0;
        try {
          const levels = Array.isArray(data.archModel.levels) ? data.archModel.levels : [];
          let internalArea = 0;
          let totalArea = 0;
          let hasRoom = false;
          let hasExternal = false;
          for (const lvl of levels) {
            const rooms = (lvl && lvl.entities && Array.isArray(lvl.entities.rooms)) ? lvl.entities.rooms : [];
            for (const r of rooms) {
              if (!r) continue;
              hasRoom = true;
              const a = Number(r.floorArea) || 0;
              totalArea += a;
              if (r.isExternal) {
                hasExternal = true;
              } else {
                internalArea += a;
              }
            }
          }
          if (hasRoom) {
            areaM2 = Math.round((hasExternal ? internalArea : totalArea) * 100) / 100;
          } else if (CasaArchModelRef && typeof CasaArchModelRef.getProjectSummary === 'function') {
            const sum = CasaArchModelRef.getProjectSummary(data.archModel);
            areaM2 = Number(sum && sum.totalFloorArea) || 0;
          }

          if (
            CasaQuantityEngineRef &&
            typeof CasaQuantityEngineRef.calculateProjectQuantities === 'function' &&
            CasaCostEngineRef &&
            typeof CasaCostEngineRef.estimateProjectCost === 'function'
          ) {
            const engDeps = getEngineeringDeps();
            const qtyReport = CasaQuantityEngineRef.calculateProjectQuantities(data.archModel, engDeps);
            const bo = (data.budgetOptions && typeof data.budgetOptions === 'object') ? data.budgetOptions : {};
            const costReport = CasaCostEngineRef.estimateProjectCost(
              qtyReport,
              engDeps.componentRegistry,
              Object.assign({
                customPrices: data.customPrices || {},
                finishLevel: data.finishLevel || 'medio',
              }, bo)
            );
            if (costReport && Number.isFinite(Number(costReport.grandTotal))) {
              budgetBRL = Number(costReport.grandTotal);
            }
          }
        } catch (_) {
          // Mantém valores seguros (0) em caso de falha nos motores de engenharia
        }
        return { areaM2, budgetBRL };
      }

      let areaM2 = 80.49;
      let budgetBRL = 433725.45;
      try {
        if (CasaDataRef && typeof CasaDataRef.computeLayout === 'function') {
          const cfg = CasaDataRef.clampConfig((data && data.config) || CasaDataRef.DEFAULT_CONFIG);
          const layout = CasaDataRef.computeLayout(cfg);
          areaM2 = layout && layout.summary ? layout.summary.coveredInternalArea : areaM2;
          if (CasaBudgetRef && typeof CasaBudgetRef.computeBudget === 'function') {
            const footings = CasaDataRef.computeFootings(layout, (data && data.soilType) || 'medio');
            const budget = CasaBudgetRef.computeBudget(layout, footings, Object.assign({
              floorSystem: (data && data.floorSystem) || 'painel_wall',
              finishLevel: (data && data.finishLevel) || 'medio',
              customPrices: (data && data.customPrices) || {},
            }, (data && data.budgetOptions) || {}));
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

    function buildDefaultData(projectMode) {
      if (projectMode === 'free_cad') {
        return {
          projectMode: 'free_cad',
          archModel: null,
          nightMode: false,
          solarHour: 10.5,
          northDeg: 25,
          palette: {},
          finishLevel: 'medio',
          budgetOptions: {
            includeSite: true,
            includeFurniture: true,
            includeLabor: true,
          },
          customPrices: {},
          actualSpent: {},
          stageStatus: {},
          monthlyBudget: 15000,
          compras: { items: {} },
        };
      }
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
        compras: { items: {} },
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

      ensureOwnersState();
      initialized = true;
      await migrateLegacyV14IfEmpty();
      return api;
    }

    async function listOwners() {
      await init();
      ensureOwnersState();
      return cloneJson(memoryMeta.owners);
    }

    async function getActiveOwnerId() {
      await init();
      ensureOwnersState();
      return getCurrentOwnerId();
    }

    async function createOwner(name) {
      await init();
      ensureOwnersState();
      const cleanName = CasaSecurityRef
        ? CasaSecurityRef.sanitizeText(name, CasaSecurityRef.MAX_NAME_LEN)
        : String(name || '').trim().slice(0, 120);
      if (!cleanName) throw new Error('O nome do perfil não pode estar vazio.');

      const owner = {
        id: generateOwnerId(),
        name: cleanName,
        createdAt: new Date().toISOString(),
      };
      memoryMeta.owners.push(owner);
      await idbPut(STORE_META, { k: 'owners', v: cloneJson(memoryMeta.owners) });
      return cloneJson(owner);
    }

    async function setActiveOwner(ownerId) {
      await init();
      ensureOwnersState();
      const found = memoryMeta.owners.find((o) => o && o.id === ownerId);
      if (!found) throw new Error(`Perfil não encontrado: ${ownerId}`);
      memoryMeta.activeOwnerId = ownerId;
      await idbPut(STORE_META, { k: 'activeOwnerId', v: ownerId });
      return cloneJson(found);
    }

    async function deleteOwner(ownerId) {
      await init();
      ensureOwnersState();
      if (ownerId === DEFAULT_OWNER_ID) {
        throw new Error('Não é possível excluir o perfil padrão.');
      }
      const exists = memoryMeta.owners.some((o) => o && o.id === ownerId);
      if (!exists) return false;

      const ownedIds = Object.keys(memoryProjects).filter(
        (pid) => getProjectOwnerId(memoryProjects[pid]) === ownerId
      );
      for (const pid of ownedIds) {
        delete memoryProjects[pid];
        await idbDelete(STORE_PROJECTS, pid);
      }

      const apKey = `activeProjectId:${ownerId}`;
      if (memoryMeta[apKey] !== undefined) {
        delete memoryMeta[apKey];
        await idbDelete(STORE_META, apKey);
      }

      memoryMeta.owners = memoryMeta.owners.filter((o) => o && o.id !== ownerId);
      await idbPut(STORE_META, { k: 'owners', v: cloneJson(memoryMeta.owners) });

      if (memoryMeta.activeOwnerId === ownerId) {
        memoryMeta.activeOwnerId = DEFAULT_OWNER_ID;
        await idbPut(STORE_META, { k: 'activeOwnerId', v: DEFAULT_OWNER_ID });
      }
      return true;
    }

    async function listProjects(opts) {
      await init();
      const allOwners = Boolean(opts && opts.allOwners === true);
      const activeOwner = getCurrentOwnerId();
      return Object.values(memoryProjects)
        .filter((p) => allOwners || getProjectOwnerId(p) === activeOwner)
        .map((p) => cloneJson(p))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    }

    async function getProject(id) {
      await init();
      if (typeof id !== 'string' || !id.trim()) return null;
      const proj = memoryProjects[id];
      if (!proj || proj.id !== id || !isOwnedByCurrent(proj)) return null;
      return cloneJson(proj);
    }

    async function createProject(opts) {
      await init();
      const o = opts || {};
      const safeName = CasaSecurityRef
        ? (CasaSecurityRef.sanitizeText(o.name || 'Novo Projeto', CasaSecurityRef.MAX_NAME_LEN) || 'Novo Projeto')
        : String(o.name || 'Novo Projeto').slice(0, 120);
      const now = new Date().toISOString();
      const mode = (o.data && o.data.projectMode === 'free_cad') || o.projectMode === 'free_cad'
        ? 'free_cad'
        : 'parametric_v14';
      const baseData = buildDefaultData(mode);
      const mergedData = o.data ? Object.assign({}, baseData, cloneJson(o.data)) : baseData;
      if (o.data && o.data.budgetOptions && typeof o.data.budgetOptions === 'object') {
        mergedData.budgetOptions = Object.assign({}, baseData.budgetOptions, cloneJson(o.data.budgetOptions));
      }
      if (!mergedData.compras || typeof mergedData.compras !== 'object') {
        mergedData.compras = { items: {} };
      } else if (!mergedData.compras.items || typeof mergedData.compras.items !== 'object') {
        mergedData.compras.items = {};
      }
      if (mode === 'free_cad') {
        mergedData.projectMode = 'free_cad';
        delete mergedData.config;
      }

      const metrics = computeMetrics(mergedData);
      const sys = o.constructionSystem && SYSTEM_LABELS[o.constructionSystem]
        ? o.constructionSystem
        : 'container_steel_frame';

      const project = {
        schemaVersion: '2.0.0',
        id: generateId(),
        ownerId: getCurrentOwnerId(),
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
      if (typeof id !== 'string' || !id.trim()) throw new Error('ID de projeto inválido.');
      const existing = memoryProjects[id];
      if (!existing || existing.id !== id || !isOwnedByCurrent(existing)) throw new Error(`Projeto não encontrado: ${id}`);

      const updated = cloneJson(existing);
      updated.ownerId = getProjectOwnerId(existing);
      if (dataPatch && typeof dataPatch === 'object') {
        const existingIsFree = existing.data && existing.data.projectMode === 'free_cad';
        if (existingIsFree && dataPatch.projectMode && dataPatch.projectMode !== 'free_cad') {
          throw new Error(`Proteção de identidade: recusa sobrescrever projeto free_cad (${id}) com modo ${dataPatch.projectMode}.`);
        }
        updated.data = Object.assign({}, updated.data, cloneJson(dataPatch));
        if (updated.data.projectMode === 'free_cad') {
          delete updated.data.config;
        }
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
      if (!source || !isOwnedByCurrent(source)) throw new Error(`Projeto não encontrado: ${id}`);
      return createProject({
        name: `${source.name} (Cópia)`,
        constructionSystem: source.constructionSystem,
        data: cloneJson(source.data),
      });
    }

    async function deleteProject(id) {
      await init();
      const existing = memoryProjects[id];
      if (!existing || !isOwnedByCurrent(existing)) return false;
      delete memoryProjects[id];
      await idbDelete(STORE_PROJECTS, id);
      if ((await getActiveProjectId()) === id) {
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
        data: cloneJson(proj.data),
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
      const ownerId = getCurrentOwnerId();
      const key = `activeProjectId:${ownerId}`;
      let id = memoryMeta[key];
      if ((id === undefined || id === null) && ownerId === DEFAULT_OWNER_ID) {
        id = memoryMeta.activeProjectId;
      }
      if (!id || typeof id !== 'string') return null;
      const proj = memoryProjects[id];
      if (!proj || proj.id !== id || getProjectOwnerId(proj) !== ownerId) return null;
      return id;
    }

    async function setActiveProjectId(id) {
      await init();
      const ownerId = getCurrentOwnerId();
      const key = `activeProjectId:${ownerId}`;
      if (id === null || id === undefined) {
        delete memoryMeta[key];
        await idbDelete(STORE_META, key);
        if (ownerId === DEFAULT_OWNER_ID && memoryMeta.activeProjectId !== undefined) {
          delete memoryMeta.activeProjectId;
          await idbDelete(STORE_META, 'activeProjectId');
        }
      } else {
        const proj = memoryProjects[id];
        if (!proj || proj.id !== id || getProjectOwnerId(proj) !== ownerId) {
          throw new Error(`Projeto inexistente ou não pertence ao perfil ativo: ${id}`);
        }
        memoryMeta[key] = id;
        await idbPut(STORE_META, { k: key, v: id });
      }
    }

    const api = {
      init,
      listOwners,
      getActiveOwnerId,
      createOwner,
      setActiveOwner,
      deleteOwner,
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
    DEFAULT_OWNER_ID,
    DEFAULT_OWNER_NAME,
    SYSTEM_LABELS,
    createStorageAdapter,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.CasaProjectStorage = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
