(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./component-registry.js'));
  } else {
    root.CasaAssemblyEngine = factory(root.CasaComponentRegistry);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (CasaComponentRegistry) {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function normalizeDrywallParams(raw) {
    const p = raw || {};
    const studProfileMm = [48, 70, 90].includes(Number(p.studProfileMm)) ? Number(p.studProfileMm) : 70;
    const studSpacingM = Number(p.studSpacingM) > 0 && Number(p.studSpacingM) <= 1.2 ? Number(p.studSpacingM) : 0.60;
    const boardThicknessMm = [12.5, 15].includes(Number(p.boardThicknessMm)) ? Number(p.boardThicknessMm) : 12.5;
    const layersPerSide = Number(p.layersPerSide) === 2 ? 2 : 1;
    const boardType = p.boardType === 'ru' ? 'ru' : 'st';
    const boardOrientation = p.boardOrientation === 'horizontal' ? 'horizontal' : 'vertical';
    const boardAreaM2 = Number(p.boardAreaM2) > 0 ? Number(p.boardAreaM2) : 2.88;
    const includeInsulation = p.includeInsulation !== undefined ? Boolean(p.includeInsulation) : true;
    const boardWastePct = Number.isFinite(Number(p.boardWastePct)) && Number(p.boardWastePct) >= 0 ? Number(p.boardWastePct) : 0.10;
    const profileWastePct = Number.isFinite(Number(p.profileWastePct)) && Number(p.profileWastePct) >= 0 ? Number(p.profileWastePct) : 0.05;
    const insulationWastePct = Number.isFinite(Number(p.insulationWastePct)) && Number(p.insulationWastePct) >= 0 ? Number(p.insulationWastePct) : 0.05;

    return {
      studProfileMm,
      studSpacingM,
      boardThicknessMm,
      layersPerSide,
      boardType,
      boardOrientation,
      boardAreaM2,
      includeInsulation,
      boardWastePct,
      profileWastePct,
      insulationWastePct,
    };
  }

  function resolveDrywallBoardId(params) {
    if (params.boardType === 'ru') return 'dw-chapa-ru-12_5';
    return params.boardThicknessMm === 15 ? 'dw-chapa-st-15' : 'dw-chapa-st-12_5';
  }

  function normalizeMasonryParams(raw) {
    const p = raw || {};
    const blockThicknessMm = Number(p.blockThicknessMm) > 0 ? Number(p.blockThicknessMm) : 140;
    const plasterThicknessMm = Number.isFinite(Number(p.plasterThicknessMm)) && Number(p.plasterThicknessMm) >= 0 ? Number(p.plasterThicknessMm) : 15;
    const plasterSides = [0, 1, 2].includes(Number(p.plasterSides)) ? Number(p.plasterSides) : 2;
    const blocksPerM2 = Number(p.blocksPerM2) > 0 ? Number(p.blocksPerM2) : 16.5;
    const mortarKgPerM2 = Number(p.mortarKgPerM2) > 0 ? Number(p.mortarKgPerM2) : 18.0;
    const plasterKgPerM2PerSide = Number(p.plasterKgPerM2PerSide) > 0 ? Number(p.plasterKgPerM2PerSide) : 22.0;
    const blockWastePct = Number.isFinite(Number(p.blockWastePct)) && Number(p.blockWastePct) >= 0 ? Number(p.blockWastePct) : 0.08;
    const mortarWastePct = Number.isFinite(Number(p.mortarWastePct)) && Number(p.mortarWastePct) >= 0 ? Number(p.mortarWastePct) : 0.10;
    return {
      blockThicknessMm,
      plasterThicknessMm,
      plasterSides,
      blocksPerM2,
      mortarKgPerM2,
      plasterKgPerM2PerSide,
      blockWastePct,
      mortarWastePct,
    };
  }

  function normalizeSteelFrameParams(raw) {
    const p = raw || {};
    const studProfileMm = Number(p.studProfileMm) > 0 ? Number(p.studProfileMm) : 90;
    const studSpacingM = Number(p.studSpacingM) > 0 && Number(p.studSpacingM) <= 1.2 ? Number(p.studSpacingM) : 0.40;
    const includeOsb = p.includeOsb !== undefined ? Boolean(p.includeOsb) : true;
    const includeCementBoard = p.includeCementBoard !== undefined ? Boolean(p.includeCementBoard) : true;
    const includeDrywallInner = p.includeDrywallInner !== undefined ? Boolean(p.includeDrywallInner) : true;
    const includeInsulation = p.includeInsulation !== undefined ? Boolean(p.includeInsulation) : true;
    const boardWastePct = Number.isFinite(Number(p.boardWastePct)) && Number(p.boardWastePct) >= 0 ? Number(p.boardWastePct) : 0.10;
    const profileWastePct = Number.isFinite(Number(p.profileWastePct)) && Number(p.profileWastePct) >= 0 ? Number(p.profileWastePct) : 0.05;
    const insulationWastePct = Number.isFinite(Number(p.insulationWastePct)) && Number(p.insulationWastePct) >= 0 ? Number(p.insulationWastePct) : 0.05;
    return {
      studProfileMm,
      studSpacingM,
      includeOsb,
      includeCementBoard,
      includeDrywallInner,
      includeInsulation,
      boardWastePct,
      profileWastePct,
      insulationWastePct,
    };
  }

  function normalizeContainerParams(raw) {
    const p = raw || {};
    const includePuPaint = p.includePuPaint !== undefined ? Boolean(p.includePuPaint) : true;
    const includeInsulation = p.includeInsulation !== undefined ? Boolean(p.includeInsulation) : true;
    const includeDrywallInner = p.includeDrywallInner !== undefined ? Boolean(p.includeDrywallInner) : true;
    const steelWastePct = Number.isFinite(Number(p.steelWastePct)) && Number(p.steelWastePct) >= 0 ? Number(p.steelWastePct) : 0.05;
    const paintWastePct = Number.isFinite(Number(p.paintWastePct)) && Number(p.paintWastePct) >= 0 ? Number(p.paintWastePct) : 0.08;
    const boardWastePct = Number.isFinite(Number(p.boardWastePct)) && Number(p.boardWastePct) >= 0 ? Number(p.boardWastePct) : 0.10;
    const insulationWastePct = Number.isFinite(Number(p.insulationWastePct)) && Number(p.insulationWastePct) >= 0 ? Number(p.insulationWastePct) : 0.05;
    return {
      includePuPaint,
      includeInsulation,
      includeDrywallInner,
      steelWastePct,
      paintWastePct,
      boardWastePct,
      insulationWastePct,
    };
  }

  function normalizeWoodFrameParams(raw) {
    const p = raw || {};
    const studProfileMm = Number(p.studProfileMm) > 0 ? Number(p.studProfileMm) : 90;
    const studSpacingM = Number(p.studSpacingM) > 0 && Number(p.studSpacingM) <= 1.2 ? Number(p.studSpacingM) : 0.40;
    const layersPerSide = Number(p.layersPerSide) === 2 ? 2 : 1;
    const includeInsulation = p.includeInsulation !== undefined ? Boolean(p.includeInsulation) : true;
    const boardWastePct = Number.isFinite(Number(p.boardWastePct)) && Number(p.boardWastePct) >= 0 ? Number(p.boardWastePct) : 0.10;
    const profileWastePct = Number.isFinite(Number(p.profileWastePct)) && Number(p.profileWastePct) >= 0 ? Number(p.profileWastePct) : 0.08;
    const insulationWastePct = Number.isFinite(Number(p.insulationWastePct)) && Number(p.insulationWastePct) >= 0 ? Number(p.insulationWastePct) : 0.05;
    return {
      studProfileMm,
      studSpacingM,
      layersPerSide,
      includeInsulation,
      boardWastePct,
      profileWastePct,
      insulationWastePct,
    };
  }

  function getDefaultAssemblyForSystem(systemId) {
    const key = String(systemId || '').trim().toLowerCase();
    if (key === 'drywall' || key === 'gesso' || key === 'gesso_acartonado') {
      return 'wall-drywall-standard';
    }
    if (key === 'steel_frame' || key === 'steel-frame' || key === 'lsf' || key === 'light_steel_frame') {
      return 'wall-steel-frame';
    }
    if (key === 'container' || key === 'container_40hc' || key === 'container_maritimo' || key === 'container_steel_frame') {
      return 'wall-container-40hc';
    }
    if (key === 'madeira' || key === 'wood_frame' || key === 'wood-frame' || key === 'wood') {
      return 'wall-wood-frame';
    }
    if (key === 'concreto' || key === 'concrete') {
      return 'wall-concrete-cast';
    }
    if (key === 'vidro' || key === 'glass') {
      return 'wall-glass-partition';
    }
    if (key === 'personalizado' || key === 'custom') {
      return 'wall-custom-parametric';
    }
    if (key === 'alvenaria' || key === 'alvenaria_convencional' || key === 'alvenaria_estrutural' || key === 'masonry') {
      return 'wall-masonry-ceramic';
    }
    return 'wall-masonry-ceramic';
  }

  class AssemblyEngine {
    constructor(opts = {}) {
      this.componentRegistry = opts.componentRegistry || (CasaComponentRegistry ? new CasaComponentRegistry.ComponentRegistry() : null);
      this.types = new Map();

      if (opts.loadDefaults !== false) {
        this.registerAssemblyType({
          id: 'wall-drywall-standard',
          elementType: 'wall',
          name: 'Parede Drywall Estruturada',
          description: 'Parede divisória leve em perfis de aço galvanizado, chapas de gesso acartonado em ambas as faces e isolamento interno opcional.',
          defaultParams: normalizeDrywallParams({}),
          resolve: (rawParams) => {
            const params = normalizeDrywallParams(rawParams);
            const totalThicknessMm = params.studProfileMm + 2 * params.layersPerSide * params.boardThicknessMm;
            const computedThicknessM = round3(totalThicknessMm / 1000);
            const guiaId = `dw-guia-${params.studProfileMm}`;
            const montanteId = `dw-montante-${params.studProfileMm}`;
            const chapaId = resolveDrywallBoardId(params);

            const layers = [
              {
                role: 'face_externa',
                componentId: chapaId,
                sideCount: params.layersPerSide,
                thicknessMm: params.boardThicknessMm * params.layersPerSide,
                wastePct: params.boardWastePct,
              },
              {
                role: 'estrutura_guias',
                componentId: guiaId,
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
              {
                role: 'estrutura_montantes',
                componentId: montanteId,
                spacingM: params.studSpacingM,
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
              {
                role: 'face_interna',
                componentId: chapaId,
                sideCount: params.layersPerSide,
                thicknessMm: params.boardThicknessMm * params.layersPerSide,
                wastePct: params.boardWastePct,
              },
              {
                role: 'fixacao_chapas',
                componentId: 'dw-parafuso-gn25',
                wastePct: 0.08,
              },
              {
                role: 'fixacao_perfis',
                componentId: 'dw-parafuso-metal',
                wastePct: 0.08,
              },
              {
                role: 'tratamento_fita',
                componentId: 'dw-fita-papel',
                wastePct: 0.10,
              },
              {
                role: 'tratamento_massa',
                componentId: 'dw-massa-junta',
                wastePct: 0.10,
              },
            ];

            if (params.includeInsulation) {
              layers.splice(3, 0, {
                role: 'isolamento_interno',
                componentId: 'dw-la-vidro-50',
                thicknessMm: 50,
                wastePct: params.insulationWastePct,
              });
            }

            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-drywall-standard',
              elementType: 'wall',
              name: `Drywall ${params.studProfileMm}mm (${params.layersPerSide}×${params.boardThicknessMm}mm ${params.boardType.toUpperCase()} · ${params.boardOrientation === 'horizontal' ? 'Horizontal' : 'Vertical'})`,
              constructionSystemId: 'drywall',
              pbrMaterialId: 'drywall',
              computedThicknessM,
              boardDimensionsM: params.boardOrientation === 'horizontal' ? { width: 2.40, height: 1.20 } : { width: 1.20, height: 2.40 },
              params,
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-masonry-ceramic',
          elementType: 'wall',
          name: 'Alvenaria Bloco Cerâmico 14 cm + Reboco',
          description: 'Parede de vedação em blocos cerâmicos 14×19×29 cm com argamassa de assentamento e reboco pronto.',
          defaultParams: normalizeMasonryParams({}),
          resolve: (rawParams) => {
            const params = normalizeMasonryParams(rawParams);
            const totalThicknessMm = params.blockThicknessMm + params.plasterSides * params.plasterThicknessMm;
            const computedThicknessM = round3(totalThicknessMm / 1000);
            const layers = [
              {
                role: 'alvenaria_blocos',
                componentId: 'alv-bloco-ceramico-14',
                thicknessMm: params.blockThicknessMm,
                ratePerM2: params.blocksPerM2,
                wastePct: params.blockWastePct,
              },
              {
                role: 'argamassa_assentamento',
                componentId: 'alv-argamassa-assentamento',
                rateKgPerM2: params.mortarKgPerM2,
                wastePct: params.mortarWastePct,
              },
            ];
            if (params.plasterSides > 0) {
              layers.push({
                role: 'reboco_faces',
                componentId: 'alv-reboco-pronto',
                sides: params.plasterSides,
                thicknessMm: params.plasterSides * params.plasterThicknessMm,
                rateKgPerM2PerSide: params.plasterKgPerM2PerSide,
                wastePct: params.mortarWastePct,
              });
            }
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-masonry-ceramic',
              elementType: 'wall',
              name: `Alvenaria Bloco ${params.blockThicknessMm}mm (${params.plasterSides} face(s) reboco)`,
              constructionSystemId: 'alvenaria',
              pbrMaterialId: 'reboco_branco',
              computedThicknessM,
              params,
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-steel-frame',
          elementType: 'wall',
          name: 'Parede Light Steel Frame (Perfil 90 mm + OSB + Cimentícia)',
          description: 'Parede estrutural em aço galvanizado U/Ue 90 mm, contraventamento OSB 11,1 mm, placa cimentícia 10 mm externa, isolamento e gesso interno.',
          defaultParams: normalizeSteelFrameParams({}),
          resolve: (rawParams) => {
            const params = normalizeSteelFrameParams(rawParams);
            const totalThicknessMm =
              params.studProfileMm +
              (params.includeOsb ? 11.1 : 0) +
              (params.includeCementBoard ? 10 : 0) +
              (params.includeDrywallInner ? 12.5 : 0);
            const computedThicknessM = round3(totalThicknessMm / 1000);
            const layers = [
              {
                role: 'estrutura_guias',
                componentId: 'sf-perfil-u90',
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
              {
                role: 'estrutura_montantes',
                componentId: 'sf-perfil-u90',
                spacingM: params.studSpacingM,
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
            ];
            if (params.includeOsb) {
              layers.push({
                role: 'fechamento_osb',
                componentId: 'sf-placa-osb-11',
                sideCount: 1,
                thicknessMm: 11.1,
                wastePct: params.boardWastePct,
              });
            }
            if (params.includeCementBoard) {
              layers.push({
                role: 'fechamento_cimenticio',
                componentId: 'sf-placa-cimenticia-10',
                sideCount: 1,
                thicknessMm: 10,
                wastePct: params.boardWastePct,
              });
            }
            if (params.includeInsulation) {
              layers.push({
                role: 'isolamento_interno',
                componentId: 'dw-la-vidro-50',
                thicknessMm: 50,
                wastePct: params.insulationWastePct,
              });
            }
            if (params.includeDrywallInner) {
              layers.push({
                role: 'face_interna_gesso',
                componentId: 'dw-chapa-st-12_5',
                sideCount: 1,
                thicknessMm: 12.5,
                wastePct: params.boardWastePct,
              });
            }
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-steel-frame',
              elementType: 'wall',
              name: `Steel Frame ${params.studProfileMm}mm (@${params.studSpacingM.toFixed(2)}m)`,
              constructionSystemId: 'steel_frame',
              pbrMaterialId: 'steel_frame',
              computedThicknessM,
              params,
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-container-40hc',
          elementType: 'wall',
          name: 'Parede Container Marítimo 40ft HC (Aço Corten + Isolamento)',
          description: 'Fechamento em chapa trapezoidal de aço Corten com pintura anticorrosiva PU, isolamento termoacústico e revestimento interno em gesso.',
          defaultParams: normalizeContainerParams({}),
          resolve: (rawParams) => {
            const params = normalizeContainerParams(rawParams);
            const totalThicknessMm =
              35 +
              (params.includeInsulation ? 50 : 0) +
              (params.includeDrywallInner ? 12.5 : 0);
            const computedThicknessM = round3(totalThicknessMm / 1000);
            const layers = [
              {
                role: 'chapa_corten',
                componentId: 'cont-chapa-corten-m2',
                thicknessMm: 35,
                wastePct: params.steelWastePct,
              },
            ];
            if (params.includePuPaint) {
              layers.push({
                role: 'pintura_pu_externa',
                componentId: 'cont-pintura-pu',
                thicknessMm: 1,
                wastePct: params.paintWastePct,
              });
            }
            if (params.includeInsulation) {
              layers.push({
                role: 'isolamento_interno',
                componentId: 'dw-la-vidro-50',
                thicknessMm: 50,
                wastePct: params.insulationWastePct,
              });
            }
            if (params.includeDrywallInner) {
              layers.push({
                role: 'face_interna_gesso',
                componentId: 'dw-chapa-st-12_5',
                sideCount: 1,
                thicknessMm: 12.5,
                wastePct: params.boardWastePct,
              });
            }
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-container-40hc',
              elementType: 'wall',
              name: 'Container 40ft HC (Corten + PU + Isolamento)',
              constructionSystemId: 'container',
              pbrMaterialId: 'container_aco',
              computedThicknessM,
              params,
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-wood-frame',
          elementType: 'wall',
          name: 'Parede Wood Frame (Pinus Tratado + Compensado)',
          description: 'Estrutura em montantes e guias de Pinus autoclavado com painéis compensados em ambas as faces e isolamento interno.',
          defaultParams: normalizeWoodFrameParams({}),
          resolve: (rawParams) => {
            const params = normalizeWoodFrameParams(rawParams);
            const totalThicknessMm = params.studProfileMm + 2 * 15 * params.layersPerSide;
            const computedThicknessM = round3(totalThicknessMm / 1000);
            const layers = [
              {
                role: 'estrutura_guias',
                componentId: 'mad-montante-pinus',
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
              {
                role: 'estrutura_montantes',
                componentId: 'mad-montante-pinus',
                spacingM: params.studSpacingM,
                thicknessMm: params.studProfileMm,
                wastePct: params.profileWastePct,
              },
              {
                role: 'fechamento_madeira',
                componentId: 'mad-painel-compensado',
                sideCount: 2 * params.layersPerSide,
                thicknessMm: 15 * 2 * params.layersPerSide,
                wastePct: params.boardWastePct,
              },
            ];
            if (params.includeInsulation) {
              layers.push({
                role: 'isolamento_interno',
                componentId: 'dw-la-vidro-50',
                thicknessMm: 50,
                wastePct: params.insulationWastePct,
              });
            }
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-wood-frame',
              elementType: 'wall',
              name: `Wood Frame Pinus ${params.studProfileMm}mm (@${params.studSpacingM.toFixed(2)}m)`,
              constructionSystemId: 'madeira',
              pbrMaterialId: 'madeira',
              computedThicknessM,
              params,
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-concrete-cast',
          elementType: 'wall',
          name: 'Parede de Concreto Armado Moldado',
          description: 'Parede portante em concreto armado FCK 25 MPa com armadura CA-50.',
          defaultParams: { wallThicknessMm: 140, steelRatioKgPerM2: 12 },
          resolve: (rawParams) => {
            const p = rawParams || {};
            const thickMm = Number(p.wallThicknessMm) > 0 ? Number(p.wallThicknessMm) : 140;
            const thickM = round3(thickMm / 1000);
            const layers = [
              { role: 'concreto_estrutural', componentId: 'conc-usinado-fck25-m3', thicknessMm: thickMm, volumePerM2: thickM, wastePct: 0.05 },
              { role: 'armadura_aco', componentId: 'conc-arma-aco-ca50-kg', kgPerM2: Number(p.steelRatioKgPerM2) > 0 ? Number(p.steelRatioKgPerM2) : 12, thicknessMm: 0, wastePct: 0.08 },
            ];
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-concrete-cast',
              elementType: 'wall',
              name: `Parede Concreto Armado ${thickMm}mm`,
              constructionSystemId: 'concreto',
              pbrMaterialId: 'concreto-aparente',
              computedThicknessM: thickM,
              params: { wallThicknessMm: thickMm, steelRatioKgPerM2: Number(p.steelRatioKgPerM2) || 12 },
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-glass-partition',
          elementType: 'wall',
          name: 'Divisória Estrutural em Vidro Temperado 10 mm',
          description: 'Painel de vidro temperado 10 mm encaixilhado em perfil U de alumínio superior/inferior.',
          defaultParams: { glassThicknessMm: 10 },
          resolve: (rawParams) => {
            const p = rawParams || {};
            const glassMm = Number(p.glassThicknessMm) > 0 ? Number(p.glassThicknessMm) : 10;
            const layers = [
              { role: 'painel_vidro', componentId: 'vid-temperado-10mm-m2', sideCount: 1, thicknessMm: glassMm, wastePct: 0.02 },
              { role: 'estrutura_guias', componentId: 'vid-perfil-aluminio-m', thicknessMm: 25, wastePct: 0.05 },
            ];
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-glass-partition',
              elementType: 'wall',
              name: `Divisória Vidro Temperado ${glassMm}mm`,
              constructionSystemId: 'vidro',
              pbrMaterialId: 'vidro-transparente',
              computedThicknessM: round3(Math.max(0.05, (glassMm + 40) / 1000)),
              params: { glassThicknessMm: glassMm },
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });

        this.registerAssemblyType({
          id: 'wall-custom-parametric',
          elementType: 'wall',
          name: 'Sistema Construtivo Personalizado',
          description: 'Composição personalizada com espessura paramétrica e camada configurável.',
          defaultParams: { thicknessMm: 150 },
          resolve: (rawParams) => {
            const p = rawParams || {};
            const thickMm = Number(p.thicknessMm) > 0 ? Number(p.thicknessMm) : 150;
            const layers = [
              { role: 'vedacao_bloco', componentId: 'alv-bloco-ceramico-14', thicknessMm: thickMm, wastePct: 0.05 },
            ];
            return {
              schemaVersion: SCHEMA_VERSION,
              assemblyId: 'wall-custom-parametric',
              elementType: 'wall',
              name: `Parede Personalizada (${thickMm}mm)`,
              constructionSystemId: 'personalizado',
              pbrMaterialId: 'reboco_branco',
              computedThicknessM: round3(thickMm / 1000),
              params: { thicknessMm: thickMm },
              layers: layers.map((l) => ({
                ...l,
                component: this.componentRegistry ? this.componentRegistry.get(l.componentId) : null,
              })),
            };
          },
        });
      }
    }

    registerAssemblyType(def) {
      if (!def || !def.id || typeof def.resolve !== 'function') {
        throw new Error('AssemblyType inválido: exige id e resolve().');
      }
      this.types.set(def.id, def);
    }

    has(assemblyId) {
      return this.types.has(assemblyId);
    }

    listTypes(elementType = null) {
      const all = Array.from(this.types.values());
      return elementType ? all.filter((t) => t.elementType === elementType) : all;
    }

    listAssemblies(elementType = null) {
      return this.listTypes(elementType);
    }

    getDefaultAssemblyForSystem(systemId) {
      const candidate = getDefaultAssemblyForSystem(systemId);
      if (this.types.has(candidate)) return candidate;
      const firstWall = this.listTypes('wall')[0];
      return firstWall ? firstWall.id : candidate;
    }

    resolveAssembly(assemblyId, params = {}) {
      const def = this.types.get(assemblyId);
      if (!def) {
        throw new Error(`Composição construtiva não encontrada: "${assemblyId}".`);
      }
      return def.resolve(params);
    }
  }

  return {
    SCHEMA_VERSION,
    AssemblyEngine,
    normalizeDrywallParams,
    normalizeMasonryParams,
    normalizeSteelFrameParams,
    normalizeContainerParams,
    normalizeWoodFrameParams,
    getDefaultAssemblyForSystem,
  };
});
