(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./data.js'),
      require('./arch-model.js')
    );
  } else {
    root.CasaTemplateRegistry = factory(root.CasaData, root.CasaArchModel);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (CasaData, CasaArchModel) {
  'use strict';

  let idSeq = 0;
  function uniqueId(prefix) {
    idSeq += 1;
    return `${prefix}_${Date.now().toString(36)}_${idSeq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function deepFreeze(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    Object.freeze(obj);
    for (const k of Object.keys(obj)) {
      if (!Object.isFrozen(obj[k])) deepFreeze(obj[k]);
    }
    return obj;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function buildContainerTemplateSnapshot() {
    if (!CasaData || !CasaArchModel) {
      throw new Error('CasaData e CasaArchModel são obrigatórios para o template Minha Casa Container.');
    }
    const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
    const base = CasaArchModel.fromLegacyV14(layout, CasaData.DEFAULT_CONFIG);
    const LOT = CasaData.CONSTANTS.LOT;

    base.name = 'Minha Casa Container';
    base.site = CasaArchModel.createSite({
      lot: {
        width: LOT.W,
        length: LOT.L,
        streetOrientation: 'south',
        wallHeight: LOT.WALL_H,
        wallThickness: LOT.WALL_T,
        materialId: 'grama',
        wallMaterialId: 'reboco',
      },
      placement: {
        x: LOT.HOUSE_X0,
        y: LOT.HOUSE_Y0,
        rotationDeg: 0,
      },
      elements: [
        {
          id: 'tpl_ext_garage',
          type: 'garage',
          label: LOT.GARAGE.label,
          x: LOT.GARAGE.x0,
          y: LOT.GARAGE.y0,
          width: LOT.GARAGE.w,
          length: LOT.GARAGE.l,
          height: LOT.GARAGE.h,
          materialId: 'metal-pintado',
        },
        {
          id: 'tpl_ext_walkway',
          type: 'sidewalk',
          label: LOT.RIGHT_WALKWAY.label,
          x: LOT.RIGHT_WALKWAY.x0,
          y: LOT.RIGHT_WALKWAY.y0,
          width: LOT.RIGHT_WALKWAY.x1 - LOT.RIGHT_WALKWAY.x0,
          length: LOT.RIGHT_WALKWAY.y1 - LOT.RIGHT_WALKWAY.y0,
          height: 0.08,
          materialId: 'porcelanato',
        },
        {
          id: 'tpl_ext_water_tower',
          type: 'water_tower',
          label: LOT.WATER_TOWER.label,
          x: LOT.WATER_TOWER.x - 0.6,
          y: LOT.WATER_TOWER.y - 0.6,
          width: 1.2,
          length: 1.2,
          height: LOT.WATER_TOWER.heightM,
          materialId: 'aco-escovado',
        },
        {
          id: 'tpl_ext_septic',
          type: 'septic',
          label: LOT.SEPTIC.label,
          x: LOT.SEPTIC.x0,
          y: LOT.SEPTIC.y0,
          width: LOT.SEPTIC.x1 - LOT.SEPTIC.x0,
          length: LOT.SEPTIC.y1 - LOT.SEPTIC.y0,
          height: 0.1,
          materialId: 'concreto-aparente',
        },
      ],
    });
    return deepFreeze(base);
  }

  function cloneModelWithFreshIds(snapshot, overrides) {
    const o = overrides || {};
    const copy = deepClone(snapshot);
    copy.id = uniqueId('arch');
    copy.name = String(o.name || copy.name || 'Novo projeto');
    copy.units = o.units === 'cm' ? 'cm' : (copy.units || 'm');

    for (const lvl of copy.levels || []) {
      lvl.id = uniqueId('lvl');
      const wallIdMap = new Map();

      for (const w of (lvl.entities && lvl.entities.walls) || []) {
        const oldId = w.id;
        const newId = uniqueId('wall');
        wallIdMap.set(oldId, newId);
        w.id = newId;
      }
      for (const op of (lvl.entities && lvl.entities.openings) || []) {
        op.id = uniqueId('op');
        if (wallIdMap.has(op.hostWallId)) {
          op.hostWallId = wallIdMap.get(op.hostWallId);
        }
      }
      for (const r of (lvl.entities && lvl.entities.rooms) || []) {
        r.id = uniqueId('room');
      }
      for (const f of (lvl.entities && lvl.entities.furniture) || []) {
        f.id = uniqueId('furn');
      }
    }

    if (copy.site && Array.isArray(copy.site.elements)) {
      for (const el of copy.site.elements) {
        el.id = uniqueId('ext');
      }
    }

    return copy;
  }

  class TemplateRegistry {
    constructor(opts = {}) {
      this.templates = new Map();
      if (opts.loadDefaults !== false && CasaData && CasaArchModel) {
        const snapshot = buildContainerTemplateSnapshot();
        const LOT = CasaData.CONSTANTS.LOT;
        this.register({
          id: 'minha-casa-container',
          name: 'Minha Casa Container',
          description: 'Casa Container 2×40ft HC + Módulo Central Steel Frame (80,49 m²), garagem e área externa.',
          version: '1.0.0',
          category: 'residencial',
          highlights: ['80,49 m²', '14 ambientes', '2× 40ft HC + Steel Frame'],
          previewSvg:
            '<svg viewBox="0 0 220 110" xmlns="http://www.w3.org/2000/svg">' +
            '<rect width="220" height="110" rx="6" fill="#0f172a"/>' +
            '<rect x="16" y="16" width="188" height="78" rx="4" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>' +
            '<rect x="34" y="28" width="44" height="54" fill="#0284c7" fill-opacity="0.32" stroke="#38bdf8" stroke-width="1.4"/>' +
            '<rect x="78" y="34" width="52" height="42" fill="#f59e0b" fill-opacity="0.22" stroke="#fbbf24" stroke-width="1.2"/>' +
            '<rect x="130" y="28" width="44" height="54" fill="#0284c7" fill-opacity="0.32" stroke="#38bdf8" stroke-width="1.4"/>' +
            '<rect x="178" y="64" width="20" height="22" fill="#475569" stroke="#94a3b8" stroke-width="1"/>' +
            '</svg>',
          recommendedConfig: {
            units: 'm',
            constructionSystem: 'container_steel_frame',
            streetOrientation: 'south',
            suggestedLot: { width: LOT.W, length: LOT.L },
            suggestedPlacement: { x: LOT.HOUSE_X0, y: LOT.HOUSE_Y0, rotationDeg: 0 },
          },
          getSnapshot: () => snapshot,
        });
      }
    }

    register(def) {
      if (!def || typeof def.id !== 'string' || !def.id.trim()) {
        throw new Error('TemplateDefinition exige "id" válido.');
      }
      if (typeof def.getSnapshot !== 'function') {
        throw new Error(`Template "${def.id}" exige getSnapshot().`);
      }
      const frozenMeta = deepFreeze({
        id: def.id.trim(),
        name: String(def.name || def.id),
        description: String(def.description || ''),
        version: String(def.version || '1.0.0'),
        category: String(def.category || 'geral'),
        highlights: Array.isArray(def.highlights) ? def.highlights.map(String) : [],
        previewSvg: typeof def.previewSvg === 'string' ? def.previewSvg : '',
        recommendedConfig: deepClone(def.recommendedConfig || { units: 'm' }),
      });
      this.templates.set(frozenMeta.id, { meta: frozenMeta, getSnapshot: def.getSnapshot });
      return frozenMeta;
    }

    has(id) {
      return this.templates.has(id);
    }

    get(id) {
      const entry = this.templates.get(id);
      return entry ? entry.meta : null;
    }

    list() {
      return Array.from(this.templates.values()).map((e) => e.meta);
    }

    instantiateTemplate(templateId, userConfig = {}) {
      return this.instantiate(templateId, userConfig);
    }

    /**
     * Instancia uma cópia profunda independente do template com IDs novos e configurações do usuário.
     */
    instantiate(templateId, userConfig = {}) {
      const entry = this.templates.get(templateId);
      if (!entry) {
        throw new Error(`Template não encontrado: "${templateId}".`);
      }
      const snapshot = entry.getSnapshot();
      const instance = cloneModelWithFreshIds(snapshot, userConfig);

      // Aplicar terreno informado pelo usuário (ou preservado do template se não sobrescrito)
      const lotW = Number(userConfig.lotWidth);
      const lotL = Number(userConfig.lotLength);
      if (Number.isFinite(lotW) && lotW > 0 && Number.isFinite(lotL) && lotL > 0) {
        const baseLot = (instance.site && instance.site.lot) || {};
        const basePlacement = (instance.site && instance.site.placement) || { x: 0, y: 0, rotationDeg: 0 };
        const baseElements = (instance.site && instance.site.elements) || [];
        instance.site = CasaArchModel.createSite({
          lot: {
            width: lotW,
            length: lotL,
            streetOrientation: userConfig.streetOrientation || baseLot.streetOrientation || 'south',
            wallHeight: baseLot.wallHeight,
            wallThickness: baseLot.wallThickness,
            materialId: baseLot.materialId,
            wallMaterialId: baseLot.wallMaterialId,
          },
          placement: userConfig.placement ? Object.assign({}, basePlacement, userConfig.placement) : basePlacement,
          elements: baseElements,
        });
      } else if (instance.site) {
        if (userConfig.streetOrientation && instance.site.lot) {
          CasaArchModel.updateSiteLot(instance, { streetOrientation: userConfig.streetOrientation });
        }
        if (userConfig.placement) {
          CasaArchModel.setBuildingPlacement(instance, userConfig.placement);
        }
      }

      instance.metadata = Object.assign({}, instance.metadata || {}, {
        projectMode: 'free_cad',
        templateId: entry.meta.id,
        templateVersion: entry.meta.version,
        createdFromTemplateAt: new Date().toISOString(),
      });

      return instance;
    }

    /**
     * Cria projeto vazio (site = null por padrão, exceto se usuário informar dimensões de terreno).
     */
    createEmpty(userConfig = {}) {
      const lotW = Number(userConfig.lotWidth);
      const lotL = Number(userConfig.lotLength);
      let site = null;
      if (Number.isFinite(lotW) && lotW > 0 && Number.isFinite(lotL) && lotL > 0) {
        site = {
          lot: {
            width: lotW,
            length: lotL,
            streetOrientation: userConfig.streetOrientation || 'south',
          },
          placement: userConfig.placement || { x: 0, y: 0, rotationDeg: 0 },
          elements: [],
        };
      }
      return CasaArchModel.createGenericProject({
        id: uniqueId('arch'),
        name: userConfig.name || 'Novo projeto',
        units: userConfig.units === 'cm' ? 'cm' : 'm',
        site,
        metadata: {
          projectMode: 'free_cad',
          constructionSystem: userConfig.constructionSystem || 'alvenaria',
          templateId: null,
        },
      });
    }
  }

  return {
    TemplateRegistry,
    buildContainerTemplateSnapshot,
  };
});
