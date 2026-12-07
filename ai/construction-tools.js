(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let CasaArchModel = null;
    let CasaCommandManager = null;
    let CasaComponentRegistry = null;
    let CasaAssemblyEngine = null;
    let CasaQuantityEngine = null;
    let CasaCostEngine = null;
    let CasaMaterialIntelligence = null;
    let CasaCompras = null;
    let CasaWallGeometry = null;
    try { CasaArchModel = require('../arch-model.js'); } catch (_) {}
    try { CasaCommandManager = require('../command-manager.js'); } catch (_) {}
    try { CasaComponentRegistry = require('../construction/component-registry.js'); } catch (_) {}
    try { CasaAssemblyEngine = require('../construction/assembly-engine.js'); } catch (_) {}
    try { CasaQuantityEngine = require('../engineering/quantity-engine.js'); } catch (_) {}
    try { CasaCostEngine = require('../engineering/cost-engine.js'); } catch (_) {}
    try { CasaMaterialIntelligence = require('../construction/material-intelligence.js'); } catch (_) {}
    try { CasaCompras = require('../compras.js'); } catch (_) {}
    try { CasaWallGeometry = require('../geometry/wall-geometry.js'); } catch (_) {}
    module.exports = factory({
      CasaArchModel,
      CasaCommandManager,
      CasaComponentRegistry,
      CasaAssemblyEngine,
      CasaQuantityEngine,
      CasaCostEngine,
      CasaMaterialIntelligence,
      CasaCompras,
      CasaWallGeometry,
    });
  } else {
    root.CasaAITools = factory({
      CasaArchModel: root.CasaArchModel || null,
      CasaCommandManager: root.CasaCommandManager || null,
      CasaComponentRegistry: root.CasaComponentRegistry || null,
      CasaAssemblyEngine: root.CasaAssemblyEngine || null,
      CasaQuantityEngine: root.CasaQuantityEngine || null,
      CasaCostEngine: root.CasaCostEngine || null,
      CasaMaterialIntelligence: root.CasaMaterialIntelligence || null,
      CasaCompras: root.CasaCompras || null,
      CasaWallGeometry: root.CasaWallGeometry || null,
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (deps) {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';
  let proposalSeq = 0;

  const TOOL_DEFINITIONS = [
    {
      name: 'inspect_project',
      description: 'Inspeciona geometria, cômodos, paredes, aberturas, terreno e resumo do projeto ativo no ArchModel.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
    {
      name: 'inspect_wall',
      description: 'Inspeciona uma parede específica (comprimento, altura, espessura, aberturas hospedadas, sistema construtivo e origem da especificação).',
      parameters: { type: 'object', properties: { wallId: { type: 'string' } }, required: ['wallId'] },
    },
    {
      name: 'inspect_assembly',
      description: 'Inspeciona uma composição construtiva registrada ou a composição aplicada a uma parede.',
      parameters: {
        type: 'object',
        properties: {
          assemblyId: { type: 'string' },
          wallId: { type: 'string' },
          params: { type: 'object' },
        },
      },
    },
    {
      name: 'create_wall_assembly',
      description: 'Prepara uma proposta (requer aprovação explícita) para associar ou parametrizar a composição construtiva de uma parede via CommandManager.',
      parameters: {
        type: 'object',
        properties: {
          wallId: { type: 'string' },
          assemblyId: { type: 'string' },
          params: { type: 'object' },
          rationale: { type: 'string' },
        },
        required: ['wallId', 'assemblyId'],
      },
    },
    {
      name: 'update_material',
      description: 'Prepara uma proposta (requer aprovação explícita) para atualizar material construtivo de parede ou ambiente (piso, parede ou teto).',
      parameters: {
        type: 'object',
        properties: {
          entityType: { type: 'string', enum: ['wall', 'room', 'site_element'] },
          entityId: { type: 'string' },
          patch: { type: 'object' },
          rationale: { type: 'string' },
        },
        required: ['entityType', 'entityId', 'patch'],
      },
    },
    {
      name: 'calculate_quantities',
      description: 'Executa o QuantityEngine determinístico para uma parede ou para todo o projeto.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' } },
      },
    },
    {
      name: 'calculate_weight',
      description: 'Calcula peso estimado total e por componente usando o QuantityEngine determinístico.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' } },
      },
    },
    {
      name: 'estimate_cost',
      description: 'Executa o CostEngine determinístico para uma parede ou projeto inteiro, diferenciando fontes de preço e pendências.',
      parameters: {
        type: 'object',
        properties: {
          wallId: { type: 'string' },
          finishLevel: { type: 'string', enum: ['economico', 'medio', 'alto'] },
          includeLabor: { type: 'boolean' },
          laborRatePerM2: { type: 'number' },
        },
      },
    },
    {
      name: 'compare_materials',
      description: 'Compara soluções construtivas por finalidade (cobertura ou parede) com base em custo, peso, desempenho térmico/acústico, durabilidade e estrutura.',
      parameters: {
        type: 'object',
        properties: {
          purpose: { type: 'string', enum: ['cobertura', 'parede'] },
          priority: { type: 'string', enum: ['equilibrado', 'baixo_peso', 'conforto_termoacustico', 'menor_custo_inicial'] },
          areaM2: { type: 'number' },
        },
      },
    },
    {
      name: 'research_product',
      description: 'Prepara ou consulta pesquisa comercial de produto real (priorizando mercado brasileiro), sem inventar preços ou URLs.',
      parameters: {
        type: 'object',
        properties: {
          componentId: { type: 'string' },
          query: { type: 'string' },
          region: { type: 'string' },
        },
      },
    },
    {
      name: 'find_suppliers',
      description: 'Lista fornecedores confirmados ou prepara termos reais de busca para distribuidores brasileiros sem inventar links.',
      parameters: {
        type: 'object',
        properties: {
          componentId: { type: 'string' },
          region: { type: 'string' },
        },
        required: ['componentId'],
      },
    },
    {
      name: 'generate_purchase_list',
      description: 'Gera a lista consolidada de compras derivada diretamente do QuantityEngine e CostEngine do projeto.',
      parameters: { type: 'object', properties: {} },
    },
    {
      name: 'propose_construction_change',
      description: 'Cria proposta estruturada de alteração construtiva (somente aplicada após aprovação explícita).',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          entityType: { type: 'string' },
          entityId: { type: 'string' },
          action: { type: 'string' },
          payload: { type: 'object' },
          rationale: { type: 'string' },
        },
        required: ['title', 'entityType', 'entityId', 'action', 'payload'],
      },
    },
    {
      name: 'inspect_wall_geometry',
      description: 'Inspeciona linha de referência, eixo central, faces esquerda/direita, polígono real e junções (L, T, cruzamentos) de uma parede ou de todas.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' } },
      },
    },
    {
      name: 'create_wall',
      description: 'Prepara proposta (requer aprovação) para criar parede paramétrica com alinhamento, espessura, altura, elevação e sistema construtivo.',
      parameters: {
        type: 'object',
        properties: {
          start: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
          end: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
          lengthM: { type: 'number' },
          angleDeg: { type: 'number' },
          thickness: { type: 'number' },
          height: { type: 'number' },
          elevation: { type: 'number' },
          alignment: { type: 'string', enum: ['center', 'interior', 'exterior'] },
          constructionSystemId: { type: 'string' },
          materialId: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['start'],
      },
    },
    {
      name: 'create_wall_rectangle',
      description: 'Prepara proposta (requer aprovação) para criar 4 paredes conectadas formando retângulo.',
      parameters: {
        type: 'object',
        properties: {
          p1: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
          p2: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] },
          thickness: { type: 'number' },
          height: { type: 'number' },
          alignment: { type: 'string', enum: ['center', 'interior', 'exterior'] },
          constructionSystemId: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['p1', 'p2'],
      },
    },
    {
      name: 'create_parallel_wall',
      description: 'Prepara proposta (requer aprovação) para criar parede paralela a uma parede existente a um offset em metros.',
      parameters: {
        type: 'object',
        properties: {
          sourceWallId: { type: 'string' },
          offsetM: { type: 'number' },
          side: { type: 'number', enum: [1, -1] },
          rationale: { type: 'string' },
        },
        required: ['sourceWallId', 'offsetM'],
      },
    },
    {
      name: 'update_wall',
      description: 'Prepara proposta (requer aprovação) para editar parâmetros geométricos/construtivos de uma parede.',
      parameters: {
        type: 'object',
        properties: {
          wallId: { type: 'string' },
          length: { type: 'number' },
          thickness: { type: 'number' },
          height: { type: 'number' },
          elevation: { type: 'number' },
          alignment: { type: 'string', enum: ['center', 'interior', 'exterior'] },
          constructionSystemId: { type: 'string' },
          materialId: { type: 'string' },
          finishInteriorId: { type: 'string' },
          finishExteriorId: { type: 'string' },
          structural: { type: 'object' },
          rationale: { type: 'string' },
        },
        required: ['wallId'],
      },
    },
    {
      name: 'move_wall',
      description: 'Prepara proposta (requer aprovação) para transladar uma parede por (dx, dy) em metros.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' }, dx: { type: 'number' }, dy: { type: 'number' }, rationale: { type: 'string' } },
        required: ['wallId', 'dx', 'dy'],
      },
    },
    {
      name: 'rotate_wall',
      description: 'Prepara proposta (requer aprovação) para rotacionar uma parede por angleDeg graus.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' }, angleDeg: { type: 'number' }, pivot: { type: 'object' }, rationale: { type: 'string' } },
        required: ['wallId', 'angleDeg'],
      },
    },
    {
      name: 'split_wall',
      description: 'Prepara proposta (requer aprovação) para dividir parede preservando aberturas hospedadas.',
      parameters: {
        type: 'object',
        properties: { wallId: { type: 'string' }, splitPoint: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] }, rationale: { type: 'string' } },
        required: ['wallId', 'splitPoint'],
      },
    },
    {
      name: 'merge_walls',
      description: 'Prepara proposta (requer aprovação) para unir duas paredes colineares conectadas preservando aberturas.',
      parameters: {
        type: 'object',
        properties: { wallIdA: { type: 'string' }, wallIdB: { type: 'string' }, rationale: { type: 'string' } },
        required: ['wallIdA', 'wallIdB'],
      },
    },
    {
      name: 'trim_extend_wall',
      description: 'Prepara proposta (requer aprovação) para aparar ou estender uma parede até uma parede limite.',
      parameters: {
        type: 'object',
        properties: {
          targetWallId: { type: 'string' },
          boundaryWallId: { type: 'string' },
          mode: { type: 'string', enum: ['trim', 'extend', 'auto'] },
          clickPoint: { type: 'object' },
          rationale: { type: 'string' },
        },
        required: ['targetWallId', 'boundaryWallId'],
      },
    },
  ];

  function resolveCtx(ctx) {
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const cr = c.componentRegistry || (deps.CasaComponentRegistry ? new deps.CasaComponentRegistry.ComponentRegistry() : null);
    const ae = c.assemblyEngine || (deps.CasaAssemblyEngine ? new deps.CasaAssemblyEngine.AssemblyEngine({ componentRegistry: cr }) : null);
    return {
      archModel: c.archModel || null,
      componentRegistry: cr,
      assemblyEngine: ae,
      quantityEngine: c.quantityEngine || deps.CasaQuantityEngine || null,
      costEngine: c.costEngine || deps.CasaCostEngine || null,
      materialIntelligence: c.materialIntelligence || deps.CasaMaterialIntelligence || null,
      commandManager: c.commandManager || null,
      commandApi: c.commandApi || deps.CasaCommandManager || null,
      archModelApi: c.archModelApi || deps.CasaArchModel || null,
      wallGeometryApi: c.wallGeometryApi || deps.CasaWallGeometry || null,
      comprasApi: c.comprasApi || deps.CasaCompras || null,
      customPrices: c.customPrices && typeof c.customPrices === 'object' ? c.customPrices : {},
      comprasEstado: c.comprasEstado && typeof c.comprasEstado === 'object' ? c.comprasEstado : {},
      finishLevel: c.finishLevel || 'medio',
      searchAdapter: typeof c.searchAdapter === 'function' ? c.searchAdapter : null,
    };
  }

  function getLevel0(archModel) {
    return archModel && Array.isArray(archModel.levels) && archModel.levels[0] ? archModel.levels[0] : null;
  }

  function findWall(archModel, wallId) {
    const lvl = getLevel0(archModel);
    if (!lvl || !lvl.entities || !Array.isArray(lvl.entities.walls)) return { lvl, wall: null };
    const wall = lvl.entities.walls.find((w) => w.id === wallId) || null;
    return { lvl, wall };
  }

  function resolveWallAssembly(wall, ae) {
    const sysId = wall.constructionSystemId || 'alvenaria';
    const hasExplicit = Boolean(wall.assemblyId && (!ae || ae.has(wall.assemblyId)));
    const assemblyId = hasExplicit
      ? wall.assemblyId
      : (ae && typeof ae.getDefaultAssemblyForSystem === 'function' ? ae.getDefaultAssemblyForSystem(sysId) : 'wall-masonry-ceramic');
    const resolved = ae ? ae.resolveAssembly(assemblyId, wall.assemblyParams || {}) : { assemblyId, name: assemblyId, layers: [], params: {} };
    return {
      hasExplicit,
      specificationSource: hasExplicit ? 'explicit' : 'inferred_hypothesis',
      assemblyId,
      resolved,
    };
  }

  function nextProposalId() {
    proposalSeq += 1;
    return `prop_${Date.now().toString(36)}_${proposalSeq}`;
  }

  function executeTool(toolName, args, ctx) {
    const a = args && typeof args === 'object' ? args : {};
    const c = resolveCtx(ctx);
    const lvl = getLevel0(c.archModel);

    switch (toolName) {
      case 'inspect_project': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const ents = lvl.entities || {};
        return {
          id: c.archModel.id || null,
          name: c.archModel.name || 'Projeto',
          units: c.archModel.units || 'm',
          wallsCount: (ents.walls || []).length,
          openingsCount: (ents.openings || []).length,
          roomsCount: (ents.rooms || []).length,
          furnitureCount: (ents.furniture || []).length,
          hasSite: Boolean(c.archModel.site && c.archModel.site.lot),
          walls: (ents.walls || []).map((w) => ({
            id: w.id,
            lengthM: Math.round(Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y) * 1000) / 1000,
            heightM: Number(w.height) || 2.9,
            thicknessM: Number(w.thickness) || 0.15,
            constructionSystemId: w.constructionSystemId || null,
            materialId: w.materialId || null,
            assemblyId: w.assemblyId || null,
          })),
          rooms: (ents.rooms || []).map((r) => ({
            id: r.id,
            name: r.name,
            floorArea: r.floorArea,
            floorMaterialId: r.floorMaterialId || null,
            wallMaterialId: r.wallMaterialId || null,
            ceilingMaterialId: r.ceilingMaterialId || null,
          })),
        };
      }

      case 'inspect_wall': {
        if (!c.archModel) return { error: 'Nenhum projeto ArchModel ativo.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        const ops = (lvl && lvl.entities && lvl.entities.openings ? lvl.entities.openings : []).filter((o) => o.hostWallId === wall.id);
        const asmInfo = resolveWallAssembly(wall, c.assemblyEngine);
        const lengthM = Math.round(Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) * 1000) / 1000;
        return {
          wallId: wall.id,
          lengthM,
          heightM: Number(wall.height) || 2.9,
          thicknessM: Number(wall.thickness) || 0.15,
          materialId: wall.materialId || null,
          constructionSystemId: wall.constructionSystemId || null,
          specificationSource: asmInfo.specificationSource,
          assemblyId: wall.assemblyId || null,
          resolvedAssemblyId: asmInfo.assemblyId,
          assemblyName: asmInfo.resolved.name,
          assemblyParams: asmInfo.resolved.params || {},
          components: (asmInfo.resolved.layers || []).map((l) => ({
            role: l.role,
            componentId: l.componentId,
            componentName: l.component ? l.component.name : l.componentId,
            unit: l.component ? l.component.unit : null,
            commercialUnit: l.component ? l.component.commercialUnit : null,
          })),
          openings: ops.map((o) => ({ id: o.id, type: o.type, label: o.label, width: o.width, height: o.height, position: o.position })),
        };
      }

      case 'inspect_assembly': {
        if (!c.assemblyEngine) return { error: 'AssemblyEngine indisponível.' };
        let assemblyId = a.assemblyId || null;
        let params = a.params || {};
        if (!assemblyId && a.wallId && c.archModel) {
          const { wall } = findWall(c.archModel, a.wallId);
          if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
          const info = resolveWallAssembly(wall, c.assemblyEngine);
          assemblyId = info.assemblyId;
          params = Object.assign({}, info.resolved.params || {}, params);
        }
        if (!assemblyId) {
          return { availableAssemblies: c.assemblyEngine.listTypes('wall').map((t) => ({ id: t.id, name: t.name, description: t.description })) };
        }
        const resolved = c.assemblyEngine.resolveAssembly(assemblyId, params);
        return resolved;
      }

      case 'create_wall_assembly': {
        if (!c.archModel) return { error: 'Nenhum projeto ArchModel ativo.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        if (!c.assemblyEngine || !c.assemblyEngine.has(a.assemblyId)) {
          return { error: `Composição inválida: ${a.assemblyId}` };
        }
        const resolved = c.assemblyEngine.resolveAssembly(a.assemblyId, a.params || {});
        const ops = (lvl && lvl.entities && lvl.entities.openings ? lvl.entities.openings : []);
        const previewQty = c.quantityEngine
          ? c.quantityEngine.calculateWallQuantities(Object.assign({}, wall, { assemblyId: a.assemblyId, specificationSource: 'explicit' }), ops, resolved, c.componentRegistry)
          : null;
        const previewCost = previewQty && c.costEngine
          ? c.costEngine.estimateWallCost(previewQty, c.componentRegistry, { customPrices: c.customPrices })
          : null;

        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Aplicar composição "${resolved.name}" na parede ${wall.id}`),
          commandSpec: {
            kind: 'set_wall_assembly',
            wallId: wall.id,
            assemblyId: a.assemblyId,
            assemblyParams: resolved.params,
            computedThicknessM: resolved.computedThicknessM,
            constructionSystemId: resolved.constructionSystemId,
            materialId: resolved.pbrMaterialId,
          },
          preview: {
            assemblyName: resolved.name,
            computedThicknessM: resolved.computedThicknessM,
            totalWeightKg: previewQty ? previewQty.totalWeightKg : null,
            estimatedCostBrl: previewCost ? previewCost.totalEstimatedCost : null,
          },
        };
      }

      case 'update_material': {
        if (!c.archModel) return { error: 'Nenhum projeto ArchModel ativo.' };
        if (!a.entityType || !a.entityId || !a.patch || typeof a.patch !== 'object') {
          return { error: 'entityType, entityId e patch são obrigatórios.' };
        }
        const safePatch = {};
        if (a.patch.floorMaterialId) safePatch.floorMaterialId = String(a.patch.floorMaterialId);
        if (a.patch.wallMaterialId) safePatch.wallMaterialId = String(a.patch.wallMaterialId);
        if (a.patch.ceilingMaterialId) safePatch.ceilingMaterialId = String(a.patch.ceilingMaterialId);
        if (a.patch.materialId) safePatch.materialId = String(a.patch.materialId);

        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Atualizar material de ${a.entityType} (${a.entityId})`),
          commandSpec: {
            kind: 'update_entity',
            entityType: a.entityType,
            entityId: a.entityId,
            patch: safePatch,
          },
        };
      }

      case 'calculate_quantities': {
        if (!c.archModel) return { error: 'Nenhum projeto ArchModel ativo.' };
        if (!c.quantityEngine) return { error: 'QuantityEngine indisponível.' };
        if (a.wallId) {
          const { wall } = findWall(c.archModel, a.wallId);
          if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
          const info = resolveWallAssembly(wall, c.assemblyEngine);
          const ops = (lvl && lvl.entities && lvl.entities.openings ? lvl.entities.openings : []);
          return c.quantityEngine.calculateWallQuantities(
            Object.assign({}, wall, { specificationSource: info.specificationSource }),
            ops,
            info.resolved,
            c.componentRegistry
          );
        }
        return c.quantityEngine.calculateProjectQuantities(c.archModel, {
          componentRegistry: c.componentRegistry,
          assemblyEngine: c.assemblyEngine,
          archModelApi: c.archModelApi,
        });
      }

      case 'calculate_weight': {
        const qRes = executeTool('calculate_quantities', a, ctx);
        if (qRes && qRes.error) return qRes;
        if (a.wallId) {
          return {
            wallId: qRes.wallId,
            netAreaM2: qRes.geometry ? qRes.geometry.netAreaM2 : 0,
            totalWeightKg: qRes.totalWeightKg,
            weightPerM2Kg: qRes.weightPerM2Kg,
            breakdown: (qRes.items || []).map((it) => ({
              componentId: it.componentId,
              name: it.name,
              estimatedWeightKg: it.estimatedWeightKg,
              unitMassSpec: it.unitMassSpec || null,
            })),
          };
        }
        return {
          projectId: qRes.projectId,
          totalEstimatedWeightKg: qRes.summary ? qRes.summary.totalEstimatedWeightKg : 0,
          walls: (qRes.walls || []).map((w) => ({
            wallId: w.wallId,
            assemblyName: w.assemblyName,
            totalWeightKg: w.totalWeightKg,
            weightPerM2Kg: w.weightPerM2Kg,
          })),
        };
      }

      case 'estimate_cost': {
        if (!c.costEngine || !c.quantityEngine) return { error: 'CostEngine ou QuantityEngine indisponível.' };
        if (a.wallId) {
          const qWall = executeTool('calculate_quantities', { wallId: a.wallId }, ctx);
          if (qWall.error) return qWall;
          return c.costEngine.estimateWallCost(qWall, c.componentRegistry, {
            customPrices: c.customPrices,
            includeLabor: a.includeLabor !== false,
            laborRatePerM2: a.laborRatePerM2,
          });
        }
        const qProj = executeTool('calculate_quantities', {}, ctx);
        if (qProj.error) return qProj;
        return c.costEngine.estimateProjectCost(qProj, c.componentRegistry, {
          customPrices: c.customPrices,
          finishLevel: a.finishLevel || c.finishLevel,
          includeLabor: a.includeLabor !== false,
        });
      }

      case 'compare_materials': {
        if (!c.materialIntelligence) return { error: 'MaterialIntelligence indisponível.' };
        return c.materialIntelligence.recommendByPriority(
          a.purpose || 'cobertura',
          a.priority || 'equilibrado',
          {
            componentRegistry: c.componentRegistry,
            assemblyEngine: c.assemblyEngine,
            areaM2: a.areaM2,
            customPrices: c.customPrices,
          }
        );
      }

      case 'research_product': {
        const comp = a.componentId && c.componentRegistry ? c.componentRegistry.get(a.componentId) : null;
        const query = String(a.query || (comp ? `${comp.name} ${comp.referenceCode || ''}` : 'material construção')).trim();
        const region = String(a.region || 'Brasil');
        if (c.searchAdapter) {
          return c.searchAdapter({ type: 'product', component: comp, query, region });
        }
        return {
          status: 'pending_commercial_research',
          componentId: comp ? comp.id : (a.componentId || null),
          product: comp ? comp.name : query,
          region,
          confirmedPrice: comp && comp.unitCost && comp.unitCost.priceType === 'commercial_source' ? comp.unitCost : null,
          links: [],
          searchTerms: [
            `${query} preço ${region}`,
            `${query} ficha técnica fabricante brasil`,
          ],
          note: 'Nenhuma fonte comercial ao vivo conectada; nenhum link ou preço comercial foi inventado.',
        };
      }

      case 'find_suppliers': {
        const comp = a.componentId && c.componentRegistry ? c.componentRegistry.get(a.componentId) : null;
        const region = String(a.region || 'Brasil');
        if (c.searchAdapter) {
          return c.searchAdapter({ type: 'suppliers', component: comp, region });
        }
        const hasConfirmed = Boolean(comp && comp.supplier);
        return {
          status: hasConfirmed ? 'confirmed' : 'pending_supplier_research',
          componentId: comp ? comp.id : (a.componentId || null),
          product: comp ? comp.name : null,
          region,
          suppliers: hasConfirmed
            ? [{ name: comp.supplier, url: comp.supplierUrl || null, consultedAt: comp.consultedAt || null }]
            : [],
          recommendedDistributorTypesBR: [
            'Distribuidores especializados em construção a seco (Drywall/Steel Frame)',
            'Home centers e lojas de materiais de construção regionais',
            'Atacadistas de aço e perfis galvanizados',
          ],
          note: hasConfirmed ? 'Fornecedor confirmado no registro.' : 'Pendente de pesquisa comercial; não geramos links fictícios.',
        };
      }

      case 'generate_purchase_list': {
        if (!c.archModel) return { error: 'Nenhum projeto ArchModel ativo.' };
        const qProj = executeTool('calculate_quantities', {}, ctx);
        const costProj = executeTool('estimate_cost', {}, ctx);
        const catalog = c.comprasApi && typeof c.comprasApi.buildProjectComprasCatalog === 'function'
          ? c.comprasApi.buildProjectComprasCatalog(qProj, costProj, c.comprasEstado)
          : [];
        return {
          projectId: c.archModel.id || null,
          projectName: c.archModel.name || 'Projeto',
          categoriesCount: catalog.length,
          itemsCount: catalog.reduce((s, cat) => s + (cat.itens ? cat.itens.length : 0), 0),
          categories: catalog,
        };
      }

      case 'propose_construction_change': {
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || a.title || 'Proposta de alteração construtiva'),
          commandSpec: {
            kind: a.action || 'update_entity',
            entityType: a.entityType,
            entityId: a.entityId,
            payload: a.payload || {},
          },
        };
      }

      case 'inspect_wall_geometry': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const walls = lvl.entities.walls || [];
        const wg = c.wallGeometryApi;
        if (!wg || typeof wg.computeWallPolygons !== 'function') {
          return { error: 'CasaWallGeometry indisponível.' };
        }
        const polys = wg.computeWallPolygons(walls);
        const openings = lvl.entities.openings || [];
        const formatPoly = (p) => ({
          wallId: p.wall.id,
          alignment: p.alignment,
          elevation: p.basis.elevation,
          lengthM: Math.round(p.len * 1000) / 1000,
          thicknessM: p.wall.thickness,
          refStart: p.refStart,
          refEnd: p.refEnd,
          centerStart: p.centerStart,
          centerEnd: p.centerEnd,
          leftFace: p.leftFace,
          rightFace: p.rightFace,
          polygon: p.polygon,
          startJointType: p.startJointType,
          endJointType: p.endJointType,
          startConnectedWallId: p.startConnectedWallId,
          endConnectedWallId: p.endConnectedWallId,
          crossings: p.crossings,
          openings: openings.filter((o) => o.hostWallId === p.wall.id).map((o) => ({ id: o.id, type: o.type, position: o.position, width: o.width })),
        });
        if (a.wallId) {
          const hit = polys.find((p) => p.wall.id === a.wallId);
          if (!hit) return { error: `Parede não encontrada: ${a.wallId}` };
          return formatPoly(hit);
        }
        return {
          wallsCount: polys.length,
          coincidentPairs: wg.detectCoincidentSegments(walls),
          walls: polys.map(formatPoly),
        };
      }

      case 'create_wall': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const wg = c.wallGeometryApi;
        let wallSpec;
        try {
          wallSpec = a.end
            ? Object.assign({}, a)
            : wg.buildWallFromLengthAngle(a.start, a.lengthM, a.angleDeg || 0, a);
        } catch (err) {
          return { error: err.message };
        }
        const chk = wg ? wg.validateWallGeometry(wallSpec) : { ok: true };
        if (!chk.ok) return { error: chk.error };
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || 'Criar nova parede paramétrica'),
          commandSpec: { kind: 'create_wall', levelId: lvl.id, wallInput: wallSpec },
        };
      }

      case 'create_wall_rectangle': {
        if (!c.archModel || !lvl || !c.wallGeometryApi) return { error: 'Projeto ou CasaWallGeometry indisponível.' };
        let rectWalls;
        try {
          rectWalls = c.wallGeometryApi.buildRectangleWalls(a.p1, a.p2, {
            thickness: a.thickness || 0.15,
            height: a.height || 2.9,
            elevation: a.elevation || 0,
            alignment: a.alignment || 'center',
            constructionSystemId: a.constructionSystemId || 'alvenaria',
          });
        } catch (err) {
          return { error: err.message };
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || 'Criar retângulo de 4 paredes conectadas'),
          commandSpec: { kind: 'create_walls_batch', levelId: lvl.id, walls: rectWalls },
        };
      }

      case 'create_parallel_wall': {
        if (!c.archModel || !lvl || !c.wallGeometryApi) return { error: 'Projeto ou CasaWallGeometry indisponível.' };
        const { wall } = findWall(c.archModel, a.sourceWallId);
        if (!wall) return { error: `Parede de referência não encontrada: ${a.sourceWallId}` };
        let parallelSpec;
        try {
          parallelSpec = c.wallGeometryApi.buildParallelWall(wall, a.offsetM, a.side || 1, a);
        } catch (err) {
          return { error: err.message };
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Criar parede paralela a ${wall.id} com offset ${a.offsetM} m`),
          commandSpec: { kind: 'create_wall', levelId: lvl.id, wallInput: parallelSpec },
        };
      }

      case 'update_wall': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        const dims = {};
        const patch = {};
        for (const k of ['length', 'thickness', 'height', 'elevation', 'alignment']) {
          if (a[k] !== undefined) dims[k] = a[k];
        }
        for (const k of ['constructionSystemId', 'materialId', 'finishInteriorId', 'finishExteriorId', 'structural']) {
          if (a[k] !== undefined) patch[k] = a[k];
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Atualizar parâmetros da parede ${wall.id}`),
          commandSpec: { kind: 'update_wall_full', levelId: lvl.id, wallId: wall.id, dims, patch },
        };
      }

      case 'move_wall': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Mover parede ${wall.id}`),
          commandSpec: { kind: 'move_wall', levelId: lvl.id, wallId: wall.id, dx: Number(a.dx) || 0, dy: Number(a.dy) || 0 },
        };
      }

      case 'rotate_wall': {
        if (!c.archModel || !lvl) return { error: 'Nenhum projeto ArchModel ativo.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Rotacionar parede ${wall.id} em ${a.angleDeg}°`),
          commandSpec: { kind: 'rotate_wall', levelId: lvl.id, wallId: wall.id, angleDeg: Number(a.angleDeg) || 0, pivot: a.pivot || null },
        };
      }

      case 'split_wall': {
        if (!c.archModel || !lvl || !c.wallGeometryApi) return { error: 'Projeto ou CasaWallGeometry indisponível.' };
        const { wall } = findWall(c.archModel, a.wallId);
        if (!wall) return { error: `Parede não encontrada: ${a.wallId}` };
        try {
          c.wallGeometryApi.computeSplitGeometry(wall, a.splitPoint, lvl.entities.openings);
        } catch (err) {
          return { error: err.message };
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Dividir parede ${wall.id}`),
          commandSpec: { kind: 'split_wall', levelId: lvl.id, wallId: wall.id, splitPoint: a.splitPoint },
        };
      }

      case 'merge_walls': {
        if (!c.archModel || !lvl || !c.wallGeometryApi) return { error: 'Projeto ou CasaWallGeometry indisponível.' };
        const wA = findWall(c.archModel, a.wallIdA).wall;
        const wB = findWall(c.archModel, a.wallIdB).wall;
        if (!wA || !wB) return { error: 'Paredes para união não encontradas.' };
        try {
          c.wallGeometryApi.computeMergeGeometry(wA, wB, lvl.entities.openings);
        } catch (err) {
          return { error: err.message };
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Unir paredes ${wA.id} e ${wB.id}`),
          commandSpec: { kind: 'merge_walls', levelId: lvl.id, wallIdA: wA.id, wallIdB: wB.id },
        };
      }

      case 'trim_extend_wall': {
        if (!c.archModel || !lvl || !c.wallGeometryApi) return { error: 'Projeto ou CasaWallGeometry indisponível.' };
        const target = findWall(c.archModel, a.targetWallId).wall;
        const boundary = findWall(c.archModel, a.boundaryWallId).wall;
        if (!target || !boundary) return { error: 'Parede alvo ou limite não encontrada.' };
        try {
          c.wallGeometryApi.computeTrimExtendGeometry(target, boundary, a.clickPoint || null, a.mode || 'auto', lvl.entities.openings);
        } catch (err) {
          return { error: err.message };
        }
        return {
          schemaVersion: SCHEMA_VERSION,
          proposalId: nextProposalId(),
          status: 'pending_approval',
          requiresApproval: true,
          approved: false,
          rationale: String(a.rationale || `Aparar/estender parede ${target.id} até ${boundary.id}`),
          commandSpec: {
            kind: 'trim_extend_wall',
            levelId: lvl.id,
            targetWallId: target.id,
            boundaryWallId: boundary.id,
            clickPoint: a.clickPoint || null,
            mode: a.mode || 'auto',
          },
        };
      }

      default:
        return { error: `Ferramenta desconhecida: ${toolName}` };
    }
  }

  function applyApprovedProposal(proposal, ctx) {
    if (!proposal || !proposal.approved) {
      throw new Error('Proposta de IA exige aprovação explícita (approved === true) antes de alterar o projeto.');
    }
    const c = resolveCtx(ctx);
    if (!c.archModel || !c.commandManager || !c.commandApi) {
      throw new Error('archModel, commandManager e CasaCommandManager são obrigatórios para aplicar proposta.');
    }
    const spec = proposal.commandSpec || {};
    let cmd = null;
    if (spec.kind === 'set_wall_assembly') {
      cmd = c.commandApi.createSetWallAssemblyCommand(
        c.archModel,
        spec.wallId,
        spec.assemblyId,
        spec.assemblyParams,
        spec.computedThicknessM,
        { constructionSystemId: spec.constructionSystemId, materialId: spec.materialId }
      );
    } else if (spec.kind === 'update_entity') {
      const target = { entityType: spec.entityType, entityId: spec.entityId };
      cmd = c.commandApi.createUpdateEntityCommand(c.archModel, target, spec.patch || spec.payload || {});
    } else if (spec.kind === 'create_wall') {
      cmd = c.commandApi.createAddWallCommand(c.archModel, spec.levelId, spec.wallInput, c.archModelApi);
    } else if (spec.kind === 'create_walls_batch') {
      const cmds = (spec.walls || []).map((w) => c.commandApi.createAddWallCommand(c.archModel, spec.levelId, w, c.archModelApi));
      const tx = c.commandManager.runTransaction(cmds, { origin: 'ai', description: proposal.rationale || 'Criar paredes (IA)' });
      return { applied: true, proposalId: proposal.proposalId, commandType: tx.type };
    } else if (spec.kind === 'update_wall_full') {
      const target = { entityType: 'wall', entityId: spec.wallId, levelId: spec.levelId };
      const cmds = [];
      if (spec.dims && Object.keys(spec.dims).length > 0) {
        cmds.push(c.commandApi.createResizeEntityCommand(c.archModel, target, spec.dims, c.archModelApi));
      }
      if (spec.patch && Object.keys(spec.patch).length > 0) {
        cmds.push(c.commandApi.createUpdateEntityCommand(c.archModel, target, spec.patch));
      }
      if (cmds.length === 1) {
        cmd = cmds[0];
      } else if (cmds.length > 1) {
        const tx = c.commandManager.runTransaction(cmds, { origin: 'ai', description: proposal.rationale || 'Atualizar parede (IA)' });
        return { applied: true, proposalId: proposal.proposalId, commandType: tx.type };
      } else {
        throw new Error('Nenhum campo para atualizar na parede.');
      }
    } else if (spec.kind === 'move_wall') {
      const fakeSel = { getSelected: () => [{ entityType: 'wall', entityId: spec.wallId, levelId: spec.levelId || 'lvl_terreo' }] };
      cmd = c.commandApi.createMoveEntityCommand(c.archModel, fakeSel, { dx: spec.dx, dy: spec.dy });
    } else if (spec.kind === 'rotate_wall') {
      cmd = c.commandApi.createRotateWallCommand(c.archModel, spec.levelId, spec.wallId, spec.angleDeg, spec.pivot, c.wallGeometryApi);
    } else if (spec.kind === 'split_wall') {
      cmd = c.commandApi.createSplitWallCommand(c.archModel, spec.levelId, spec.wallId, spec.splitPoint, c.archModelApi, c.wallGeometryApi);
    } else if (spec.kind === 'merge_walls') {
      cmd = c.commandApi.createMergeWallsCommand(c.archModel, spec.levelId, spec.wallIdA, spec.wallIdB, c.archModelApi, c.wallGeometryApi);
    } else if (spec.kind === 'trim_extend_wall') {
      cmd = c.commandApi.createTrimExtendWallCommand(c.archModel, spec.levelId, spec.targetWallId, spec.boundaryWallId, spec.clickPoint, spec.mode, c.archModelApi, c.wallGeometryApi);
    } else {
      throw new Error(`Tipo de comando não suportado na proposta: ${spec.kind}`);
    }
    cmd.origin = 'ai';
    c.commandManager.execute(cmd);
    return { applied: true, proposalId: proposal.proposalId, commandType: cmd.type };
  }

  return {
    SCHEMA_VERSION,
    TOOL_DEFINITIONS,
    executeTool,
    applyApprovedProposal,
  };
});
