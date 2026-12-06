/**
 * Controlador principal: Planta 2D, Terreno 50x10m, Obra 3D (Three.js PBR + 10 Fases), Engenharia & Gestão Financeira
 */
import { Renderer3D } from './renderer3d.js?v=29';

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
    ? CasaProjectStorage.createStorageAdapter({ CasaData, CasaBudget, CasaSecurity, CasaArchModel })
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

  function setSaveStatus(text, isSaving) {
    if (!els || !els.saveStatusIndicator) return;
    els.saveStatusIndicator.textContent = text;
    els.saveStatusIndicator.classList.toggle('saving', Boolean(isSaving));
  }

  function buildPersistableData() {
    return {
      config: state.config,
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
      projectMode: state.projectMode || 'parametric_v14',
      archModel: state.projectMode === 'free_cad' ? state.archModel : null,
    };
  }

  async function flushPendingSave() {
    if (saveProjectTimer) {
      clearTimeout(saveProjectTimer);
      saveProjectTimer = null;
    }
    if (projectStorage && state.activeProjectId) {
      try {
        await projectStorage.updateProject(state.activeProjectId, buildPersistableData());
        setSaveStatus('Salvo', false);
      } catch (_) {
        setSaveStatus('Erro ao salvar', true);
      }
    }
  }

  function savePersisted() {
    commitPendingLegacyHistory();
    const payload = buildPersistableData();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}

    if (projectStorage && state.activeProjectId) {
      setSaveStatus('Salvando...', true);
      if (saveProjectTimer) clearTimeout(saveProjectTimer);
      const targetId = state.activeProjectId;
      saveProjectTimer = setTimeout(async () => {
        try {
          await projectStorage.updateProject(targetId, payload);
          setSaveStatus('Salvo', false);
        } catch (_) {
          setSaveStatus('Erro ao salvar', true);
        }
      }, 150);
    }
  }

  const els = {
    viewDashboard: document.getElementById('viewDashboard'),
    projectsGrid: document.getElementById('projectsGrid'),
    dashboardFeedback: document.getElementById('dashboardFeedback'),
    btnDashNewTemplate: document.getElementById('btnDashNewTemplate'),
    btnDashNewGeneric: document.getElementById('btnDashNewGeneric'),
    btnDashImport: document.getElementById('btnDashImport'),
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

  const r2d = new Renderer2D(els.canvas2dHost, {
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
      const wallThick = Math.max(0.05, Number(document.getElementById('inpCadWallThick')?.value) || 0.15);
      const wallHeight = Math.max(1.0, Number(document.getElementById('inpCadWallHeight')?.value) || 2.90);
      const openWidth = Math.max(0.40, Number(document.getElementById('inpCadOpenWidth')?.value) || 0.90);
      const openSill = Math.max(0, Number(document.getElementById('inpCadOpenSill')?.value) || 1.00);

      try {
        let cmd = null;
        if (action.type === 'add_wall') {
          cmd = CasaCommandManager.createAddWallCommand(state.archModel, lvlId, {
            start: action.start,
            end: action.end,
            thickness: wallThick,
            height: wallHeight,
          }, CasaArchModel);
        } else if (action.type === 'add_room') {
          const valid = CasaArchModel.isValidPolygon(action.boundary);
          if (!valid.ok) {
            alert(valid.error);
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
        alert(err && err.message ? err.message : 'Operação CAD inválida.');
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

  function recompute(preserveCustomFurniture) {
    state.config = CasaData.clampConfig(state.config);
    state.layout = CasaData.computeLayout(state.config);
    state.footings = CasaData.computeFootings(state.layout, state.soilType);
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
    if (state.projectMode === 'free_cad' && state.archModel && typeof CasaArchModel !== 'undefined') {
      const sum = CasaArchModel.getProjectSummary(state.archModel);
      if (els.kpiInternal) els.kpiInternal.textContent = fmtArea(sum.totalFloorArea || 0);
      if (els.kpiDeck) els.kpiDeck.textContent = '—';
      if (els.kpiBudget) els.kpiBudget.textContent = 'R$ 0';
    } else if (typeof CasaArchModel !== 'undefined') {
      state.archModel = CasaArchModel.fromLegacyV14(state.layout, {
        projectId: state.activeProjectId || 'arch_v14',
        name: state.activeProjectName,
        palette: state.palette,
        furniture: state.furniture,
      });
    }
    savePersisted();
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
          els.roomInspector.innerHTML = `
            <h3>Parede (${esc(w.constructionSystemId)})</h3>
            <div class="inspector-edit-grid">
              <label><span>Comprimento (m)</span><input id="inspWallLen" type="number" step="0.05" min="0.1" value="${len.toFixed(2)}" /></label>
              <label><span>Espessura (m)</span><input id="inspWallThick" type="number" step="0.01" min="0.05" value="${Number(w.thickness).toFixed(2)}" /></label>
              <label><span>Altura (m)</span><input id="inspWallHeight" type="number" step="0.1" min="0.5" value="${Number(w.height).toFixed(2)}" /></label>
            </div>
          `;
          const applyWallDim = (patch) => {
            const cmd = CasaCommandManager.createResizeEntityCommand(state.archModel, primary, patch, CasaArchModel);
            commandManager.execute(cmd);
            recompute(true);
          };
          document.getElementById('inspWallLen')?.addEventListener('change', (e) => applyWallDim({ length: Number(e.target.value) }));
          document.getElementById('inspWallThick')?.addEventListener('change', (e) => applyWallDim({ thickness: Number(e.target.value) }));
          document.getElementById('inspWallHeight')?.addEventListener('change', (e) => applyWallDim({ height: Number(e.target.value) }));
          return;
        }
      } else if (primary.entityType === 'room') {
        const r = lvl.entities.rooms.find((x) => x.id === primary.entityId);
        if (r) {
          els.roomInspector.innerHTML = `
            <h3>${esc(r.name)}</h3>
            <div class="inspector-metrics">
              <div class="metric-chip"><span>Área</span><strong>${fmtArea(r.floorArea)}</strong></div>
              <div class="metric-chip"><span>Perímetro</span><strong>${fmtM(r.perimeter)}</strong></div>
            </div>
            <div class="inspector-edit-grid">
              <label style="grid-column:span 2"><span>Nome do Cômodo</span><input id="inspRoomName" type="text" value="${esc(r.name)}" /></label>
            </div>
          `;
          document.getElementById('inspRoomName')?.addEventListener('change', (e) => {
            const clean = typeof CasaSecurity !== 'undefined' ? CasaSecurity.sanitizeText(e.target.value, 80) : e.target.value;
            if (!clean) return;
            const cmd = CasaCommandManager.createUpdateEntityCommand(state.archModel, primary, { name: clean });
            commandManager.execute(cmd);
            recompute(true);
          });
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
              alert(err.message);
              renderInspector();
            }
          };
          document.getElementById('inspOpWidth')?.addEventListener('change', (e) => applyOpDim({ width: Number(e.target.value) }));
          document.getElementById('inspOpHeight')?.addEventListener('change', (e) => applyOpDim({ height: Number(e.target.value) }));
          document.getElementById('inspOpSill')?.addEventListener('change', (e) => applyOpDim({ sillHeight: Number(e.target.value) }));
          document.getElementById('inspOpPos')?.addEventListener('change', (e) => applyOpDim({ position: Number(e.target.value) }));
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
    SectionRenderer.renderBudgetView(els.budgetHost, state.budget, state, {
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
        const csv = CasaBudget.budgetToCsv(state.budget);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'orcamento-casa-container.csv';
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
    els.dossierContent.innerHTML = SectionRenderer.buildDossierHtml(state.layout, state.footings, state.budget, state, svgHouse, svgLot);
    els.dossierModal.classList.remove('hidden');
  }

  function switchView(view) {
    state.activeView = view;
    const isDash = view === 'dashboard';
    document.body.classList.toggle('dashboard-active', isDash);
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
    }
    if (isDash) renderDashboard();
    if (view === 'lot') lot2d.setState(state);
    if (view === '3d') r3d.setState(state);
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
    wall: 'Parede',
    room: 'Cômodo',
    door: 'Porta',
    window: 'Janela',
    measure: 'Trena',
  };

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

    const hasSel = Boolean(selectionManager && selectionManager.getSelected().length > 0);
    const btnDel = document.getElementById('btnCadDeleteSelected');
    if (btnDel) btnDel.disabled = !hasSel;
    const btnDup = document.getElementById('btnCadDuplicate');
    if (btnDup) btnDup.disabled = !hasSel;
  }

  function setCadTool(tool) {
    if (!tool) return;
    state.activeTool = tool;
    state.measureMode = tool === 'measure';
    updateCadParamsUI();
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
      });
    });

    els.btnToggleRoof.addEventListener('click', () => {
      state.cutaway = !state.cutaway;
      els.btnToggleRoof.classList.toggle('active', state.cutaway);
      els.btnToggleRoof.textContent = state.cutaway ? 'Mostrar Telhado' : 'Cortar Telhado';
      r3d.setState(state);
    });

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
        switchView('dashboard');
      });
    }
    if (els.btnDashNewTemplate) {
      els.btnDashNewTemplate.addEventListener('click', async () => {
        await createProjectFromTemplate();
      });
    }
    if (els.btnDashNewGeneric) {
      els.btnDashNewGeneric.addEventListener('click', async () => {
        await createGenericProjectInDashboard();
      });
    }

    els.inpLoadJson.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (typeof CasaSecurity !== 'undefined' && file.size > CasaSecurity.MAX_IMPORT_BYTES) {
        const msg = `Arquivo muito grande (${(file.size / (1024 * 1024)).toFixed(2)} MB). Limite máximo: ${(CasaSecurity.MAX_IMPORT_BYTES / (1024 * 1024)).toFixed(1)} MB.`;
        showDashboardFeedback(msg, 'error');
        if (state.activeView !== 'dashboard') alert(msg);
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
          if (state.activeView !== 'dashboard') alert(msg);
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
    els.btnZoomReset.addEventListener('click', () => r2d.resetView());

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

    const btnApplyLen = document.getElementById('btnApplyWallLen');
    if (btnApplyLen) {
      btnApplyLen.addEventListener('click', () => {
        const val = Number(document.getElementById('inpCadWallLen')?.value);
        if (val > 0) r2d.commitWallWithLength(val);
      });
    }

    const btnDetectRooms = document.getElementById('btnDetectRooms');
    if (btnDetectRooms) {
      btnDetectRooms.addEventListener('click', () => {
        if (!state.archModel || !commandManager || typeof CasaArchModel === 'undefined') return;
        const lvl = state.archModel.levels[0];
        const candidates = CasaArchModel.detectClosedRoomsFromWalls(lvl);
        if (candidates.length === 0) {
          alert('Nenhum novo contorno fechado formado por paredes conectadas foi detectado.');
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

    if (selectionManager) {
      selectionManager.subscribe(() => {
        renderInspector();
        updateCadParamsUI();
      });
    }

    els.btnToggleSidebar.addEventListener('click', () => els.sidebar.classList.toggle('collapsed'));

    const CAD_KEY_MAP = { v: 'select', h: 'pan', w: 'wall', r: 'room', d: 'door', j: 'window', m: 'measure' };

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
      } else if (state.editFurnMode && state.selectedFurnId) {
        if (e.key === 'r' || e.key === 'R') rotateSelectedFurniture();
        else if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingInput) {
          deleteSelectedFurniture();
        }
      } else if (!isEditingInput && !e.ctrlKey && !e.metaKey && !e.altKey && state.projectMode === 'free_cad' && !document.body.classList.contains('dashboard-active')) {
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
      Object.assign(comprasEstado, CasaCompras.ComprasDB.memory);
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
    try { await CasaCompras.ComprasDB.put(rec); } catch (_) {}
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
    if (!els.comprasHost || !state.layout || !state.footings) return;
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
            alert('Arquivo de backup inválido.');
          }
        });
        inp.click();
      },
      onReset: async () => {
        if (!confirm('Limpar todo o checklist de compras? (quantidades e preços da base continuam)')) return;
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
    const cfg = (project.data && project.data.config) || CasaData.DEFAULT_CONFIG;
    const pal = (project.data && project.data.palette) || PALETTE_DEFAULT;

    const addRect = (x, y, w, h, fill, stroke) => {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      if (stroke) {
        r.setAttribute('stroke', stroke);
        r.setAttribute('stroke-width', '0.8');
      }
      r.setAttribute('rx', '1');
      svg.appendChild(r);
    };

    // Fundo lote esquemático
    addRect(4, 4, 112, 68, '#111822', '#2b3748');
    // Container esquerdo (12.19 x 2.44 -> escala ~6 px/m)
    addRect(14, 14, 73, 14.5, pal.container || '#cdc1a8', '#0f141b');
    // Módulo central Steel Frame
    addRect(28, 28.5, 30, 21, pal.paredeSF || '#e9e6df', '#38bdf8');
    // Container direito
    addRect(14, 49.5, 73, 14.5, pal.container || '#cdc1a8', '#0f141b');
    // Varanda frontal
    addRect(87, 14, 15, 50, '#7c5c3e', '#d97706');
    // Divisórias internas proporcionais
    const lQ = Math.max(2, Number(cfg.leftQuartoLen) || 3.5) * 6;
    const lC = Math.max(1.5, Number(cfg.leftClosetLen) || 2.0) * 6;
    addRect(87 - lQ, 14, 0.8, 14.5, '#1e2733');
    addRect(87 - lQ - lC, 14, 0.8, 14.5, '#1e2733');
    return svg;
  }

  function applyProjectData(data) {
    const d = data || {};
    state.config = CasaData.clampConfig(d.config || CasaData.DEFAULT_CONFIG);
    state.soilType = d.soilType && CasaData.SOIL_TYPES[d.soilType] ? d.soilType : 'medio';
    state.floorSystem = d.floorSystem && CasaData.FLOOR_SYSTEMS[d.floorSystem] ? d.floorSystem : 'painel_wall';
    state.finishLevel = d.finishLevel && CasaBudget.FINISH_MULTIPLIERS[d.finishLevel] ? d.finishLevel : 'medio';
    state.budgetOptions = Object.assign({
      includeWalls: true, includeGarage: true, includeLabor: true, includeFurniture: true, includeAutomation: true,
    }, d.budgetOptions || {});
    state.customPrices = Object.assign({}, d.customPrices || {});
    migratePriceBase(d.priceBaseVersion);
    state.constructionStage = Math.max(1, Math.min(10, Number(d.constructionStage) || 10));
    state.nightMode = Boolean(d.nightMode);
    state.stageStatus = Object.assign({}, d.stageStatus || {});
    state.actualSpent = Object.assign({}, d.actualSpent || {});
    state.monthlyBudget = Math.max(1000, Number(d.monthlyBudget) || 15000);
    state.solarHour = typeof d.solarHour === 'number' ? d.solarHour : 10.5;
    state.northDeg = typeof d.northDeg === 'number' ? d.northDeg : 0;
    state.palette = Object.assign({}, PALETTE_DEFAULT, d.palette || {});
    state.customFurniture = Boolean(d.customFurniture && Array.isArray(d.furniture));
    state.furniture = state.customFurniture ? JSON.parse(JSON.stringify(d.furniture)) : [];
    state.projectMode = d.projectMode === 'free_cad' ? 'free_cad' : 'parametric_v14';
    state.archModel = d.projectMode === 'free_cad' && d.archModel ? JSON.parse(JSON.stringify(d.archModel)) : null;
    if (selectionManager) selectionManager.clear();
    if (commandManager) commandManager.clear();
    pendingBeforeSnapshot = null;
    updateHistoryButtons();
    renderPalettePanel();
    applyPaletteTo3D();
    updateSolarUi();
    recompute(true);
  }

  async function openProjectInEditor(projectId) {
    if (!projectStorage) return;
    const proj = await projectStorage.getProject(projectId);
    if (!proj) {
      showDashboardFeedback('Projeto não encontrado.', 'error');
      return;
    }
    state.activeProjectId = proj.id;
    state.activeProjectName = proj.name;
    if (els.activeProjectName) els.activeProjectName.textContent = proj.name;
    await projectStorage.setActiveProjectId(proj.id);
    applyProjectData(proj.data);
    setSaveStatus('Salvo', false);
    switchView('2d');
  }

  async function createProjectFromTemplate() {
    if (!projectStorage) return;
    let templateData = null;
    try {
      const resp = await fetch('./templates/casa-container-v14-original.json', { cache: 'no-store' });
      if (resp.ok) {
        const raw = await resp.text();
        const v = typeof CasaSecurity !== 'undefined' ? CasaSecurity.validateProjectPayload(raw, { CasaData }) : null;
        if (v && v.ok) templateData = v.project.data;
      }
    } catch (_) {}

    const list = await projectStorage.listProjects();
    const num = list.length + 1;
    const created = await projectStorage.createProject({
      name: `Casa Container ${num}`,
      constructionSystem: 'container_steel_frame',
      data: templateData,
    });
    await openProjectInEditor(created.id);
  }

  async function createGenericProjectInDashboard() {
    if (!projectStorage || typeof CasaArchModel === 'undefined') return;
    const archModel = CasaArchModel.createGenericProject({
      name: 'Novo projeto',
    });
    const created = await projectStorage.createProject({
      name: 'Novo projeto',
      constructionSystem: 'alvenaria',
      data: {
        projectMode: 'free_cad',
        archModel,
      },
    });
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
      p.textContent = 'Crie seu primeiro projeto a partir do template oficial Casa Container v14 ou importe um arquivo .JSON.';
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
        const next = prompt('Novo nome do projeto:', proj.name);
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
        if (!confirm(`Excluir o projeto "${proj.name}"? Esta ação não pode ser desfeita.`)) return;
        await projectStorage.deleteProject(proj.id);
        if (state.activeProjectId === proj.id) {
          state.activeProjectId = null;
          state.activeProjectName = 'Arquiteto Virtual AI';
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
      mAreaVal.textContent = fmtArea(proj.areaM2 || 80.49);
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

  async function initApp() {
    loadPersisted();
    if (projectStorage) {
      await projectStorage.init();
      const activeId = await projectStorage.getActiveProjectId();
      if (activeId) {
        const activeProj = await projectStorage.getProject(activeId);
        if (activeProj) {
          state.activeProjectId = activeProj.id;
          state.activeProjectName = activeProj.name;
          if (els.activeProjectName) els.activeProjectName.textContent = activeProj.name;
        }
      }
    }
    initComprasDb();
    window.__casaR3D = r3d;
    buildCatalog();
    renderPalettePanel();
    applyPaletteTo3D();
    bindEvents();
    updateSolarUi();
    recompute(true);
    updateHistoryButtons();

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
