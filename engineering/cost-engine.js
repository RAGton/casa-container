(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaCostEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';

  const FINISH_MULTIPLIERS = {
    economico: { key: 'economico', label: 'Econômico (-15%)', factor: 0.85 },
    medio: { key: 'medio', label: 'Padrão Médio (Base)', factor: 1.0 },
    alto: { key: 'alto', label: 'Alto Padrão (+28%)', factor: 1.28 },
  };

  const STAGE_DEFS = {
    1: { step: 1, id: 'terreno', short: '1. Terreno & Implantação', label: 'Terreno, Muros & Externos', laborRatio: 0.35 },
    2: { step: 2, id: 'estrutura_paredes', short: '2. Paredes & Estrutura', label: 'Paredes, Estrutura & Composições', laborRatio: 0.38 },
    3: { step: 3, id: 'esquadrias', short: '3. Portas & Janelas', label: 'Esquadrias, Portas & Janelas', laborRatio: 0.22 },
    4: { step: 4, id: 'pisos_acabamentos', short: '4. Pisos & Acabamentos', label: 'Pisos, Forros, Rodapés & Pintura', laborRatio: 0.32 },
    5: { step: 5, id: 'mobiliario', short: '5. Mobiliário', label: 'Mobiliário & Equipamentos', laborRatio: 0.0 },
  };

  const STAGE_BY_ID = {};
  for (const def of Object.values(STAGE_DEFS)) {
    STAGE_BY_ID[def.id] = def;
  }

  const FINISH_AFFECTED_STAGES = new Set(['esquadrias', 'pisos_acabamentos']);

  const PRICE_TYPE_LABELS = {
    user_configured: 'Informado pelo usuário',
    commercial_source: 'Fonte comercial',
    reference_estimate: 'Estimativa de referência',
    unknown: 'A informar',
  };

  const VALID_PRICE_TYPES = new Set(['user_configured', 'commercial_source', 'reference_estimate', 'unknown']);

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function hasValidPrice(val) {
    if (val && typeof val === 'object') {
      return hasValidPrice(val.amount);
    }
    return val !== undefined && val !== null && val !== '' && Number.isFinite(Number(val)) && Number(val) >= 0;
  }

  function resolvePriceEntry(customVal, comp) {
    if (customVal && typeof customVal === 'object' && hasValidPrice(customVal.amount)) {
      const pType = VALID_PRICE_TYPES.has(customVal.priceType) ? customVal.priceType : 'user_configured';
      return {
        unitPrice: Number(customVal.amount),
        priceType: pType,
        source: customVal.source || PRICE_TYPE_LABELS[pType],
        confidence: customVal.confidence || (pType === 'reference_estimate' ? 'medium' : 'high'),
        supplier: customVal.supplier || (comp && comp.supplier) || null,
        supplierUrl: customVal.supplierUrl || (comp && comp.supplierUrl) || null,
        consultedAt: customVal.consultedAt || (comp && comp.consultedAt) || null,
      };
    }
    if (hasValidPrice(customVal)) {
      return {
        unitPrice: Number(customVal),
        priceType: 'user_configured',
        source: 'Configurado pelo usuário',
        confidence: 'high',
        supplier: (comp && comp.supplier) || null,
        supplierUrl: (comp && comp.supplierUrl) || null,
        consultedAt: (comp && comp.consultedAt) || null,
      };
    }
    if (comp && comp.unitCost && hasValidPrice(comp.unitCost.amount)) {
      const pType = VALID_PRICE_TYPES.has(comp.unitCost.priceType) ? comp.unitCost.priceType : 'reference_estimate';
      return {
        unitPrice: Number(comp.unitCost.amount),
        priceType: pType,
        source: comp.unitCost.source || PRICE_TYPE_LABELS[pType],
        confidence: comp.unitCost.confidence || (pType === 'commercial_source' ? 'high' : 'medium'),
        supplier: comp.unitCost.supplier || comp.supplier || null,
        supplierUrl: comp.unitCost.supplierUrl || comp.supplierUrl || null,
        consultedAt: comp.unitCost.consultedAt || comp.consultedAt || null,
      };
    }
    return {
      unitPrice: null,
      priceType: 'unknown',
      source: 'Preço ainda não informado',
      confidence: 'unknown',
      supplier: (comp && comp.supplier) || null,
      supplierUrl: (comp && comp.supplierUrl) || null,
      consultedAt: (comp && comp.consultedAt) || null,
    };
  }

  function csvCell(val) {
    const s = String(val === undefined || val === null ? '' : val);
    if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function fmtNumPt(val) {
    return (Number(val) || 0).toFixed(2).replace('.', ',');
  }

  /**
   * Estima custos preliminares configuráveis a partir de um relatório do QuantityEngine.
   */
  function estimateWallCost(quantityReport, componentRegistry, options = {}) {
    if (!quantityReport || !Array.isArray(quantityReport.items)) {
      throw new Error('Relatório de quantitativos inválido para cálculo de custo.');
    }

    const customPrices = options.customPrices || {};
    const region = String(options.region || 'Brasil (referência preliminar)');
    const includeLabor = options.includeLabor !== false;
    const laborPerM2 = Number.isFinite(Number(options.laborRatePerM2))
      ? Number(options.laborRatePerM2)
      : 55.0; // Estimativa preliminar de montagem drywall (R$/m² de parede)

    const lines = [];
    let materialTotal = 0;
    let unknownPriceCount = 0;
    let knownCostCount = 0;

    for (const item of quantityReport.items) {
      const comp = componentRegistry ? componentRegistry.get(item.componentId) : null;
      const customVal = customPrices[`estrutura_paredes:${item.componentId}`] !== undefined
        ? customPrices[`estrutura_paredes:${item.componentId}`]
        : customPrices[item.componentId];
      const resolved = resolvePriceEntry(customVal, comp);
      if (resolved.unitPrice === null) {
        unknownPriceCount += 1;
      } else {
        knownCostCount += 1;
      }

      const subtotal = resolved.unitPrice !== null ? round2(item.purchaseQuantity * resolved.unitPrice) : null;
      if (subtotal !== null) materialTotal += subtotal;

      lines.push({
        componentId: item.componentId,
        priceKey: `estrutura_paredes:${item.componentId}`,
        name: item.name,
        category: item.category,
        quantity: item.purchaseQuantity,
        commercialUnit: item.commercialUnit,
        unitPrice: resolved.unitPrice,
        subtotal,
        priceType: resolved.priceType,
        priceTypeLabel: PRICE_TYPE_LABELS[resolved.priceType] || resolved.priceType,
        source: resolved.source,
        supplier: resolved.supplier,
        supplierUrl: resolved.supplierUrl,
        consultedAt: resolved.consultedAt,
        region,
        confidence: resolved.confidence,
      });
    }

    materialTotal = round2(materialTotal);
    const netAreaM2 = Number(quantityReport.geometry?.netAreaM2) || 0;
    const laborTotal = includeLabor ? round2(netAreaM2 * laborPerM2) : 0;
    const totalEstimatedCost = round2(materialTotal + laborTotal);
    const costPerM2 = netAreaM2 > 0 ? round2(totalEstimatedCost / netAreaM2) : 0;

    return {
      schemaVersion: SCHEMA_VERSION,
      wallId: quantityReport.wallId,
      assemblyId: quantityReport.assemblyId,
      specificationSource: quantityReport.specificationSource || 'explicit',
      region,
      isPreliminaryEstimate: true,
      materialTotal,
      laborTotal,
      laborRatePerM2: includeLabor ? laborPerM2 : 0,
      totalEstimatedCost,
      costPerM2,
      knownCostCount,
      unknownPriceCount,
      lines,
    };
  }

  /**
   * Estima o orçamento dinâmico de um projeto inteiro a partir do relatório do
   * CasaQuantityEngine.calculateProjectQuantities(archModel, deps).
   */
  function estimateProjectCost(projectQuantities, componentRegistry, options = {}) {
    const safeOpts = options && typeof options === 'object' ? options : {};
    const customPrices =
      safeOpts.customPrices && typeof safeOpts.customPrices === 'object'
        ? safeOpts.customPrices
        : {};
    const finishLevel = FINISH_MULTIPLIERS[safeOpts.finishLevel] ? safeOpts.finishLevel : 'medio';
    const includeLabor = safeOpts.includeLabor !== false;
    const includeSite = safeOpts.includeSite !== false;
    const includeFurniture = safeOpts.includeFurniture !== false;
    const region = String(safeOpts.region || 'Brasil (estimativa preliminar)');

    const resolvedOptions = {
      customPrices,
      finishLevel,
      includeLabor,
      includeSite,
      includeFurniture,
      region,
    };

    if (
      !projectQuantities ||
      projectQuantities.isEmpty ||
      !Array.isArray(projectQuantities.items) ||
      projectQuantities.items.length === 0
    ) {
      return {
        schemaVersion: SCHEMA_VERSION,
        isEmpty: true,
        isPreliminaryEstimate: true,
        region,
        finishLevel,
        options: resolvedOptions,
        areaBaseM2: 0,
        items: [],
        stages: [],
        byStage: {},
        bySystem: [],
        byWall: [],
        totalMaterial: 0,
        totalLabor: 0,
        grandTotal: 0,
        costPerM2: 0,
        knownPriceCount: 0,
        unknownPriceCount: 0,
      };
    }

    const finishFactor = FINISH_MULTIPLIERS[finishLevel].factor;
    const items = [];
    const byStage = {};
    let totalMaterial = 0;
    let totalLabor = 0;
    let grandTotal = 0;
    let unknownPriceCount = 0;
    let knownPriceCount = 0;

    for (const item of projectQuantities.items) {
      if (!item) continue;

      const stageDef = STAGE_BY_ID[item.stageId] || STAGE_DEFS[item.stage] || STAGE_DEFS[2];
      const stageId = item.stageId || stageDef.id;

      if (stageId === 'terreno' && !includeSite) continue;
      if (stageId === 'mobiliario' && !includeFurniture) continue;

      const customByKey = item.itemKey !== undefined ? customPrices[item.itemKey] : undefined;
      const customByComp = item.componentId !== undefined ? customPrices[item.componentId] : undefined;
      const comp =
        componentRegistry && typeof componentRegistry.get === 'function' && item.componentId
          ? componentRegistry.get(item.componentId)
          : null;

      const resolved = resolvePriceEntry(customByKey !== undefined ? customByKey : customByComp, comp);
      const unitPrice = resolved.unitPrice !== null ? resolved.unitPrice : 0;
      if (resolved.priceType === 'unknown') {
        unknownPriceCount += 1;
      } else {
        knownPriceCount += 1;
      }

      const mult =
        resolved.priceType !== 'user_configured' && resolved.priceType !== 'commercial_source' && FINISH_AFFECTED_STAGES.has(stageId)
          ? finishFactor
          : 1.0;

      const qty = round2(Math.max(0, Number(item.purchaseQuantity) || 0));
      const materialVal = resolved.unitPrice !== null ? round2(qty * unitPrice * mult) : 0;
      const laborVal = includeLabor && resolved.unitPrice !== null ? round2(materialVal * stageDef.laborRatio) : 0;
      const total = round2(materialVal + laborVal);

      items.push({
        id: item.itemKey,
        stage: stageDef.step,
        stageId,
        label: item.name,
        spec: item.spec || '',
        unit: item.commercialUnit || item.unit || 'un',
        qty,
        priceKey: item.itemKey,
        componentId: item.componentId || null,
        unitPrice: round2(unitPrice),
        priceType: resolved.priceType,
        priceTypeLabel: PRICE_TYPE_LABELS[resolved.priceType] || resolved.priceType,
        source: resolved.source,
        supplier: resolved.supplier,
        supplierUrl: resolved.supplierUrl,
        consultedAt: resolved.consultedAt,
        confidence: resolved.confidence,
        finishMult: mult,
        materialVal,
        laborVal,
        total,
      });

      if (!byStage[stageDef.step]) {
        byStage[stageDef.step] = {
          step: stageDef.step,
          id: stageDef.id,
          short: stageDef.short,
          label: stageDef.label,
          material: 0,
          labor: 0,
          total: 0,
          itemCount: 0,
        };
      }

      const stageBucket = byStage[stageDef.step];
      stageBucket.material = round2(stageBucket.material + materialVal);
      stageBucket.labor = round2(stageBucket.labor + laborVal);
      stageBucket.total = round2(stageBucket.total + total);
      stageBucket.itemCount += 1;

      totalMaterial = round2(totalMaterial + materialVal);
      totalLabor = round2(totalLabor + laborVal);
      grandTotal = round2(grandTotal + total);
    }

    // Resumos analíticos por Parede e por Sistema Construtivo (não duplicam grandTotal)
    const wallStageLaborRatio = STAGE_DEFS[2].laborRatio;
    const byWall = [];
    const bySystemMap = new Map();
    const wallsList = Array.isArray(projectQuantities.walls) ? projectQuantities.walls : [];
    for (const w of wallsList) {
      if (!w) continue;
      let wMat = 0;
      let wUnknown = 0;
      for (const wi of w.items || []) {
        const comp = componentRegistry && typeof componentRegistry.get === 'function' ? componentRegistry.get(wi.componentId) : null;
        const customKey = `estrutura_paredes:${wi.componentId}`;
        const cVal = customPrices[customKey] !== undefined ? customPrices[customKey] : customPrices[wi.componentId];
        const res = resolvePriceEntry(cVal, comp);
        if (res.unitPrice !== null) {
          wMat = round2(wMat + (Number(wi.purchaseQuantity) || 0) * res.unitPrice);
        } else {
          wUnknown += 1;
        }
      }
      const wLabor = includeLabor ? round2(wMat * wallStageLaborRatio) : 0;
      const wTotal = round2(wMat + wLabor);
      const sysKey = w.constructionSystemId || 'padrao';
      byWall.push({
        wallId: w.wallId,
        assemblyId: w.assemblyId,
        assemblyName: w.assemblyName,
        constructionSystemId: sysKey,
        specificationSource: w.specificationSource || 'inferred_hypothesis',
        netAreaM2: w.geometry ? w.geometry.netAreaM2 : 0,
        materialTotal: wMat,
        laborTotal: wLabor,
        total: wTotal,
        unknownPriceCount: wUnknown,
      });

      if (!bySystemMap.has(sysKey)) {
        bySystemMap.set(sysKey, {
          systemId: sysKey,
          wallsCount: 0,
          netAreaM2: 0,
          materialTotal: 0,
          laborTotal: 0,
          total: 0,
        });
      }
      const sb = bySystemMap.get(sysKey);
      sb.wallsCount += 1;
      sb.netAreaM2 = round2(sb.netAreaM2 + (w.geometry ? Number(w.geometry.netAreaM2) || 0 : 0));
      sb.materialTotal = round2(sb.materialTotal + wMat);
      sb.laborTotal = round2(sb.laborTotal + wLabor);
      sb.total = round2(sb.total + wTotal);
    }

    const stages = Object.values(byStage).sort((a, b) => a.step - b.step);
    const bySystem = Array.from(bySystemMap.values());
    const summary = projectQuantities.summary || {};
    const areaBaseM2 = round2(
      Number(summary.internalAreaM2) || Number(summary.totalFloorAreaM2) || 0
    );
    const costPerM2 = areaBaseM2 > 0 ? round2(grandTotal / areaBaseM2) : 0;

    return {
      schemaVersion: SCHEMA_VERSION,
      isEmpty: false,
      isPreliminaryEstimate: true,
      region,
      finishLevel,
      options: resolvedOptions,
      areaBaseM2,
      items,
      stages,
      byStage,
      bySystem,
      byWall,
      totalMaterial,
      totalLabor,
      grandTotal,
      costPerM2,
      knownPriceCount,
      unknownPriceCount,
    };
  }

  /**
   * Exporta o orçamento dinâmico de projeto para CSV com separador ';'.
   */
  function projectBudgetToCsv(budget) {
    const header = [
      'Etapa',
      'Item',
      'Especificação',
      'Qtd',
      'Unidade',
      'Preço Unit.',
      'Origem',
      'Material',
      'Mão de Obra',
      'Total',
    ];
    const lines = [header.join(';')];
    const items = budget && Array.isArray(budget.items) ? budget.items : [];
    const byStage = (budget && budget.byStage) || {};

    for (const it of items) {
      const stageInfo = byStage[it.stage] || STAGE_DEFS[it.stage];
      const stageLabel = stageInfo ? stageInfo.short : `Etapa ${it.stage}`;
      lines.push(
        [
          csvCell(stageLabel),
          csvCell(it.label),
          csvCell(it.spec || ''),
          fmtNumPt(it.qty),
          csvCell(it.unit || ''),
          fmtNumPt(it.unitPrice),
          csvCell(it.source || ''),
          fmtNumPt(it.materialVal),
          fmtNumPt(it.laborVal),
          fmtNumPt(it.total),
        ].join(';')
      );
    }

    lines.push(
      [
        'TOTAL',
        'Total Geral Estimado',
        '',
        '',
        '',
        '',
        '',
        fmtNumPt(budget && budget.totalMaterial),
        fmtNumPt(budget && budget.totalLabor),
        fmtNumPt(budget && budget.grandTotal),
      ].join(';')
    );

    return lines.join('\n');
  }

  return {
    SCHEMA_VERSION,
    FINISH_MULTIPLIERS,
    STAGE_DEFS,
    PRICE_TYPE_LABELS,
    estimateWallCost,
    estimateProjectCost,
    projectBudgetToCsv,
  };
});
