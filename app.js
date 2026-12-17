/**
 * Controlador principal: Planta 2D, Terreno 50x10m, Obra 3D (Three.js PBR + 10 Fases), Engenharia & Gestão Financeira
 */
import { Renderer3D } from './renderer3d.js?v=31';

(function () {
  'use strict';

  const STORAGE_KEY = 'casa_container_v14';
  const esc = (v) => (typeof CasaSecurity !== 'undefined' ? CasaSecurity.escapeHtml(v) : String(v == null ? '' : v));
  const selectionManager = typeof CasaSelectionManager !== 'undefined' ? CasaSelectionManager.createSelectionManager() : null;
  const snapEngine = typeof CasaSnapEngine !== 'undefined' ? CasaSnapEngine.createSnapEngine() : null;
  const commandManager = typeof CasaCommandManager !== 'undefined'
    ? CasaCommandManager.createCommandManager({ maxHistory: 50, onStateChanged: () => updateHistoryButtons() })
    : null;
  const projectStorage = typeof CasaProjectStorage !== 'undefined'
    ? CasaProjectStorage.createStorageAdapter({
        CasaData,
        CasaBudget,
        CasaSecurity,
        CasaArchModel,
        CasaQuantityEngine: typeof CasaQuantityEngine !== 'undefined' ? CasaQuantityEngine : null,
        CasaCostEngine: typeof CasaCostEngine !== 'undefined' ? CasaCostEngine : null,
        CasaAssemblyEngine: typeof CasaAssemblyEngine !== 'undefined' ? CasaAssemblyEngine : null,
        CasaComponentRegistry: typeof CasaComponentRegistry !== 'undefined' ? CasaComponentRegistry : null,
      })
    : null;

  // ================= PALETA DE CORES EM TEMPO REAL =================
  const PALETTE_KEYS = [
    { key: 'container', label: 'Contêiner' },
    { key: 'telhado', label: 'Telha' },
    { key: 'estrutura', label: 'Estrutura' },
    { key: 'gesso', label: 'Gesso' },
    { key: 'paredeSF', label: 'Parede SF' },
    { key: 'piso', label: 'Piso' },
  ];

  const PALETTE_PRESETS = [
    { id: 'areia', label: 'Areia/Grafite', colors: { container: '#cdc1a8', telhado: '#e9ecef', estrutura: '#1e242c', gesso: '#f4f1ea', paredeSF: '#e9e6df', piso: '#e6e1d7' } },
    { id: 'salvia', label: 'Verde Sálvia', colors: { container: '#b7c4b0', telhado: '#f1f3ef', estrutura: '#22302a', gesso: '#e8efe6', paredeSF: '#dfe7dd', piso: '#e2e8de' } },
    { id: 'terracota', label: 'Terracota', colors: { container: '#c98f6d', telhado: '#f6efe9', estrutura: '#33241d', gesso: '#f3e7dd', paredeSF: '#ecdbcd', piso: '#eee0d3' } },
    { id: 'petroleo', label: 'Azul Petróleo', colors: { container: '#8fa8b5', telhado: '#eef3f6', estrutura: '#1b2b33', gesso: '#e3edf2', paredeSF: '#d8e5ec', piso: '#dde6ea' } },
    { id: 'grafite', label: 'Grafite', colors: { container: '#6f7680', telhado: '#dfe3e6', estrutura: '#14181d', gesso: '#dfe2e6', paredeSF: '#d5d9de', piso: '#d9dde2' } },
    { id: 'offwhite', label: 'Off-white', colors: { container: '#e3ddd2', telhado: '#fbfbfa', estrutura: '#2a2e33', gesso: '#faf8f4', paredeSF: '#f6f4ef', piso: '#f2efe9' } },
  ];

  const PALETTE_DEFAULT = Object.assign({}, PALETTE_PRESETS[0].colors);


  const state = {
    config: Object.assign({}, CasaData.DEFAULT_CONFIG),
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
    priceBaseVersion: (typeof CasaBudget !== 'undefined' && CasaBudget.PRICE_BASE ? CasaBudget.PRICE_BASE.version : 'base-1'),
    constructionStage: 10,
    layout: null,
    footings: null,
    budget: null,
    furniture: [],
    customFurniture: false,
    lotHydraulics: true,
    lotElectrical: true,
    layers: {
      mobiliario: true,
      cotas: true,
      paisagismo: true,
      sapatas: false,
      circulacao: false,
      hidraulica: true,
      eletrica: true,
    },
    nightMode: false,
    roomLights: {},
    selectedRoomId: 'sala',
    selectedLotZone: null,
    selectedFurnId: null,
    editFurnMode: false,
    measureMode: false,
    activeView: 'dashboard',
    activeProjectId: null,
    activeProjectName: 'Arquiteto Virtual AI',
    projectMode: 'parametric_v14',
    archModel: null,
    activeTool: 'select',
    selectionManager,
    snapEngine,
    cutaway: false,
    plumbingOnly: false,
    electricalOnly: false,
    firstPerson: false,
    showOutlets3D: true,
    xrayAssemblyWallId: null,
    wallLaborRatePerM2: 55,
    wallCreateMode: 'two_points',
    wallDraftProps: {
      wallCreateMode: 'two_points',
      thickness: 0.15,
      height: 2.9,
      elevation: 0,
      alignment: 'center',
      constructionSystemId: 'alvenaria',
      materialId: 'reboco',
      offsetM: 1.0,
      lengthM: null,
      angleDeg: null,
    },
    solarHour: 10.5,
    northDeg: 0,
    stageStatus: {},
    actualSpent: {},
    monthlyBudget: 15000,
    palette: Object.assign({}, PALETTE_DEFAULT),
  };

  let playTimer = null;
  let pendingBeforeSnapshot = null;

  function takeSnapshot() {
    return JSON.stringify({
      config: state.config,
      soilType: state.soilType,
      floorSystem: state.floorSystem,
      finishLevel: state.finishLevel,
      budgetOptions: state.budgetOptions,
      customPrices: state.customPrices,
      customFurniture: state.customFurniture,
      furniture: state.customFurniture ? state.furniture : null,
      stageStatus: state.stageStatus,
      actualSpent: state.actualSpent,
      monthlyBudget: state.monthlyBudget,
    });
  }

  function applySnapshot(jsonStr) {
    const p = JSON.parse(jsonStr);
    if (p.config) state.config = CasaData.clampConfig(p.config);
    if (p.soilType) state.soilType = p.soilType;
    if (p.floorSystem) state.floorSystem = p.floorSystem;
    if (p.finishLevel) state.finishLevel = p.finishLevel;
    if (p.budgetOptions) Object.assign(state.budgetOptions, p.budgetOptions);
    if (p.customPrices) state.customPrices = p.customPrices;
    migratePriceBase(p.priceBaseVersion);
    state.customFurniture = Boolean(p.customFurniture);
    if (Array.isArray(p.furniture) && state.customFurniture) state.furniture = p.furniture;
    state.stageStatus = p.stageStatus || {};
    state.actualSpent = p.actualSpent || {};
    state.monthlyBudget = Math.max(1000, Number(p.monthlyBudget) || 15000);
    recompute(true);
    updateHistoryButtons();
  }

  function pushHistory() {
    pendingBeforeSnapshot = takeSnapshot();
  }

  function commitPendingLegacyHistory() {
    if (!pendingBeforeSnapshot || !commandManager) return;
    const beforeSnap = pendingBeforeSnapshot;
    pendingBeforeSnapshot = null;
    const afterSnap = takeSnapshot();
    let initialized = false;
    commandManager.execute({
      type: 'legacy_snapshot',
      description: 'Alteração v14',
      execute() {
        if (initialized) applySnapshot(afterSnap);
        initialized = true;
      },
      undo() {
        applySnapshot(beforeSnap);
      },
    });
  }

  function undo() {
    if (!commandManager || !commandManager.canUndo()) return;
    commandManager.undo();
    if (state.projectMode === 'free_cad') recompute(true);
  }

  function redo() {
    if (!commandManager || !commandManager.canRedo()) return;
    commandManager.redo();
    if (state.projectMode === 'free_cad') recompute(true);
  }

  function updateHistoryButtons() {
    if (els && els.btnUndo) els.btnUndo.disabled = !(commandManager && commandManager.canUndo());
    if (els && els.btnRedo) els.btnRedo.disabled = !(commandManager && commandManager.canRedo());
  }

  function fmtM(v) {
    return v.toFixed(2).replace('.', ',') + ' m';
  }

  function fmtArea(v) {
    return v.toFixed(2).replace('.', ',') + ' m²';
  }

  function fmtBRL(v) {
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  }

  // Descarta preços customizados salvos antes da última base regional (evita valor antigo na tela)
  function migratePriceBase(savedVersion) {
    const base = (typeof CasaBudget !== 'undefined' && CasaBudget.PRICE_BASE) || null;
    if (!base) return false;
    if (savedVersion === base.version) return false;
    let changed = false;
    for (const key of base.rebasedKeys) {
      if (Object.prototype.hasOwnProperty.call(state.customPrices, key)) {
        delete state.customPrices[key];
        changed = true;
      }
    }
    state.priceBaseVersion = base.version;
    return changed;
  }

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.config) state.config = CasaData.clampConfig(parsed.config);
      if (parsed.soilType && CasaData.SOIL_TYPES[parsed.soilType]) state.soilType = parsed.soilType;
      if (parsed.floorSystem && CasaData.FLOOR_SYSTEMS[parsed.floorSystem]) state.floorSystem = parsed.floorSystem;
      if (parsed.finishLevel && CasaBudget.FINISH_MULTIPLIERS[parsed.finishLevel]) state.finishLevel = parsed.finishLevel;
      if (parsed.budgetOptions) Object.assign(state.budgetOptions, parsed.budgetOptions);
      if (parsed.customPrices) state.customPrices = parsed.customPrices;
      migratePriceBase(parsed.priceBaseVersion);
      if (parsed.constructionStage) state.constructionStage = Math.max(1, Math.min(10, parsed.constructionStage));
      if (parsed.layers) Object.assign(state.layers, parsed.layers);
      if (typeof parsed.nightMode === 'boolean') state.nightMode = parsed.nightMode;
      if (parsed.roomLights) state.roomLights = parsed.roomLights;
      if (parsed.stageStatus) state.stageStatus = parsed.stageStatus;
      if (parsed.actualSpent) state.actualSpent = parsed.actualSpent;
      if (parsed.monthlyBudget) state.monthlyBudget = Math.max(1000, Number(parsed.monthlyBudget) || 15000);
      if (typeof parsed.solarHour === 'number') state.solarHour = parsed.solarHour;
      if (typeof parsed.northDeg === 'number') state.northDeg = parsed.northDeg;
      if (parsed.palette) Object.assign(state.palette, parsed.palette);
      if (Array.isArray(parsed.furniture) && parsed.customFurniture) {
        state.furniture = parsed.furniture;
        state.customFurniture = true;
      }
    } catch (_) {
      // Ignora storage inválido
    }
  }

  let saveProjectTimer = null;
  let pendingSaveProjectId = null;
  let pendingSavePayload = null;
  let projectSaveChain = Promise.resolve();

  function setSaveStatus(text, isSaving) {
    if (!els || !els.saveStatusIndicator) return;
    els.saveStatusIndicator.textContent = text;
    els.saveStatusIndicator.classList.toggle('saving', Boolean(isSaving));
  }

  function buildPersistableData() {
    const isFree = state.projectMode === 'free_cad';
    const out = {
      soilType: state.soilType,
      floorSystem: state.floorSystem,
      finishLevel: state.finishLevel,
      budgetOptions: state.budgetOptions,
      customPrices: state.customPrices,
      priceBaseVersion: state.priceBaseVersion,
      constructionStage: state.constructionStage,
      layers: state.layers,
      nightMode: state.nightMode,
      roomLights: state.roomLights,
      stageStatus: state.stageStatus,
      actualSpent: state.actualSpent,
      monthlyBudget: state.monthlyBudget,
      solarHour: state.solarHour,
      northDeg: state.northDeg,
      palette: state.palette,
      customFurniture: state.customFurniture,
      furniture: state.customFurniture ? state.furniture : null,
      projectMode: isFree ? 'free_cad' : 'parametric_v14',
      archModel: isFree ? state.archModel : null,
      compras: { items: JSON.parse(JSON.stringify(comprasEstado)) },
    };
    if (!isFree) {
      out.config = state.config;
    }
    return out;
  }

  // ===== Helpers de UI leve (toast) e motores de projeto genérico (free_cad) =====
  function showToast(msg, kind) {
    const t = document.getElementById('garcadToast');
    if (!t) { console.warn(msg); return; }
    t.textContent = msg;
    t.className = `garcad-toast${kind ? ' toast-' + kind : ''}`;
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(() => t.classList.add('hidden'), 4200);
  }

  function showConfirmDialog(opts) {
    const o = typeof opts === 'string' ? { message: opts } : (opts || {});
    const modal = document.getElementById('garcadDialogModal');
    const titleEl = document.getElementById('garcadDialogTitle');
    const msgEl = document.getElementById('garcadDialogMsg');
    const inpEl = document.getElementById('garcadDialogInput');
    const okBtn = document.getElementById('garcadDialogOk');
    const cancelBtn = document.getElementById('garcadDialogCancel');
    if (!modal || !okBtn || !cancelBtn) return Promise.resolve(false);

    return new Promise((resolve) => {
      if (titleEl) titleEl.textContent = o.title || 'Confirmar ação';
      if (msgEl) msgEl.textContent = o.message || '';
      if (inpEl) { inpEl.classList.add('hidden'); inpEl.value = ''; }
      okBtn.textContent = o.confirmText || 'Confirmar';
      modal.classList.remove('hidden');

      const cleanup = (result) => {
        modal.classList.add('hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      };
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };
      const onKey = (e) => { if (e.key === 'Escape') cleanup(false); else if (e.key === 'Enter') cleanup(true); };
      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      okBtn.focus();
    });
  }

  function showPromptDialog(opts) {
    const o = opts || {};
    const modal = document.getElementById('garcadDialogModal');
    const titleEl = document.getElementById('garcadDialogTitle');
    const msgEl = document.getElementById('garcadDialogMsg');
    const inpEl = document.getElementById('garcadDialogInput');
    const okBtn = document.getElementById('garcadDialogOk');
    const cancelBtn = document.getElementById('garcadDialogCancel');
    if (!modal || !inpEl || !okBtn || !cancelBtn) return Promise.resolve(null);

    return new Promise((resolve) => {
      if (titleEl) titleEl.textContent = o.title || 'Editar';
      if (msgEl) msgEl.textContent = o.message || '';
      inpEl.classList.remove('hidden');
      inpEl.value = o.defaultValue != null ? String(o.defaultValue) : '';
      okBtn.textContent = o.confirmText || 'Salvar';
      modal.classList.remove('hidden');

      const cleanup = (result) => {
        modal.classList.add('hidden');
        inpEl.classList.add('hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      };
      const onOk = () => cleanup(inpEl.value);
      const onCancel = () => cleanup(null);
      const onBackdrop = (e) => { if (e.target === modal) cleanup(null); };
      const onKey = (e) => { if (e.key === 'Escape') cleanup(null); else if (e.key === 'Enter') cleanup(inpEl.value); };
      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      inpEl.focus();
      inpEl.select();
    });
  }

  function slugName(s) {
    return String(s || 'projeto').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'projeto';
  }

  function computeArchDerived() {
    state.projectQuantities = null;
    state.archBudget = null;
    if (state.projectMode !== 'free_cad' || !state.archModel) return;
    if (typeof CasaQuantityEngine === 'undefined' || typeof CasaCostEngine === 'undefined') return;
    try {
      state.projectQuantities = CasaQuantityEngine.calculateProjectQuantities(state.archModel, {
        componentRegistry,
        assemblyEngine,
        archModelApi: typeof CasaArchModel !== 'undefined' ? CasaArchModel : null,
      });
      const bo = state.budgetOptions || {};
      state.archBudget = CasaCostEngine.estimateProjectCost(state.projectQuantities, componentRegistry, {
        customPrices: state.customPrices,
        finishLevel: state.finishLevel,
        includeLabor: bo.includeLabor !== false,
        includeSite: bo.includeSite !== false,
        includeFurniture: bo.includeFurniture !== false,
      });
    } catch (err) {
      console.error('Falha ao calcular quantitativos do projeto', err);
    }
  }

  async function flushPendingSave() {
    if (saveProjectTimer) {
      clearTimeout(saveProjectTimer);
      saveProjectTimer = null;
    }
    if (projectStorage && pendingSaveProjectId && pendingSavePayload) {
      const targetId = pendingSaveProjectId;
      const payload = pendingSavePayload;
      pendingSaveProjectId = null;
      pendingSavePayload = null;
      projectSaveChain = projectSaveChain.then(async () => {
        try {
          await projectStorage.updateProject(targetId, payload);
          setSaveStatus('Salvo', false);
        } catch (err) {
          console.error('Erro ao persistir projeto', targetId, err);
          setSaveStatus('Erro ao salvar', true);
        }
      });
    }
    await projectSaveChain;
  }

  function savePersisted() {
    commitPendingLegacyHistory();
    const payload = buildPersistableData();
    // Chave legada global só é usada quando ProjectStorage não existe
    if (!projectStorage) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (_) {}
      return;
    }

    if (state.activeProjectId) {
      setSaveStatus('Salvando...', true);
      if (saveProjectTimer) clearTimeout(saveProjectTimer);
      pendingSaveProjectId = state.activeProjectId;
      pendingSavePayload = payload;
      saveProjectTimer = setTimeout(() => {
        saveProjectTimer = null;
        flushPendingSave();
      }, 150);
    }
  }

  const els = {
    viewDashboard: document.getElementById('viewDashboard'),
    projectsGrid: document.getElementById('projectsGrid'),
    dashboardFeedback: document.getElementById('dashboardFeedback'),
    btnDashNewEmpty: document.getElementById('btnDashNewEmpty'),
    btnDashNewFromTemplate: document.getElementById('btnDashNewFromTemplate'),
    btnDashImport: document.getElementById('btnDashImport'),
    projectCreateModal: document.getElementById('projectCreateModal'),
    btnCloseCreateModal: document.getElementById('btnCloseCreateModal'),
    btnCreateModeEmpty: document.getElementById('btnCreateModeEmpty'),
    btnCreateModeTemplate: document.getElementById('btnCreateModeTemplate'),
    templateGallerySection: document.getElementById('templateGallerySection'),
    templateGallery: document.getElementById('templateGallery'),
    projectCreateForm: document.getElementById('projectCreateForm'),
    createProjName: document.getElementById('createProjName'),
    createProjUnits: document.getElementById('createProjUnits'),
    createStreetField: document.getElementById('createStreetField'),
    createStreetOrient: document.getElementById('createStreetOrient'),
    createUseSiteToggle: document.getElementById('createUseSiteToggle'),
    createUseSiteCheckbox: document.getElementById('createUseSiteCheckbox'),
    createLotFields: document.getElementById('createLotFields'),
    createLotWidth: document.getElementById('createLotWidth'),
    createLotLength: document.getElementById('createLotLength'),
    createPlaceX: document.getElementById('createPlaceX'),
    createPlaceY: document.getElementById('createPlaceY'),
    createPlaceRot: document.getElementById('createPlaceRot'),
    createProjError: document.getElementById('createProjError'),
    btnCancelCreateProj: document.getElementById('btnCancelCreateProj'),
    siteParamsPanel: document.getElementById('siteParamsPanel'),
    siteEmptyBox: document.getElementById('siteEmptyBox'),
    siteActiveBox: document.getElementById('siteActiveBox'),
    btnRemoveSite: document.getElementById('btnRemoveSite'),
    siteInitW: document.getElementById('siteInitW'),
    siteInitL: document.getElementById('siteInitL'),
    btnEnableSite: document.getElementById('btnEnableSite'),
    siteLotW: document.getElementById('siteLotW'),
    siteLotL: document.getElementById('siteLotL'),
    siteStreetOrient: document.getElementById('siteStreetOrient'),
    sitePlaceX: document.getElementById('sitePlaceX'),
    sitePlaceY: document.getElementById('sitePlaceY'),
    sitePlaceRot: document.getElementById('sitePlaceRot'),
    btnApplySite: document.getElementById('btnApplySite'),
    siteSetbacksSummary: document.getElementById('siteSetbacksSummary'),
    btnAddExtSidewalk: document.getElementById('btnAddExtSidewalk'),
    btnAddExtGarage: document.getElementById('btnAddExtGarage'),
    btnAddExtGarden: document.getElementById('btnAddExtGarden'),
    siteElementsList: document.getElementById('siteElementsList'),
    btnBackToProjects: document.getElementById('btnBackToProjects'),
    activeProjectName: document.getElementById('activeProjectName'),
    brandSubtitle: document.getElementById('brandSubtitle'),
    saveStatusIndicator: document.getElementById('saveStatusIndicator'),
    canvas2dHost: document.getElementById('canvas2dHost'),
    lot2dHost: document.getElementById('lot2dHost'),
    canvas3d: document.getElementById('canvas3d'),
    engineeringHost: document.getElementById('engineeringHost'),
    budgetHost: document.getElementById('budgetHost'),
    comprasHost: document.getElementById('comprasHost'),
    kpiInternal: document.getElementById('kpiInternal'),
    kpiDeck: document.getElementById('kpiDeck'),
    kpiBudget: document.getElementById('kpiBudget'),
    kpiBudgetBox: document.getElementById('kpiBudgetBox'),
    warningsBox: document.getElementById('warningsBox'),
    roomInspector: document.getElementById('roomInspector'),
    furniturePanel: document.getElementById('furniturePanel'),
    selectedFurnBox: document.getElementById('selectedFurnBox'),
    furnitureCatalog: document.getElementById('furnitureCatalog'),
    modeBanner: document.getElementById('modeBanner'),
    sidebar: document.getElementById('sidebar'),
    stagePills: document.getElementById('stagePills'),
    stageDetails: document.getElementById('stageDetails'),
    btnUndo: document.getElementById('btnUndo'),
    btnRedo: document.getElementById('btnRedo'),
    btnNight: document.getElementById('btnNight'),
    btnEditFurn: document.getElementById('btnEditFurn'),
    btnMeasure: document.getElementById('btnMeasure'),
    btnSaveJson: document.getElementById('btnSaveJson'),
    btnLoadJson: document.getElementById('btnLoadJson'),
    inpLoadJson: document.getElementById('inpLoadJson'),
    btnExportSvg: document.getElementById('btnExportSvg'),
    btnDossierPdf: document.getElementById('btnDossierPdf'),
    btnToggleSidebar: document.getElementById('btnToggleSidebar'),
    btnZoomIn: document.getElementById('btnZoomIn'),
    btnZoomOut: document.getElementById('btnZoomOut'),
    btnZoomReset: document.getElementById('btnZoomReset'),
    btnLotZoomIn: document.getElementById('btnLotZoomIn'),
    btnLotZoomOut: document.getElementById('btnLotZoomOut'),
    btnLotZoomReset: document.getElementById('btnLotZoomReset'),
    btnLotHydra: document.getElementById('btnLotHydra'),
    btnLotElec: document.getElementById('btnLotElec'),
    btnResetConfig: document.getElementById('btnResetConfig'),
    btnResetFurn: document.getElementById('btnResetFurn'),
    btnToggleRoof: document.getElementById('btnToggleRoof'),
    btnFirstPerson: document.getElementById('btnFirstPerson'),
    btnExitFp: document.getElementById('btnExitFp'),
    btnPlumbingOnly: document.getElementById('btnPlumbingOnly'),
    btnElectricalOnly: document.getElementById('btnElectricalOnly'),
    btnShowOutlets: document.getElementById('btnShowOutlets'),
    btnSnap3d: document.getElementById('btnSnap3d'),
    plumbingLegend3d: document.getElementById('plumbingLegend3d'),
    electricalLegend3d: document.getElementById('electricalLegend3d'),
    fpHint3d: document.getElementById('fpHint3d'),
    tooltip3d: document.getElementById('tooltip3d'),
    slSolarHour: document.getElementById('slSolarHour'),
    slNorthDeg: document.getElementById('slNorthDeg'),
    valSolarReadout: document.getElementById('valSolarReadout'),
    dossierModal: document.getElementById('dossierModal'),
    dossierContent: document.getElementById('dossierContent'),
    btnPrintDossier: document.getElementById('btnPrintDossier'),
    btnCloseDossier: document.getElementById('btnCloseDossier'),
    btnStagePrev: document.getElementById('btnStagePrev'),
    btnStageNext: document.getElementById('btnStageNext'),
    btnStagePlay: document.getElementById('btnStagePlay'),
    slLeftQuarto: document.getElementById('slLeftQuarto'),
    slLeftBanho: document.getElementById('slLeftBanho'),
    slLeftCloset: document.getElementById('slLeftCloset'),
    slRightCozinha: document.getElementById('slRightCozinha'),
    slRightDespensa: document.getElementById('slRightDespensa'),
    slRightBanho: document.getElementById('slRightBanho'),
    valLeftQuarto: document.getElementById('valLeftQuarto'),
    valLeftBanho: document.getElementById('valLeftBanho'),
    valLeftCloset: document.getElementById('valLeftCloset'),
    valLeftEscritorio: document.getElementById('valLeftEscritorio'),
    valRightCozinha: document.getElementById('valRightCozinha'),
    valRightDespensa: document.getElementById('valRightDespensa'),
    valRightBanho: document.getElementById('valRightBanho'),
    valRightVisitas: document.getElementById('valRightVisitas'),
    palettePanel3d: document.getElementById('palettePanel3d'),
    paletteBody3d: document.getElementById('paletteBody3d'),
    paletteSwatches: document.getElementById('paletteSwatches'),
    palettePresets: document.getElementById('palettePresets'),
    btnPaletteToggle: document.getElementById('btnPaletteToggle'),
    btnPaletteReset: document.getElementById('btnPaletteReset'),
  };

  function fmtHudMeters(val) {
    const n = Number(val);
    return (Number.isFinite(n) ? n : 0).toFixed(3).replace('.', ',');
  }

  function syncSnapButtonUi() {
    const btn = document.getElementById('btnToggleSnap');
    const enabled = snapEngine && typeof snapEngine.isEnabled === 'function' ? snapEngine.isEnabled() : Boolean(snapEngine);
    if (btn) {
      btn.classList.toggle('active', enabled);
      btn.textContent = enabled ? 'Snap: ON' : 'Snap: OFF';
      btn.setAttribute('aria-pressed', String(enabled));
    }
    const badge = document.getElementById('cadHudSnapType');
    if (badge && !enabled) {
      badge.textContent = 'Livre';
    }
  }

  function toggleCadSnap() {
    if (!snapEngine || typeof snapEngine.setMasterEnabled !== 'function') return;
    snapEngine.setMasterEnabled(!snapEngine.isEnabled());
    syncSnapButtonUi();
    if (r2d) r2d.render();
    showToast(snapEngine.isEnabled() ? 'Snap ativado' : 'Snap desativado (precisão livre)');
  }

  const r2d = new Renderer2D(els.canvas2dHost, {
    onPointerHud(info) {
      const coordsEl = document.getElementById('cadHudCoords');
      const drawEl = document.getElementById('cadHudDraw');
      const typeEl = document.getElementById('cadHudSnapType');
      if (!info) return;
      if (coordsEl) {
        coordsEl.textContent = `X: ${fmtHudMeters(info.x)} m · Y: ${fmtHudMeters(info.y)} m`;
      }
      if (typeEl) {
        if (!info.snapEnabled) {
          typeEl.textContent = 'Livre';
        } else if (info.snapped && info.snapLabel) {
          typeEl.textContent = info.snapLabel;
        } else {
          typeEl.textContent = 'Livre';
        }
      }
      if (drawEl) {
        if (info.drawing && Number.isFinite(info.distance)) {
          const ang = Number.isFinite(info.angleDeg) ? info.angleDeg.toFixed(1).replace('.', ',') : '0,0';
          drawEl.textContent = `Dist: ${fmtHudMeters(info.distance)} m · ΔX: ${fmtHudMeters(info.dx)} · ΔY: ${fmtHudMeters(info.dy)} · ${ang}°`;
          drawEl.classList.remove('hidden');
        } else {
          drawEl.classList.add('hidden');
          drawEl.textContent = '';
        }
      }
    },
    onSelectEntity(type, id) {
      if (state.projectMode !== 'free_cad' || !selectionManager) return;
      if (!type || !id) {
        selectionManager.clear();
      } else {
        const lvl = state.archModel && state.archModel.levels && state.archModel.levels[0];
        selectionManager.select({
          entityType: type,
          entityId: id,
          levelId: type === 'site_element' ? 'site' : (lvl ? lvl.id : 'lvl_terreo'),
        }, false);
      }
      renderInspector();
    },
    onSelectRoom(roomId) {
      state.selectedRoomId = roomId;
      state.selectedLotZone = null;
      renderInspector();
    },
    onSelectFurniture(furnId) {
      state.selectedFurnId = furnId;
      renderSelectedFurnBox();
    },
    onFurnitureChanged() {
      pushHistory();
      state.customFurniture = true;
      savePersisted();
      if (state.activeView === '3d') r3d.setState(state);
    },
    onCadAction(action) {
      if (!state.archModel || !commandManager || typeof CasaCommandManager === 'undefined') return;
      const lvlId = state.archModel.levels[0] ? state.archModel.levels[0].id : 'lvl_terreo';
      const dp = state.wallDraftProps || {};
      const wallThick = Math.max(0.05, Number(action.thickness ?? dp.thickness ?? document.getElementById('inpCadWallThick')?.value) || 0.15);
      const wallHeight = Math.max(0.5, Number(action.height ?? dp.height ?? document.getElementById('inpCadWallHeight')?.value) || 2.90);
      const wallElev = Number.isFinite(Number(action.elevation ?? dp.elevation)) ? Number(action.elevation ?? dp.elevation) : 0;
      const wallAlign = action.alignment || dp.alignment || 'center';
      const wallSystem = action.constructionSystemId || dp.constructionSystemId || 'alvenaria';
      const wallMat = action.materialId || dp.materialId || '';
      const openWidth = Math.max(0.40, Number(document.getElementById('inpCadOpenWidth')?.value) || 0.90);
      const openSill = Math.max(0, Number(document.getElementById('inpCadOpenSill')?.value) || 1.00);
      const wgRef = typeof CasaWallGeometry !== 'undefined' ? CasaWallGeometry : null;

      try {
        let cmd = null;
        if (action.type === 'add_wall') {
          cmd = CasaCommandManager.createAddWallCommand(state.archModel, lvlId, {
            start: action.start,
            end: action.end,
            thickness: wallThick,
            height: wallHeight,
            elevation: wallElev,
            alignment: wallAlign,
            constructionSystemId: wallSystem,
            materialId: wallMat,
          }, CasaArchModel);
        } else if (action.type === 'add_walls_batch') {
          const list = Array.isArray(action.walls) ? action.walls : [];
          if (list.length === 0) return;
          const cmds = list.map((wSpec) => CasaCommandManager.createAddWallCommand(state.archModel, lvlId, {
            start: wSpec.start,
            end: wSpec.end,
            thickness: Math.max(0.05, Number(wSpec.thickness ?? wallThick) || 0.15),
            height: Math.max(0.5, Number(wSpec.height ?? wallHeight) || 2.90),
            elevation: Number.isFinite(Number(wSpec.elevation)) ? Number(wSpec.elevation) : wallElev,
            alignment: wSpec.alignment || wallAlign,
            constructionSystemId: wSpec.constructionSystemId || wallSystem,
            materialId: wSpec.materialId || wallMat,
          }, CasaArchModel));
          commandManager.runTransaction(cmds, { description: action.description || `Criar ${cmds.length} paredes` });
          recompute(true);
          return;
        } else if (action.type === 'move_selected') {
          const delta = action.delta || { dx: action.dx, dy: action.dy };
          cmd = CasaCommandManager.createMoveEntityCommand(state.archModel, selectionManager, delta);
        } else if (action.type === 'split_wall') {
          cmd = CasaCommandManager.createSplitWallCommand(
            state.archModel,
            lvlId,
            action.wallId,
            action.point,
            CasaArchModel,
            wgRef
          );
        } else if (action.type === 'trim_extend_wall') {
          cmd = CasaCommandManager.createTrimExtendWallCommand(
            state.archModel,
            lvlId,
            action.targetWallId,
            action.boundaryWallId,
            action.clickPoint,
            action.mode || 'trim',
            CasaArchModel,
            wgRef
          );
        } else if (action.type === 'add_room') {
          const valid = CasaArchModel.isValidPolygon(action.boundary);
          if (!valid.ok) {
            showToast(valid.error, 'warn');
            return;
          }
          const count = (state.archModel.levels[0]?.entities.rooms.length || 0) + 1;
          const roomPrefix = (document.getElementById('inpCadRoomPrefix')?.value || '').trim() || 'Cômodo';
          cmd = CasaCommandManager.createAddRoomCommand(state.archModel, lvlId, {
            name: `${roomPrefix} ${count}`,
            boundary: action.boundary,
          }, CasaArchModel);
        } else if (action.type === 'add_opening') {
          const isWin = action.openingType === 'window';
          const doorHeight = Math.max(1.80, Number(document.getElementById('inpCadDoorHeight')?.value) || 2.10);
          const winHeight = Math.max(0.40, Number(document.getElementById('inpCadWinHeight')?.value) || 1.10);
          cmd = CasaCommandManager.createAddOpeningCommand(state.archModel, lvlId, {
            type: isWin ? 'window' : 'door',
            hostWallId: action.hostWallId,
            position: action.position,
            width: isWin ? Math.max(0.60, openWidth) : openWidth,
            height: isWin ? winHeight : doorHeight,
            sillHeight: isWin ? openSill : 0,
            validatePlacement: true,
          }, CasaArchModel);
        }
        if (cmd) {
          commandManager.execute(cmd);
          recompute(true);
        }
      } catch (err) {
        showToast(err && err.message ? err.message : 'Operação CAD inválida.', 'error');
      }
    },
  });

  const lot2d = new Lot2DRenderer(els.lot2dHost, {
    onSelectLotZone(zone) {
      state.selectedLotZone = zone;
      renderInspector();
    },
  });

  const r3d = new Renderer3D(els.canvas3d, {
    onSelectEntity(type, id) {
      if (state.projectMode !== 'free_cad' || !selectionManager) return;
      if (!type || !id) { selectionManager.clear(); }
      else {
        const lvl = state.archModel && state.archModel.levels && state.archModel.levels[0];
        selectionManager.select({ entityType: type, entityId: id, levelId: type === 'site_element' ? 'site' : (lvl ? lvl.id : 'lvl_terreo') }, false);
      }
      renderInspector();
    },
    onHoverInfo(hit) {
      if (!hit || !els.tooltip3d) {
        if (els.tooltip3d) els.tooltip3d.classList.add('hidden');
        return;
      }
      els.tooltip3d.innerHTML = `<small>${esc(hit.meta.kind)}</small><strong>${esc(hit.meta.title)}</strong><span>${esc(hit.meta.detail)}</span>`;
      const x = Math.min(window.innerWidth - 255, hit.clientX + 14);
      const y = Math.min(window.innerHeight - 90, hit.clientY + 14);
      els.tooltip3d.style.left = `${x}px`;
      els.tooltip3d.style.top = `${y}px`;
      els.tooltip3d.classList.remove('hidden');
    },
    onExitFirstPerson() {
      state.firstPerson = false;
      els.btnFirstPerson.classList.remove('active');
      els.fpHint3d.classList.add('hidden');
    },
  });

  function recompute(preserveCustomFurniture, opts) {
    const skipSave = Boolean(opts && opts.skipSave);
    if (state.projectMode === 'free_cad') {
      state.layout = null;
      state.footings = null;
      state.budget = null;
      computeArchDerived();
      renderAll();
      if (!skipSave) savePersisted();
      return;
    }
    state.config = CasaData.clampConfig(state.config);
    state.layout = CasaData.computeLayout(state.config);
    state.footings = CasaData.computeFootings(state.layout, state.soilType);
    state.projectQuantities = null;
    state.archBudget = null;
    state.budget = CasaBudget.computeBudget(state.layout, state.footings, {
      floorSystem: state.floorSystem,
      finishLevel: state.finishLevel,
      includeWalls: state.budgetOptions.includeWalls,
      includeGarage: state.budgetOptions.includeGarage,
      includeLabor: state.budgetOptions.includeLabor,
      includeFurniture: state.budgetOptions.includeFurniture,
      includeAutomation: state.budgetOptions.includeAutomation,
      customPrices: state.customPrices,
    });

    if (!preserveCustomFurniture || !state.customFurniture) {
      state.furniture = state.layout.defaultFurniture.map((f) => Object.assign({}, f));
    }
    syncSliders();
    renderAll();
    if (typeof CasaArchModel !== 'undefined') {
      state.archModel = CasaArchModel.fromLegacyV14(state.layout, {
        projectId: state.activeProjectId || 'arch_v14',
        name: state.activeProjectName,
        palette: state.palette,
        furniture: state.furniture,
        footings: state.footings,
      });
    }
    if (!skipSave) savePersisted();
  }

  function syncSliders() {
    const c = state.config;
    els.slLeftQuarto.value = c.leftQuartoLen;
    els.slLeftBanho.value = c.leftBanheiroLen;
    els.slLeftCloset.value = c.leftClosetLen;
    els.slRightCozinha.value = c.rightCozinhaLen;
    els.slRightDespensa.value = c.rightDespensaLen;
    els.slRightBanho.value = c.rightBanheiroLen;

    els.valLeftQuarto.textContent = fmtM(c.leftQuartoLen);
    els.valLeftBanho.textContent = fmtM(c.leftBanheiroLen);
    els.valLeftCloset.textContent = fmtM(c.leftClosetLen);
    const escRoom = state.layout.rooms.find((r) => r.id === 'escritorio_duplo');
    els.valLeftEscritorio.textContent = fmtM(escRoom ? escRoom.length : 0);

    els.valRightCozinha.textContent = fmtM(c.rightCozinhaLen);
    els.valRightDespensa.textContent = fmtM(c.rightDespensaLen);
    els.valRightBanho.textContent = fmtM(c.rightBanheiroLen);
    const visRoom = state.layout.rooms.find((r) => r.id === 'quarto_visitas');
    els.valRightVisitas.textContent = fmtM(visRoom ? visRoom.length : 0);
  }

  function renderKPIsAndWarnings() {
    const lblInt = document.getElementById('kpiInternalLabel');
    const lblExt = document.getElementById('kpiExternalLabel');
    if (state.projectMode === 'free_cad') {
      if (lblInt) lblInt.textContent = 'Área Interna';
      if (lblExt) lblExt.textContent = 'Área Externa';
      const sm = (state.projectQuantities && state.projectQuantities.summary) || {};
      const internalArea = Number(sm.internalAreaM2 ?? 0);
      const externalArea = Number(sm.externalAreaM2 ?? 0);
      const totalBudget = Number((state.archBudget && state.archBudget.grandTotal) ?? 0);
      if (els.kpiInternal) els.kpiInternal.textContent = fmtArea(internalArea);
      if (els.kpiDeck) els.kpiDeck.textContent = externalArea > 0 ? fmtArea(externalArea) : '0,00 m²';
      if (els.kpiBudget) els.kpiBudget.textContent = fmtBRL(totalBudget);

      const archWarnings = [];
      const sb = state.projectQuantities && state.projectQuantities.site && state.projectQuantities.site.setbacks;
      if (sb && sb.hasGeometry && sb.withinLot === false) {
        archWarnings.push('Edificação ultrapassa os limites do terreno configurado.');
      }
      if (archWarnings.length > 0) {
        els.warningsBox.classList.remove('hidden');
        els.warningsBox.innerHTML = archWarnings.map((w) => `<div>⚠ ${esc(w)}</div>`).join('');
      } else {
        els.warningsBox.classList.add('hidden');
        els.warningsBox.innerHTML = '';
      }
      return;
    }

    if (lblInt) lblInt.textContent = 'Casa Interna';
    if (lblExt) lblExt.textContent = 'Varanda';
    const s = state.layout.summary;
    els.kpiInternal.textContent = fmtArea(s.coveredInternalArea);
    els.kpiDeck.textContent = fmtArea(s.deckArea);
    els.kpiBudget.textContent = fmtBRL(state.budget.grandTotal);

    if (state.layout.warnings.length > 0) {
      els.warningsBox.classList.remove('hidden');
      els.warningsBox.innerHTML = state.layout.warnings.map((w) => `<div>⚠ ${esc(w)}</div>`).join('');
    } else {
      els.warningsBox.classList.add('hidden');
      els.warningsBox.innerHTML = '';
    }
  }

  let openInspectorComps = new Set();
  let openWallInspectorSections = new Set(['geometria', 'sistema']);

  function renderInspector() {
    if (state.projectMode === 'free_cad') {
      const primary = selectionManager ? selectionManager.getPrimary() : null;
      const lvl = state.archModel && state.archModel.levels && state.archModel.levels[0];
      if (!primary || !lvl) {
        els.roomInspector.innerHTML = '<p class="muted">Projeto CAD livre. Selecione uma entidade ou use as ferramentas à esquerda para desenhar.</p>';
        return;
      }
      if (primary.entityType === 'wall') {
        const w = lvl.entities.walls.find((x) => x.id === primary.entityId);
        if (w) {
          const len = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
          const availableAssemblies = assemblyEngine && typeof assemblyEngine.listTypes === 'function'
            ? assemblyEngine.listTypes('wall')
            : [{ id: 'wall-drywall-standard', name: 'Parede Drywall Estruturada' }];
          const explicitAsmId = w.assemblyId || '';
          const effectiveAsmId = explicitAsmId || (assemblyEngine && typeof assemblyEngine.getDefaultAssemblyForSystem === 'function'
            ? assemblyEngine.getDefaultAssemblyForSystem(w.constructionSystemId || 'alvenaria')
            : '');
          const isExplicitSpec = Boolean(explicitAsmId);
          const resolvedAssembly = effectiveAsmId && assemblyEngine && assemblyEngine.has(effectiveAsmId)
            ? assemblyEngine.resolveAssembly(effectiveAsmId, w.assemblyParams || {})
            : null;
          const isDrywall = Boolean(resolvedAssembly && resolvedAssembly.assemblyId === 'wall-drywall-standard');
          const qtyReport = resolvedAssembly && typeof CasaQuantityEngine !== 'undefined'
            ? CasaQuantityEngine.calculateWallQuantities(
              Object.assign({}, w, { specificationSource: isExplicitSpec ? 'explicit' : 'inferred_hypothesis' }),
              lvl.entities.openings,
              resolvedAssembly,
              componentRegistry
            )
            : null;
          const laborRate = Number.isFinite(Number(state.wallLaborRatePerM2)) && Number(state.wallLaborRatePerM2) >= 0
            ? Number(state.wallLaborRatePerM2)
            : 55;
          const costReport = qtyReport && typeof CasaCostEngine !== 'undefined'
            ? CasaCostEngine.estimateWallCost(qtyReport, componentRegistry, { customPrices: state.customPrices, laborRatePerM2: laborRate })
            : null;
          const ap = (resolvedAssembly && resolvedAssembly.params) || {
            studProfileMm: 70,
            studSpacingM: 0.60,
            boardThicknessMm: 12.5,
            layersPerSide: 1,
            boardType: 'st',
            boardOrientation: 'vertical',
            includeInsulation: true,
          };
          const xrayActive = state.xrayAssemblyWallId === w.id;
          const wallOps = (lvl.entities.openings || []).filter((o) => o.hostWallId === w.id);
          const asmOptionsHtml = [
            `<option value="" ${!explicitAsmId ? 'selected' : ''}>Genérica (hipótese pelo sistema)</option>`,
            ...availableAssemblies.map((t) => `<option value="${esc(t.id)}" ${explicitAsmId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`),
          ].join('');

          const costByComp = {};
          if (costReport && Array.isArray(costReport.lines)) {
            for (const ln of costReport.lines) costByComp[ln.componentId] = ln;
          }
          const originBadge = (pType) => {
            if (pType === 'user_configured') return '<span class="tag" style="color:#34d399;border-color:rgba(52,211,153,0.45)">Usuário</span>';
            if (pType === 'commercial_source') return '<span class="tag" style="color:#38bdf8;border-color:rgba(56,189,248,0.45)">Comercial</span>';
            if (pType === 'unknown') return '<span class="tag tag-warn">A informar</span>';
            return '<span class="tag">Estimativa</span>';
          };

          const align = (w.alignment || 'center');
          const elev = Number.isFinite(Number(w.elevation)) ? Number(w.elevation) : 0;
          const sys = w.constructionSystemId || 'alvenaria';
          const angleDeg = ((Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x) * 180) / Math.PI);
          const structural = w.structural || {};
          const matDefs = (typeof CasaPBRMaterialRegistry !== 'undefined' && CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS) || [
            { id: 'reboco', name: 'Reboco' },
            { id: 'concreto-aparente', name: 'Concreto Aparente' },
            { id: 'drywall', name: 'Drywall' },
            { id: 'aco-corten', name: 'Aço Corten' },
            { id: 'madeira-natural', name: 'Madeira Natural' },
            { id: 'porcelanato', name: 'Porcelanato' },
          ];
          const allMats = [...matDefs];
          if (!allMats.some((m) => m.id === 'vidro')) allMats.push({ id: 'vidro', name: 'Vidro Temperado' });
          const buildWallMatOpts = (curId, includeDefault = false) => [
            ...(includeDefault ? [`<option value="" ${!curId ? 'selected' : ''}>Padrão do sistema</option>`] : []),
            ...allMats.map((m) => `<option value="${esc(m.id)}" ${curId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`),
          ].join('');
          const sysOptions = [
            ['alvenaria', 'Alvenaria'],
            ['drywall', 'Drywall'],
            ['steel_frame', 'Steel Frame'],
            ['container', 'Container'],
            ['concreto', 'Concreto'],
            ['madeira', 'Madeira'],
            ['vidro', 'Vidro'],
            ['personalizado', 'Personalizado'],
          ];
          const selWallCount = selectionManager
            ? selectionManager.getSelected().filter((s) => s.entityType === 'wall').length
            : 1;
          const sysLabel = (sysOptions.find(([val]) => val === sys) || [sys, sys])[1];
          const alignLabels = { center: 'Centro', interior: 'Face Int.', exterior: 'Face Ext.' };
          const matLabel = allMats.find((m) => m.id === (w.materialId || ''))?.name || 'Padrão';
          const isSteelFrame = Boolean(sys === 'steel_frame' || (resolvedAssembly && resolvedAssembly.assemblyId === 'wall-steel-frame'));
          const supportsXray3D = isDrywall || isSteelFrame;
          const secOpen = (secKey, forceOpen = false) => (openWallInspectorSections.has(secKey) || forceOpen ? 'open' : '');
          const shortId = String(w.id || '').length > 16 ? `${String(w.id).slice(0, 14)}…` : String(w.id || '');
          const layerSummaryHtml = !isDrywall && resolvedAssembly && Array.isArray(resolvedAssembly.layers) && resolvedAssembly.layers.length > 0
            ? `<div class="insp-layers-preview">${resolvedAssembly.layers.map((ly) => {
                const comp = componentRegistry ? componentRegistry.get(ly.componentId) : null;
                return `<div class="insp-layer-pill"><span>${esc(ly.role)}</span><strong>${esc(comp ? comp.name : ly.componentId)}</strong></div>`;
              }).join('')}</div>`
            : '';

          els.roomInspector.innerHTML = `
            <div class="insp-wall-head">
              <h3>Parede · ${esc(sysLabel)}</h3>
              <span class="insp-wall-id-chip" title="${esc(w.id)}">${esc(shortId)}</span>
            </div>
            <div class="insp-wall-sub">
              <span>${angleDeg.toFixed(1)}° · (${Number(w.start.x).toFixed(2)}, ${Number(w.start.y).toFixed(2)}) → (${Number(w.end.x).toFixed(2)}, ${Number(w.end.y).toFixed(2)})</span>
              ${wallOps.length > 0 ? `<div style="margin-top:2px;color:#38bdf8;">Vãos: ${wallOps.map((o) => `${esc(o.label || o.type)} (${Number(o.width).toFixed(2)}×${Number(o.height).toFixed(2)} m)`).join(', ')}</div>` : ''}
            </div>
            <div class="insp-actions-bar">
              <button id="btnWallOpMove" type="button" class="mini-btn">Mover</button>
              <button id="btnWallOpSplit" type="button" class="mini-btn">Dividir</button>
              <button id="btnWallOpTrim" type="button" class="mini-btn">Aparar</button>
              <button id="btnWallOpExtend" type="button" class="mini-btn">Estender</button>
              ${selWallCount === 2 ? '<button id="btnWallOpMerge" type="button" class="mini-btn accent">Unir (2)</button>' : ''}
              <button id="btnWallDuplicate" type="button" class="mini-btn">Duplicar</button>
              <button id="btnWallOpDelete" type="button" class="mini-btn" style="color:#f87171;">Excluir</button>
            </div>
            <div class="insp-sections-stack">
              <details class="insp-section" data-insp-sec="geometria" ${secOpen('geometria')}>
                <summary>
                  <span class="insp-sec-title">Geometria</span>
                  <span class="insp-sec-meta">${len.toFixed(2)}×${Number(w.height).toFixed(2)} m · ${Math.round(Number(w.thickness) * 100)} cm · ${esc(alignLabels[align] || align)}</span>
                </summary>
                <div class="insp-section-body">
                  <div class="inspector-edit-grid">
                    <label><span>Comprimento (m)</span><input id="inspWallLen" type="number" step="0.05" min="0.05" value="${len.toFixed(2)}" /></label>
                    <label><span>Espessura (m)</span><input id="inspWallThick" type="number" step="0.01" min="0.05" value="${Number(w.thickness).toFixed(2)}" /></label>
                    <label><span>Altura (m)</span><input id="inspWallHeight" type="number" step="0.1" min="0.5" value="${Number(w.height).toFixed(2)}" /></label>
                    <label><span>Elevação (m)</span><input id="inspWallElev" type="number" step="0.05" min="-2" max="10" value="${elev.toFixed(2)}" /></label>
                    <label style="grid-column:span 2"><span>Alinhamento (Linha de Referência)</span>
                      <select id="inspWallAlign">
                        <option value="center" ${align === 'center' ? 'selected' : ''}>Centro</option>
                        <option value="interior" ${align === 'interior' ? 'selected' : ''}>Face Interna</option>
                        <option value="exterior" ${align === 'exterior' ? 'selected' : ''}>Face Externa</option>
                      </select>
                    </label>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;margin-top:8px;">
                    <input id="inspWallRotAngle" type="number" step="15" value="90" style="width:68px;padding:3px 6px;font-size:11.5px;" title="Ângulo de rotação em graus" />
                    <button id="btnWallRotate" type="button" class="mini-btn" style="flex:1">Rotacionar (°)</button>
                  </div>
                </div>
              </details>

              <details class="insp-section" data-insp-sec="sistema" ${secOpen('sistema')}>
                <summary>
                  <span class="insp-sec-title">Sistema construtivo</span>
                  <span class="insp-sec-meta">${esc(sysLabel)}</span>
                </summary>
                <div class="insp-section-body">
                  <div class="inspector-edit-grid">
                    <label style="grid-column:span 2"><span>Sistema Construtivo</span>
                      <select id="inspWallSystem">
                        ${sysOptions.map(([val, lbl]) => `<option value="${val}" ${sys === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                      </select>
                    </label>
                  </div>
                  <div class="insp-spec-status ${isExplicitSpec ? 'explicit' : 'hypothesis'}" style="margin-top:7px;margin-bottom:0;">
                    ${isExplicitSpec
                      ? '<strong>Especificação explícita:</strong> Composição construtiva vinculada a esta parede.'
                      : `<strong>Hipótese técnica:</strong> Parede original sem composição explícita; simulando padrão de <em>${esc(sysLabel)}</em>.`}
                  </div>
                </div>
              </details>

              <details class="insp-section" data-insp-sec="composicao" ${secOpen('composicao', isExplicitSpec && openWallInspectorSections.has('composicao'))}>
                <summary>
                  <span class="insp-sec-title">Composição</span>
                  <span class="insp-sec-meta">${esc(resolvedAssembly ? resolvedAssembly.name : 'Genérica')}</span>
                </summary>
                <div class="insp-section-body">
                  <div class="inspector-edit-grid">
                    <label style="grid-column:span 2"><span>Composição Construtiva</span>
                      <select id="inspWallAssembly">${asmOptionsHtml}</select>
                    </label>
                  </div>
                  ${isDrywall ? `
                    <div id="inspAssemblyParams" class="inspector-edit-grid" style="margin-top:8px;">
                      <label><span>Perfil (mm)</span>
                        <select id="inspDwProfile">
                          <option value="48" ${ap.studProfileMm === 48 ? 'selected' : ''}>48 mm</option>
                          <option value="70" ${ap.studProfileMm === 70 ? 'selected' : ''}>70 mm</option>
                          <option value="90" ${ap.studProfileMm === 90 ? 'selected' : ''}>90 mm</option>
                        </select>
                      </label>
                      <label><span>Espaçamento</span>
                        <select id="inspDwSpacing">
                          <option value="0.4" ${ap.studSpacingM === 0.4 ? 'selected' : ''}>0,40 m</option>
                          <option value="0.6" ${ap.studSpacingM === 0.6 ? 'selected' : ''}>0,60 m</option>
                        </select>
                      </label>
                      <label><span>Chapa (mm)</span>
                        <select id="inspDwBoard">
                          <option value="12.5" ${ap.boardThicknessMm === 12.5 ? 'selected' : ''}>12,5 mm</option>
                          <option value="15" ${ap.boardThicknessMm === 15 ? 'selected' : ''}>15,0 mm</option>
                        </select>
                      </label>
                      <label><span>Tipo Chapa</span>
                        <select id="inspDwBoardType">
                          <option value="st" ${ap.boardType !== 'ru' ? 'selected' : ''}>Standard (ST)</option>
                          <option value="ru" ${ap.boardType === 'ru' ? 'selected' : ''}>Resist. Umidade (RU)</option>
                        </select>
                      </label>
                      <label><span>Camadas / Face</span>
                        <select id="inspDwLayers">
                          <option value="1" ${ap.layersPerSide !== 2 ? 'selected' : ''}>Simples (1+1)</option>
                          <option value="2" ${ap.layersPerSide === 2 ? 'selected' : ''}>Dupla (2+2)</option>
                        </select>
                      </label>
                      <label><span>Orientação</span>
                        <select id="inspDwOrientation">
                          <option value="vertical" ${ap.boardOrientation !== 'horizontal' ? 'selected' : ''}>Vertical (1,20×2,40)</option>
                          <option value="horizontal" ${ap.boardOrientation === 'horizontal' ? 'selected' : ''}>Horizontal (2,40×1,20)</option>
                        </select>
                      </label>
                      <label style="grid-column:span 2"><span>Isolamento</span>
                        <select id="inspDwInsulation">
                          <option value="1" ${ap.includeInsulation ? 'selected' : ''}>Lã mineral 50 mm</option>
                          <option value="0" ${!ap.includeInsulation ? 'selected' : ''}>Sem isolamento</option>
                        </select>
                      </label>
                    </div>
                  ` : layerSummaryHtml}
                  ${supportsXray3D ? `
                    <div style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap;">
                      <button id="btnToggleWallXray3D" type="button" class="mini-btn ${xrayActive ? 'active accent' : ''}">${xrayActive ? 'Ocultar Raio-X 3D' : 'Ver Componentes 3D (Raio-X)'}</button>
                    </div>
                  ` : ''}
                </div>
              </details>

              <details class="insp-section" data-insp-sec="materiais" ${secOpen('materiais')}>
                <summary>
                  <span class="insp-sec-title">Materiais e acabamentos</span>
                  <span class="insp-sec-meta">${esc(matLabel)}</span>
                </summary>
                <div class="insp-section-body">
                  <div class="inspector-edit-grid">
                    <label style="grid-column:span 2"><span>Material Principal</span>
                      <select id="inspWallMat">${buildWallMatOpts(w.materialId || '', true)}</select>
                    </label>
                    <label><span>Acab. Interno</span>
                      <select id="inspWallFinishInt">${buildWallMatOpts(w.finishInteriorId || '', true)}</select>
                    </label>
                    <label><span>Acab. Externo</span>
                      <select id="inspWallFinishExt">${buildWallMatOpts(w.finishExteriorId || '', true)}</select>
                    </label>
                  </div>
                </div>
              </details>

              <details class="insp-section" data-insp-sec="estrutural" ${secOpen('estrutural')}>
                <summary>
                  <span class="insp-sec-title">Propriedades estruturais</span>
                  <span class="insp-sec-meta">${structural.loadBearing ? 'Portante' : 'Vedação'}</span>
                </summary>
                <div class="insp-section-body">
                  <div class="inspector-edit-grid">
                    <label style="display:flex;align-items:center;gap:6px;flex-direction:row;grid-column:span 2;padding-top:2px;">
                      <input id="inspWallLoadBearing" type="checkbox" ${structural.loadBearing ? 'checked' : ''} style="width:auto;" />
                      <span>Parede Estrutural / Portante</span>
                    </label>
                    <label style="grid-column:span 2"><span>Isolamento Térmico / Acústico</span>
                      <input id="inspWallInsulation" type="text" maxlength="48" value="${esc(structural.insulationType || '')}" placeholder="Ex: Lã de rocha 50mm" />
                    </label>
                  </div>
                </div>
              </details>

              <details class="insp-section" data-insp-sec="quantitativos" ${secOpen('quantitativos')}>
                <summary>
                  <span class="insp-sec-title">Quantitativos</span>
                  <span class="insp-sec-meta">${qtyReport ? `${qtyReport.geometry.netAreaM2.toFixed(2)} m²${costReport ? ` · ${fmtBRL(costReport.totalEstimatedCost)}` : ''}` : 'Indisponível'}</span>
                </summary>
                <div class="insp-section-body">
                  ${qtyReport && costReport ? `
                    <div id="inspAssemblySummary" class="inspector-card compact" style="margin-top:0;font-size:11.5px;border:none;padding:0;background:transparent;">
                      <div><strong>Área líquida:</strong> ${qtyReport.geometry.netAreaM2.toFixed(2)} m² (bruta ${qtyReport.geometry.grossAreaM2.toFixed(2)} m² · vãos ${qtyReport.geometry.openingsAreaM2.toFixed(2)} m²)</div>
                      <div><strong>Peso estimado:</strong> ${qtyReport.totalWeightKg.toFixed(1)} kg (${qtyReport.weightPerM2Kg.toFixed(1)} kg/m²)</div>
                      <div><strong>Custo estimado:</strong> <strong id="inspWallTotalCost">${fmtBRL(costReport.totalEstimatedCost)}</strong> <span class="muted">(Mat: ${fmtBRL(costReport.materialTotal)} + M.O.: ${fmtBRL(costReport.laborTotal)})</span></div>
                      <div style="display:flex;align-items:center;gap:6px;margin-top:5px;">
                        <span class="muted" style="font-size:10.5px;">M.O. configurável (R$/m²):</span>
                        <input id="inspWallLaborRate" type="number" step="5" min="0" value="${laborRate.toFixed(2)}" style="width:74px;padding:2px 5px;font-size:11px;" />
                      </div>
                      <div id="inspComponentList" class="insp-comp-list" style="margin-top:8px;">
                        <div class="section-title" style="margin:0 0 4px;">Componentes da Composição (${qtyReport.items.length})</div>
                        ${qtyReport.items.map((it) => {
                          const cl = costByComp[it.componentId] || {};
                          const unitP = cl.unitPrice !== null && cl.unitPrice !== undefined ? Number(cl.unitPrice).toFixed(2) : '';
                          const priceKey = `estrutura_paredes:${it.componentId}`;
                          const massDesc = it.unitMassSpec && it.unitMassSpec.value !== null
                            ? `${it.unitMassSpec.value} ${it.unitMassSpec.unitLabel}`
                            : 'Sem massa unitária';
                          return `
                            <details class="insp-comp-item" data-comp-id="${esc(it.componentId)}" ${openInspectorComps.has(it.componentId) ? 'open' : ''}>
                              <summary>
                                <span class="insp-comp-role">${esc(it.role)}</span>
                                <strong>${it.purchaseQuantity}× ${esc(it.commercialUnit)}</strong>
                                ${originBadge(cl.priceType || 'unknown')}
                              </summary>
                              <div class="insp-comp-details">
                                <div><strong>Componente:</strong> ${esc(it.name)}</div>
                                <div><strong>Fórmula:</strong> <code>${esc(it.formula || '—')}</code></div>
                                <div><strong>Bruto:</strong> ${it.grossQuantity} ${esc(it.unit)} · <strong>Perda:</strong> ${(Number(it.wastePct || 0) * 100).toFixed(0)}% · <strong>Final:</strong> ${it.finalQuantity} ${esc(it.unit)}</div>
                                <div><strong>Peso:</strong> ${it.estimatedWeightKg != null ? `${Number(it.estimatedWeightKg).toFixed(2)} kg` : 'Desconhecido'} (${esc(massDesc)})</div>
                                <div class="muted">${esc((it.assumptions || []).join(' '))}</div>
                                <div class="insp-comp-price-row">
                                  <label>R$ / ${esc(it.commercialUnit)}:
                                    <input type="number" step="0.5" min="0" class="insp-comp-price" data-insp-price-key="${esc(priceKey)}" value="${unitP}" placeholder="Informar" />
                                  </label>
                                  <span>Subtotal: <strong>${cl.subtotal != null ? fmtBRL(cl.subtotal) : 'A informar'}</strong></span>
                                </div>
                              </div>
                            </details>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  ` : '<p class="muted" style="margin:0;font-size:11px;">Selecione um sistema ou composição para detalhar quantitativos.</p>'}
                </div>
              </details>
            </div>
          `;
          els.roomInspector.querySelectorAll('.insp-section[data-insp-sec]').forEach((det) => {
            det.addEventListener('toggle', () => {
              const sec = det.getAttribute('data-insp-sec');
              if (!sec) return;
              if (det.open) openWallInspectorSections.add(sec);
              else openWallInspectorSections.delete(sec);
            });
          });
          const applyWallDim = (patch) => {
            try {
              const cmd = CasaCommandManager.createResizeEntityCommand(state.archModel, primary, patch, CasaArchModel);
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err && err.message ? err.message : 'Parâmetro inválido para a parede.', 'error');
              renderInspector();
            }
          };
          const applyWallPatch = (patch) => {
            try {
              const cmd = CasaCommandManager.createUpdateEntityCommand(state.archModel, primary, patch);
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err && err.message ? err.message : 'Erro ao atualizar parede.', 'error');
              renderInspector();
            }
          };
          const applyAssemblyUpdate = (nextId, nextParams) => {
            if (!assemblyEngine || typeof CasaCommandManager.createSetWallAssemblyCommand !== 'function') return;
            const res = nextId ? assemblyEngine.resolveAssembly(nextId, nextParams || {}) : null;
            const cmd = CasaCommandManager.createSetWallAssemblyCommand(
              state.archModel,
              w.id,
              nextId || null,
              res ? res.params : null,
              res ? res.computedThicknessM : w.thickness,
              res ? { constructionSystemId: res.constructionSystemId, materialId: res.pbrMaterialId } : null
            );
            commandManager.execute(cmd);
            recompute(true);
          };
          document.getElementById('inspWallLen')?.addEventListener('change', (e) => applyWallDim({ length: Number(e.target.value) }));
          document.getElementById('inspWallThick')?.addEventListener('change', (e) => applyWallDim({ thickness: Number(e.target.value) }));
          document.getElementById('inspWallHeight')?.addEventListener('change', (e) => applyWallDim({ height: Number(e.target.value) }));
          document.getElementById('inspWallElev')?.addEventListener('change', (e) => applyWallDim({ elevation: Number(e.target.value) }));
          document.getElementById('inspWallAlign')?.addEventListener('change', (e) => applyWallDim({ alignment: e.target.value }));
          document.getElementById('inspWallSystem')?.addEventListener('change', (e) => {
            const nextSys = e.target.value || 'alvenaria';
            const sysDefaultMat = {
              alvenaria: 'reboco',
              drywall: 'drywall',
              steel_frame: 'reboco',
              container: 'aco-corten',
              concreto: 'concreto-aparente',
              madeira: 'madeira-natural',
              vidro: 'vidro',
              personalizado: w.materialId || 'reboco',
            };
            applyWallPatch({ constructionSystemId: nextSys, materialId: sysDefaultMat[nextSys] || w.materialId });
          });
          document.getElementById('inspWallMat')?.addEventListener('change', (e) => applyWallPatch({ materialId: e.target.value }));
          document.getElementById('inspWallFinishInt')?.addEventListener('change', (e) => applyWallPatch({ finishInteriorId: e.target.value }));
          document.getElementById('inspWallFinishExt')?.addEventListener('change', (e) => applyWallPatch({ finishExteriorId: e.target.value }));
          document.getElementById('inspWallLoadBearing')?.addEventListener('change', (e) => {
            applyWallPatch({ structural: { ...(w.structural || {}), loadBearing: Boolean(e.target.checked) } });
          });
          document.getElementById('inspWallInsulation')?.addEventListener('change', (e) => {
            applyWallPatch({ structural: { ...(w.structural || {}), insulationType: e.target.value.trim() } });
          });
          document.getElementById('btnWallRotate')?.addEventListener('click', () => {
            const deg = Number(document.getElementById('inspWallRotAngle')?.value) || 0;
            if (!deg) return;
            try {
              const cmd = CasaCommandManager.createRotateWallCommand(
                state.archModel,
                lvl.id,
                w.id,
                deg,
                'center',
                typeof CasaWallGeometry !== 'undefined' ? CasaWallGeometry : null
              );
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err && err.message ? err.message : 'Falha ao rotacionar parede.', 'error');
            }
          });
          document.getElementById('btnWallDuplicate')?.addEventListener('click', () => {
            const cmd = CasaCommandManager.createDuplicateEntityCommand(state.archModel, selectionManager, { dx: 0.5, dy: 0.5 }, CasaArchModel);
            commandManager.execute(cmd);
            recompute(true);
          });
          document.getElementById('btnWallOpMove')?.addEventListener('click', () => setCadTool('move'));
          document.getElementById('btnWallOpSplit')?.addEventListener('click', () => setCadTool('split'));
          document.getElementById('btnWallOpTrim')?.addEventListener('click', () => setCadTool('trim'));
          document.getElementById('btnWallOpExtend')?.addEventListener('click', () => setCadTool('extend'));
          document.getElementById('btnWallOpMerge')?.addEventListener('click', () => {
            const selWalls = selectionManager.getSelected().filter((s) => s.entityType === 'wall');
            if (selWalls.length !== 2) return;
            try {
              const cmd = CasaCommandManager.createMergeWallsCommand(
                state.archModel,
                lvl.id,
                selWalls[0].entityId,
                selWalls[1].entityId,
                CasaArchModel,
                typeof CasaWallGeometry !== 'undefined' ? CasaWallGeometry : null
              );
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err && err.message ? err.message : 'Não foi possível unir as paredes.', 'error');
            }
          });
          document.getElementById('btnWallOpDelete')?.addEventListener('click', () => {
            const cmd = CasaCommandManager.createDeleteSelectedCommand(state.archModel, selectionManager);
            commandManager.execute(cmd);
            recompute(true);
          });
          document.getElementById('inspWallAssembly')?.addEventListener('change', (e) => {
            const nextId = e.target.value || null;
            applyAssemblyUpdate(nextId, nextId === 'wall-drywall-standard' ? ap : null);
          });
          const readDwParams = () => ({
            studProfileMm: Number(document.getElementById('inspDwProfile')?.value || 70),
            studSpacingM: Number(document.getElementById('inspDwSpacing')?.value || 0.6),
            boardThicknessMm: Number(document.getElementById('inspDwBoard')?.value || 12.5),
            boardType: document.getElementById('inspDwBoardType')?.value || 'st',
            layersPerSide: Number(document.getElementById('inspDwLayers')?.value || 1),
            boardOrientation: document.getElementById('inspDwOrientation')?.value || 'vertical',
            includeInsulation: document.getElementById('inspDwInsulation')?.value === '1',
          });
          ['inspDwProfile', 'inspDwSpacing', 'inspDwBoard', 'inspDwBoardType', 'inspDwLayers', 'inspDwOrientation', 'inspDwInsulation'].forEach((id) => {
            document.getElementById(id)?.addEventListener('change', () => applyAssemblyUpdate('wall-drywall-standard', readDwParams()));
          });
          document.getElementById('btnToggleWallXray3D')?.addEventListener('click', () => {
            state.xrayAssemblyWallId = state.xrayAssemblyWallId === w.id ? null : w.id;
            if (r3d && typeof r3d.setXrayAssemblyWall === 'function') {
              r3d.setXrayAssemblyWall(state.xrayAssemblyWallId);
            }
            renderInspector();
          });
          document.getElementById('inspWallLaborRate')?.addEventListener('change', (e) => {
            const nextRate = Math.max(0, Number(e.target.value) || 0);
            state.wallLaborRatePerM2 = nextRate;
            renderInspector();
          });
          els.roomInspector.querySelectorAll('.insp-comp-item[data-comp-id]').forEach((det) => {
            det.addEventListener('toggle', () => {
              const cid = det.getAttribute('data-comp-id');
              if (!cid) return;
              if (det.open) openInspectorComps.add(cid);
              else openInspectorComps.delete(cid);
            });
          });
          els.roomInspector.querySelectorAll('.insp-comp-price[data-insp-price-key]').forEach((inp) => {
            inp.addEventListener('change', (e) => {
              const key = e.target.getAttribute('data-insp-price-key');
              const parsed = parseFloat(e.target.value);
              const nextVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
              pushHistory();
              state.customPrices[key] = nextVal;
              recompute(true);
            });
          });
          return;
        }
      } else if (primary.entityType === 'room') {
        const r = lvl.entities.rooms.find((x) => x.id === primary.entityId);
        if (r) {
          const matDefs = (typeof CasaPBRMaterialRegistry !== 'undefined' && CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS) || [
            { id: 'porcelanato', name: 'Porcelanato' },
            { id: 'madeira-natural', name: 'Madeira Natural' },
            { id: 'concreto-aparente', name: 'Concreto Aparente' },
            { id: 'grama', name: 'Grama' },
            { id: 'drywall', name: 'Drywall' },
            { id: 'reboco', name: 'Reboco' },
          ];
          const buildMatOpts = (curId) => [
            `<option value="" ${!curId ? 'selected' : ''}>Padrão do sistema</option>`,
            ...matDefs.map((m) => `<option value="${esc(m.id)}" ${curId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`),
          ].join('');

          els.roomInspector.innerHTML = `
            <h3>${esc(r.name)}</h3>
            <div class="inspector-metrics">
              <div class="metric-chip"><span>Área</span><strong>${fmtArea(r.floorArea)}</strong></div>
              <div class="metric-chip"><span>Perímetro</span><strong>${fmtM(r.perimeter)}</strong></div>
            </div>
            <div class="inspector-edit-grid">
              <label style="grid-column:span 2"><span>Nome do Cômodo</span><input id="inspRoomName" type="text" value="${esc(r.name)}" /></label>
              <label style="grid-column:span 2"><span>Material do Piso</span>
                <select id="inspRoomFloorMat">${buildMatOpts(r.floorMaterialId || 'porcelanato')}</select>
              </label>
              <label style="grid-column:span 2"><span>Material das Paredes</span>
                <select id="inspRoomWallMat">${buildMatOpts(r.wallMaterialId || '')}</select>
              </label>
              <label style="grid-column:span 2"><span>Material do Teto / Forro</span>
                <select id="inspRoomCeilingMat">${buildMatOpts(r.ceilingMaterialId || '')}</select>
              </label>
            </div>
          `;
          const applyRoomPatch = (patch) => {
            const cmd = CasaCommandManager.createUpdateEntityCommand(state.archModel, primary, patch);
            commandManager.execute(cmd);
            recompute(true);
          };
          document.getElementById('inspRoomName')?.addEventListener('change', (e) => {
            const clean = typeof CasaSecurity !== 'undefined' ? CasaSecurity.sanitizeText(e.target.value, 80) : e.target.value;
            if (!clean) return;
            applyRoomPatch({ name: clean });
          });
          document.getElementById('inspRoomFloorMat')?.addEventListener('change', (e) => applyRoomPatch({ floorMaterialId: e.target.value || 'porcelanato' }));
          document.getElementById('inspRoomWallMat')?.addEventListener('change', (e) => applyRoomPatch({ wallMaterialId: e.target.value || null }));
          document.getElementById('inspRoomCeilingMat')?.addEventListener('change', (e) => applyRoomPatch({ ceilingMaterialId: e.target.value || null }));
          return;
        }
      } else if (primary.entityType === 'opening') {
        const op = lvl.entities.openings.find((x) => x.id === primary.entityId);
        if (op) {
          els.roomInspector.innerHTML = `
            <h3>${op.type === 'door' ? 'Porta' : 'Janela'} (${esc(op.label)})</h3>
            <div class="inspector-edit-grid">
              <label><span>Largura (m)</span><input id="inspOpWidth" type="number" step="0.05" min="0.4" value="${Number(op.width).toFixed(2)}" /></label>
              <label><span>Altura (m)</span><input id="inspOpHeight" type="number" step="0.05" min="0.4" value="${Number(op.height).toFixed(2)}" /></label>
              <label><span>Peitoril (m)</span><input id="inspOpSill" type="number" step="0.05" min="0" value="${Number(op.sillHeight).toFixed(2)}" /></label>
              <label><span>Posição (m)</span><input id="inspOpPos" type="number" step="0.05" min="0.2" value="${Number(op.position).toFixed(2)}" /></label>
            </div>
          `;
          const applyOpDim = (patch) => {
            try {
              const cmd = CasaCommandManager.createResizeEntityCommand(state.archModel, primary, patch, CasaArchModel);
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err.message, 'error');
              renderInspector();
            }
          };
          document.getElementById('inspOpWidth')?.addEventListener('change', (e) => applyOpDim({ width: Number(e.target.value) }));
          document.getElementById('inspOpHeight')?.addEventListener('change', (e) => applyOpDim({ height: Number(e.target.value) }));
          document.getElementById('inspOpSill')?.addEventListener('change', (e) => applyOpDim({ sillHeight: Number(e.target.value) }));
          document.getElementById('inspOpPos')?.addEventListener('change', (e) => applyOpDim({ position: Number(e.target.value) }));
          return;
        }
      } else if (primary.entityType === 'foundation') {
        const f = (lvl.entities.foundations || []).find((x) => x.id === primary.entityId);
        if (f) {
          const typeLabel = { sapata: 'Sapata', bloco: 'Bloco de Fundação', baldrame: 'Viga Baldrame', pedestal: 'Pedestal' }[f.type] || f.type;
          const refOpts = ['foundation_base', 'foundation_top', 'plinth_top', 'NPA', 'NAT', 'TN']
            .map((r) => `<option value="${r}" ${f.reference === r ? 'selected' : ''}>${r}</option>`).join('');
          const posHtml = f.position
            ? `<label><span>Posição X (m)</span><input id="inspFndX" type="number" step="0.05" value="${Number(f.position.x).toFixed(2)}" /></label>
               <label><span>Posição Y (m)</span><input id="inspFndY" type="number" step="0.05" value="${Number(f.position.y).toFixed(2)}" /></label>`
            : '';
          const dims = f.dimensions || {};
          els.roomInspector.innerHTML = `
            <div class="insp-title">${esc(typeLabel)} (${esc(f.label || f.id)})</div>
            <div class="cad-params-grid">
              <label class="cad-span-2"><span>Nome</span><input id="inspFndLabel" type="text" maxlength="48" value="${esc(f.label || typeLabel)}" /></label>
              ${posHtml}
              <label><span>Largura (m)</span><input id="inspFndW" type="number" step="0.05" min="0.05" max="10" value="${Number(dims.w || 0.6).toFixed(2)}" /></label>
              <label><span>Altura (m)</span><input id="inspFndH" type="number" step="0.05" min="0.05" max="10" value="${Number(dims.h || 0.4).toFixed(2)}" /></label>
              <label><span>Escavação (m)</span><input id="inspFndExc" type="number" step="0.05" min="0.05" max="6" value="${Number(f.excavationDepth || 0.8).toFixed(2)}" /></label>
              <label><span>Referência</span><select id="inspFndRef">${refOpts}</select></label>
              <label><span>fck (MPa)</span><input id="inspFndFck" type="number" step="1" min="10" max="80" value="${Number(f.concreteFck || 25).toFixed(0)}" /></label>
              <label><span>Armadura (kg)</span><input id="inspFndRebar" type="number" step="1" min="0" max="500" value="${Number(f.rebarKg || 0).toFixed(0)}" /></label>
            </div>
            <button id="btnInspDelFnd" type="button" class="mini-btn" style="margin-top:8px;width:100%;border-color:rgba(248,113,113,0.45);color:#fecaca;">Excluir Fundação</button>
          `;
          const applyFnd = (patch) => {
            try {
              const cmd = CasaCommandManager.createUpdateEntityCommand(state.archModel, primary, patch);
              commandManager.execute(cmd);
              recompute(true);
            } catch (err) {
              showToast(err && err.message ? err.message : 'Erro ao atualizar fundação.', 'error');
              renderInspector();
            }
          };
          document.getElementById('inspFndLabel')?.addEventListener('change', (e) => applyFnd({ label: (e.target.value || '').trim() || typeLabel }));
          document.getElementById('inspFndX')?.addEventListener('change', (e) => applyFnd({ position: { x: Number(e.target.value) || 0, y: Number(f.position.y) || 0 } }));
          document.getElementById('inspFndY')?.addEventListener('change', (e) => applyFnd({ position: { x: Number(f.position.x) || 0, y: Number(e.target.value) || 0 } }));
          document.getElementById('inspFndW')?.addEventListener('change', (e) => applyFnd({ dimensions: Object.assign({}, dims, { w: Math.max(0.05, Number(e.target.value) || dims.w) }) }));
          document.getElementById('inspFndH')?.addEventListener('change', (e) => applyFnd({ dimensions: Object.assign({}, dims, { h: Math.max(0.05, Number(e.target.value) || dims.h) }) }));
          document.getElementById('inspFndExc')?.addEventListener('change', (e) => applyFnd({ excavationDepth: Math.max(0.05, Number(e.target.value) || 0.8) }));
          document.getElementById('inspFndRef')?.addEventListener('change', (e) => applyFnd({ reference: e.target.value }));
          document.getElementById('inspFndFck')?.addEventListener('change', (e) => applyFnd({ concreteFck: Math.max(10, Number(e.target.value) || 25) }));
          document.getElementById('inspFndRebar')?.addEventListener('change', (e) => applyFnd({ rebarKg: Math.max(0, Number(e.target.value) || 0) }));
          document.getElementById('btnInspDelFnd')?.addEventListener('click', () => {
            const cmd = CasaCommandManager.createRemoveFoundationCommand(state.archModel, lvl.id, f.id, CasaArchModel);
            commandManager.execute(cmd);
            selectionManager.clear();
            recompute(true);
          });
          return;
        }
      } else if (primary.entityType === 'furniture') {
          const f = (lvl.entities.furniture || []).find((x) => x.id === primary.entityId);
          if (f) {
            const px = (f.position && Number(f.position.x)) || 0;
            const py = (f.position && Number(f.position.y)) || 0;
            const matOpts = typeof CasaPBRMaterialRegistry !== 'undefined' && Array.isArray(CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS)
              ? CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS
              : [];
            const matSelect = matOpts.length > 0
              ? `<select id="inspFurnMat"><option value="">Padrão</option>${matOpts.map((m) => `<option value="${esc(m.id)}" ${f.materialId === m.id ? 'selected' : ''}>${esc(m.name || m.id)}</option>`).join('')}</select>`
              : `<input id="inspFurnMat" type="text" maxlength="40" value="${esc(f.materialId || '')}" />`;
            els.roomInspector.innerHTML = `
              <div class="insp-title">Móvel (${esc(f.type || 'mobiliario')})</div>
              <div class="cad-params-grid">
                <label class="cad-span-2"><span>Nome</span><input id="inspFurnLabel" type="text" maxlength="48" value="${esc(f.label || f.type || '')}" /></label>
                <label><span>Posição X (m)</span><input id="inspFurnX" type="number" step="0.05" value="${px.toFixed(2)}" /></label>
                <label><span>Posição Y (m)</span><input id="inspFurnY" type="number" step="0.05" value="${py.toFixed(2)}" /></label>
                <label><span>Largura (m)</span><input id="inspFurnW" type="number" step="0.05" min="0.1" max="10" value="${Number(f.width || 0.8).toFixed(2)}" /></label>
                <label><span>Profund. (m)</span><input id="inspFurnD" type="number" step="0.05" min="0.1" max="10" value="${Number(f.depth || 0.8).toFixed(2)}" /></label>
                <label><span>Rotação (°)</span><input id="inspFurnRot" type="number" step="5" min="-360" max="360" value="${Number(f.rotationDeg || 0).toFixed(0)}" /></label>
                <label><span>Material</span>${matSelect}</label>
              </div>
              <button id="btnInspDelFurn" type="button" class="mini-btn" style="margin-top:8px;width:100%;border-color:rgba(248,113,113,0.45);color:#fecaca;">Excluir Móvel</button>
            `;
            const applyFurn = (patch) => {
              try {
                const cmd = CasaCommandManager.createUpdateEntityCommand(state.archModel, primary, patch);
                commandManager.execute(cmd);
                recompute(true);
              } catch (err) {
                showToast(err && err.message ? err.message : 'Erro ao atualizar móvel.', 'error');
                renderInspector();
              }
            };
            document.getElementById('inspFurnLabel')?.addEventListener('change', (e) => applyFurn({ label: (e.target.value || '').trim() || f.type }));
            document.getElementById('inspFurnX')?.addEventListener('change', (e) => applyFurn({ position: { x: Number(e.target.value) || 0, y: py } }));
            document.getElementById('inspFurnY')?.addEventListener('change', (e) => applyFurn({ position: { x: px, y: Number(e.target.value) || 0 } }));
            document.getElementById('inspFurnW')?.addEventListener('change', (e) => applyFurn({ width: Math.max(0.1, Number(e.target.value) || f.width) }));
            document.getElementById('inspFurnD')?.addEventListener('change', (e) => applyFurn({ depth: Math.max(0.1, Number(e.target.value) || f.depth) }));
            document.getElementById('inspFurnRot')?.addEventListener('change', (e) => applyFurn({ rotationDeg: Number(e.target.value) || 0 }));
            document.getElementById('inspFurnMat')?.addEventListener('change', (e) => applyFurn({ materialId: e.target.value || null }));
            document.getElementById('btnInspDelFurn')?.addEventListener('click', () => {
              const cmd = CasaCommandManager.createDeleteSelectedCommand(state.archModel, selectionManager, CasaArchModel);
              commandManager.execute(cmd);
              selectionManager.clear();
              recompute(true);
            });
            return;
          }
        } else if (primary.entityType === 'site_element') {
          const ext = state.archModel && state.archModel.site && Array.isArray(state.archModel.site.elements)
            ? state.archModel.site.elements.find((x) => x.id === primary.entityId)
            : null;
          if (ext) {
            const matOpts = typeof CasaPBRMaterialRegistry !== 'undefined' && Array.isArray(CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS)
              ? CasaPBRMaterialRegistry.DEFAULT_MATERIAL_DEFINITIONS
              : [];
            const matSelect = matOpts.length > 0
              ? `<select id="inspSiteElMat"><option value="">Padrão</option>${matOpts.map((m) => `<option value="${esc(m.id)}" ${ext.materialId === m.id ? 'selected' : ''}>${esc(m.name || m.id)}</option>`).join('')}</select>`
              : `<input id="inspSiteElMat" type="text" maxlength="40" value="${esc(ext.materialId || '')}" />`;
            els.roomInspector.innerHTML = `
              <div class="insp-title">Elemento Externo (${esc(ext.type || 'terreno')})</div>
              <div class="cad-params-grid">
                <label class="cad-span-2"><span>Nome</span><input id="inspSiteElLabel" type="text" maxlength="60" value="${esc(ext.label || ext.type || '')}" /></label>
                <label><span>X no lote (m)</span><input id="inspSiteElX" type="number" step="0.1" value="${Number(ext.x || 0).toFixed(2)}" /></label>
                <label><span>Y no lote (m)</span><input id="inspSiteElY" type="number" step="0.1" value="${Number(ext.y || 0).toFixed(2)}" /></label>
                <label><span>Largura (m)</span><input id="inspSiteElW" type="number" step="0.1" min="0.2" max="500" value="${Number(ext.width || 1).toFixed(2)}" /></label>
                <label><span>Compr. (m)</span><input id="inspSiteElL" type="number" step="0.1" min="0.2" max="500" value="${Number(ext.length || 1).toFixed(2)}" /></label>
                <label><span>Altura (m)</span><input id="inspSiteElH" type="number" step="0.05" min="0.02" max="20" value="${Number(ext.height || 0.1).toFixed(2)}" /></label>
                <label><span>Rotação (°)</span><input id="inspSiteElRot" type="number" step="5" min="-360" max="360" value="${Number(ext.rotationDeg || 0).toFixed(0)}" /></label>
                <label class="cad-span-2"><span>Material</span>${matSelect}</label>
              </div>
              <button id="btnInspDelSiteEl" type="button" class="mini-btn" style="margin-top:8px;width:100%;border-color:rgba(248,113,113,0.45);color:#fecaca;">Excluir Elemento</button>
            `;
            const applyExt = (patch) => {
              try {
                const cmd = CasaCommandManager.createUpdateSiteElementCommand(state.archModel, ext.id, patch, CasaArchModel);
                commandManager.execute(cmd);
                recompute(true);
              } catch (err) {
                showToast(err && err.message ? err.message : 'Erro ao atualizar elemento externo.', 'error');
                renderInspector();
              }
            };
            document.getElementById('inspSiteElLabel')?.addEventListener('change', (e) => applyExt({ label: (e.target.value || '').trim() || ext.type }));
            document.getElementById('inspSiteElX')?.addEventListener('change', (e) => applyExt({ x: Number(e.target.value) || 0 }));
            document.getElementById('inspSiteElY')?.addEventListener('change', (e) => applyExt({ y: Number(e.target.value) || 0 }));
            document.getElementById('inspSiteElW')?.addEventListener('change', (e) => applyExt({ width: Math.max(0.2, Number(e.target.value) || ext.width) }));
            document.getElementById('inspSiteElL')?.addEventListener('change', (e) => applyExt({ length: Math.max(0.2, Number(e.target.value) || ext.length) }));
            document.getElementById('inspSiteElH')?.addEventListener('change', (e) => applyExt({ height: Math.max(0.02, Number(e.target.value) || 0.1) }));
            document.getElementById('inspSiteElRot')?.addEventListener('change', (e) => applyExt({ rotationDeg: Number(e.target.value) || 0 }));
            document.getElementById('inspSiteElMat')?.addEventListener('change', (e) => applyExt({ materialId: e.target.value || null }));
            document.getElementById('btnInspDelSiteEl')?.addEventListener('click', () => {
              const cmd = CasaCommandManager.createRemoveSiteElementCommand(state.archModel, ext.id);
              commandManager.execute(cmd);
              selectionManager.clear();
              recompute(true);
            });
            return;
          }
      }
      els.roomInspector.innerHTML = '<p class="muted">Entidade selecionada.</p>';
      return;
    }

    if (state.selectedLotZone) {
      const zoneInfo = {
        garagem: {
          title: 'Garagem Separada (Frente)',
          dim: '5,80 m × 6,00 m (34,80 m²)',
          desc: 'Estrutura independente na frente do terreno para 2 veículos, alinhada ao portão de correr e separada 11,81 m da casa.',
          list: ['6 sapatas isoladas + piso armado', 'Cobertura em telha termoacústica', 'Acesso direto em paver até o portão'],
        },
        portao: {
          title: 'Portão de Correr Único',
          dim: '4,40 m vão livre × 2,15 m alt.',
          desc: 'Portão único de correr na fachada frontal, deslizando para a direita atrás do muro de alvenaria de 5,02 m.',
          list: ['Abertura frontal única para veículos e acesso', 'Trilho nivelado + automatizador opcional'],
        },
        muros: {
          title: 'Muros de Alvenaria Perimetrais',
          dim: '115,6 m lineares × 2,20 m alt.',
          desc: 'Fechamento completo das laterais (50 m), fundos (10 m) e trechos frontais em alvenaria estruturada.',
          list: ['Pilares de concreto a cada 3,50 m', 'Viga cinta superior e reboco'],
        },
        quintal: {
          title: 'Quintal Fundos & Espera Lavanderia',
          dim: '10,00 m × 12,00 m (120 m²)',
          desc: 'Área permeável nos fundos com arborização e espera pronta (água fria Ø25 mm + esgoto Ø100 mm) para futura lavanderia no fundão.',
          list: ['Recuo de 12 m até os containers', 'Espera Lavanderia a y = 2,00 m'],
        },
        fossa_frente: {
          title: 'Fossa Séptica + Filtro + Sumidouro (Frente)',
          dim: '2,00 m × 3,40 m (Frente Dir.)',
          desc: 'Sistema de tratamento deslocado para a frente do terreno (junto ao jardim frontal direito), recebendo por gravidade CI-1, CI-2/CG e CI-3 com fácil acesso de manutenção pela rua.',
          list: ['Fossa 1.500 L + Filtro Anaeróbio + Sumidouro', 'Coleta fácil por caminhão limpa-fossa sem entrar nos fundos'],
        },
        passarela: {
          title: 'Passarela Lateral Direita & Cascata d’Água',
          dim: '1,30 m total (1,12 m livre)',
          desc: 'Casa deslocada à esquerda (0,32 m) ampliando o corredor lateral direito em elegante passarela paisagística com pisadas de pedra, vegetação tropical e cascata de água na parede lateral.',
          list: ['Passarela arborizada de 1,12 m livres', 'Cascata / espelho d’água em pedra ardósia c/ iluminação'],
        },
        lavanderia_futura: {
          title: 'Espera Lavanderia Futura (Fundão)',
          dim: 'y = 2,00 m · Fundo Direito',
          desc: 'Tubulação já dimensionada e deixada em espera no fundo do lote: ramal de água fria Ø25 mm vindo direto da Torre 2.000 L (R4) e retorno de esgoto Ø100 mm descendo pelo corredor direito.',
          list: ['Ponto hidráulico Ø25 mm direto da Caixa d’Água', 'Ligação esgoto Ø100 mm até a Fossa na frente'],
        },
        casa: {
          title: 'Casa Container + Recepção + Varanda',
          dim: '8,38 m × 14,69 m (implantação)',
          desc: 'Posicionada a 0,32 m da divisa esquerda para liberar ampla passarela direita (1,12 m livres). Calçada frontal externa com 1,20 m.',
          list: [`${fmtArea(state.layout.summary.coveredInternalArea)} área interna + ${fmtArea(state.layout.summary.deckArea)} varanda`, '16 sapatas (12 containers + 4 varanda)'],
        },
        caixa_agua: {
          title: "Torre Caixa d'Água 2.000 L (Fundos)",
          dim: '1,55 m × 1,55 m · H = 4,50 m',
          desc: 'Posição elevada nos fundos (1,75 m atrás da pérgola), alimentada pelo hidrômetro da rua (Ø25mm) e distribuindo por gravidade via Barrilete Ø32mm para a casa e espera da lavanderia no fundão.',
          list: ['Registro Geral (RG) no barrilete', 'Ramal Esq. Ø25mm (R1: Banho Suíte)', 'Ramal Dir. Ø25mm (R2/R3 + R4 Lavanderia Fundão)'],
        },
      }[state.selectedLotZone];

      if (zoneInfo) {
        els.roomInspector.innerHTML = `
          <h3>${zoneInfo.title}</h3>
          <p class="muted">${zoneInfo.desc}</p>
          <div class="inspector-metrics">
            <div class="metric-chip" style="grid-column:span 2"><span>Dimensões</span><strong>${zoneInfo.dim}</strong></div>
          </div>
          <ul class="feature-list">${zoneInfo.list.map((x) => `<li>${x}</li>`).join('')}</ul>
        `;
        return;
      }
    }

    const room = state.layout.rooms.find((r) => r.id === state.selectedRoomId);
    if (!room) {
      els.roomInspector.innerHTML = '<p class="muted">Clique em qualquer cômodo na planta para inspecionar.</p>';
      return;
    }

    const subHtml = room.subZones
      ? `<div class="subzone-list">${room.subZones
          .map((sz) => `<div class="subzone-item"><span>${sz.label}</span><strong>${fmtArea(sz.area)}</strong></div>`)
          .join('')}</div>`
      : '';

    const lightBtn = state.nightMode
      ? `<div style="margin-top:8px"><button id="btnToggleRoomLight" class="mini-btn" style="width:100%">
           Iluminação: ${state.roomLights[room.id] !== false ? 'Acesa' : 'Apagada'} (alternar)
         </button></div>`
      : '';

    els.roomInspector.innerHTML = `
      <h3>${room.name}</h3>
      <p class="muted">${room.description}</p>
      <div class="inspector-metrics">
        <div class="metric-chip"><span>Dimensões</span><strong>${fmtM(room.width)} × ${fmtM(room.length)}</strong></div>
        <div class="metric-chip"><span>Área Bruta / Útil</span><strong>${fmtArea(room.grossArea)} / ${fmtArea(room.netArea)}</strong></div>
      </div>
      <ul class="feature-list">${room.features.map((f) => `<li>${f}</li>`).join('')}</ul>
      ${subHtml}
      ${lightBtn}
    `;

    const btnL = document.getElementById('btnToggleRoomLight');
    if (btnL) {
      btnL.addEventListener('click', () => {
        state.roomLights[room.id] = state.roomLights[room.id] === false;
        savePersisted();
        renderInspector();
        r2d.setState(state);
      });
    }
  }

  function renderStageStepper() {
    if (state.projectMode === 'free_cad' || !state.budget || !state.budget.byStage) return;
    const st = CasaData.CONSTRUCTION_STAGES.find((s) => s.step === state.constructionStage) || CasaData.CONSTRUCTION_STAGES[9];
    els.stagePills.innerHTML = CasaData.CONSTRUCTION_STAGES.map(
      (s) => `<button class="stage-pill ${s.step === state.constructionStage ? 'active' : s.step < state.constructionStage ? 'done' : ''}" data-stage="${s.step}">${s.short}</button>`
    ).join('');

    els.stagePills.querySelectorAll('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopPlay();
        setStage(parseInt(btn.getAttribute('data-stage'), 10));
      });
    });

    const stageCost = state.budget.byStage[st.step] ? state.budget.byStage[st.step].total : 0;
    let cumCost = 0;
    for (let i = 1; i <= st.step; i++) cumCost += state.budget.byStage[i].total;

    els.stageDetails.innerHTML = `
      <div class="stepper-desc">
        <strong>Etapa ${st.step}/10: ${st.title}</strong> · <span class="tag">${st.duration}</span>
        <p>${st.summary}</p>
      </div>
      <div class="stepper-cost">
        <strong>Etapa: ${fmtBRL(stageCost)}</strong>
        <span>Acumulado: ${fmtBRL(cumCost)}</span>
      </div>
    `;
  }

  function setStage(n) {
    state.constructionStage = Math.max(1, Math.min(10, n));
    savePersisted();
    renderStageStepper();
    if (state.activeView === '3d') r3d.setState(state);
  }

  function stopPlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      els.btnStagePlay.textContent = '▶ Simular Obra';
    }
  }

  function togglePlay() {
    if (playTimer) {
      stopPlay();
      return;
    }
    if (state.constructionStage >= 10) setStage(1);
    els.btnStagePlay.textContent = '⏸ Pausar';
    playTimer = setInterval(() => {
      if (state.constructionStage >= 10) {
        stopPlay();
        return;
      }
      setStage(state.constructionStage + 1);
    }, 1500);
  }

  function renderSelectedFurnBox() {
    const item = state.furniture.find((f) => f.id === state.selectedFurnId);
    if (!item) {
      els.selectedFurnBox.innerHTML = '<p class="muted">Arraste um móvel na planta ou clique para girar (R) e excluir (Del).</p>';
      return;
    }
    els.selectedFurnBox.innerHTML = `
      <div><strong>${esc(item.label)}</strong> (${fmtM(item.w)} × ${fmtM(item.h)})</div>
      <div class="muted" style="font-size:11px">Rotação: ${item.rot || 0}°</div>
      <div class="furn-actions">
        <button id="btnRotFurn">Girar 90° (R)</button>
        <button id="btnDelFurn" class="danger">Excluir (Del)</button>
      </div>
    `;
    document.getElementById('btnRotFurn').addEventListener('click', rotateSelectedFurniture);
    document.getElementById('btnDelFurn').addEventListener('click', deleteSelectedFurniture);
  }

  function rotateSelectedFurniture() {
    if (!state.selectedFurnId) return;
    const item = state.furniture.find((f) => f.id === state.selectedFurnId);
    if (!item) return;
    pushHistory();
    item.rot = ((item.rot || 0) + 90) % 360;
    state.customFurniture = true;
    savePersisted();
    renderSelectedFurnBox();
    r2d.setState(state);
    if (state.activeView === '3d') r3d.setState(state);
  }

  function deleteSelectedFurniture() {
    if (!state.selectedFurnId) return;
    pushHistory();
    state.furniture = state.furniture.filter((f) => f.id !== state.selectedFurnId);
    state.selectedFurnId = null;
    state.customFurniture = true;
    savePersisted();
    renderSelectedFurnBox();
    r2d.setState(state);
    if (state.activeView === '3d') r3d.setState(state);
  }

  // ================= PAINEL DE CORES (UI) =================
  function applyPaletteTo3D() {
    r3d.setPalette(state.palette);
  }

  function renderPalettePanel() {
    if (!els.paletteSwatches) return;
    els.paletteSwatches.innerHTML = PALETTE_KEYS.map(
      (p) => `<div class="palette-sw">
        <input type="color" id="palIn_${p.key}" value="${state.palette[p.key]}" data-pal-key="${p.key}" />
        <label for="palIn_${p.key}">${p.label}</label>
      </div>`
    ).join('');

    els.paletteSwatches.querySelectorAll('[data-pal-key]').forEach((inp) => {
      inp.addEventListener('input', () => {
        state.palette[inp.getAttribute('data-pal-key')] = inp.value;
        applyPaletteTo3D();
        savePersisted();
      });
    });

    els.palettePresets.innerHTML = PALETTE_PRESETS.map(
      (pr) => `<button class="palette-preset" data-pal-preset="${pr.id}" title="${pr.label}">
        <i style="background:${pr.colors.container}"></i>${pr.label}
      </button>`
    ).join('');

    els.palettePresets.querySelectorAll('[data-pal-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PALETTE_PRESETS.find((p) => p.id === btn.getAttribute('data-pal-preset'));
        if (!preset) return;
        Object.assign(state.palette, preset.colors);
        renderPalettePanel();
        applyPaletteTo3D();
        savePersisted();
      });
    });
  }

  function buildCatalog() {
    els.furnitureCatalog.innerHTML = CasaData.FURNITURE_CATALOG.map(
      (c) => `<button class="catalog-btn" data-add-kind="${c.kind}">+ ${c.label}</button>`
    ).join('');

    els.furnitureCatalog.querySelectorAll('[data-add-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.getAttribute('data-add-kind');
        const spec = CasaData.FURNITURE_CATALOG.find((c) => c.kind === kind);
        if (!spec) return;
        const targetRoom = state.layout.rooms.find((r) => r.id === state.selectedRoomId) || state.layout.rooms.find((r) => r.id === 'sala');
        const cx = (targetRoom.x0 + targetRoom.x1) / 2;
        const cy = (targetRoom.y0 + targetRoom.y1) / 2;
        const newItem = {
          id: 'f_custom_' + Date.now().toString(36),
          kind: spec.kind,
          label: spec.label,
          x: CasaData.round2(cx - spec.w / 2),
          y: CasaData.round2(cy - spec.h / 2),
          w: spec.w,
          h: spec.h,
          rot: 0,
          roomId: targetRoom.id,
          fixed: false,
        };
        pushHistory();
        state.furniture.push(newItem);
        state.selectedFurnId = newItem.id;
        state.customFurniture = true;
        savePersisted();
        renderSelectedFurnBox();
        r2d.setState(state);
        if (state.activeView === '3d') r3d.setState(state);
      });
    });
  }

  function renderModeBanner() {
    if (state.measureMode) {
      els.modeBanner.textContent = 'Modo Trena: clique em 2 pontos da planta para medir · Esc para sair';
      els.modeBanner.classList.remove('hidden');
    } else if (state.editFurnMode) {
      els.modeBanner.textContent = 'Edição de Móveis: arraste para posicionar · R para girar · Del para excluir';
      els.modeBanner.classList.remove('hidden');
    } else {
      els.modeBanner.classList.add('hidden');
    }
  }

  function renderEngineeringTab() {
    if (state.projectMode === 'free_cad') {
      SectionRenderer.renderArchEngineeringView(els.engineeringHost, state.archModel, state.projectQuantities, state, {
        onInspectWall(wallId) {
          const lvl = state.archModel && state.archModel.levels && state.archModel.levels[0];
          if (!lvl || !selectionManager) return;
          selectionManager.select({ entityType: 'wall', entityId: wallId, levelId: lvl.id }, false);
          switchView('2d');
          r2d.setState(state);
          renderInspector();
        },
        onExportArchTakeoffCsv() {
          const q = state.projectQuantities;
          const rows = [['Etapa', 'Item', 'Unidade', 'Qtd bruta', 'Qtd compra', 'Peso (kg)']];
          ((q && q.items) || []).forEach((it) => rows.push([it.stageLabel, it.name, it.commercialUnit || it.unit, it.grossQuantity, it.purchaseQuantity, it.estimatedWeightKg == null ? '' : it.estimatedWeightKg]));
          const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
          downloadBlob(`quantitativos-${slugName(state.activeProjectName)}.csv`, '\ufeff' + csv, 'text/csv;charset=utf-8');
        },
      });
      return;
    }
    SectionRenderer.renderEngineeringView(els.engineeringHost, state.layout, state.footings, state, {
      onChangeSoil(soilKey) {
        state.soilType = soilKey;
        recompute(true);
      },
      onChangeFloor(floorKey) {
        state.floorSystem = floorKey;
        recompute(true);
      },
      onExportTakeoffCsv() {
        const elec = CasaData.computeElectricalTakeoff(state.layout);
        const plumb = CasaData.computePlumbingTakeoff(state.layout);
        const csv = CasaData.takeoffToCsv(elec, plumb);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'lista-eletrica-hidraulica-abnt.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
    });
  }

  function renderBudgetTab() {
    const isArch = state.projectMode === 'free_cad';
    SectionRenderer.renderBudgetView(els.budgetHost, isArch ? (state.archBudget || CasaCostEngine.estimateProjectCost(null, componentRegistry, {})) : state.budget, state, {
      onChangeFinish(level) {
        pushHistory();
        state.finishLevel = level;
        recompute(true);
      },
      onToggleOpt(key, val) {
        pushHistory();
        state.budgetOptions[key] = val;
        recompute(true);
      },
      onEditPrice(priceKey, val) {
        pushHistory();
        state.customPrices[priceKey] = val;
        recompute(true);
      },
      onEditActualSpent(itemId, val) {
        pushHistory();
        if (val > 0) state.actualSpent[itemId] = val;
        else delete state.actualSpent[itemId];
        savePersisted();
        renderBudgetTab();
      },
      onChangeStageStatus(step, status) {
        pushHistory();
        state.stageStatus[step] = status;
        savePersisted();
        renderBudgetTab();
      },
      onChangeMonthlyBudget(val) {
        pushHistory();
        state.monthlyBudget = val;
        savePersisted();
        renderBudgetTab();
      },
      onResetPrices() {
        pushHistory();
        state.customPrices = {};
        recompute(true);
      },
      onExportCsv() {
        const csv = isArch ? CasaCostEngine.projectBudgetToCsv(state.archBudget) : CasaBudget.budgetToCsv(state.budget);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `orcamento-${slugName(state.activeProjectName)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
    });
  }

  function updateSolarUi() {
    const h = Math.floor(state.solarHour);
    const m = Math.round((state.solarHour - h) * 60);
    els.slSolarHour.value = state.solarHour;
    els.slNorthDeg.value = state.northDeg;
    els.valSolarReadout.textContent = `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')} · N ${state.northDeg}°`;
  }

  function exitFirstPersonIfNeeded() {
    if (state.firstPerson) {
      state.firstPerson = false;
      r3d.setFirstPerson(false);
      els.btnFirstPerson.classList.remove('active');
      els.fpHint3d.classList.add('hidden');
    }
  }

  function openDossierModal() {
    // Garante que Planta 2D e Terreno 50x10m renderizaram antes de clonar seus SVGs
    r2d.setState(state);
    lot2d.setState(state);
    const svgHouse = els.canvas2dHost.querySelector('svg') ? els.canvas2dHost.querySelector('svg').outerHTML : '';
    const svgLot = els.lot2dHost.querySelector('svg') ? els.lot2dHost.querySelector('svg').outerHTML : '';
    const archData = state.projectMode === 'free_cad'
      ? { archModel: state.archModel, projectQuantities: state.projectQuantities, archBudget: state.archBudget }
      : undefined;
    els.dossierContent.innerHTML = SectionRenderer.buildDossierHtml(state.layout, state.footings, state.budget, state, svgHouse, svgLot, archData);
    els.dossierModal.classList.remove('hidden');
  }

  function switchView(view) {
    if (view === 'lot' && state.projectMode === 'free_cad') view = '2d';
    state.activeView = view;
    const isDash = view === 'dashboard';
    const isFullTable = view === 'section' || view === 'budget' || view === 'compras';
    document.body.classList.toggle('dashboard-active', isDash);
    document.body.classList.toggle('full-width-view', !isDash && isFullTable);
    if (els.btnBackToProjects) els.btnBackToProjects.classList.toggle('hidden', isDash);
    if (els.viewDashboard) els.viewDashboard.classList.toggle('active', isDash);

    document.querySelectorAll('.tab-btn').forEach((b) => {
      const active = !isDash && b.getAttribute('data-view') === view;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.getElementById('view2d').classList.toggle('active', view === '2d');
    document.getElementById('viewLot').classList.toggle('active', view === 'lot');
    document.getElementById('view3d').classList.toggle('active', view === '3d');
    document.getElementById('viewSection').classList.toggle('active', view === 'section');
    document.getElementById('viewBudget').classList.toggle('active', view === 'budget');
    document.getElementById('viewCompras').classList.toggle('active', view === 'compras');

    if (view !== '3d') {
      stopPlay();
      exitFirstPersonIfNeeded();
      if (els.tooltip3d) els.tooltip3d.classList.add('hidden');
      document.querySelectorAll('.pop-3d').forEach((p) => p.classList.add('hidden'));
      document.querySelectorAll('[data-pop-target]').forEach((b) => b.classList.remove('active'));
    }
    if (typeof r3d.setActive === 'function') r3d.setActive(view === '3d');
    if (isDash) renderDashboard();
    if (view === 'lot') lot2d.setState(state);
    if (view === '3d') {
      r3d.setState(state);
      if (state.projectMode === 'free_cad' && typeof r3d.frameProject === 'function') {
        r3d.frameProject();
      }
    }
    if (view === 'section') renderEngineeringTab();
    if (view === 'budget') renderBudgetTab();
    if (view === 'compras') renderComprasTab();
  }

  function renderAll() {
    document.body.classList.toggle('night-mode', state.nightMode);
    document.body.classList.toggle('free-cad-mode', state.projectMode === 'free_cad');
    if (els.brandSubtitle) {
      els.brandSubtitle.textContent = state.projectMode === 'free_cad'
        ? 'Modo CAD Genérico (m)'
        : 'Casa Container 40ft HC + Steel Frame';
    }
    els.btnNight.classList.toggle('night-active', state.nightMode);
    els.btnEditFurn.classList.toggle('active', state.editFurnMode);
    els.btnMeasure.classList.toggle('active', state.measureMode);
    els.furniturePanel.classList.toggle('hidden', !state.editFurnMode);

    document.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.checked = Boolean(state.layers[cb.getAttribute('data-layer')]);
    });

    renderKPIsAndWarnings();
    renderInspector();
    renderSelectedFurnBox();
    renderModeBanner();
    renderStageStepper();
    updateCadParamsUI();
    updateSiteParamsUI();

    r2d.setState(state);
    if (state.activeView === 'lot') lot2d.setState(state);
    if (state.activeView === '3d') r3d.setState(state);
    if (state.activeView === 'section') renderEngineeringTab();
    if (state.activeView === 'budget') renderBudgetTab();
    if (state.activeView === 'compras') renderComprasTab();
  }

  const CAD_TOOL_LABELS = {
    select: 'Selecionar',
    pan: 'Navegar',
    move: 'Mover',
    wall: 'Parede',
    room: 'Cômodo',
    door: 'Porta',
    window: 'Janela',
    measure: 'Trena',
    split: 'Dividir',
    trim: 'Aparar',
    extend: 'Estender',
  };

  function syncWallDraftPropsFromInputs() {
    const mode = document.getElementById('selCadWallMode')?.value || state.wallCreateMode || 'two_points';
    const thick = Math.max(0.05, Number(document.getElementById('inpCadWallThick')?.value) || 0.15);
    const height = Math.max(0.5, Number(document.getElementById('inpCadWallHeight')?.value) || 2.90);
    const elevVal = document.getElementById('inpCadWallElev')?.value;
    const elev = elevVal !== undefined && elevVal !== '' && Number.isFinite(Number(elevVal)) ? Number(elevVal) : 0;
    const align = document.getElementById('selCadWallAlign')?.value || 'center';
    const sys = document.getElementById('selCadWallSystem')?.value || 'alvenaria';
    const angRaw = document.getElementById('inpCadWallAngle')?.value;
    const ang = angRaw !== undefined && angRaw.trim() !== '' && Number.isFinite(Number(angRaw)) ? Number(angRaw) : null;
    const lenRaw = document.getElementById('inpCadWallLen')?.value;
    const len = lenRaw !== undefined && lenRaw.trim() !== '' && Number.isFinite(Number(lenRaw)) ? Number(lenRaw) : null;
    const offset = Math.max(0.05, Number(document.getElementById('inpCadWallOffset')?.value) || 1.0);
    const sysMatMap = {
      alvenaria: 'reboco',
      drywall: 'drywall',
      steel_frame: 'reboco',
      container: 'aco-corten',
      concreto: 'concreto-aparente',
      madeira: 'madeira-natural',
      vidro: 'vidro',
      personalizado: 'reboco',
    };
    state.wallCreateMode = mode;
    state.wallDraftProps = {
      wallCreateMode: mode,
      thickness: thick,
      height,
      elevation: elev,
      alignment: align,
      constructionSystemId: sys,
      materialId: sysMatMap[sys] || 'reboco',
      offsetM: offset,
      lengthM: len,
      angleDeg: ang,
    };
    if (r2d && typeof r2d.setState === 'function') r2d.setState(state);
  }

  function updateCadParamsUI() {
    const tool = state.activeTool || 'select';
    const badge = document.getElementById('cadActiveToolBadge');
    if (badge) badge.textContent = CAD_TOOL_LABELS[tool] || tool;

    document.querySelectorAll('[data-cad-tool]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-cad-tool') === tool);
    });

    const panel = document.getElementById('cadParamsPanel');
    if (panel) {
      panel.querySelectorAll('[data-param-tools]').forEach((el) => {
        const allowed = (el.getAttribute('data-param-tools') || '').split(/\s+/).filter(Boolean);
        el.classList.toggle('hidden', !allowed.includes(tool));
      });
    }

    const selItems = selectionManager ? selectionManager.getSelected() : [];
    const hasSel = Boolean(selItems.length > 0);
    const selWallCount = selItems.filter((s) => s.entityType === 'wall').length;
    const btnDel = document.getElementById('btnCadDeleteSelected');
    if (btnDel) btnDel.disabled = !hasSel;
    const btnDup = document.getElementById('btnCadDuplicate');
    if (btnDup) btnDup.disabled = !hasSel;
    const btnTrim = document.getElementById('btnWallToolTrim');
    if (btnTrim) btnTrim.classList.toggle('active', tool === 'trim');
    const btnExtend = document.getElementById('btnWallToolExtend');
    if (btnExtend) btnExtend.classList.toggle('active', tool === 'extend');
    const btnMerge = document.getElementById('btnWallMergeSelected');
    if (btnMerge) btnMerge.disabled = selWallCount !== 2;
  }

  function updateSiteParamsUI() {
    if (!els.siteParamsPanel || state.projectMode !== 'free_cad' || !state.archModel) return;
    const site = state.archModel.site;
    const hasLot = Boolean(site && site.lot);
    if (els.siteEmptyBox) els.siteEmptyBox.classList.toggle('hidden', hasLot);
    if (els.siteActiveBox) els.siteActiveBox.classList.toggle('hidden', !hasLot);
    if (els.btnRemoveSite) els.btnRemoveSite.classList.toggle('hidden', !hasLot);
    if (!hasLot) return;

    const lot = site.lot;
    const pl = site.placement || { x: 0, y: 0, rotationDeg: 0 };
    if (els.siteLotW && document.activeElement !== els.siteLotW) els.siteLotW.value = String(lot.width);
    if (els.siteLotL && document.activeElement !== els.siteLotL) els.siteLotL.value = String(lot.length);
    if (els.siteStreetOrient) els.siteStreetOrient.value = lot.streetOrientation || 'south';
    if (els.sitePlaceX && document.activeElement !== els.sitePlaceX) els.sitePlaceX.value = String(pl.x);
    if (els.sitePlaceY && document.activeElement !== els.sitePlaceY) els.sitePlaceY.value = String(pl.y);
    if (els.sitePlaceRot && document.activeElement !== els.sitePlaceRot) els.sitePlaceRot.value = String(pl.rotationDeg);

    if (els.siteSetbacksSummary && typeof CasaArchModel !== 'undefined') {
      els.siteSetbacksSummary.innerHTML = '';
      const sb = CasaArchModel.computeSetbacks(state.archModel);
      if (sb && sb.hasGeometry) {
        const line1 = document.createElement('div');
        line1.textContent = `Recuos — Frente: ${sb.front.toFixed(2)}m • Fundos: ${sb.back.toFixed(2)}m`;
        const line2 = document.createElement('div');
        line2.textContent = `Esq.: ${sb.left.toFixed(2)}m • Dir.: ${sb.right.toFixed(2)}m`;
        els.siteSetbacksSummary.appendChild(line1);
        els.siteSetbacksSummary.appendChild(line2);
        if (!sb.withinLot) {
          const warn = document.createElement('div');
          warn.style.color = '#f87171';
          warn.style.fontWeight = '700';
          warn.textContent = 'Atenção: construção ultrapassa os limites do lote.';
          els.siteSetbacksSummary.appendChild(warn);
        }
      } else {
        const p = document.createElement('div');
        p.className = 'muted';
        p.textContent = `Lote ${lot.width.toFixed(2)}×${lot.length.toFixed(2)} m (${(lot.width * lot.length).toFixed(2)} m²). Desenhe para calcular recuos.`;
        els.siteSetbacksSummary.appendChild(p);
      }
    }

    if (els.siteElementsList) {
      els.siteElementsList.innerHTML = '';
      for (const ext of site.elements || []) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;padding:3px 6px;background:var(--bg-elevated);border-radius:4px;';
        const lbl = document.createElement('span');
        lbl.textContent = `${ext.label} (${ext.width}×${ext.length}m)`;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'mini-btn';
        rm.textContent = '×';
        rm.title = 'Remover elemento externo';
        rm.addEventListener('click', () => {
          commandManager.execute(CasaCommandManager.createRemoveSiteElementCommand(state.archModel, ext.id));
          recompute(true);
        });
        row.appendChild(lbl);
        row.appendChild(rm);
        els.siteElementsList.appendChild(row);
      }
    }
  }

  function setCadTool(tool) {
    if (!tool) return;
    state.activeTool = tool;
    state.measureMode = tool === 'measure';
    updateCadParamsUI();
    updateSiteParamsUI();
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    els.kpiBudgetBox.addEventListener('click', () => switchView('budget'));

    document.querySelectorAll('.preset-btn[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn[data-preset]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        exitFirstPersonIfNeeded();
        const preset = btn.getAttribute('data-preset');
        if (state.plumbingOnly || state.electricalOnly) {
          state.plumbingOnly = false;
          state.electricalOnly = false;
          els.btnPlumbingOnly.classList.remove('active');
          els.btnElectricalOnly.classList.remove('active');
          els.plumbingLegend3d.classList.add('hidden');
          els.electricalLegend3d.classList.add('hidden');
        }
        if (preset === 'steelframe') {
          stopPlay();
          if (state.cutaway) {
            state.cutaway = false;
            els.btnToggleRoof.classList.remove('active');
            els.btnToggleRoof.textContent = 'Cortar Telhado';
          }
          setStage(4);
        } else if (preset === 'sapatas') {
          stopPlay();
          setStage(2);
        } else if (state.constructionStage < 10 && (preset === 'casa' || preset === 'recepcao' || preset === 'interior' || preset === 'cozinha' || preset === 'suite' || preset === 'corredor' || preset === 'garagem')) {
          setStage(10);
        } else {
          r3d.setState(state);
        }
        r3d.setPreset(preset);
        closePopovers3d();
      });
    });

    // Popovers exclusivos na toolbar 3D (apenas 1 aberto por vez)
    function closePopovers3d(exceptId) {
      document.querySelectorAll('.pop-3d').forEach((p) => {
        if (!exceptId || p.id !== exceptId) p.classList.add('hidden');
      });
      document.querySelectorAll('[data-pop-target]').forEach((b) => {
        const tid = b.getAttribute('data-pop-target');
        const target = tid ? document.getElementById(tid) : null;
        b.classList.toggle('active', Boolean(target && !target.classList.contains('hidden')));
      });
    }

    document.querySelectorAll('[data-pop-target]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tid = btn.getAttribute('data-pop-target');
        const target = tid ? document.getElementById(tid) : null;
        if (!target) return;
        const willOpen = target.classList.contains('hidden');
        closePopovers3d(willOpen ? tid : null);
        if (willOpen) target.classList.remove('hidden');
        btn.classList.toggle('active', willOpen);
      });
    });

    if (els.canvas3d) {
      els.canvas3d.addEventListener('pointerdown', () => closePopovers3d());
    }

    // Grupo 1: 7 Câmeras padrão + Enquadramento
    document.querySelectorAll('[data-std-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exitFirstPersonIfNeeded();
        document.querySelectorAll('[data-std-cam], .preset-btn[data-preset]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (typeof r3d.setStandardCamera === 'function') {
          r3d.setStandardCamera(btn.getAttribute('data-std-cam'));
        }
        closePopovers3d();
      });
    });

    const frameProjFn = () => {
      exitFirstPersonIfNeeded();
      if (typeof r3d.frameProject === 'function') r3d.frameProject();
      closePopovers3d();
    };
    document.getElementById('btnFrameProject3d')?.addEventListener('click', frameProjFn);
    document.getElementById('btnQuickFrame3d')?.addEventListener('click', frameProjFn);
    document.getElementById('btnFrameSelected3d')?.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      const primary = selectionManager ? selectionManager.getPrimary() : null;
      const ok = primary && typeof r3d.frameEntity === 'function' ? r3d.frameEntity(primary.entityId) : false;
      if (!ok && typeof r3d.frameProject === 'function') r3d.frameProject();
      closePopovers3d();
    });

    // Grupo 2: Navegação Orbit / Pan / Zoom
    const btnOrbit = document.getElementById('btnNavOrbit3d');
    const btnPan = document.getElementById('btnNavPan3d');
    btnOrbit?.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      if (typeof r3d.setNavMode === 'function') r3d.setNavMode('orbit');
      btnOrbit.classList.add('active');
      btnPan?.classList.remove('active');
    });
    btnPan?.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      if (typeof r3d.setNavMode === 'function') r3d.setNavMode('pan');
      btnPan.classList.add('active');
      btnOrbit?.classList.remove('active');
    });

    const zoom3dBy = (factor) => {
      if (!r3d || r3d.fallback2D || !r3d.camera || !r3d.controls) return;
      const offset = r3d.camera.position.clone().sub(r3d.controls.target);
      const len = offset.length();
      const nextLen = Math.max(r3d.controls.minDistance || 1.2, Math.min(r3d.controls.maxDistance || 72, len * factor));
      offset.setLength(nextLen);
      r3d.camera.position.copy(r3d.controls.target).add(offset);
      r3d.controls.update();
    };
    document.getElementById('btnZoomIn3d')?.addEventListener('click', () => zoom3dBy(0.82));
    document.getElementById('btnZoomOut3d')?.addEventListener('click', () => zoom3dBy(1.22));

    // Grupo 3: Modos Completo / Estrutura
    const btnFull = document.getElementById('btnModeFull3d');
    const btnStruct = document.getElementById('btnModeStruct3d');
    btnFull?.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      state.cutaway = false;
      state.plumbingOnly = false;
      state.electricalOnly = false;
      els.btnToggleRoof.classList.remove('active');
      els.btnPlumbingOnly?.classList.remove('active');
      els.btnElectricalOnly?.classList.remove('active');
      els.plumbingLegend3d?.classList.add('hidden');
      els.electricalLegend3d?.classList.add('hidden');
      btnFull.classList.add('active');
      btnStruct?.classList.remove('active');
      if (state.projectMode !== 'free_cad') state.constructionStage = 10;
      r3d.setState(state);
    });
    btnStruct?.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      state.plumbingOnly = false;
      state.electricalOnly = false;
      state.cutaway = true;
      els.btnToggleRoof.classList.add('active');
      btnStruct.classList.add('active');
      btnFull?.classList.remove('active');
      if (state.projectMode !== 'free_cad') state.constructionStage = 4;
      r3d.setState(state);
    });

    document.getElementById('btnNight3dSync')?.addEventListener('click', () => {
      state.nightMode = !state.nightMode;
      savePersisted();
      renderAll();
    });

    els.btnToggleRoof.addEventListener('click', () => {
      state.cutaway = !state.cutaway;
      els.btnToggleRoof.classList.toggle('active', state.cutaway);
      r3d.setState(state);
    });

    const btnSectionClip3d = document.getElementById('btnSectionClip3d');
    const sectionClipControls = document.getElementById('sectionClipControls');
    const sectionClipAxis = document.getElementById('sectionClipAxis');
    const sectionClipOffset = document.getElementById('sectionClipOffset');
    if (btnSectionClip3d) {
      let clipEnabled = false;
      const applyClip = () => {
        if (!r3d || typeof r3d.setVerticalSectionClip !== 'function') return;
        r3d.setVerticalSectionClip({
          enabled: clipEnabled,
          axis: sectionClipAxis ? sectionClipAxis.value : 'z',
          offset: sectionClipOffset ? Number(sectionClipOffset.value) : 0,
        });
        if (typeof r3d.renderOnce === 'function') r3d.renderOnce();
      };
      btnSectionClip3d.addEventListener('click', () => {
        clipEnabled = !clipEnabled;
        btnSectionClip3d.classList.toggle('active', clipEnabled);
        if (sectionClipControls) sectionClipControls.style.display = clipEnabled ? 'inline-flex' : 'none';
        applyClip();
      });
      if (sectionClipAxis) sectionClipAxis.addEventListener('change', applyClip);
      if (sectionClipOffset) sectionClipOffset.addEventListener('input', applyClip);
    }

    els.btnFirstPerson.addEventListener('click', () => {
      state.firstPerson = !state.firstPerson;
      if (state.firstPerson && (state.plumbingOnly || state.electricalOnly)) {
        state.plumbingOnly = false;
        state.electricalOnly = false;
        els.btnPlumbingOnly.classList.remove('active');
        els.btnElectricalOnly.classList.remove('active');
        els.plumbingLegend3d.classList.add('hidden');
        els.electricalLegend3d.classList.add('hidden');
      }
      if (state.firstPerson && state.constructionStage < 10) setStage(10);
      else r3d.setState(state);
      els.btnFirstPerson.classList.toggle('active', state.firstPerson);
      els.fpHint3d.classList.toggle('hidden', !state.firstPerson);
      r3d.setFirstPerson(state.firstPerson);
    });

    els.btnExitFp.addEventListener('click', exitFirstPersonIfNeeded);

    els.btnPlumbingOnly.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      state.plumbingOnly = !state.plumbingOnly;
      if (state.plumbingOnly) state.electricalOnly = false;
      els.btnPlumbingOnly.classList.toggle('active', state.plumbingOnly);
      els.btnElectricalOnly.classList.remove('active');
      els.plumbingLegend3d.classList.toggle('hidden', !state.plumbingOnly);
      els.electricalLegend3d.classList.add('hidden');
      if (state.plumbingOnly) {
        stopPlay();
        setStage(10);
        r3d.setPreset('encanamento');
      } else {
        r3d.setState(state);
      }
    });

    els.btnElectricalOnly.addEventListener('click', () => {
      exitFirstPersonIfNeeded();
      state.electricalOnly = !state.electricalOnly;
      if (state.electricalOnly) state.plumbingOnly = false;
      els.btnElectricalOnly.classList.toggle('active', state.electricalOnly);
      els.btnPlumbingOnly.classList.remove('active');
      els.electricalLegend3d.classList.toggle('hidden', !state.electricalOnly);
      els.plumbingLegend3d.classList.add('hidden');
      if (state.electricalOnly) {
        stopPlay();
        setStage(10);
        r3d.setPreset('eletrica');
      } else {
        r3d.setState(state);
      }
    });

    els.btnPaletteToggle.addEventListener('click', () => {
      const collapsed = els.paletteBody3d.classList.toggle('collapsed');
      els.btnPaletteToggle.innerHTML = collapsed ? '&#9654;' : '&#9662;';
    });

    els.btnPaletteReset.addEventListener('click', () => {
      Object.assign(state.palette, PALETTE_DEFAULT);
      renderPalettePanel();
      applyPaletteTo3D();
      savePersisted();
    });

    els.btnShowOutlets.addEventListener('click', () => {
      state.showOutlets3D = !state.showOutlets3D;
      els.btnShowOutlets.classList.toggle('active', state.showOutlets3D);
      r3d.setState(state);
    });

    els.btnSnap3d.addEventListener('click', () => {
      const url = r3d.capturePngDataUrl();
      if (!url) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = `casa-container-3d-etapa${state.constructionStage}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });

    els.slSolarHour.addEventListener('input', () => {
      state.solarHour = parseFloat(els.slSolarHour.value);
      updateSolarUi();
      r3d.setSolar(state.solarHour, state.northDeg);
      savePersisted();
    });
    els.slNorthDeg.addEventListener('input', () => {
      state.northDeg = parseFloat(els.slNorthDeg.value);
      updateSolarUi();
      r3d.setSolar(state.solarHour, state.northDeg);
      savePersisted();
    });

    els.btnStagePrev.addEventListener('click', () => { stopPlay(); setStage(state.constructionStage - 1); });
    els.btnStageNext.addEventListener('click', () => { stopPlay(); setStage(state.constructionStage + 1); });
    els.btnStagePlay.addEventListener('click', togglePlay);

    const bindSlider = (inputEl, key) => {
      inputEl.addEventListener('pointerdown', pushHistory);
      inputEl.addEventListener('input', () => {
        state.config[key] = parseFloat(inputEl.value);
        recompute(true);
      });
    };
    bindSlider(els.slLeftQuarto, 'leftQuartoLen');
    bindSlider(els.slLeftBanho, 'leftBanheiroLen');
    bindSlider(els.slLeftCloset, 'leftClosetLen');
    bindSlider(els.slRightCozinha, 'rightCozinhaLen');
    bindSlider(els.slRightDespensa, 'rightDespensaLen');
    bindSlider(els.slRightBanho, 'rightBanheiroLen');

    els.btnResetConfig.addEventListener('click', () => {
      pushHistory();
      state.config = Object.assign({}, CasaData.DEFAULT_CONFIG);
      state.customFurniture = false;
      recompute(false);
    });

    els.btnResetFurn.addEventListener('click', () => {
      pushHistory();
      state.customFurniture = false;
      state.selectedFurnId = null;
      recompute(false);
    });

    els.btnUndo.addEventListener('click', undo);
    if (els.btnRedo) els.btnRedo.addEventListener('click', redo);

    function downloadJsonString(jsonStr, filename) {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'projeto-casa-container.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    els.btnSaveJson.addEventListener('click', async () => {
      if (projectStorage && state.activeProjectId) {
        try {
          await projectStorage.updateProject(state.activeProjectId, buildPersistableData());
          const jsonStr = await projectStorage.exportProjectJson(state.activeProjectId);
          const slug = (state.activeProjectName || 'projeto').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          downloadJsonString(jsonStr, `${slug || 'projeto'}.json`);
          return;
        } catch (_) {}
      }
      const data = Object.assign({ schemaVersion: '2.0.0', version: 'casa-container-v14', exportedAt: new Date().toISOString() }, buildPersistableData());
      downloadJsonString(JSON.stringify(data, null, 2), 'projeto-casa-container.json');
    });

    els.btnLoadJson.addEventListener('click', () => els.inpLoadJson.click());
    if (els.btnDashImport) els.btnDashImport.addEventListener('click', () => els.inpLoadJson.click());
    if (els.btnBackToProjects) {
      els.btnBackToProjects.addEventListener('click', async () => {
        await flushPendingSave();
        state.activeProjectId = null;
        pendingSaveProjectId = null;
        pendingSavePayload = null;
        switchView('dashboard');
      });
    }
    if (els.btnDashNewEmpty) {
      els.btnDashNewEmpty.addEventListener('click', () => openCreateProjectModal('empty'));
    }
    if (els.btnDashNewFromTemplate) {
      els.btnDashNewFromTemplate.addEventListener('click', () => openCreateProjectModal('template'));
    }
    if (els.btnCloseCreateModal) els.btnCloseCreateModal.addEventListener('click', closeCreateProjectModal);
    if (els.btnCancelCreateProj) els.btnCancelCreateProj.addEventListener('click', closeCreateProjectModal);
    if (els.btnCreateModeEmpty) els.btnCreateModeEmpty.addEventListener('click', () => setCreateModalMode('empty'));
    if (els.btnCreateModeTemplate) els.btnCreateModeTemplate.addEventListener('click', () => setCreateModalMode('template'));
    if (els.createUseSiteCheckbox) {
      els.createUseSiteCheckbox.addEventListener('change', () => syncCreateSiteFieldsVisibility());
    }
    if (els.projectCreateForm) {
      els.projectCreateForm.addEventListener('submit', handleCreateProjectSubmit);
    }
    if (els.btnEnableSite) {
      els.btnEnableSite.addEventListener('click', () => {
        if (!state.archModel || typeof CasaCommandManager === 'undefined') return;
        const w = Number(els.siteInitW ? els.siteInitW.value : NaN);
        const l = Number(els.siteInitL ? els.siteInitL.value : NaN);
        if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(l) || l <= 0) {
          showToast('Informe largura e comprimento positivos para o terreno.', 'warn');
          return;
        }
        commandManager.execute(CasaCommandManager.createSetSiteCommand(state.archModel, {
          lot: { width: w, length: l, streetOrientation: 'south' },
          placement: { x: 0, y: 0, rotationDeg: 0 },
        }));
        r2d.resetView();
        recompute(true);
      });
    }
    if (els.btnRemoveSite) {
      els.btnRemoveSite.addEventListener('click', async () => {
        if (!state.archModel || !state.archModel.site) return;
        const ok = await showConfirmDialog({
          title: 'Remover terreno',
          message: 'Remover o terreno e os elementos externos vinculados deste projeto?',
          confirmText: 'Remover',
        });
        if (!ok) return;
        commandManager.execute(CasaCommandManager.createSetSiteCommand(state.archModel, null));
        recompute(true);
        showToast('Terreno removido do projeto.');
      });
    }
    if (els.btnApplySite) {
      els.btnApplySite.addEventListener('click', () => {
        if (!state.archModel || !state.archModel.site) return;
        const w = Number(els.siteLotW ? els.siteLotW.value : NaN);
        const l = Number(els.siteLotL ? els.siteLotL.value : NaN);
        const orient = els.siteStreetOrient ? els.siteStreetOrient.value : 'south';
        const px = Number(els.sitePlaceX ? els.sitePlaceX.value : 0);
        const py = Number(els.sitePlaceY ? els.sitePlaceY.value : 0);
        const prot = Number(els.sitePlaceRot ? els.sitePlaceRot.value : 0);
        if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(l) || l <= 0 || ![px, py, prot].every(Number.isFinite)) {
          showToast('Valores de terreno ou posição inválidos.', 'warn');
          return;
        }
        commandManager.runTransaction([
          CasaCommandManager.createUpdateSiteLotCommand(state.archModel, { width: w, length: l, streetOrientation: orient }),
          CasaCommandManager.createSetPlacementCommand(state.archModel, { x: px, y: py, rotationDeg: prot }),
        ], { description: 'Atualizar terreno e implantação' });
        recompute(true);
      });
    }
    const addQuickExt = (type, label, w, l, mat) => {
      if (!state.archModel || !state.archModel.site) return;
      const lot = state.archModel.site.lot;
      const x = Math.max(0, Number(((lot.width - w) / 2).toFixed(2)));
      const y = Math.max(0, Number((lot.length - l - 0.5).toFixed(2)));
      commandManager.execute(CasaCommandManager.createAddSiteElementCommand(state.archModel, {
        type, label, x, y, width: w, length: l, materialId: mat,
      }));
      recompute(true);
    };
    if (els.btnAddExtSidewalk) els.btnAddExtSidewalk.addEventListener('click', () => addQuickExt('sidewalk', 'Calçada', 2.0, 4.0, 'concreto-aparente'));
    if (els.btnAddExtGarage) els.btnAddExtGarage.addEventListener('click', () => addQuickExt('garage', 'Garagem', 5.5, 6.0, 'metal-pintado'));
    if (els.btnAddExtGarden) els.btnAddExtGarden.addEventListener('click', () => addQuickExt('garden', 'Jardim', 3.0, 3.0, 'grama'));

    els.inpLoadJson.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (typeof CasaSecurity !== 'undefined' && file.size > CasaSecurity.MAX_IMPORT_BYTES) {
        const msg = `Arquivo muito grande (${(file.size / (1024 * 1024)).toFixed(2)} MB). Limite máximo: ${(CasaSecurity.MAX_IMPORT_BYTES / (1024 * 1024)).toFixed(1)} MB.`;
        showDashboardFeedback(msg, 'error');
        if (state.activeView !== 'dashboard') showToast(msg, 'error');
        els.inpLoadJson.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const text = String(reader.result || '');
          if (projectStorage && typeof CasaSecurity !== 'undefined') {
            const imported = await projectStorage.importProjectJson(text, file.size);
            if (state.activeView === 'dashboard') {
              await renderDashboard();
              showDashboardFeedback(`Projeto "${imported.name}" importado com sucesso.`, 'success');
            } else {
              await openProjectInEditor(imported.id);
            }
            return;
          }
          if (typeof CasaSecurity !== 'undefined') {
            const res = CasaSecurity.validateProjectPayload(text, { fileSizeBytes: file.size, CasaData });
            if (!res.ok) throw new Error(res.error);
            pushHistory();
            applyProjectData(res.project.data);
          }
        } catch (err) {
          const msg = 'Erro ao importar JSON: ' + (err && err.message ? err.message : 'arquivo inválido');
          showDashboardFeedback(msg, 'error');
          if (state.activeView !== 'dashboard') showToast(msg, 'error');
        }
      };
      reader.readAsText(file);
      els.inpLoadJson.value = '';
    });

    document.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.layers[cb.getAttribute('data-layer')] = cb.checked;
        savePersisted();
        r2d.setState(state);
      });
    });

    els.btnNight.addEventListener('click', () => {
      state.nightMode = !state.nightMode;
      savePersisted();
      renderAll();
    });

    els.btnEditFurn.addEventListener('click', () => {
      state.editFurnMode = !state.editFurnMode;
      if (state.editFurnMode) {
        state.measureMode = false;
        state.layers.mobiliario = true;
      } else {
        state.selectedFurnId = null;
      }
      renderAll();
    });

    els.btnMeasure.addEventListener('click', () => {
      state.measureMode = !state.measureMode;
      if (state.measureMode) state.editFurnMode = false;
      renderAll();
    });

    els.btnZoomIn.addEventListener('click', () => r2d.zoomBy(0.82));
    els.btnZoomOut.addEventListener('click', () => r2d.zoomBy(1.22));
    els.btnZoomReset.addEventListener('click', () => r2d.resetView('building'));
    document.getElementById('btnFitLot')?.addEventListener('click', () => r2d.fitLot());
    document.getElementById('btnFitAll')?.addEventListener('click', () => r2d.fitAll());
    document.getElementById('btnToggleSnap')?.addEventListener('click', () => toggleCadSnap());

    els.btnLotZoomIn.addEventListener('click', () => lot2d.zoomBy(0.82));
    els.btnLotZoomOut.addEventListener('click', () => lot2d.zoomBy(1.22));
    els.btnLotZoomReset.addEventListener('click', () => lot2d.resetView());
    els.btnLotHydra.addEventListener('click', () => {
      state.lotHydraulics = !state.lotHydraulics;
      els.btnLotHydra.classList.toggle('active', state.lotHydraulics);
      lot2d.setState(state);
    });
    els.btnLotElec.addEventListener('click', () => {
      state.lotElectrical = !state.lotElectrical;
      els.btnLotElec.classList.toggle('active', state.lotElectrical);
      lot2d.setState(state);
    });

    els.btnExportSvg.addEventListener('click', () => {
      const svgStr = r2d.exportSvgString();
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'planta-casa-container.svg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    const btnFileMenu = document.getElementById('btnFileMenu');
    const fileMenuPopover = document.getElementById('fileMenuPopover');
    const closeFileMenu = () => {
      if (fileMenuPopover) fileMenuPopover.classList.add('hidden');
      if (btnFileMenu) btnFileMenu.setAttribute('aria-expanded', 'false');
    };
    if (btnFileMenu && fileMenuPopover) {
      btnFileMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = fileMenuPopover.classList.contains('hidden');
        fileMenuPopover.classList.toggle('hidden', !willOpen);
        btnFileMenu.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
      fileMenuPopover.querySelectorAll('.toolbar-dropdown-item').forEach((item) => {
        item.addEventListener('click', () => closeFileMenu());
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#fileMenuWrap')) closeFileMenu();
      });
    }

    els.btnDossierPdf.addEventListener('click', openDossierModal);
    els.btnCloseDossier.addEventListener('click', () => els.dossierModal.classList.add('hidden'));
    els.btnPrintDossier.addEventListener('click', () => {
      document.body.classList.add('printing-dossier');
      window.print();
      setTimeout(() => document.body.classList.remove('printing-dossier'), 500);
    });
    document.querySelectorAll('[data-cad-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const tool = btn.getAttribute('data-cad-tool');
        setCadTool(tool);
      });
    });

    const btnCadDel = document.getElementById('btnCadDeleteSelected');
    if (btnCadDel) {
      btnCadDel.addEventListener('click', () => {
        if (!state.archModel || !selectionManager || !commandManager || selectionManager.getSelected().length === 0) return;
        const cmd = CasaCommandManager.createDeleteSelectedCommand(state.archModel, selectionManager);
        commandManager.execute(cmd);
        recompute(true);
      });
    }

    const btnCadDup = document.getElementById('btnCadDuplicate');
    if (btnCadDup) {
      btnCadDup.addEventListener('click', () => {
        if (!state.archModel || !selectionManager || !commandManager || selectionManager.getSelected().length === 0) return;
        const cmd = CasaCommandManager.createDuplicateEntityCommand(state.archModel, selectionManager, { dx: 0.5, dy: 0.5 }, CasaArchModel);
        commandManager.execute(cmd);
        recompute(true);
      });
    }

    ['selCadWallMode', 'inpCadWallThick', 'inpCadWallHeight', 'inpCadWallElev', 'selCadWallAlign', 'selCadWallSystem', 'inpCadWallAngle', 'inpCadWallOffset', 'inpCadWallLen'].forEach((id) => {
      const node = document.getElementById(id);
      if (node) {
        node.addEventListener('change', syncWallDraftPropsFromInputs);
        node.addEventListener('input', syncWallDraftPropsFromInputs);
      }
    });

    const btnApplyLen = document.getElementById('btnApplyWallLen');
    const commitWallLenAction = () => {
      syncWallDraftPropsFromInputs();
      const val = Number(document.getElementById('inpCadWallLen')?.value);
      const angRaw = document.getElementById('inpCadWallAngle')?.value;
      const ang = angRaw !== undefined && angRaw.trim() !== '' && Number.isFinite(Number(angRaw)) ? Number(angRaw) : null;
      if (val >= 0.05) {
        const ok = r2d.commitWallWithLength(val, ang);
        if (!ok) showToast('Clique o ponto inicial na planta primeiro para confirmar por comprimento/ângulo.', 'warn');
      }
    };
    if (btnApplyLen) {
      btnApplyLen.addEventListener('click', commitWallLenAction);
    }
    ['inpCadWallLen', 'inpCadWallAngle'].forEach((id) => {
      document.getElementById(id)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitWallLenAction();
        }
      });
    });

    document.getElementById('btnWallToolTrim')?.addEventListener('click', () => setCadTool('trim'));
    document.getElementById('btnWallToolExtend')?.addEventListener('click', () => setCadTool('extend'));
    document.getElementById('btnWallMergeSelected')?.addEventListener('click', () => {
      if (!state.archModel || !selectionManager || !commandManager) return;
      const lvl = state.archModel.levels && state.archModel.levels[0];
      const selWalls = selectionManager.getSelected().filter((s) => s.entityType === 'wall');
      if (!lvl || selWalls.length !== 2) {
        showToast('Selecione exatamente 2 paredes colineares (Ctrl+Clique) para unir.', 'warn');
        return;
      }
      try {
        const cmd = CasaCommandManager.createMergeWallsCommand(
          state.archModel,
          lvl.id,
          selWalls[0].entityId,
          selWalls[1].entityId,
          CasaArchModel,
          typeof CasaWallGeometry !== 'undefined' ? CasaWallGeometry : null
        );
        commandManager.execute(cmd);
        recompute(true);
      } catch (err) {
        showToast(err && err.message ? err.message : 'Não foi possível unir as paredes selecionadas.', 'error');
      }
    });

    const btnDetectRooms = document.getElementById('btnDetectRooms');
    if (btnDetectRooms) {
      btnDetectRooms.addEventListener('click', () => {
        if (!state.archModel || !commandManager || typeof CasaArchModel === 'undefined') return;
        const lvl = state.archModel.levels[0];
        const candidates = CasaArchModel.detectClosedRoomsFromWalls(lvl);
        if (candidates.length === 0) {
          showToast('Nenhum novo contorno fechado formado por paredes conectadas foi detectado.', 'warn');
          return;
        }
        const cmds = candidates.map((c, idx) =>
          CasaCommandManager.createAddRoomCommand(state.archModel, lvl.id, {
            name: `Cômodo ${(lvl.entities.rooms.length || 0) + idx + 1}`,
            boundary: c.boundary,
          }, CasaArchModel)
        );
        commandManager.runTransaction(cmds, { description: `Detectar ${cmds.length} cômodo(s)` });
        recompute(true);
      });
    }

    const addSingleFoundation = (type) => {
      if (!state.archModel || state.projectMode !== 'free_cad') {
        showToast('Fundações disponíveis apenas no Modo CAD Genérico.', 'warn');
        return;
      }
      const lvl = state.archModel.levels && state.archModel.levels[0];
      if (!lvl) return;
      const foundations = lvl.entities.foundations || [];
      let pos = { x: 2.0, y: 2.0 };
      let supportFoundationId = null;
      if (type === 'pedestal') {
        const host = foundations.find((f) => f.type === 'sapata' || f.type === 'bloco');
        if (host && host.position) {
          pos = { x: host.position.x, y: host.position.y };
          supportFoundationId = host.id;
        }
      }
      const payload = type === 'bloco'
        ? {
            type: 'bloco',
            start: { x: 2.0, y: 2.0 },
            end: { x: 2.6, y: 2.0 },
            reference: 'foundation_base',
          }
        : {
            type,
            position: pos,
            supportFoundationId,
            reference: type === 'pedestal' ? 'foundation_top' : 'foundation_base',
          };
      const cmd = typeof CasaCommandManager !== 'undefined' && typeof CasaCommandManager.createAddFoundationCommand === 'function'
        ? CasaCommandManager.createAddFoundationCommand(state.archModel, lvl.id, payload, CasaArchModel, CasaFoundationGeometry)
        : null;
      const res = cmd && commandManager ? commandManager.execute(cmd) : null;
      const created = (res && res.foundation) || (cmd && cmd.createdFoundation);
      if (created) {
        if (selectionManager) selectionManager.selectSingle('foundation', created.id);
        renderAll();
        showToast(`${type === 'bloco' ? 'Bloco de fundação' : 'Pedestal'} criado com sucesso.`, 'ok');
      }
    };

    const btnAddFoundationBlock = document.getElementById('btnAddFoundationBlock');
    if (btnAddFoundationBlock) btnAddFoundationBlock.addEventListener('click', () => addSingleFoundation('bloco'));
    const btnAddFoundationPedestal = document.getElementById('btnAddFoundationPedestal');
    if (btnAddFoundationPedestal) btnAddFoundationPedestal.addEventListener('click', () => addSingleFoundation('pedestal'));

    const btnGenFoundations = document.getElementById('btnGenFoundations');
    if (btnGenFoundations) {
      btnGenFoundations.addEventListener('click', () => {
        if (!state.archModel || state.projectMode !== 'free_cad') {
          showToast('Geração de fundações disponível apenas no Modo CAD Genérico.', 'warn');
          return;
        }
        const lvl = state.archModel.levels && state.archModel.levels[0];
        if (!lvl) return;
        const walls = lvl.entities.walls || [];
        if (walls.length === 0) {
          showToast('Desenhe ao menos uma parede para gerar fundações.', 'warn');
          return;
        }
        try {
          const FG = typeof CasaFoundationGeometry !== 'undefined' ? CasaFoundationGeometry : null;
          const inputs = FG && typeof FG.generateFoundationsFromWalls === 'function'
            ? FG.generateFoundationsFromWalls(lvl, { maxSpan: 3 })
            : [];
          if (inputs.length === 0) {
            showToast('Nenhuma fundação gerada.', 'warn');
            return;
          }
          const cmd = CasaCommandManager.createAddFoundationsCommand(state.archModel, lvl.id, inputs, CasaArchModel, FG);
          commandManager.execute(cmd);
          recompute(true);
          showToast(`${inputs.length} fundação(ões) gerada(s) a partir das paredes.`, 'success');
        } catch (err) {
          showToast(err && err.message ? err.message : 'Erro ao gerar fundações.', 'error');
        }
      });
    }

    if (selectionManager) {
      selectionManager.subscribe(() => {
        renderInspector();
        updateCadParamsUI();
    updateSiteParamsUI();
      });
    }

    els.btnToggleSidebar.addEventListener('click', () => els.sidebar.classList.toggle('collapsed'));

    const CAD_KEY_MAP = { v: 'select', h: 'pan', g: 'move', w: 'wall', r: 'room', d: 'door', j: 'window', m: 'measure', s: 'split' };

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const isEditingInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (!isEditingInput) {
          e.preventDefault();
          undo();
          return;
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Escape') {
        closeFileMenu();
        r2d.cancelDraft();
        if (!els.dossierModal.classList.contains('hidden')) {
          els.dossierModal.classList.add('hidden');
          return;
        }
        if (state.measureMode || state.editFurnMode) {
          state.measureMode = false;
          state.editFurnMode = false;
          state.selectedFurnId = null;
          renderAll();
        }
      } else if (e.key === 'Enter' && !isEditingInput && state.projectMode === 'free_cad' && !document.body.classList.contains('dashboard-active')) {
        if (r2d && r2d.cadDraft) {
          e.preventDefault();
          const lenVal = Number(document.getElementById('inpCadWallLen')?.value);
          if (r2d.cadDraft.mode === 'length_angle' && Number.isFinite(lenVal) && lenVal >= 0.05) {
            const angRaw = document.getElementById('inpCadWallAngle')?.value;
            const ang = angRaw !== undefined && angRaw.trim() !== '' && Number.isFinite(Number(angRaw)) ? Number(angRaw) : null;
            r2d.commitWallWithLength(lenVal, ang);
          } else if (typeof r2d.finishDraft === 'function') {
            r2d.finishDraft();
          }
        }
      } else if (state.editFurnMode && state.selectedFurnId) {
        if (e.key === 'r' || e.key === 'R') rotateSelectedFurniture();
        else if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingInput) {
          deleteSelectedFurniture();
        }
      } else if (!isEditingInput && !e.ctrlKey && !e.metaKey && !e.altKey && state.projectMode === 'free_cad' && !document.body.classList.contains('dashboard-active')) {
        if (e.key === 'F3') {
          e.preventDefault();
          toggleCadSnap();
          return;
        }
        const lower = e.key.toLowerCase();
        if (CAD_KEY_MAP[lower]) {
          e.preventDefault();
          setCadTool(CAD_KEY_MAP[lower]);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectionManager && selectionManager.getSelected().length > 0 && commandManager) {
          e.preventDefault();
          const cmd = CasaCommandManager.createDeleteSelectedCommand(state.archModel, selectionManager);
          commandManager.execute(cmd);
          recompute(true);
        }
      }
    });
  }

  // ===================== ABA COMPRAS (checklist em IndexedDB) =====================
  const comprasEstado = {};

  async function initComprasDb() {
    try {
      await CasaCompras.ComprasDB.init();
      // Banco legado global só alimenta projetos v14 sem checklist próprio
      if (state.projectMode !== 'free_cad' && !Object.keys(comprasEstado).length) {
        Object.assign(comprasEstado, CasaCompras.ComprasDB.memory);
      }
      if (state.activeView === 'compras') renderComprasTab();
    } catch (_) {
      /* segue sem persistência */
    }
  }

  function comprasCtx() {
    const ctx = {
      layout: state.layout,
      footings: state.footings,
      budget: state.budget,
      estado: comprasEstado,
    };
    try { ctx.elec = CasaData.computeElectricalTakeoff(state.layout); } catch (_) { ctx.elec = { totalTugs: 0, totalTues: 0, routes: [], shoppingList: [] }; }
    try { ctx.plumb = CasaData.computePlumbingTakeoff(state.layout); } catch (_) { ctx.plumb = { segments: [], totalGuttersM: 0 }; }
    return ctx;
  }

  const PRECO_CABO = {
    'Cabo Flexível 1,5 mm² (750V)': 0.95,
    'Cabo Flexível 2,5 mm² (750V)': 1.45,
    'Cabo Flexível 4,0 mm² (750V)': 2.40,
    'Cabo Flexível 6,0 mm² (750V)': 3.90,
    'Cabo Flexível 16,0 mm² (750V)': 9.50,
    'Cabo Rede UTP Cat6': 4.90,
    'Eletroduto Corrugado Antichama Ø 25 mm': 4.20,
    'Eletroduto PEAD Enterrado Ø 25–40 mm': 11.50,
  };

  function extrasCompras(ctx) {
    const out = [];
    for (const s of ctx.elec.shoppingList || []) {
      const preco = PRECO_CABO[s.material];
      if (!preco) continue;
      const id = 'cab_' + s.material.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
      out.push({
        id,
        cat: 'cabos',
        nome: s.material,
        spec: 'Compra: ' + s.rolls100m + (s.material.indexOf('Eletroduto') >= 0 ? ' · rolo 50 m' : ' · rolo 100 m'),
        un: 'm',
        preco,
        qty: s.meters,
        obs: 'Metragem calculada pelo projeto (NBR 5410)',
      });
    }
    return out;
  }

  function buildCategoriasCompras(ctx) {
    const flat = CasaCompras.catalogoBase(ctx).concat(extrasCompras(ctx));
    for (const it of flat) {
      const st = ctx.estado[it.id];
      if (!st) continue;
      if (st.qtd !== undefined && st.qtd !== null && st.qtd !== '') it.qty = Number(st.qtd);
      if (st.preco !== undefined && st.preco !== null && st.preco !== '') it.preco = Number(st.preco);
      if (st.nota) it.obsSalvo = st.nota;
    }
    const cats = CasaCompras.CATEGORIAS.map((cat) => ({ cat, itens: flat.filter((i) => i.cat === cat.id) }));
    return CasaCompras.resumoPorCategoria(cats, ctx);
  }

  async function comprasSalvar(id, patch) {
    const rec = Object.assign({ id }, comprasEstado[id] || {}, patch);
    comprasEstado[id] = rec;
    if (state.projectMode !== 'free_cad') {
      try { await CasaCompras.ComprasDB.put(rec); } catch (_) {}
    }
    savePersisted();
    renderComprasTab();
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function renderComprasTab() {
    if (!els.comprasHost) return;
    if (state.projectMode === 'free_cad') {
      const categorias = CasaCompras.buildProjectComprasCatalog(state.projectQuantities, state.archBudget, comprasEstado);
      const ctxA = { categorias, estado: comprasEstado, dbLabel: 'Persistência: dentro do projeto (isolada por projeto)' };
      CasaCompras.renderComprasView(els.comprasHost, ctxA, {
        onStatus: (id, status, date) => comprasSalvar(id, { status, doneAt: date || '' }),
        onField: (id, patch) => comprasSalvar(id, patch),
        onExportCsv: () => downloadBlob(`compras-${slugName(state.activeProjectName)}.csv`, '\ufeff' + CasaCompras.comprasToCsv(categorias), 'text/csv;charset=utf-8'),
        onExportJson: () => downloadBlob(`checklist-${slugName(state.activeProjectName)}.json`, JSON.stringify({ app: 'garcad', versao: 1, exportado: new Date().toISOString(), itens: comprasEstado }, null, 2), 'application/json'),
        onImportJson: () => showToast('Importe o checklist pelo .JSON do projeto (Arquivo ▾).', 'warn'),
        onReset: () => {
          Object.keys(comprasEstado).forEach((k) => delete comprasEstado[k]);
          savePersisted();
          renderComprasTab();
        },
      });
      return;
    }
    if (!state.layout || !state.footings) return;
    const ctx = comprasCtx();
    const categorias = buildCategoriasCompras(ctx);
    ctx.categorias = categorias;
    ctx.dbLabel = CasaCompras.ComprasDB.useFallback
      ? 'Persistência: localStorage (IndexedDB indisponível)'
      : 'Persistência: IndexedDB (casa-container-db)';
    CasaCompras.renderComprasView(els.comprasHost, ctx, {
      onStatus: (id, status, date) => comprasSalvar(id, { status, doneAt: date || '' }),
      onField: (id, patch) => comprasSalvar(id, patch),
      onExportCsv: () => {
        const csv = CasaCompras.comprasToCsv(categorias);
        downloadBlob('lista-de-compras-casa-container.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
      },
      onExportJson: () => {
        const payload = { app: 'casa-container', versao: 1, exportado: new Date().toISOString(), itens: comprasEstado };
        downloadBlob('checklist-compras-casa-container.json', JSON.stringify(payload, null, 2), 'application/json');
      },
      onImportJson: () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.addEventListener('change', async () => {
          const file = inp.files && inp.files[0];
          if (!file) return;
          try {
            const parsed = JSON.parse(await file.text());
            const itens = parsed && parsed.itens ? parsed.itens : {};
            for (const id of Object.keys(itens)) {
              await comprasSalvar(id, itens[id]);
            }
            renderComprasTab();
          } catch (_) {
            showToast('Arquivo de backup inválido.', 'error');
          }
        });
        inp.click();
      },
      onReset: async () => {
        const ok = await showConfirmDialog({
          title: 'Limpar checklist de compras',
          message: 'Limpar todo o checklist de compras? (As quantidades e preços da base continuam.)',
          confirmText: 'Limpar',
        });
        if (!ok) return;
        Object.keys(comprasEstado).forEach((k) => delete comprasEstado[k]);
        await CasaCompras.ComprasDB.clear();
        renderComprasTab();
      },
    });
  }

  // ================= DASHBOARD MULTIPROJETO =================
  function showDashboardFeedback(msg, kind) {
    if (!els.dashboardFeedback) return;
    if (!msg) {
      els.dashboardFeedback.classList.add('hidden');
      els.dashboardFeedback.textContent = '';
      return;
    }
    els.dashboardFeedback.textContent = msg;
    els.dashboardFeedback.className = `dashboard-feedback ${kind || 'success'}`;
  }

  function buildThumbSvg(project) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 120 76');
    const mk = (tag, attrs) => {
      const node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach((k) => node.setAttribute(k, String(attrs[k])));
      svg.appendChild(node);
      return node;
    };

    // Fundo escuro comum do card
    mk('rect', { x: 4, y: 4, width: 112, height: 68, fill: '#111822', stroke: '#2b3748', 'stroke-width': 0.8, rx: 1.5 });

    const data = (project && project.data) || {};
    if (data.projectMode === 'free_cad') {
      // Grade sutil no fundo
      for (let gx = 16; gx < 112; gx += 12) {
        mk('line', { x1: gx, y1: 6, x2: gx, y2: 70, stroke: 'rgba(148,163,184,0.09)', 'stroke-width': 0.5 });
      }
      for (let gy = 14; gy < 70; gy += 12) {
        mk('line', { x1: 6, y1: gy, x2: 114, y2: gy, stroke: 'rgba(148,163,184,0.09)', 'stroke-width': 0.5 });
      }

      const arch = data.archModel;
      const lvl0 = arch && arch.levels && arch.levels[0] && arch.levels[0].entities;
      const walls = (lvl0 && lvl0.walls) || [];
      const rooms = (lvl0 && lvl0.rooms) || [];
      const site = arch && arch.site;
      const hasLot = Boolean(site && site.lot && Number(site.lot.width) > 0 && Number(site.lot.length) > 0);

      if (!walls.length && !rooms.length && !hasLot) {
        // Projeto vazio: apenas eixos sutis de origem (0,0), zero containers
        mk('line', { x1: 54, y1: 38, x2: 66, y2: 38, stroke: 'rgba(56,189,248,0.45)', 'stroke-width': 0.9 });
        mk('line', { x1: 60, y1: 32, x2: 60, y2: 44, stroke: 'rgba(56,189,248,0.45)', 'stroke-width': 0.9 });
        mk('circle', { cx: 60, cy: 38, r: 2, fill: 'rgba(56,189,248,0.75)' });
        return svg;
      }

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const expand = (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      };
      const place = (site && site.placement) || { x: 0, y: 0, rotationDeg: 0 };
      const rad = ((Number(place.rotationDeg) || 0) * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const toWorld = (pt) => hasLot
        ? { x: (Number(place.x) || 0) + pt.x * cosR - pt.y * sinR, y: (Number(place.y) || 0) + pt.x * sinR + pt.y * cosR }
        : { x: pt.x, y: pt.y };

      if (hasLot) {
        expand(0, 0);
        expand(Number(site.lot.width), Number(site.lot.length));
        (site.elements || []).forEach((el) => {
          expand(Number(el.x) || 0, Number(el.y) || 0);
          expand((Number(el.x) || 0) + (Number(el.width) || 1), (Number(el.y) || 0) + (Number(el.length) || 1));
        });
      }
      walls.forEach((w) => {
        const s = toWorld(w.start);
        const e = toWorld(w.end);
        expand(s.x, s.y);
        expand(e.x, e.y);
      });
      rooms.forEach((r) => (r.boundary || []).forEach((p) => { const tp = toWorld(p); expand(tp.x, tp.y); }));

      const spanW = Math.max(1, maxX - minX);
      const spanH = Math.max(1, maxY - minY);
      const scale = Math.min(100 / spanW, 56 / spanH);
      const ox = 60 - ((minX + maxX) / 2) * scale;
      const oy = 38 - ((minY + maxY) / 2) * scale;
      const tx = (x) => (ox + x * scale).toFixed(2);
      const ty = (y) => (oy + y * scale).toFixed(2);

      if (hasLot) {
        mk('rect', {
          x: tx(0), y: ty(0),
          width: (Number(site.lot.width) * scale).toFixed(2),
          height: (Number(site.lot.length) * scale).toFixed(2),
          fill: 'rgba(52, 211, 153, 0.08)', stroke: '#34d399', 'stroke-width': 0.7,
        });
        (site.elements || []).forEach((el) => {
          mk('rect', {
            x: tx(Number(el.x) || 0), y: ty(Number(el.y) || 0),
            width: Math.max(1.5, (Number(el.width) || 1) * scale).toFixed(2),
            height: Math.max(1.5, (Number(el.length) || 1) * scale).toFixed(2),
            fill: 'rgba(148, 163, 184, 0.25)', stroke: 'rgba(148, 163, 184, 0.55)', 'stroke-width': 0.5,
          });
        });
      }

      rooms.forEach((r) => {
        if (!Array.isArray(r.boundary) || r.boundary.length < 3) return;
        const pts = r.boundary.map((p) => {
          const wp = toWorld(p);
          return `${tx(wp.x)},${ty(wp.y)}`;
        }).join(' ');
        mk('polygon', {
          points: pts,
          fill: r.isExternal ? 'rgba(217, 119, 6, 0.25)' : 'rgba(56, 189, 248, 0.16)',
          stroke: 'rgba(148, 163, 184, 0.4)',
          'stroke-width': 0.4,
        });
      });

      walls.forEach((w) => {
        const s = toWorld(w.start);
        const e = toWorld(w.end);
        mk('line', {
          x1: tx(s.x), y1: ty(s.y), x2: tx(e.x), y2: ty(e.y),
          stroke: '#e2e8f0', 'stroke-width': Math.max(0.9, (Number(w.thickness) || 0.15) * scale * 0.6).toFixed(2),
          'stroke-linecap': 'round',
        });
      });
      return svg;
    }

    // Modo parametric_v14: diagrama esquemático da Casa Container
    const cfg = data.config || CasaData.DEFAULT_CONFIG;
    const pal = data.palette || PALETTE_DEFAULT;
    mk('rect', { x: 14, y: 14, width: 73, height: 14.5, fill: pal.container || '#cdc1a8', stroke: '#0f141b', 'stroke-width': 0.8, rx: 1 });
    mk('rect', { x: 28, y: 28.5, width: 30, height: 21, fill: pal.paredeSF || '#e9e6df', stroke: '#38bdf8', 'stroke-width': 0.8, rx: 1 });
    mk('rect', { x: 14, y: 49.5, width: 73, height: 14.5, fill: pal.container || '#cdc1a8', stroke: '#0f141b', 'stroke-width': 0.8, rx: 1 });
    mk('rect', { x: 87, y: 14, width: 15, height: 50, fill: '#7c5c3e', stroke: '#d97706', 'stroke-width': 0.8, rx: 1 });
    const lQ = Math.max(2, Number(cfg.leftQuartoLen) || 3.5) * 6;
    const lC = Math.max(1.5, Number(cfg.leftClosetLen) || 2.0) * 6;
    mk('rect', { x: 87 - lQ, y: 14, width: 0.8, height: 14.5, fill: '#1e2733' });
    mk('rect', { x: 87 - lQ - lC, y: 14, width: 0.8, height: 14.5, fill: '#1e2733' });
    return svg;
  }

  function applyProjectData(data) {
    const d = data || {};
    const isFree = d.projectMode === 'free_cad';
    state.projectMode = isFree ? 'free_cad' : 'parametric_v14';
    state.projectQuantities = null;
    state.archBudget = null;
    state.xrayAssemblyWallId = null;
    openInspectorComps.clear();

    if (isFree) {
      state.config = null;
      state.layout = null;
      state.footings = null;
      state.budget = null;
      state.archModel = d.archModel
        ? JSON.parse(JSON.stringify(d.archModel))
        : (typeof CasaArchModel !== 'undefined' ? CasaArchModel.createGenericProject({ name: state.activeProjectName || 'Novo projeto' }) : null);
    } else {
      state.config = CasaData.clampConfig(d.config || CasaData.DEFAULT_CONFIG);
      state.archModel = null;
    }

    state.soilType = d.soilType && CasaData.SOIL_TYPES[d.soilType] ? d.soilType : 'medio';
    state.floorSystem = d.floorSystem && CasaData.FLOOR_SYSTEMS[d.floorSystem] ? d.floorSystem : 'painel_wall';
    state.finishLevel = d.finishLevel && CasaBudget.FINISH_MULTIPLIERS[d.finishLevel] ? d.finishLevel : 'medio';
    state.budgetOptions = isFree
      ? Object.assign({ includeSite: true, includeFurniture: true, includeLabor: true }, d.budgetOptions || {})
      : Object.assign({ includeWalls: true, includeGarage: true, includeLabor: true, includeFurniture: true, includeAutomation: true }, d.budgetOptions || {});
    state.customPrices = Object.assign({}, d.customPrices || {});
    if (!isFree) migratePriceBase(d.priceBaseVersion);
    state.constructionStage = Math.max(1, Math.min(10, Number(d.constructionStage) || 10));
    state.nightMode = Boolean(d.nightMode);
    state.stageStatus = Object.assign({}, d.stageStatus || {});
    state.actualSpent = Object.assign({}, d.actualSpent || {});
    state.monthlyBudget = Math.max(1000, Number(d.monthlyBudget) || 15000);
    state.solarHour = typeof d.solarHour === 'number' ? d.solarHour : 10.5;
    state.northDeg = typeof d.northDeg === 'number' ? d.northDeg : 0;
    state.palette = Object.assign({}, PALETTE_DEFAULT, d.palette || {});
    state.customFurniture = Boolean(!isFree && d.customFurniture && Array.isArray(d.furniture));
    state.furniture = state.customFurniture ? JSON.parse(JSON.stringify(d.furniture)) : [];

    if (selectionManager) selectionManager.clear();
    Object.keys(comprasEstado).forEach((k) => delete comprasEstado[k]);
    if (d.compras && d.compras.items && typeof d.compras.items === 'object') {
      Object.assign(comprasEstado, JSON.parse(JSON.stringify(d.compras.items)));
    }
    if (isFree && r2d) {
      r2d.archModel = state.archModel;
      r2d.resetView();
    }
    if (r3d) {
      r3d.xrayAssemblyWallId = null;
    }
    if (commandManager) commandManager.clear();
    pendingBeforeSnapshot = null;
    updateHistoryButtons();
    renderPalettePanel();
    applyPaletteTo3D();
    updateSolarUi();
    recompute(true, { skipSave: true });
  }

  async function openProjectInEditor(projectId) {
    if (!projectStorage) return;
    if (typeof projectId !== 'string' || !projectId.trim()) {
      showDashboardFeedback('ID de projeto inválido.', 'error');
      return;
    }
    await flushPendingSave();
    const proj = await projectStorage.getProject(projectId);
    if (!proj || proj.id !== projectId) {
      showDashboardFeedback(`Projeto não encontrado (${projectId}).`, 'error');
      showToast('Projeto não encontrado ou pertence a outro perfil.', 'error');
      return;
    }
    const activeOwnerId = typeof projectStorage.getActiveOwnerId === 'function'
      ? await projectStorage.getActiveOwnerId()
      : null;
    if (activeOwnerId && proj.ownerId && proj.ownerId !== activeOwnerId) {
      showDashboardFeedback('Projeto pertence a outro perfil de usuário.', 'error');
      return;
    }
    if (saveProjectTimer) {
      clearTimeout(saveProjectTimer);
      saveProjectTimer = null;
    }
    pendingSaveProjectId = null;
    pendingSavePayload = null;

    state.activeProjectId = proj.id;
    state.activeProjectName = proj.name;
    if (els.activeProjectName) els.activeProjectName.textContent = proj.name;
    await projectStorage.setActiveProjectId(proj.id);
    applyProjectData(proj.data);
    if (window.innerWidth <= 960 && els.sidebar) {
      els.sidebar.classList.add('collapsed');
    }
    setSaveStatus('Salvo', false);
    switchView('2d');
    if (state.projectMode === 'free_cad' && r2d) {
      r2d.archModel = state.archModel;
      r2d.resetView('building');
      syncSnapButtonUi();
    }
  }

  const componentRegistry = typeof CasaComponentRegistry !== 'undefined'
    ? new CasaComponentRegistry.ComponentRegistry()
    : null;
  const assemblyEngine = typeof CasaAssemblyEngine !== 'undefined'
    ? new CasaAssemblyEngine.AssemblyEngine({ componentRegistry })
    : null;

  const templateRegistry = typeof CasaTemplateRegistry !== 'undefined'
    ? new CasaTemplateRegistry.TemplateRegistry()
    : null;

  let createModalState = {
    mode: 'template', // 'empty' | 'template'
    selectedTemplateId: 'minha-casa-container',
  };

  function showCreateError(msg) {
    if (!els.createProjError) return;
    if (!msg) {
      els.createProjError.textContent = '';
      els.createProjError.classList.add('hidden');
      return;
    }
    els.createProjError.textContent = msg;
    els.createProjError.classList.remove('hidden');
  }

  function syncCreateSiteFieldsVisibility() {
    const isTemplate = createModalState.mode === 'template';
    const useSite = isTemplate || Boolean(els.createUseSiteCheckbox && els.createUseSiteCheckbox.checked);
    if (els.createUseSiteToggle) els.createUseSiteToggle.classList.toggle('hidden', isTemplate);
    if (els.createLotFields) els.createLotFields.classList.toggle('hidden', !useSite);
    if (els.createStreetField) els.createStreetField.classList.toggle('hidden', !useSite);
  }

  function applyTemplateDefaultsToForm(tplId) {
    if (!templateRegistry) return;
    const tpl = templateRegistry.get(tplId);
    if (!tpl) return;
    const rec = tpl.recommendedConfig || {};
    if (els.createProjName) els.createProjName.value = tpl.name;
    if (els.createProjUnits) els.createProjUnits.value = rec.units === 'cm' ? 'cm' : 'm';
    if (els.createStreetOrient) els.createStreetOrient.value = rec.streetOrientation || 'south';
    if (els.createLotWidth) els.createLotWidth.value = rec.suggestedLot ? String(rec.suggestedLot.width) : '';
    if (els.createLotLength) els.createLotLength.value = rec.suggestedLot ? String(rec.suggestedLot.length) : '';
    if (els.createPlaceX) els.createPlaceX.value = rec.suggestedPlacement ? String(rec.suggestedPlacement.x) : '0';
    if (els.createPlaceY) els.createPlaceY.value = rec.suggestedPlacement ? String(rec.suggestedPlacement.y) : '0';
    if (els.createPlaceRot) els.createPlaceRot.value = rec.suggestedPlacement ? String(rec.suggestedPlacement.rotationDeg) : '0';
  }

  function renderTemplateGallery() {
    if (!els.templateGallery || !templateRegistry) return;
    els.templateGallery.innerHTML = '';
    const list = templateRegistry.list();
    if (!list.some((t) => t.id === createModalState.selectedTemplateId) && list[0]) {
      createModalState.selectedTemplateId = list[0].id;
    }

    for (const tpl of list) {
      const card = document.createElement('div');
      card.className = 'template-card' + (tpl.id === createModalState.selectedTemplateId ? ' selected' : '');
      card.setAttribute('data-template-id', tpl.id);

      const thumb = document.createElement('div');
      thumb.className = 'template-thumb';
      if (tpl.previewSvg) {
        const parsedSvg = new DOMParser().parseFromString(tpl.previewSvg, 'image/svg+xml').documentElement;
        if (parsedSvg && parsedSvg.nodeName.toLowerCase() === 'svg') {
          thumb.appendChild(document.importNode(parsedSvg, true));
        }
      }
      card.appendChild(thumb);

      const metaRow = document.createElement('div');
      metaRow.className = 'template-meta-row';
      const badge = document.createElement('span');
      badge.className = 'template-badge';
      badge.textContent = tpl.category;
      const ver = document.createElement('span');
      ver.textContent = `v${tpl.version}`;
      metaRow.appendChild(badge);
      metaRow.appendChild(ver);
      card.appendChild(metaRow);

      const title = document.createElement('strong');
      title.textContent = tpl.name;
      card.appendChild(title);

      const desc = document.createElement('p');
      desc.className = 'muted';
      desc.style.fontSize = '11.5px';
      desc.textContent = tpl.description;
      card.appendChild(desc);

      if (Array.isArray(tpl.highlights) && tpl.highlights.length > 0) {
        const hl = document.createElement('div');
        hl.className = 'template-highlights';
        for (const h of tpl.highlights) {
          const tag = document.createElement('span');
          tag.textContent = h;
          hl.appendChild(tag);
        }
        card.appendChild(hl);
      }

      const selBtn = document.createElement('button');
      selBtn.type = 'button';
      selBtn.className = tpl.id === createModalState.selectedTemplateId ? 'tool-btn active' : 'tool-btn';
      selBtn.textContent = tpl.id === createModalState.selectedTemplateId ? 'Selecionado' : 'Selecionar';
      card.appendChild(selBtn);

      card.addEventListener('click', () => {
        createModalState.selectedTemplateId = tpl.id;
        renderTemplateGallery();
        applyTemplateDefaultsToForm(tpl.id);
      });

      els.templateGallery.appendChild(card);
    }
  }

  function setCreateModalMode(mode) {
    createModalState.mode = mode === 'empty' ? 'empty' : 'template';
    const isTpl = createModalState.mode === 'template';
    if (els.btnCreateModeEmpty) els.btnCreateModeEmpty.classList.toggle('active', !isTpl);
    if (els.btnCreateModeTemplate) els.btnCreateModeTemplate.classList.toggle('active', isTpl);
    if (els.templateGallerySection) els.templateGallerySection.classList.toggle('hidden', !isTpl);
    showCreateError('');

    if (isTpl) {
      renderTemplateGallery();
      applyTemplateDefaultsToForm(createModalState.selectedTemplateId);
    } else {
      if (els.createProjName) els.createProjName.value = 'Novo projeto';
      if (els.createProjUnits) els.createProjUnits.value = 'm';
      if (els.createUseSiteCheckbox) els.createUseSiteCheckbox.checked = false;
      if (els.createLotWidth) els.createLotWidth.value = '';
      if (els.createLotLength) els.createLotLength.value = '';
      if (els.createPlaceX) els.createPlaceX.value = '0';
      if (els.createPlaceY) els.createPlaceY.value = '0';
      if (els.createPlaceRot) els.createPlaceRot.value = '0';
    }
    syncCreateSiteFieldsVisibility();
  }

  function openCreateProjectModal(initialMode = 'template') {
    if (!els.projectCreateModal) return;
    setCreateModalMode(initialMode);
    els.projectCreateModal.classList.remove('hidden');
  }

  function closeCreateProjectModal() {
    if (els.projectCreateModal) els.projectCreateModal.classList.add('hidden');
    showCreateError('');
  }

  async function handleCreateProjectSubmit(e) {
    e.preventDefault();
    if (!projectStorage || !templateRegistry) return;

    const rawName = els.createProjName ? els.createProjName.value.trim() : '';
    if (!rawName) {
      showCreateError('Informe um nome para o projeto.');
      return;
    }
    const safeName = typeof CasaSecurity !== 'undefined' ? CasaSecurity.sanitizeText(rawName, 80) : rawName;
    const units = els.createProjUnits && els.createProjUnits.value === 'cm' ? 'cm' : 'm';
    const isTemplate = createModalState.mode === 'template';
    const useSite = isTemplate || Boolean(els.createUseSiteCheckbox && els.createUseSiteCheckbox.checked);

    let lotWidth = null;
    let lotLength = null;
    let streetOrientation = 'south';
    let placement = { x: 0, y: 0, rotationDeg: 0 };

    if (useSite) {
      lotWidth = Number(els.createLotWidth ? els.createLotWidth.value : NaN);
      lotLength = Number(els.createLotLength ? els.createLotLength.value : NaN);
      if (!Number.isFinite(lotWidth) || lotWidth <= 0 || lotWidth > 500) {
        showCreateError('Largura do terreno deve ser maior que 0 e até 500 m.');
        return;
      }
      if (!Number.isFinite(lotLength) || lotLength <= 0 || lotLength > 500) {
        showCreateError('Comprimento do terreno deve ser maior que 0 e até 500 m.');
        return;
      }
      streetOrientation = els.createStreetOrient ? els.createStreetOrient.value : 'south';
      const px = Number(els.createPlaceX ? els.createPlaceX.value : 0);
      const py = Number(els.createPlaceY ? els.createPlaceY.value : 0);
      const prot = Number(els.createPlaceRot ? els.createPlaceRot.value : 0);
      if (![px, py, prot].every(Number.isFinite)) {
        showCreateError('Posição inicial (X, Y e Rotação) deve conter números válidos.');
        return;
      }
      placement = { x: px, y: py, rotationDeg: prot };
    }

    let archModel;
    let constructionSystem = 'alvenaria';
    if (isTemplate) {
      const tpl = templateRegistry.get(createModalState.selectedTemplateId);
      constructionSystem = (tpl && tpl.recommendedConfig && tpl.recommendedConfig.constructionSystem) || 'container_steel_frame';
      archModel = templateRegistry.instantiateTemplate(createModalState.selectedTemplateId, {
        name: safeName,
        units,
        lotWidth,
        lotLength,
        streetOrientation,
        placement,
      });
    } else {
      archModel = templateRegistry.createEmpty({
        name: safeName,
        units,
        lotWidth: useSite ? lotWidth : undefined,
        lotLength: useSite ? lotLength : undefined,
        streetOrientation,
        placement,
      });
    }

    await flushPendingSave();
    const created = await projectStorage.createProject({
      name: safeName,
      constructionSystem,
      data: {
        projectMode: 'free_cad',
        archModel,
      },
    });
    closeCreateProjectModal();
    await openProjectInEditor(created.id);
  }

  async function renderDashboard() {
    if (!projectStorage || !els.projectsGrid) return;
    const projects = await projectStorage.listProjects();
    els.projectsGrid.innerHTML = '';

    if (projects.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-projects';
      const h3 = document.createElement('h3');
      h3.textContent = 'Nenhum projeto salvo localmente';
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'Crie um projeto vazio ou escolha um template na galeria, ou importe um arquivo .JSON.';
      empty.appendChild(h3);
      empty.appendChild(p);
      els.projectsGrid.appendChild(empty);
      return;
    }

    const closeAllCardMenus = () => {
      if (!els.projectsGrid) return;
      els.projectsGrid.querySelectorAll('.project-menu-popover:not(.hidden)').forEach((pop) => {
        pop.classList.add('hidden');
        const btn = pop.parentElement?.querySelector('.project-menu-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    };

    if (!els.projectsGrid.dataset.menuDismissBound) {
      els.projectsGrid.dataset.menuDismissBound = '1';
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.project-menu-wrap')) closeAllCardMenus();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeAllCardMenus();
      });
    }

    for (const proj of projects) {
      const isActive = proj.id === state.activeProjectId;
      const card = document.createElement('article');
      card.className = 'project-card' + (isActive ? ' is-active' : '');
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Abrir projeto ${proj.name}`);

      card.addEventListener('click', (e) => {
        if (e.target.closest('.project-menu-wrap')) return;
        openProjectInEditor(proj.id);
      });
      card.addEventListener('keydown', (e) => {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openProjectInEditor(proj.id);
        }
      });

      const thumb = document.createElement('div');
      thumb.className = 'project-thumb';
      thumb.appendChild(buildThumbSvg(proj));

      if (isActive) {
        const activePill = document.createElement('span');
        activePill.className = 'project-active-pill';
        activePill.textContent = 'Ativo';
        thumb.appendChild(activePill);
      }

      const menuWrap = document.createElement('div');
      menuWrap.className = 'project-menu-wrap';

      const menuTrigger = document.createElement('button');
      menuTrigger.type = 'button';
      menuTrigger.className = 'project-menu-trigger';
      menuTrigger.setAttribute('aria-label', `Ações para ${proj.name}`);
      menuTrigger.setAttribute('aria-expanded', 'false');
      menuTrigger.textContent = '⋯';

      const menuPopover = document.createElement('div');
      menuPopover.className = 'project-menu-popover hidden';
      menuPopover.setAttribute('role', 'menu');

      const mkMenuItem = (label, cls, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'project-menu-item' + (cls ? ' ' + cls : '');
        b.setAttribute('role', 'menuitem');
        b.textContent = label;
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          closeAllCardMenus();
          await onClick();
        });
        return b;
      };

      menuPopover.appendChild(mkMenuItem('Abrir projeto', '', () => openProjectInEditor(proj.id)));
      menuPopover.appendChild(mkMenuItem('Duplicar', '', async () => {
        const dup = await projectStorage.duplicateProject(proj.id);
        await renderDashboard();
        showDashboardFeedback(`Projeto "${dup.name}" duplicado.`, 'success');
      }));
      menuPopover.appendChild(mkMenuItem('Renomear', '', async () => {
        const next = await showPromptDialog({
          title: 'Renomear projeto',
          message: 'Informe o novo nome do projeto:',
          defaultValue: proj.name,
          confirmText: 'Renomear',
        });
        if (next === null) return;
        try {
          await projectStorage.renameProject(proj.id, next);
          if (state.activeProjectId === proj.id && els.activeProjectName) {
            state.activeProjectName = next.trim();
            els.activeProjectName.textContent = next.trim();
          }
          await renderDashboard();
          showDashboardFeedback('Projeto renomeado.', 'success');
        } catch (err) {
          showDashboardFeedback(err.message, 'error');
        }
      }));
      menuPopover.appendChild(mkMenuItem('Exportar .JSON', '', async () => {
        const jsonStr = await projectStorage.exportProjectJson(proj.id);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const slug = proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        a.download = `${slug || 'projeto'}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }));

      const sep = document.createElement('div');
      sep.className = 'project-menu-sep';
      menuPopover.appendChild(sep);

      menuPopover.appendChild(mkMenuItem('Excluir', 'danger', async () => {
        const ok = await showConfirmDialog({
          title: 'Excluir projeto',
          message: `Excluir o projeto "${proj.name}"? Esta ação não pode ser desfeita.`,
          confirmText: 'Excluir',
        });
        if (!ok) return;
        await projectStorage.deleteProject(proj.id);
        if (state.activeProjectId === proj.id) {
          state.activeProjectId = null;
          state.activeProjectName = 'GarCAD';
          if (els.activeProjectName) els.activeProjectName.textContent = state.activeProjectName;
        }
        await renderDashboard();
        showDashboardFeedback(`Projeto "${proj.name}" excluído.`, 'success');
      }));

      menuTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasHidden = menuPopover.classList.contains('hidden');
        closeAllCardMenus();
        if (wasHidden) {
          menuPopover.classList.remove('hidden');
          menuTrigger.setAttribute('aria-expanded', 'true');
        }
      });

      menuWrap.appendChild(menuTrigger);
      menuWrap.appendChild(menuPopover);
      thumb.appendChild(menuWrap);
      card.appendChild(thumb);

      const body = document.createElement('div');
      body.className = 'project-body';

      const title = document.createElement('h3');
      title.className = 'project-title';
      title.textContent = proj.name;
      body.appendChild(title);

      const sys = document.createElement('div');
      sys.className = 'project-system';
      sys.textContent = proj.constructionSystemLabel || 'Container 40ft HC + Steel Frame';
      body.appendChild(sys);

      const metrics = document.createElement('div');
      metrics.className = 'project-metrics';

      const mArea = document.createElement('div');
      mArea.className = 'project-metric';
      const mAreaLbl = document.createElement('span');
      mAreaLbl.textContent = 'Área Construída';
      const mAreaVal = document.createElement('strong');
      mAreaVal.textContent = fmtArea(Number.isFinite(Number(proj.areaM2)) ? Number(proj.areaM2) : 0);
      mArea.appendChild(mAreaLbl);
      mArea.appendChild(mAreaVal);

      const mBudget = document.createElement('div');
      mBudget.className = 'project-metric';
      const mBudLbl = document.createElement('span');
      mBudLbl.textContent = 'Orçamento Est.';
      const mBudVal = document.createElement('strong');
      mBudVal.textContent = fmtBRL(proj.budgetBRL || 0);
      mBudget.appendChild(mBudLbl);
      mBudget.appendChild(mBudVal);

      metrics.appendChild(mArea);
      metrics.appendChild(mBudget);
      body.appendChild(metrics);

      const footer = document.createElement('div');
      footer.className = 'project-footer';

      const dt = document.createElement('div');
      dt.className = 'project-date';
      const dObj = new Date(proj.updatedAt);
      dt.textContent = isNaN(dObj.getTime()) ? '—' : dObj.toLocaleDateString('pt-BR');
      footer.appendChild(dt);

      const openHint = document.createElement('span');
      openHint.className = 'project-open-hint';
      openHint.textContent = 'Abrir →';
      footer.appendChild(openHint);

      body.appendChild(footer);
      card.appendChild(body);
      els.projectsGrid.appendChild(card);
    }
  }

  // ===== Perfis locais (ownerId), camadas CAD e unidade de medida =====
  function setupGarcadChrome() {
    const layerMap = { chkCadGrid: 'grid', chkCadDims: 'dims', chkCadFurn: 'furniture', chkCadSite: 'site', chkCadFoundations: 'foundations' };
    state.cadLayers = state.cadLayers || {};
    Object.keys(layerMap).forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => { state.cadLayers[layerMap[id]] = el.checked; r2d.setState(state); });
    });
    const selUnit = document.getElementById('selCadMeasureUnit');
    const selPrec = document.getElementById('selCadMeasurePrec');
    if (selUnit) selUnit.addEventListener('change', () => { state.cadMeasureUnit = selUnit.value; r2d.setState(state); });
    if (selPrec) selPrec.addEventListener('change', () => { state.cadMeasurePrec = Number(selPrec.value); r2d.setState(state); });

    const btn = document.getElementById('btnClientAccount');
    const menu = document.getElementById('ownerMenu');
    if (!btn || !menu || !projectStorage || typeof projectStorage.listOwners !== 'function') return;
    async function refreshOwners() {
      const list = document.getElementById('ownerList');
      const owners = await projectStorage.listOwners();
      const activeId = await projectStorage.getActiveOwnerId();
      list.innerHTML = '';
      owners.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `owner-item${o.id === activeId ? ' active' : ''}`;
        b.textContent = o.name + (o.id === activeId ? ' ✓' : '');
        b.addEventListener('click', async () => {
          await flushPendingSave();
          await projectStorage.setActiveOwner(o.id);
          state.activeProjectId = null;
          state.activeProjectName = 'GarCAD';
          if (els.activeProjectName) els.activeProjectName.textContent = 'GarCAD';
          menu.classList.add('hidden');
          switchView('dashboard');
          showToast(`Perfil ativo: ${o.name}`);
        });
        list.appendChild(b);
      });
    }
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await refreshOwners();
      menu.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target) && e.target !== btn) menu.classList.add('hidden'); });
    const inp = document.getElementById('inpNewOwnerName');
    document.getElementById('btnCreateOwner').addEventListener('click', async () => {
      const name = (inp.value || '').trim();
      if (!name) return;
      try {
        const o = await projectStorage.createOwner(name);
        inp.value = '';
        await flushPendingSave();
        await projectStorage.setActiveOwner(o.id);
        state.activeProjectId = null;
        menu.classList.add('hidden');
        switchView('dashboard');
        showToast(`Perfil "${o.name}" criado e ativado (projetos isolados).`);
      } catch (err) {
        showToast(err && err.message ? err.message : 'Falha ao criar perfil.', 'error');
      }
    });
  }

  async function initApp() {
    state.selectionManager = selectionManager;
    setupGarcadChrome();
    if (projectStorage) {
      // Nunca mistura chave legada global nem sobrescreve projetos no boot quando ProjectStorage está ativo
      await projectStorage.init();
      state.activeProjectId = null;
      pendingSaveProjectId = null;
      pendingSavePayload = null;
    } else {
      loadPersisted();
    }
    initComprasDb();
    window.__casaR3D = r3d;
    window.__garcadDebug = { r2d, snapEngine, state, selectionManager, commandManager };
    syncSnapButtonUi();
    buildCatalog();
    renderPalettePanel();
    applyPaletteTo3D();
    bindEvents();
    updateSolarUi();
    if (!projectStorage) {
      recompute(true);
    } else {
      state.layout = null;
      state.footings = null;
      state.budget = null;
    }
    updateHistoryButtons();

    if (window.innerWidth <= 960 && els.sidebar) {
      els.sidebar.classList.add('collapsed');
    }

    if (projectStorage) {
      switchView('dashboard');
    } else {
      switchView('2d');
    }
  }

  initApp();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=21').catch(() => {});
  }
})();
