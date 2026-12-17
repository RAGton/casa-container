(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let CasaComponentRegistry = null;
    let CasaAssemblyEngine = null;
    let CasaArchModel = null;
    let CasaFoundationGeometry = null;
    try { CasaComponentRegistry = require('../construction/component-registry.js'); } catch (_) {}
    try { CasaAssemblyEngine = require('../construction/assembly-engine.js'); } catch (_) {}
    try { CasaArchModel = require('../arch-model.js'); } catch (_) {}
    try { CasaFoundationGeometry = require('../geometry/foundation-geometry.js'); } catch (_) {}
    module.exports = factory(CasaComponentRegistry, CasaAssemblyEngine, CasaArchModel, CasaFoundationGeometry);
  } else {
    root.CasaQuantityEngine = factory(
      root.CasaComponentRegistry || null,
      root.CasaAssemblyEngine || null,
      root.CasaArchModel || null,
      root.CasaFoundationGeometry || null
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DefaultComponentRegistry, DefaultAssemblyEngine, DefaultArchModel, DefaultFoundationGeometry) {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';

  const STAGE_ORDER = {
    fundacoes: 1,
    terreno: 2,
    estrutura_paredes: 3,
    esquadrias: 4,
    pisos_acabamentos: 5,
    mobiliario: 6,
  };

  const STAGE_LABELS = {
    fundacoes: 'Fundações, Sapatas & Baldrame',
    terreno: 'Terreno, Muros & Externos',
    estrutura_paredes: 'Paredes, Estrutura & Composições',
    esquadrias: 'Esquadrias, Portas & Janelas',
    pisos_acabamentos: 'Pisos, Forros, Rodapés & Pintura',
    mobiliario: 'Mobiliário & Equipamentos',
  };

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function buildUnitMassSpec(comp) {
    if (!comp || !comp.mass) {
      return { value: null, unitLabel: null, sourceType: 'unknown', sourceRef: null };
    }
    const m = comp.mass;
    if (Number.isFinite(Number(m.kgPerM2))) {
      return { value: Number(m.kgPerM2), unitLabel: 'kg/m²', sourceType: m.sourceType || 'reference', sourceRef: m.sourceRef || null };
    }
    if (Number.isFinite(Number(m.kgPerM))) {
      return { value: Number(m.kgPerM), unitLabel: 'kg/m', sourceType: m.sourceType || 'reference', sourceRef: m.sourceRef || null };
    }
    if (Number.isFinite(Number(m.kgPerUnit))) {
      return { value: Number(m.kgPerUnit), unitLabel: 'kg/un', sourceType: m.sourceType || 'reference', sourceRef: m.sourceRef || null };
    }
    return { value: null, unitLabel: null, sourceType: m.sourceType || 'unknown', sourceRef: m.sourceRef || null };
  }

  function attachItemMassSpec(item, comp) {
    if (!item || item.unitMassSpec) return item;
    return Object.assign({}, item, { unitMassSpec: buildUnitMassSpec(comp) });
  }

  function computePurchaseQuantity(finalQty, unit, packSize) {
    const qty = Number(finalQty) || 0;
    if (qty <= 0) return 0;
    const pack = Number(packSize) > 0 ? Number(packSize) : 1;
    if (pack > 1) return Math.ceil(qty / pack);
    if (unit === 'un') return Math.ceil(qty);
    return round2(qty);
  }

  function slugify(str) {
    return String(str || 'item')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'item';
  }

  function fallbackPolygonMetrics(boundary) {
    if (!Array.isArray(boundary) || boundary.length < 3) {
      return { floorArea: 0, perimeter: 0 };
    }
    let area2 = 0;
    let perimeter = 0;
    for (let i = 0; i < boundary.length; i++) {
      const a = boundary[i];
      const b = boundary[(i + 1) % boundary.length];
      area2 += Number(a.x) * Number(b.y) - Number(b.x) * Number(a.y);
      perimeter += Math.hypot(Number(b.x) - Number(a.x), Number(b.y) - Number(a.y));
    }
    return {
      floorArea: round2(Math.abs(area2) / 2),
      perimeter: round2(perimeter),
    };
  }

  function isDrywallAssembly(assembly) {
    return (
      assembly.assemblyId === 'wall-drywall-standard' ||
      assembly.constructionSystemId === 'drywall'
    );
  }

  /**
   * Calcula quantitativos de paredes com composições não-drywall (alvenaria, steel frame, container, madeira).
   */
  function calculateGenericWallLayers(geo, assembly, componentRegistry) {
    const { lengthM, heightM, netAreaM2, doorCount, doorWidthSumM, windowCount } = geo;
    const params = assembly.params || {};
    const getComp = (id) => (componentRegistry ? componentRegistry.get(id) : null);
    const items = [];
    const missingData = [];

    const guideLayer = assembly.layers.find((l) => l.role === 'estrutura_guias');
    const studLayer = assembly.layers.find((l) => l.role === 'estrutura_montantes');
    const sharedProfileCompId =
      guideLayer && studLayer && guideLayer.componentId === studLayer.componentId
        ? guideLayer.componentId
        : null;

    if (sharedProfileCompId) {
      const comp = guideLayer.component || studLayer.component || getComp(sharedProfileCompId);
      if (comp) {
        const studSpacingM = Number(studLayer.spacingM) > 0
          ? Number(studLayer.spacingM)
          : (Number(params.studSpacingM) > 0 ? Number(params.studSpacingM) : 0.40);
        const wastePct = Number.isFinite(Number(studLayer.wastePct))
          ? Number(studLayer.wastePct)
          : (Number.isFinite(Number(params.profileWastePct)) ? Number(params.profileWastePct) : 0.05);
        const grossGuideM = round2(Math.max(0, 2 * lengthM - doorWidthSumM));
        const baseStudCount = Math.floor(lengthM / studSpacingM) + 1;
        const openingReinforcements = (doorCount + windowCount) * 2;
        const studCount = baseStudCount + openingReinforcements;
        const grossStudM = round2(studCount * heightM);
        const grossM = round2(grossGuideM + grossStudM);
        const finalM = round2(grossM * (1 + wastePct));
        const barLen = comp.commercialPackSize || 3.0;
        const purchaseBars = finalM > 0 ? Math.ceil(finalM / barLen) : 0;
        const kgPerM = comp.mass && Number(comp.mass.kgPerM);
        const weightKg = Number.isFinite(kgPerM) ? round2(grossM * kgPerM) : null;
        if (weightKg === null) missingData.push(`Massa por m desconhecida para ${comp.name}`);

        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: `Estrutura (guias + ${studCount} montantes @ ${studSpacingM.toFixed(2)} m)`,
          unit: 'm',
          grossQuantity: grossM,
          wastePct,
          finalQuantity: finalM,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: barLen,
          calculatedCommercialQty: round2(finalM / barLen),
          purchaseQuantity: purchaseBars,
          estimatedWeightKg: weightKg,
          studCount,
          formula: `(${grossGuideM} m guias + ${studCount} montantes × ${heightM} m) × (1 + ${(wastePct * 100).toFixed(0)}%) / ${barLen} m`,
          inputs: { lengthM, heightM, doorWidthSumM, studSpacingM, baseStudCount, openingReinforcements, wastePct },
          assumptions: ['Inclui guias superior/inferior descontando portas e 2 montantes de reforço por vão.'],
          dataSource: comp.mass?.sourceRef || 'Referência construtiva',
          confidence: 'medium',
        });
      }
    }

    for (const layer of assembly.layers) {
      if (!layer) continue;
      if (sharedProfileCompId && (layer.role === 'estrutura_guias' || layer.role === 'estrutura_montantes')) {
        continue;
      }
      const comp = layer.component || getComp(layer.componentId);
      if (!comp) {
        missingData.push(`Componente não encontrado no catálogo: ${layer.componentId}`);
        continue;
      }
      const wastePct = Number.isFinite(Number(layer.wastePct))
        ? Number(layer.wastePct)
        : (Number.isFinite(Number(comp.defaultWastePct)) ? Number(comp.defaultWastePct) : 0.05);

      if (layer.role === 'alvenaria_blocos') {
        const ratePerM2 = Number(layer.ratePerM2) > 0 ? Number(layer.ratePerM2) : (Number(params.blocksPerM2) || 16.5);
        const gross = Math.ceil(netAreaM2 * ratePerM2);
        const finalQty = Math.ceil(gross * (1 + wastePct));
        const pack = comp.commercialPackSize || 1;
        const purchase = computePurchaseQuantity(finalQty, comp.unit, pack);
        const kgPerUnit = comp.mass && Number(comp.mass.kgPerUnit);
        const weightKg = Number.isFinite(kgPerUnit) ? round2(gross * kgPerUnit) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Alvenaria de vedação (blocos)',
          unit: comp.unit || 'un',
          grossQuantity: gross,
          wastePct,
          finalQuantity: finalQty,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalQty / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          formula: `netAreaM2 (${netAreaM2}) × ${ratePerM2} un/m² × (1 + ${(wastePct * 100).toFixed(0)}%)`,
          inputs: { netAreaM2, ratePerM2, wastePct },
          assumptions: ['Área líquida descontando vãos; perda de quebra/recorte aplicada.'],
          dataSource: comp.mass?.sourceRef || 'Referência ABNT NBR 15270',
          confidence: 'medium',
        });
      } else if (layer.role === 'argamassa_assentamento') {
        const rateKgPerM2 = Number(layer.rateKgPerM2) > 0 ? Number(layer.rateKgPerM2) : (Number(params.mortarKgPerM2) || 18.0);
        const grossKg = round2(netAreaM2 * rateKgPerM2);
        const finalKg = round2(grossKg * (1 + wastePct));
        const pack = comp.commercialPackSize || 20;
        const purchase = computePurchaseQuantity(finalKg, comp.unit, pack);
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Argamassa de assentamento',
          unit: comp.unit || 'kg',
          grossQuantity: grossKg,
          wastePct,
          finalQuantity: finalKg,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalKg / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: grossKg,
          formula: `netAreaM2 (${netAreaM2}) × ${rateKgPerM2} kg/m² × (1 + ${(wastePct * 100).toFixed(0)}%) / ${pack} kg`,
          inputs: { netAreaM2, rateKgPerM2, wastePct, pack },
          assumptions: ['Consumo típico de assentamento para junta de 10 mm.'],
          dataSource: comp.mass?.sourceRef || 'Referência execução alvenaria',
          confidence: 'medium',
        });
      } else if (layer.role === 'reboco_faces') {
        const sides = Number(layer.sides) > 0 ? Number(layer.sides) : (Number(params.plasterSides) || 2);
        const ratePerSide = Number(layer.rateKgPerM2PerSide) > 0 ? Number(layer.rateKgPerM2PerSide) : (Number(params.plasterKgPerM2PerSide) || 22.0);
        const grossKg = round2(netAreaM2 * sides * ratePerSide);
        const finalKg = round2(grossKg * (1 + wastePct));
        const pack = comp.commercialPackSize || 20;
        const purchase = computePurchaseQuantity(finalKg, comp.unit, pack);
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: `Reboco / Emboço (${sides} face(s))`,
          unit: comp.unit || 'kg',
          grossQuantity: grossKg,
          wastePct,
          finalQuantity: finalKg,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalKg / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: grossKg,
          formula: `netAreaM2 (${netAreaM2}) × ${sides} faces × ${ratePerSide} kg/m² × (1 + ${(wastePct * 100).toFixed(0)}%) / ${pack} kg`,
          inputs: { netAreaM2, sides, ratePerSide, wastePct, pack },
          assumptions: ['Espessura média de emboço/reboco de 15 mm por face.'],
          dataSource: comp.mass?.sourceRef || 'Referência execução alvenaria',
          confidence: 'medium',
        });
      } else if (layer.role === 'estrutura_guias') {
        const grossM = round2(Math.max(0, 2 * lengthM - doorWidthSumM));
        const finalM = round2(grossM * (1 + wastePct));
        const barLen = comp.commercialPackSize || 3.0;
        const purchase = computePurchaseQuantity(finalM, 'm', barLen);
        const kgPerM = comp.mass && Number(comp.mass.kgPerM);
        const weightKg = Number.isFinite(kgPerM) ? round2(grossM * kgPerM) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Guias estruturais (superior e inferior)',
          unit: 'm',
          grossQuantity: grossM,
          wastePct,
          finalQuantity: finalM,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: barLen,
          calculatedCommercialQty: round2(finalM / barLen),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          formula: `(2 × ${lengthM} m - ${round2(doorWidthSumM)} m) × (1 + ${(wastePct * 100).toFixed(0)}%) / ${barLen} m`,
          inputs: { lengthM, doorWidthSumM, wastePct, barLen },
          assumptions: ['Guia inferior interrompida nos vãos de porta.'],
          dataSource: comp.mass?.sourceRef || 'Referência construtiva',
          confidence: 'medium',
        });
      } else if (layer.role === 'estrutura_montantes') {
        const studSpacingM = Number(layer.spacingM) > 0 ? Number(layer.spacingM) : (Number(params.studSpacingM) || 0.40);
        const baseStudCount = Math.floor(lengthM / studSpacingM) + 1;
        const openingReinforcements = (doorCount + windowCount) * 2;
        const studCount = baseStudCount + openingReinforcements;
        const grossM = round2(studCount * heightM);
        const finalM = round2(grossM * (1 + wastePct));
        const barLen = comp.commercialPackSize || 3.0;
        const purchase = computePurchaseQuantity(finalM, 'm', barLen);
        const kgPerM = comp.mass && Number(comp.mass.kgPerM);
        const weightKg = Number.isFinite(kgPerM) ? round2(grossM * kgPerM) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: `Montantes (${studCount} un @ ${studSpacingM.toFixed(2)} m)`,
          unit: 'm',
          grossQuantity: grossM,
          wastePct,
          finalQuantity: finalM,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: barLen,
          calculatedCommercialQty: round2(finalM / barLen),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          studCount,
          formula: `(${studCount} montantes × ${heightM} m) × (1 + ${(wastePct * 100).toFixed(0)}%) / ${barLen} m`,
          inputs: { lengthM, heightM, studSpacingM, baseStudCount, openingReinforcements, wastePct },
          assumptions: ['Inclui 2 montantes extras de reforço por vão.'],
          dataSource: comp.mass?.sourceRef || 'Referência construtiva',
          confidence: 'medium',
        });
      } else if (layer.role === 'isolamento_interno') {
        const grossM2 = netAreaM2;
        const finalM2 = round2(grossM2 * (1 + wastePct));
        const pack = comp.commercialPackSize || 15.0;
        const purchase = computePurchaseQuantity(finalM2, 'm²', pack);
        const kgPerM2 = comp.mass && Number(comp.mass.kgPerM2);
        const weightKg = Number.isFinite(kgPerM2) ? round2(grossM2 * kgPerM2) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Isolamento termoacústico interno',
          unit: 'm²',
          grossQuantity: grossM2,
          wastePct,
          finalQuantity: finalM2,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalM2 / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          formula: `netAreaM2 (${netAreaM2}) × (1 + ${(wastePct * 100).toFixed(0)}%) / ${pack} m²`,
          inputs: { netAreaM2, wastePct, pack },
          assumptions: ['Preenchimento integral da cavidade na área líquida.'],
          dataSource: comp.mass?.sourceRef || 'Referência fabricante',
          confidence: 'medium',
        });
      } else if (layer.role === 'concreto_estrutural') {
        const volPerM2 = Number(geo.thicknessM) > 0 ? Number(geo.thicknessM) : (Number(layer.volumePerM2) || 0.14);
        const grossM3 = round2(netAreaM2 * volPerM2);
        const finalM3 = round2(grossM3 * (1 + wastePct));
        const pack = comp.commercialPackSize || 1;
        const purchase = computePurchaseQuantity(finalM3, 'm³', pack);
        const kgPerUnit = comp.mass && Number(comp.mass.kgPerUnit);
        const weightKg = Number.isFinite(kgPerUnit) ? round2(grossM3 * kgPerUnit) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Concreto estrutural moldado',
          unit: 'm³',
          grossQuantity: grossM3,
          wastePct,
          finalQuantity: finalM3,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalM3 / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          formula: `netAreaM2 (${netAreaM2}) × ${volPerM2} m × (1 + ${(wastePct * 100).toFixed(0)}%)`,
          inputs: { netAreaM2, volPerM2, wastePct },
          assumptions: ['Volume líquido descontando aberturas + perda de lançamento.'],
          dataSource: comp.mass?.sourceRef || 'ABNT NBR 6118',
          confidence: 'medium',
        });
      } else if (layer.role === 'armadura_aco') {
        const kgPerM2 = Number(layer.kgPerM2) > 0 ? Number(layer.kgPerM2) : 12;
        const grossKg = round2(netAreaM2 * kgPerM2);
        const finalKg = round2(grossKg * (1 + wastePct));
        const pack = comp.commercialPackSize || 1;
        const purchase = computePurchaseQuantity(finalKg, 'kg', pack);
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: 'Armadura em aço CA-50',
          unit: 'kg',
          grossQuantity: grossKg,
          wastePct,
          finalQuantity: finalKg,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalKg / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: grossKg,
          formula: `netAreaM2 (${netAreaM2}) × ${kgPerM2} kg/m² × (1 + ${(wastePct * 100).toFixed(0)}%)`,
          inputs: { netAreaM2, kgPerM2, wastePct },
          assumptions: ['Taxa média de armação estrutural para paredes moldadas.'],
          dataSource: comp.mass?.sourceRef || 'ABNT NBR 7480',
          confidence: 'medium',
        });
      } else {
        // Camadas de fechamento / chapa / pintura em área (m²)
        const sideCount = Number(layer.sideCount) > 0 ? Number(layer.sideCount) : 1;
        const grossM2 = round2(netAreaM2 * sideCount);
        const finalM2 = round2(grossM2 * (1 + wastePct));
        const pack = comp.commercialPackSize || 1;
        const purchase = computePurchaseQuantity(finalM2, comp.unit || 'm²', pack);
        const kgPerM2 = comp.mass && Number(comp.mass.kgPerM2);
        const weightKg = Number.isFinite(kgPerM2) ? round2(grossM2 * kgPerM2) : null;
        items.push({
          componentId: comp.id,
          name: comp.name,
          category: comp.category,
          role: layer.role || 'Fechamento / Revestimento',
          unit: comp.unit || 'm²',
          grossQuantity: grossM2,
          wastePct,
          finalQuantity: finalM2,
          commercialUnit: comp.commercialUnit,
          commercialPackSize: pack,
          calculatedCommercialQty: round2(finalM2 / pack),
          purchaseQuantity: purchase,
          estimatedWeightKg: weightKg,
          formula: `netAreaM2 (${netAreaM2}) × ${sideCount} face(s) × (1 + ${(wastePct * 100).toFixed(0)}%)` + (pack > 1 ? ` / ${pack}` : ''),
          inputs: { netAreaM2, sideCount, wastePct, pack },
          assumptions: ['Área líquida descontando vãos hospedados na parede.'],
          dataSource: comp.mass?.sourceRef || 'Referência construtiva',
          confidence: 'medium',
        });
      }
    }

    return { items, missingData };
  }

  /**
   * Calcula quantitativos rastreáveis e peso estimado de uma parede com composição construtiva.
   */
  function calculateWallQuantities(wall, openings, assembly, componentRegistry) {
    if (!wall || !wall.start || !wall.end) {
      throw new Error('Parede inválida para cálculo de quantitativos.');
    }
    if (!assembly || !Array.isArray(assembly.layers)) {
      throw new Error('Composição construtiva (assembly) inválida.');
    }

    const lengthM = round3(Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y));
    const heightM = round3(Number(wall.height) > 0 ? Number(wall.height) : 2.9);
    const grossAreaM2 = round2(lengthM * heightM);

    const wallOpenings = Array.isArray(openings)
      ? openings.filter((o) => o && o.hostWallId === wall.id)
      : [];

    let openingsAreaM2 = 0;
    let doorCount = 0;
    let doorWidthSumM = 0;
    let windowCount = 0;
    for (const op of wallOpenings) {
      const ow = Math.max(0, Number(op.width) || 0);
      const oh = Math.max(0, Number(op.height) || 0);
      openingsAreaM2 += ow * oh;
      if (op.type === 'door') {
        doorCount += 1;
        doorWidthSumM += ow;
      } else {
        windowCount += 1;
      }
    }
    openingsAreaM2 = round2(openingsAreaM2);
    const netAreaM2 = round2(Math.max(0, grossAreaM2 - openingsAreaM2));

    const specSource = wall.specificationSource || (wall.assemblyId ? 'explicit' : 'inferred_hypothesis');
    const hypothesisNote = specSource === 'inferred_hypothesis'
      ? 'Composição inferida como hipótese técnica a partir do sistema construtivo; não atribuída explicitamente na parede.'
      : null;

    if (!isDrywallAssembly(assembly)) {
      const generic = calculateGenericWallLayers(
        {
          lengthM,
          heightM,
          thicknessM: Number(wall.thickness) > 0 ? Number(wall.thickness) : assembly.computedThicknessM,
          grossAreaM2,
          openingsAreaM2,
          netAreaM2,
          doorCount,
          doorWidthSumM,
          windowCount,
        },
        assembly,
        componentRegistry
      );
      const enrichedItems = generic.items.map((it) => attachItemMassSpec(it, componentRegistry ? componentRegistry.get(it.componentId) : null));
      const totalWeightKg = round2(enrichedItems.reduce((s, it) => s + (Number(it.estimatedWeightKg) || 0), 0));
      const weightPerM2Kg = netAreaM2 > 0 ? round2(totalWeightKg / netAreaM2) : 0;
      return {
        schemaVersion: SCHEMA_VERSION,
        wallId: wall.id,
        assemblyId: assembly.assemblyId,
        assemblyName: assembly.name,
        specificationSource: specSource,
        hypothesisNote,
        geometry: {
          lengthM,
          heightM,
          thicknessM: assembly.computedThicknessM,
          grossAreaM2,
          openingsAreaM2,
          netAreaM2,
          openingsCount: wallOpenings.length,
        },
        totalWeightKg,
        weightPerM2Kg,
        items: enrichedItems,
        missingData: generic.missingData,
      };
    }

    const params = assembly.params || {};
    const studSpacingM = Number(params.studSpacingM) > 0 ? Number(params.studSpacingM) : 0.60;
    const layersPerSide = Number(params.layersPerSide) === 2 ? 2 : 1;
    const boardOrientation = params.boardOrientation === 'horizontal' ? 'horizontal' : 'vertical';
    const boardAreaM2 = Number(params.boardAreaM2) > 0 ? Number(params.boardAreaM2) : 2.88;
    const boardWastePct = Number.isFinite(Number(params.boardWastePct)) ? Number(params.boardWastePct) : 0.10;
    const profileWastePct = Number.isFinite(Number(params.profileWastePct)) ? Number(params.profileWastePct) : 0.05;
    const insulationWastePct = Number.isFinite(Number(params.insulationWastePct)) ? Number(params.insulationWastePct) : 0.05;

    const getComp = (id) => (componentRegistry ? componentRegistry.get(id) : null);
    const items = [];
    const missingData = [];

    // 1. Chapas de gesso (duas faces)
    const boardLayer = assembly.layers.find((l) => l.role === 'face_externa') || assembly.layers[0];
    const boardComp = boardLayer ? (boardLayer.component || getComp(boardLayer.componentId)) : null;
    if (boardComp) {
      const faces = 2 * layersPerSide;
      const grossBoardArea = round2(netAreaM2 * faces);
      const finalBoardArea = round2(grossBoardArea * (1 + boardWastePct));
      const packSize = boardAreaM2 || boardComp.commercialPackSize || 2.88;
      const rawSheets = finalBoardArea / packSize;
      const purchaseSheets = Math.ceil(rawSheets);
      const kgPerM2 = boardComp.mass && Number(boardComp.mass.kgPerM2);
      const weightKg = Number.isFinite(kgPerM2) ? round2(grossBoardArea * kgPerM2) : null;
      if (weightKg === null) missingData.push(`Massa por m² desconhecida para ${boardComp.name}`);

      items.push({
        componentId: boardComp.id,
        name: boardComp.name,
        category: boardComp.category,
        role: `Chapas de fechamento (${faces} face(s) · ${boardOrientation})`,
        unit: 'm²',
        grossQuantity: grossBoardArea,
        wastePct: boardWastePct,
        finalQuantity: finalBoardArea,
        commercialUnit: `chapa (${packSize.toFixed(2)} m²)`,
        commercialPackSize: packSize,
        calculatedCommercialQty: round2(rawSheets),
        purchaseQuantity: purchaseSheets,
        estimatedWeightKg: weightKg,
        unitMassSpec: buildUnitMassSpec(boardComp),
        formula: `netAreaM2 (${netAreaM2}) × ${faces} faces × (1 + ${(boardWastePct * 100).toFixed(0)}%) / ${packSize} m² [chapa ${boardOrientation}]`,
        inputs: { netAreaM2, faces, boardOrientation, boardDimensionsM: boardOrientation === 'horizontal' ? '2.40×1.20' : '1.20×2.40', boardWastePct, packSize },
        assumptions: [
          'Área de vãos descontada da área bruta; arredondamento comercial para cima.',
          boardOrientation === 'horizontal'
            ? 'Instalação horizontal (2,40 m largura × 1,20 m altura) com juntas desencontradas.'
            : 'Instalação vertical (1,20 m largura × 2,40 m altura) alinhada aos montantes.',
        ],
        dataSource: boardComp.mass?.sourceRef || 'Referência comercial',
        confidence: 'medium',
      });
    }

    // 2. Guias metálicas (superior + inferior descontando soleira de portas)
    const guideLayer = assembly.layers.find((l) => l.role === 'estrutura_guias');
    const guideComp = guideLayer ? (guideLayer.component || getComp(guideLayer.componentId)) : null;
    if (guideComp) {
      const grossGuideM = round2(Math.max(0, 2 * lengthM - doorWidthSumM));
      const finalGuideM = round2(grossGuideM * (1 + profileWastePct));
      const barLen = guideComp.commercialPackSize || 3.0;
      const purchaseBars = Math.ceil(finalGuideM / barLen);
      const kgPerM = guideComp.mass && Number(guideComp.mass.kgPerM);
      const weightKg = Number.isFinite(kgPerM) ? round2(grossGuideM * kgPerM) : null;

      items.push({
        componentId: guideComp.id,
        name: guideComp.name,
        category: guideComp.category,
        role: 'Guias metálicas (superior e inferior)',
        unit: 'm',
        grossQuantity: grossGuideM,
        wastePct: profileWastePct,
        finalQuantity: finalGuideM,
        commercialUnit: guideComp.commercialUnit,
        commercialPackSize: barLen,
        calculatedCommercialQty: round2(finalGuideM / barLen),
        purchaseQuantity: purchaseBars,
        estimatedWeightKg: weightKg,
        formula: `(2 × ${lengthM} m - ${round2(doorWidthSumM)} m soleiras) × (1 + ${(profileWastePct * 100).toFixed(0)}%) / ${barLen} m`,
        inputs: { lengthM, doorWidthSumM, profileWastePct, barLen },
        assumptions: ['Guia inferior interrompida nos vãos de portas.'],
        dataSource: guideComp.mass?.sourceRef || 'Referência ABNT NBR 15217',
        confidence: 'medium',
      });
    }

    // 3. Montantes metálicos (espaçamento regular + reforços de vãos)
    const studLayer = assembly.layers.find((l) => l.role === 'estrutura_montantes');
    const studComp = studLayer ? (studLayer.component || getComp(studLayer.componentId)) : null;
    if (studComp) {
      const baseStudCount = Math.floor(lengthM / studSpacingM) + 1;
      const openingReinforcements = (doorCount + windowCount) * 2;
      const studCount = baseStudCount + openingReinforcements;
      const grossStudM = round2(studCount * heightM);
      const finalStudM = round2(grossStudM * (1 + profileWastePct));
      const barLen = studComp.commercialPackSize || 3.0;
      const purchaseBars = Math.ceil(finalStudM / barLen);
      const kgPerM = studComp.mass && Number(studComp.mass.kgPerM);
      const weightKg = Number.isFinite(kgPerM) ? round2(grossStudM * kgPerM) : null;

      items.push({
        componentId: studComp.id,
        name: studComp.name,
        category: studComp.category,
        role: `Montantes (${studCount} un @ ${studSpacingM.toFixed(2)} m)`,
        unit: 'm',
        grossQuantity: grossStudM,
        wastePct: profileWastePct,
        finalQuantity: finalStudM,
        commercialUnit: studComp.commercialUnit,
        commercialPackSize: barLen,
        calculatedCommercialQty: round2(finalStudM / barLen),
        purchaseQuantity: purchaseBars,
        estimatedWeightKg: weightKg,
        studCount,
        formula: `(floor(${lengthM} / ${studSpacingM}) + 1 + ${openingReinforcements} reforços) × ${heightM} m × (1 + ${(profileWastePct * 100).toFixed(0)}%)`,
        inputs: { lengthM, heightM, studSpacingM, baseStudCount, openingReinforcements, profileWastePct },
        assumptions: ['Inclui 2 montantes extras de reforço por vão de porta/janela.'],
        dataSource: studComp.mass?.sourceRef || 'Referência ABNT NBR 15217',
        confidence: 'medium',
      });
    }

    // 4. Isolamento interno (opcional)
    const insLayer = assembly.layers.find((l) => l.role === 'isolamento_interno');
    const insComp = insLayer ? (insLayer.component || getComp(insLayer.componentId)) : null;
    if (insComp) {
      const grossInsM2 = netAreaM2;
      const finalInsM2 = round2(grossInsM2 * (1 + insulationWastePct));
      const rollSize = insComp.commercialPackSize || 15.0;
      const purchaseRolls = Math.ceil(finalInsM2 / rollSize);
      const kgPerM2 = insComp.mass && Number(insComp.mass.kgPerM2);
      const weightKg = Number.isFinite(kgPerM2) ? round2(grossInsM2 * kgPerM2) : null;

      items.push({
        componentId: insComp.id,
        name: insComp.name,
        category: insComp.category,
        role: 'Isolamento termoacústico interno',
        unit: 'm²',
        grossQuantity: grossInsM2,
        wastePct: insulationWastePct,
        finalQuantity: finalInsM2,
        commercialUnit: insComp.commercialUnit,
        commercialPackSize: rollSize,
        calculatedCommercialQty: round2(finalInsM2 / rollSize),
        purchaseQuantity: purchaseRolls,
        estimatedWeightKg: weightKg,
        formula: `netAreaM2 (${netAreaM2}) × (1 + ${(insulationWastePct * 100).toFixed(0)}%) / ${rollSize} m²`,
        inputs: { netAreaM2, insulationWastePct, rollSize },
        assumptions: ['Preenchimento integral da área líquida da cavidade.'],
        dataSource: insComp.mass?.sourceRef || 'Referência fabricante',
        confidence: 'medium',
      });
    }

    // 5. Parafusos chapa/perfil (GN25)
    const gnComp = getComp('dw-parafuso-gn25');
    if (gnComp) {
      const grossScrews = Math.ceil(netAreaM2 * 2 * layersPerSide * 15);
      const finalScrews = Math.ceil(grossScrews * 1.08);
      const pack = gnComp.commercialPackSize || 500;
      const purchasePacks = Math.ceil(finalScrews / pack);
      const kgPerUnit = gnComp.mass?.kgPerUnit;
      const weightKg = Number.isFinite(kgPerUnit) ? round2(grossScrews * kgPerUnit) : null;

      items.push({
        componentId: gnComp.id,
        name: gnComp.name,
        category: gnComp.category,
        role: 'Fixação das chapas',
        unit: 'un',
        grossQuantity: grossScrews,
        wastePct: 0.08,
        finalQuantity: finalScrews,
        commercialUnit: gnComp.commercialUnit,
        commercialPackSize: pack,
        calculatedCommercialQty: round2(finalScrews / pack),
        purchaseQuantity: purchasePacks,
        estimatedWeightKg: weightKg,
        formula: `netAreaM2 (${netAreaM2}) × ${2 * layersPerSide} faces × 15 un/m² × 1,08`,
        inputs: { netAreaM2, faces: 2 * layersPerSide, ratePerM2: 15 },
        assumptions: ['Taxa média de 15 parafusos por m² de face.'],
        dataSource: gnComp.mass?.sourceRef || 'Referência execução drywall',
        confidence: 'low',
      });
    }

    // 6. Parafusos metal-metal
    const mmComp = getComp('dw-parafuso-metal');
    if (mmComp) {
      const studItem = items.find((i) => i.componentId.startsWith('dw-montante-'));
      const studCount = studItem ? studItem.studCount : Math.ceil(lengthM / studSpacingM) + 1;
      const grossMM = studCount * 4;
      const finalMM = Math.ceil(grossMM * 1.08);
      const pack = mmComp.commercialPackSize || 500;
      const purchasePacks = Math.ceil(finalMM / pack);
      const weightKg = Number.isFinite(mmComp.mass?.kgPerUnit) ? round2(grossMM * mmComp.mass.kgPerUnit) : null;

      items.push({
        componentId: mmComp.id,
        name: mmComp.name,
        category: mmComp.category,
        role: 'Fixação metal-metal',
        unit: 'un',
        grossQuantity: grossMM,
        wastePct: 0.08,
        finalQuantity: finalMM,
        commercialUnit: mmComp.commercialUnit,
        commercialPackSize: pack,
        calculatedCommercialQty: round2(finalMM / pack),
        purchaseQuantity: purchasePacks,
        estimatedWeightKg: weightKg,
        formula: `${studCount} montantes × 4 un × 1,08`,
        inputs: { studCount },
        assumptions: ['4 parafusos metal-metal por montante (topo e base, ambos os lados).'],
        dataSource: mmComp.mass?.sourceRef || 'Referência execução drywall',
        confidence: 'low',
      });
    }

    // 7. Fita e Massa para juntas
    const tapeComp = getComp('dw-fita-papel');
    if (tapeComp) {
      const grossTapeM = round2(netAreaM2 * 2 * 1.4);
      const finalTapeM = round2(grossTapeM * 1.10);
      const rollM = tapeComp.commercialPackSize || 150;
      items.push({
        componentId: tapeComp.id,
        name: tapeComp.name,
        category: tapeComp.category,
        role: 'Tratamento de juntas (fita)',
        unit: 'm',
        grossQuantity: grossTapeM,
        wastePct: 0.10,
        finalQuantity: finalTapeM,
        commercialUnit: tapeComp.commercialUnit,
        commercialPackSize: rollM,
        calculatedCommercialQty: round2(finalTapeM / rollM),
        purchaseQuantity: Math.ceil(finalTapeM / rollM),
        estimatedWeightKg: Number.isFinite(tapeComp.mass?.kgPerM) ? round2(grossTapeM * tapeComp.mass.kgPerM) : null,
        formula: `netAreaM2 (${netAreaM2}) × 2 faces × 1,40 m/m² × 1,10`,
        inputs: { netAreaM2, factor: 1.4 },
        assumptions: ['Índice empírico de 1,40 m de fita por m² de face.'],
        dataSource: tapeComp.mass?.sourceRef || 'Referência execução drywall',
        confidence: 'low',
      });
    }

    const puttyComp = getComp('dw-massa-junta');
    if (puttyComp) {
      const grossPuttyKg = round2(netAreaM2 * 2 * 0.45);
      const finalPuttyKg = round2(grossPuttyKg * 1.10);
      const bucketKg = puttyComp.commercialPackSize || 18;
      items.push({
        componentId: puttyComp.id,
        name: puttyComp.name,
        category: puttyComp.category,
        role: 'Tratamento de juntas (massa)',
        unit: 'kg',
        grossQuantity: grossPuttyKg,
        wastePct: 0.10,
        finalQuantity: finalPuttyKg,
        commercialUnit: puttyComp.commercialUnit,
        commercialPackSize: bucketKg,
        calculatedCommercialQty: round2(finalPuttyKg / bucketKg),
        purchaseQuantity: Math.ceil(finalPuttyKg / bucketKg),
        estimatedWeightKg: grossPuttyKg,
        formula: `netAreaM2 (${netAreaM2}) × 2 faces × 0,45 kg/m² × 1,10`,
        inputs: { netAreaM2, rateKgPerM2: 0.45 },
        assumptions: ['Consumo médio de 0,45 kg/m² por face em 3 demãos.'],
        dataSource: 'Referência execução drywall',
        confidence: 'low',
      });
    }

    const enrichedDrywallItems = items.map((it) => attachItemMassSpec(it, getComp(it.componentId)));
    const totalWeightKg = round2(enrichedDrywallItems.reduce((s, it) => s + (Number(it.estimatedWeightKg) || 0), 0));
    const weightPerM2Kg = netAreaM2 > 0 ? round2(totalWeightKg / netAreaM2) : 0;

    return {
      schemaVersion: SCHEMA_VERSION,
      wallId: wall.id,
      assemblyId: assembly.assemblyId,
      assemblyName: assembly.name,
      specificationSource: specSource,
      hypothesisNote,
      geometry: {
        lengthM,
        heightM,
        thicknessM: assembly.computedThicknessM,
        grossAreaM2,
        openingsAreaM2,
        netAreaM2,
        openingsCount: wallOpenings.length,
      },
      totalWeightKg,
      weightPerM2Kg,
      items: enrichedDrywallItems,
      missingData,
    };
  }

  function inferRoomExternal(room) {
    if (typeof room.isExternal === 'boolean') return room.isExternal;
    const floor = String(room.floorMaterialId || '').toLowerCase();
    const idAndName = `${room.id || ''} ${room.name || ''}`.toLowerCase();
    if (['deck', 'grass', 'grama', 'pergola', 'jardim'].some((k) => floor.includes(k))) {
      return true;
    }
    if (/\b(patio|pátio|varanda|pergola|pergolado|jardim|deck|extern[oa]|garagem)\b/i.test(idAndName)) {
      return true;
    }
    return false;
  }

  function resolveFloorComponentId(floorMaterialId) {
    const f = String(floorMaterialId || 'porcelanato').toLowerCase();
    if (f.includes('grama') || f.includes('grass') || f.includes('jardim')) return 'site-jardim-grama';
    if (f.includes('madeira') || f.includes('wood') || f.includes('deck') || f.includes('pergola')) return 'piso-madeira-deck';
    if (f.includes('concreto') || f.includes('cimento') || f.includes('steel') || f.includes('polido') || f.includes('concrete')) return 'piso-concreto-polido';
    if (f.includes('ceram') || f === 'tile' || f.includes('azulej')) return 'piso-ceramica';
    return 'piso-porcelanato';
  }

  function resolveSiteElementComponentId(type) {
    const t = String(type || '').toLowerCase();
    if (t === 'sidewalk') return 'site-calcada-concreto';
    if (t === 'garage') return 'site-garagem-coberta';
    if (t === 'wall_fence') return 'site-muro-alvenaria';
    if (t === 'garden') return 'site-jardim-grama';
    if (t === 'pool_deck') return 'site-piscina';
    if (t === 'pergola_ext') return 'site-pergolado-madeira';
    if (t === 'water_tower') return 'site-torre-agua';
    if (t === 'septic') return 'site-fossa-septica';
    return 'site-elemento-generico';
  }

  function isExternalDoor(opening, hostWall) {
    if (typeof opening.isExternal === 'boolean') return opening.isExternal;
    if (/entrada|externa|principal|acesso|fachada/i.test(String(opening.label || ''))) {
      return true;
    }
    if (hostWall) {
      const sys = String(hostWall.constructionSystemId || '').toLowerCase();
      if (sys === 'container' || sys === 'steel_frame') return true;
    }
    return false;
  }

  function makeEmptyProjectResult(archModel) {
    return {
      schemaVersion: SCHEMA_VERSION,
      projectId: archModel ? (archModel.id || null) : null,
      projectName: archModel ? String(archModel.name || '') : '',
      isEmpty: true,
      summary: {
        wallsCount: 0,
        wallsTotalLengthM: 0,
        wallsGrossAreaM2: 0,
        wallsOpeningsAreaM2: 0,
        wallsNetAreaM2: 0,
        roomsCount: 0,
        internalRoomsCount: 0,
        externalRoomsCount: 0,
        totalFloorAreaM2: 0,
        internalAreaM2: 0,
        externalAreaM2: 0,
        totalPerimeterM: 0,
        internalPerimeterM: 0,
        openingsCount: 0,
        doorsCount: 0,
        windowsCount: 0,
        openingsTotalAreaM2: 0,
        furnitureCount: 0,
        hasSite: false,
        siteAreaM2: 0,
        sitePerimeterM: 0,
        siteElementsCount: 0,
        totalEstimatedWeightKg: 0,
        itemsCount: 0,
      },
      walls: [],
      rooms: [],
      openings: [],
      furniture: [],
      site: null,
      items: [],
      missingData: [],
    };
  }

  /**
   * Consolida quantitativos reais de um projeto arquitetônico completo (ArchModel).
   */
  function calculateProjectQuantities(archModel, deps = {}) {
    const safeDeps = deps && typeof deps === 'object' ? deps : {};
    const componentRegistry =
      safeDeps.componentRegistry ||
      (DefaultComponentRegistry ? new DefaultComponentRegistry.ComponentRegistry() : null);
    const assemblyEngine =
      safeDeps.assemblyEngine ||
      (DefaultAssemblyEngine ? new DefaultAssemblyEngine.AssemblyEngine({ componentRegistry }) : null);
    const archModelApi = safeDeps.archModelApi || DefaultArchModel || null;

    if (!archModel || typeof archModel !== 'object') {
      return makeEmptyProjectResult(null);
    }

    const levels = Array.isArray(archModel.levels) ? archModel.levels : [];
    let rawWallsCount = 0;
    let rawRoomsCount = 0;
    let rawOpeningsCount = 0;
    let rawFurnitureCount = 0;

    for (const lvl of levels) {
      const ents = lvl && lvl.entities ? lvl.entities : {};
      rawWallsCount += Array.isArray(ents.walls) ? ents.walls.length : 0;
      rawRoomsCount += Array.isArray(ents.rooms) ? ents.rooms.length : 0;
      rawOpeningsCount += Array.isArray(ents.openings) ? ents.openings.length : 0;
      rawFurnitureCount += Array.isArray(ents.furniture) ? ents.furniture.length : 0;
    }

    const hasSiteLot = Boolean(archModel.site && archModel.site.lot);
    const rawSiteElements = archModel.site && Array.isArray(archModel.site.elements) ? archModel.site.elements : [];
    const hasSite = hasSiteLot || rawSiteElements.length > 0;

    if (
      rawWallsCount === 0 &&
      rawRoomsCount === 0 &&
      rawOpeningsCount === 0 &&
      rawFurnitureCount === 0 &&
      !hasSite
    ) {
      return makeEmptyProjectResult(archModel);
    }

    const getComp = (id) => (componentRegistry && typeof componentRegistry.get === 'function' ? componentRegistry.get(id) : null);
    const missingDataSet = new Set();
    const consolidated = new Map();

    function addConsolidated(entry) {
      const key = entry.itemKey;
      const existing = consolidated.get(key);
      const srcList = Array.isArray(entry.sourceEntities) ? entry.sourceEntities : [];
      if (!existing) {
        consolidated.set(key, {
          itemKey: key,
          componentId: entry.componentId,
          stageId: entry.stageId,
          stageLabel: STAGE_LABELS[entry.stageId] || entry.stageLabel || entry.stageId,
          name: entry.name,
          category: entry.category,
          unit: entry.unit,
          commercialUnit: entry.commercialUnit || entry.unit,
          commercialPackSize: Number(entry.commercialPackSize) > 0 ? Number(entry.commercialPackSize) : 1,
          grossQuantity: Number(entry.grossQuantity) || 0,
          finalQuantity: Number(entry.finalQuantity) || 0,
          estimatedWeightKg: Number.isFinite(entry.estimatedWeightKg) ? Number(entry.estimatedWeightKg) : null,
          weightPerPurchaseUnitKg: Number.isFinite(entry.weightPerPurchaseUnitKg) ? Number(entry.weightPerPurchaseUnitKg) : null,
          sourceEntities: new Set(srcList),
          specParts: entry.spec ? [entry.spec] : [],
          specOverride: entry.specOverride || null,
        });
      } else {
        existing.grossQuantity += Number(entry.grossQuantity) || 0;
        existing.finalQuantity += Number(entry.finalQuantity) || 0;
        if (Number.isFinite(entry.estimatedWeightKg)) {
          existing.estimatedWeightKg = (existing.estimatedWeightKg || 0) + Number(entry.estimatedWeightKg);
        }
        for (const s of srcList) existing.sourceEntities.add(s);
        if (entry.spec && !existing.specParts.includes(entry.spec)) {
          existing.specParts.push(entry.spec);
        }
        if (entry.specOverride) {
          existing.specOverride = entry.specOverride;
        }
      }
    }

    // ==================== 1. PAREDES (estrutura_paredes) ====================
    const wallsReport = [];
    const wallMapByLevel = new Map();
    let wallsTotalLengthM = 0;
    let wallsGrossAreaM2 = 0;
    let wallsOpeningsAreaM2 = 0;
    let wallsNetAreaM2 = 0;
    let paintableWallFacesM2 = 0;
    const paintableWallIds = [];

    const projectSystem = archModel.metadata && archModel.metadata.constructionSystem;

    for (const lvl of levels) {
      const ents = lvl && lvl.entities ? lvl.entities : {};
      const lvlWalls = Array.isArray(ents.walls) ? ents.walls : [];
      const lvlOpenings = Array.isArray(ents.openings) ? ents.openings : [];
      const lvlWallIndex = new Map();
      for (const w of lvlWalls) {
        if (w && w.id) lvlWallIndex.set(w.id, w);
      }
      wallMapByLevel.set(lvl.id, lvlWallIndex);

      for (const wall of lvlWalls) {
        if (!wall || !wall.start || !wall.end) continue;
        const sysId = wall.constructionSystemId || projectSystem || 'alvenaria';
        const hasExplicitAssembly = Boolean(wall.assemblyId && (!assemblyEngine || assemblyEngine.has(wall.assemblyId)));
        let assemblyId = wall.assemblyId || null;
        if (assemblyId && assemblyEngine && !assemblyEngine.has(assemblyId)) {
          missingDataSet.add(`Composição "${assemblyId}" não registrada para parede ${wall.id}; usado padrão de "${sysId}".`);
          assemblyId = null;
        }
        if (!assemblyId) {
          assemblyId = assemblyEngine && typeof assemblyEngine.getDefaultAssemblyForSystem === 'function'
            ? assemblyEngine.getDefaultAssemblyForSystem(sysId)
            : 'wall-masonry-ceramic';
        }
        const assembly = assemblyEngine
          ? assemblyEngine.resolveAssembly(assemblyId, wall.assemblyParams || {})
          : { assemblyId, name: assemblyId, constructionSystemId: sysId, computedThicknessM: wall.thickness || 0.15, params: {}, layers: [] };

        const wq = calculateWallQuantities(
          Object.assign({}, wall, { specificationSource: hasExplicitAssembly ? 'explicit' : 'inferred_hypothesis' }),
          lvlOpenings,
          assembly,
          componentRegistry
        );
        for (const md of wq.missingData || []) missingDataSet.add(md);

        wallsReport.push({
          ...wq,
          levelId: lvl.id,
          constructionSystemId: sysId,
          specificationSource: hasExplicitAssembly ? 'explicit' : 'inferred_hypothesis',
        });

        wallsTotalLengthM += wq.geometry.lengthM;
        wallsGrossAreaM2 += wq.geometry.grossAreaM2;
        wallsOpeningsAreaM2 += wq.geometry.openingsAreaM2;
        wallsNetAreaM2 += wq.geometry.netAreaM2;

        if (wq.geometry.netAreaM2 > 0) {
          if (assembly.assemblyId === 'wall-container-40hc') {
            if (!assembly.params || assembly.params.includeDrywallInner !== false) {
              paintableWallFacesM2 += wq.geometry.netAreaM2;
              paintableWallIds.push(wall.id);
            }
          } else {
            paintableWallFacesM2 += wq.geometry.netAreaM2 * 2;
            paintableWallIds.push(wall.id);
          }
        }

        for (const item of wq.items) {
          const comp = getComp(item.componentId);
          addConsolidated({
            itemKey: `estrutura_paredes:${item.componentId}`,
            componentId: item.componentId,
            stageId: 'estrutura_paredes',
            name: item.name,
            category: item.category || (comp && comp.category) || 'alvenaria',
            unit: item.unit,
            commercialUnit: item.commercialUnit || (comp && comp.commercialUnit) || item.unit,
            commercialPackSize: item.commercialPackSize || (comp && comp.commercialPackSize) || 1,
            grossQuantity: item.grossQuantity,
            finalQuantity: item.finalQuantity,
            estimatedWeightKg: item.estimatedWeightKg,
            sourceEntities: [wall.id],
            spec: assembly.name,
          });
        }
      }
    }

    // ==================== 2. ESQUADRIAS (esquadrias) ====================
    const openingsReport = [];
    let doorsCount = 0;
    let windowsCount = 0;
    let openingsTotalAreaM2 = 0;
    const doorSpecsByComp = new Map();
    const windowSizes = [];

    for (const lvl of levels) {
      const ents = lvl && lvl.entities ? lvl.entities : {};
      const lvlOpenings = Array.isArray(ents.openings) ? ents.openings : [];
      const lvlWallIndex = wallMapByLevel.get(lvl.id) || new Map();

      for (const op of lvlOpenings) {
        if (!op) continue;
        const w = Math.max(0, Number(op.width) || 0);
        const h = Math.max(0, Number(op.height) || 0);
        const areaM2 = round2(w * h);
        openingsTotalAreaM2 += areaM2;
        const hostWall = op.hostWallId ? lvlWallIndex.get(op.hostWallId) : null;

        if (op.type === 'door') {
          doorsCount += 1;
          const external = isExternalDoor(op, hostWall);
          const compId = external ? 'esq-porta-externa' : 'esq-porta-interna';
          const comp = getComp(compId);
          const dimLabel = `${w.toFixed(2)}×${h.toFixed(2)} m`;
          if (!doorSpecsByComp.has(compId)) doorSpecsByComp.set(compId, []);
          doorSpecsByComp.get(compId).push(dimLabel);

          openingsReport.push({
            id: op.id,
            levelId: lvl.id,
            type: 'door',
            label: op.label || 'Porta',
            hostWallId: op.hostWallId || null,
            width: w,
            height: h,
            areaM2,
            isExternal: external,
            componentId: compId,
          });

          const kgPerUnit = comp && comp.mass && Number(comp.mass.kgPerUnit);
          addConsolidated({
            itemKey: `esquadrias:${compId}`,
            componentId: compId,
            stageId: 'esquadrias',
            name: comp ? comp.name : (external ? 'Porta Externa' : 'Porta Interna'),
            category: comp ? comp.category : 'portas_janelas',
            unit: 'un',
            commercialUnit: comp ? comp.commercialUnit : 'un',
            commercialPackSize: comp ? comp.commercialPackSize : 1,
            grossQuantity: 1,
            finalQuantity: 1,
            estimatedWeightKg: Number.isFinite(kgPerUnit) ? kgPerUnit : null,
            sourceEntities: [op.id],
            spec: dimLabel,
          });
        } else {
          windowsCount += 1;
          const compId = 'esq-janela-aluminio';
          const comp = getComp(compId);
          const dimLabel = `${w.toFixed(2)}×${h.toFixed(2)} m`;
          windowSizes.push(dimLabel);

          openingsReport.push({
            id: op.id,
            levelId: lvl.id,
            type: 'window',
            label: op.label || 'Janela',
            hostWallId: op.hostWallId || null,
            width: w,
            height: h,
            areaM2,
            isExternal: true,
            componentId: compId,
          });

          const kgPerM2 = comp && comp.mass && Number(comp.mass.kgPerM2);
          addConsolidated({
            itemKey: `esquadrias:${compId}`,
            componentId: compId,
            stageId: 'esquadrias',
            name: comp ? comp.name : 'Janela Alumínio com Vidro Temperado (m²)',
            category: comp ? comp.category : 'portas_janelas',
            unit: 'm²',
            commercialUnit: comp ? comp.commercialUnit : 'm²',
            commercialPackSize: comp ? comp.commercialPackSize : 1,
            grossQuantity: areaM2,
            finalQuantity: areaM2,
            estimatedWeightKg: Number.isFinite(kgPerM2) ? round2(areaM2 * kgPerM2) : null,
            sourceEntities: [op.id],
            spec: dimLabel,
          });
        }
      }
    }

    // ==================== 3. CÔMODOS & ACABAMENTOS (pisos_acabamentos) ====================
    const roomsReport = [];
    let totalFloorAreaM2 = 0;
    let internalAreaM2 = 0;
    let externalAreaM2 = 0;
    let totalPerimeterM = 0;
    let internalPerimeterM = 0;
    let internalRoomsCount = 0;
    let externalRoomsCount = 0;
    let ceramicFloorAreaM2 = 0;
    const ceramicRoomIds = [];
    const internalRoomIds = [];

    for (const lvl of levels) {
      const ents = lvl && lvl.entities ? lvl.entities : {};
      const lvlRooms = Array.isArray(ents.rooms) ? ents.rooms : [];

      for (const room of lvlRooms) {
        if (!room) continue;
        const polyMetrics =
          archModelApi && typeof archModelApi.computePolygonMetrics === 'function'
            ? archModelApi.computePolygonMetrics(room.boundary)
            : fallbackPolygonMetrics(room.boundary);
        const areaM2 = Number.isFinite(Number(room.floorArea)) && Number(room.floorArea) > 0
          ? round2(room.floorArea)
          : polyMetrics.floorArea;
        const perimeterM = Number.isFinite(Number(room.perimeter)) && Number(room.perimeter) > 0
          ? round2(room.perimeter)
          : polyMetrics.perimeter;
        const isExternal = inferRoomExternal(room);
        const floorMaterialId = String(room.floorMaterialId || 'porcelanato');
        const floorCompId = resolveFloorComponentId(floorMaterialId);

        totalFloorAreaM2 += areaM2;
        totalPerimeterM += perimeterM;
        if (isExternal) {
          externalRoomsCount += 1;
          externalAreaM2 += areaM2;
        } else {
          internalRoomsCount += 1;
          internalAreaM2 += areaM2;
          internalPerimeterM += perimeterM;
          internalRoomIds.push(room.id);
        }

        roomsReport.push({
          id: room.id,
          levelId: lvl.id,
          name: room.name || 'Ambiente',
          isExternal,
          floorAreaM2: areaM2,
          perimeterM,
          floorMaterialId,
          floorComponentId: floorCompId,
        });

        if (areaM2 > 0) {
          const floorComp = getComp(floorCompId);
          const wastePct = floorComp && Number.isFinite(floorComp.defaultWastePct) ? floorComp.defaultWastePct : 0.10;
          const finalFloorM2 = round2(areaM2 * (1 + wastePct));
          const kgPerM2 = floorComp && floorComp.mass && Number(floorComp.mass.kgPerM2);
          addConsolidated({
            itemKey: `pisos_acabamentos:${floorCompId}`,
            componentId: floorCompId,
            stageId: 'pisos_acabamentos',
            name: floorComp ? floorComp.name : floorCompId,
            category: floorComp ? floorComp.category : 'pisos_revestimentos',
            unit: floorComp ? floorComp.unit : 'm²',
            commercialUnit: floorComp ? floorComp.commercialUnit : 'm²',
            commercialPackSize: floorComp ? floorComp.commercialPackSize : 1,
            grossQuantity: areaM2,
            finalQuantity: finalFloorM2,
            estimatedWeightKg: Number.isFinite(kgPerM2) ? round2(areaM2 * kgPerM2) : null,
            sourceEntities: [room.id],
            spec: room.name || room.id,
          });

          if (floorCompId === 'piso-porcelanato' || floorCompId === 'piso-ceramica') {
            ceramicFloorAreaM2 += areaM2;
            ceramicRoomIds.push(room.id);
          }
        }
      }
    }

    if (ceramicFloorAreaM2 > 0) {
      const comp = getComp('argamassa-colante-ac2');
      const grossBags = round2((ceramicFloorAreaM2 * 5) / 20);
      const finalBags = round2(grossBags * 1.10);
      const kgPerBag = comp && comp.mass && Number(comp.mass.kgPerUnit) ? Number(comp.mass.kgPerUnit) : 20;
      addConsolidated({
        itemKey: 'pisos_acabamentos:argamassa-colante-ac2',
        componentId: 'argamassa-colante-ac2',
        stageId: 'pisos_acabamentos',
        name: comp ? comp.name : 'Argamassa Colante AC-II (saco 20 kg)',
        category: comp ? comp.category : 'pisos_revestimentos',
        unit: comp ? comp.unit : 'un',
        commercialUnit: comp ? comp.commercialUnit : 'saco 20 kg',
        commercialPackSize: comp ? comp.commercialPackSize : 1,
        grossQuantity: grossBags,
        finalQuantity: finalBags,
        estimatedWeightKg: round2(Math.ceil(finalBags) * kgPerBag),
        weightPerPurchaseUnitKg: kgPerBag,
        sourceEntities: ceramicRoomIds,
        specOverride: `${round2(ceramicFloorAreaM2)} m² porcelanato/cerâmica (~5 kg/m² + 10%)`,
      });
    }

    if (internalPerimeterM > 0) {
      const comp = getComp('rodape-generico');
      const grossM = round2(internalPerimeterM);
      const finalM = round2(grossM * 1.08);
      const kgPerM = comp && comp.mass && Number(comp.mass.kgPerM);
      addConsolidated({
        itemKey: 'pisos_acabamentos:rodape-generico',
        componentId: 'rodape-generico',
        stageId: 'pisos_acabamentos',
        name: comp ? comp.name : 'Rodapé Interno (barra 2,40 m)',
        category: comp ? comp.category : 'pisos_revestimentos',
        unit: comp ? comp.unit : 'm',
        commercialUnit: comp ? comp.commercialUnit : 'barra 2,40 m',
        commercialPackSize: comp ? comp.commercialPackSize : 2.4,
        grossQuantity: grossM,
        finalQuantity: finalM,
        estimatedWeightKg: Number.isFinite(kgPerM) ? round2(grossM * kgPerM) : null,
        sourceEntities: internalRoomIds,
        specOverride: `Perímetro interno ${grossM} m (${internalRoomsCount} ambiente(s) + 8%)`,
      });
    }

    if (internalAreaM2 > 0) {
      const comp = getComp('forro-gesso-acartonado');
      const grossM2 = round2(internalAreaM2);
      const finalM2 = round2(grossM2 * 1.05);
      const kgPerM2 = comp && comp.mass && Number(comp.mass.kgPerM2);
      addConsolidated({
        itemKey: 'pisos_acabamentos:forro-gesso-acartonado',
        componentId: 'forro-gesso-acartonado',
        stageId: 'pisos_acabamentos',
        name: comp ? comp.name : 'Forro de Gesso Acartonado (m²)',
        category: comp ? comp.category : 'drywall',
        unit: comp ? comp.unit : 'm²',
        commercialUnit: comp ? comp.commercialUnit : 'm²',
        commercialPackSize: comp ? comp.commercialPackSize : 1,
        grossQuantity: grossM2,
        finalQuantity: finalM2,
        estimatedWeightKg: Number.isFinite(kgPerM2) ? round2(grossM2 * kgPerM2) : null,
        sourceEntities: internalRoomIds,
        specOverride: `Área interna ${grossM2} m² (${internalRoomsCount} ambiente(s) + 5%)`,
      });
    }

    const paintAreaM2 = round2(paintableWallFacesM2 + internalAreaM2);
    if (paintAreaM2 > 0) {
      const comp = getComp('tinta-acrilica-fosca');
      const grossL = round2(paintAreaM2 * 0.20);
      const finalL = round2(grossL * 1.10);
      const packL = comp ? comp.commercialPackSize : 18;
      const kgPerCan = comp && comp.mass && Number(comp.mass.kgPerUnit) ? Number(comp.mass.kgPerUnit) : 24;
      const paintSources = paintableWallIds.concat(internalRoomIds);
      addConsolidated({
        itemKey: 'pisos_acabamentos:tinta-acrilica-fosca',
        componentId: 'tinta-acrilica-fosca',
        stageId: 'pisos_acabamentos',
        name: comp ? comp.name : 'Tinta Acrílica Fosca (lata 18 L)',
        category: comp ? comp.category : 'pintura_acabamento',
        unit: comp ? comp.unit : 'L',
        commercialUnit: comp ? comp.commercialUnit : 'lata 18 L',
        commercialPackSize: packL,
        grossQuantity: grossL,
        finalQuantity: finalL,
        estimatedWeightKg: round2(Math.ceil(finalL / packL) * kgPerCan),
        weightPerPurchaseUnitKg: kgPerCan,
        sourceEntities: paintSources,
        specOverride: `${paintAreaM2} m² paredes/tetos (2 demãos, ~0,20 L/m² + 10%)`,
      });
    }

    // ==================== 4. TERRENO E EXTERNOS (terreno) ====================
    let siteReport = null;
    let siteAreaM2 = 0;
    let sitePerimeterM = 0;

    if (hasSite) {
      const lot = archModel.site && archModel.site.lot ? archModel.site.lot : null;
      const setbacks =
        lot && archModelApi && typeof archModelApi.computeSetbacks === 'function'
          ? archModelApi.computeSetbacks(archModel)
          : null;
      let boundaryWallAreaM2 = 0;
      let wallHeightM = 0;

      if (lot) {
        siteAreaM2 = round2((Number(lot.width) || 0) * (Number(lot.length) || 0));
        sitePerimeterM = round2(2 * ((Number(lot.width) || 0) + (Number(lot.length) || 0)));
        wallHeightM = Number(lot.wallHeight) > 0 ? round2(lot.wallHeight) : 2.2;
        boundaryWallAreaM2 = round2(sitePerimeterM * wallHeightM);

        if (siteAreaM2 > 0) {
          const limpComp = getComp('site-limpeza-terreno');
          addConsolidated({
            itemKey: 'terreno:site-limpeza-terreno',
            componentId: 'site-limpeza-terreno',
            stageId: 'terreno',
            name: limpComp ? limpComp.name : 'Limpeza e Regularização de Terreno (m²)',
            category: limpComp ? limpComp.category : 'terreno_externo',
            unit: 'm²',
            commercialUnit: limpComp ? limpComp.commercialUnit : 'm²',
            commercialPackSize: 1,
            grossQuantity: siteAreaM2,
            finalQuantity: siteAreaM2,
            estimatedWeightKg: null,
            sourceEntities: ['site:lot'],
            specOverride: `Lote ${lot.width}×${lot.length} m (${siteAreaM2} m²)`,
          });
        }

        if (boundaryWallAreaM2 > 0) {
          const muroComp = getComp('site-muro-alvenaria');
          const wastePct = muroComp && Number.isFinite(muroComp.defaultWastePct) ? muroComp.defaultWastePct : 0.05;
          const finalWallM2 = round2(boundaryWallAreaM2 * (1 + wastePct));
          const kgPerM2 = muroComp && muroComp.mass && Number(muroComp.mass.kgPerM2);
          addConsolidated({
            itemKey: 'terreno:site-muro-alvenaria',
            componentId: 'site-muro-alvenaria',
            stageId: 'terreno',
            name: muroComp ? muroComp.name : 'Muro de Divisa em Alvenaria (m²)',
            category: muroComp ? muroComp.category : 'terreno_externo',
            unit: 'm²',
            commercialUnit: muroComp ? muroComp.commercialUnit : 'm²',
            commercialPackSize: 1,
            grossQuantity: boundaryWallAreaM2,
            finalQuantity: finalWallM2,
            estimatedWeightKg: Number.isFinite(kgPerM2) ? round2(boundaryWallAreaM2 * kgPerM2) : null,
            sourceEntities: ['site:lot_walls'],
            spec: `Perímetro ${sitePerimeterM} m × h ${wallHeightM} m`,
          });
        }
      }

      const elementsReport = [];
      for (const el of rawSiteElements) {
        if (!el) continue;
        const w = Math.max(0, Number(el.width) || 0);
        const l = Math.max(0, Number(el.length) || 0);
        const h = Number(el.height) > 0 ? Number(el.height) : 0;
        const compId = resolveSiteElementComponentId(el.type);
        const comp = getComp(compId);
        const isUnitBased = compId === 'site-torre-agua' || compId === 'site-fossa-septica';
        let qty = 0;
        let areaM2 = round2(w * l);
        if (isUnitBased) {
          qty = 1;
        } else if (el.type === 'wall_fence') {
          const wallLen = Math.max(w, l);
          const wallH = h > 0 ? h : 2.0;
          qty = round2(wallLen * wallH);
          areaM2 = qty;
        } else {
          qty = areaM2;
        }

        const wastePct = comp && Number.isFinite(comp.defaultWastePct) ? comp.defaultWastePct : 0;
        const finalQty = isUnitBased ? qty : round2(qty * (1 + wastePct));
        const unit = isUnitBased ? 'un' : 'm²';

        let estWeight = null;
        if (comp && comp.mass) {
          if (isUnitBased && Number.isFinite(Number(comp.mass.kgPerUnit))) {
            estWeight = round2(qty * Number(comp.mass.kgPerUnit));
          } else if (!isUnitBased && Number.isFinite(Number(comp.mass.kgPerM2))) {
            estWeight = round2(qty * Number(comp.mass.kgPerM2));
          }
        }

        elementsReport.push({
          id: el.id,
          type: el.type,
          label: el.label || el.type,
          width: w,
          length: l,
          height: h,
          areaM2,
          componentId: compId,
          quantity: qty,
          unit,
        });

        addConsolidated({
          itemKey: `terreno:${compId}`,
          componentId: compId,
          stageId: 'terreno',
          name: comp ? comp.name : (el.label || el.type),
          category: comp ? comp.category : 'terreno_externo',
          unit,
          commercialUnit: comp ? comp.commercialUnit : unit,
          commercialPackSize: comp ? comp.commercialPackSize : 1,
          grossQuantity: qty,
          finalQuantity: finalQty,
          estimatedWeightKg: estWeight,
          sourceEntities: [el.id || `site:${el.type}`],
          spec: isUnitBased ? (el.label || el.type) : `${el.label || el.type} (${w}×${l} m)`,
        });
      }

      siteReport = {
        lot: lot ? Object.assign({}, lot) : null,
        areaM2: siteAreaM2,
        perimeterM: sitePerimeterM,
        wallHeightM,
        boundaryWallAreaM2,
        setbacks,
        elements: elementsReport,
      };
    }

    // ==================== 5. MOBILIÁRIO (mobiliario) ====================
    const furnGroups = new Map();
    let furnitureCount = 0;

    for (const lvl of levels) {
      const ents = lvl && lvl.entities ? lvl.entities : {};
      const lvlFurn = Array.isArray(ents.furniture) ? ents.furniture : [];
      for (const f of lvlFurn) {
        if (!f) continue;
        furnitureCount += 1;
        const type = String(f.type || 'custom').trim();
        const label = String(f.label || type || 'Móvel').trim();
        const groupKey = `${type.toLowerCase()}::${label.toLowerCase()}`;
        const dims = f.dimensions || { w: 0.8, h: 0.8 };
        if (!furnGroups.has(groupKey)) {
          furnGroups.set(groupKey, {
            itemKey: `mobiliario:${slugify(`${type}_${label}`)}`,
            type,
            label,
            count: 0,
            dimensions: { w: round2(dims.w || 0), h: round2(dims.h || 0) },
            sourceEntities: [],
          });
        }
        const g = furnGroups.get(groupKey);
        g.count += 1;
        g.sourceEntities.push(f.id || `furn_${furnitureCount}`);
      }
    }

    const furnitureReport = [];
    const mobComp = getComp('mob-item-generico');
    for (const g of furnGroups.values()) {
      furnitureReport.push(g);
      addConsolidated({
        itemKey: g.itemKey,
        componentId: 'mob-item-generico',
        stageId: 'mobiliario',
        name: g.label,
        category: mobComp ? mobComp.category : 'mobiliario',
        unit: 'un',
        commercialUnit: 'un',
        commercialPackSize: 1,
        grossQuantity: g.count,
        finalQuantity: g.count,
        estimatedWeightKg: null,
        sourceEntities: g.sourceEntities,
        specOverride: `${g.type} · ${g.dimensions.w.toFixed(2)}×${g.dimensions.h.toFixed(2)} m`,
      });
    }

    // ==================== CONSOLIDAÇÃO FINAL ====================
    const items = [];
    for (const bucket of consolidated.values()) {
      const grossQuantity = round2(bucket.grossQuantity);
      const finalQuantity = round2(bucket.finalQuantity);
      const purchaseQuantity = computePurchaseQuantity(finalQuantity, bucket.unit, bucket.commercialPackSize);
      const sourceEntities = Array.from(bucket.sourceEntities);

      let estimatedWeightKg = bucket.estimatedWeightKg !== null ? round2(bucket.estimatedWeightKg) : null;
      if (bucket.weightPerPurchaseUnitKg !== null) {
        estimatedWeightKg = round2(purchaseQuantity * bucket.weightPerPurchaseUnitKg);
      }

      let spec = bucket.specOverride || '';
      if (!spec) {
        if (bucket.stageId === 'estrutura_paredes') {
          const asmSummary = bucket.specParts.slice(0, 2).join(', ') + (bucket.specParts.length > 2 ? '…' : '');
          spec = `${sourceEntities.length} parede(s) · ${asmSummary}`;
        } else if (bucket.stageId === 'esquadrias') {
          const preview = bucket.specParts.slice(0, 3).join(', ') + (bucket.specParts.length > 3 ? '…' : '');
          spec = `${sourceEntities.length} esquadria(s) (${preview})`;
        } else if (bucket.stageId === 'pisos_acabamentos') {
          const preview = bucket.specParts.slice(0, 3).join(', ') + (bucket.specParts.length > 3 ? '…' : '');
          spec = `${sourceEntities.length} ambiente(s): ${preview}`;
        } else {
          spec = bucket.specParts.slice(0, 3).join(' + ') + (bucket.specParts.length > 3 ? '…' : '');
        }
      }

      items.push({
        itemKey: bucket.itemKey,
        componentId: bucket.componentId,
        stageId: bucket.stageId,
        stageLabel: bucket.stageLabel,
        name: bucket.name,
        category: bucket.category,
        unit: bucket.unit,
        commercialUnit: bucket.commercialUnit,
        commercialPackSize: bucket.commercialPackSize,
        grossQuantity,
        finalQuantity,
        purchaseQuantity,
        estimatedWeightKg,
        sourceEntities,
        spec,
      });
    }

    items.sort((a, b) => {
      const sa = STAGE_ORDER[a.stageId] || 99;
      const sb = STAGE_ORDER[b.stageId] || 99;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    const totalEstimatedWeightKg = round2(
      items.reduce((sum, it) => sum + (Number(it.estimatedWeightKg) || 0), 0)
    );

    return {
      schemaVersion: SCHEMA_VERSION,
      projectId: archModel.id || null,
      projectName: String(archModel.name || ''),
      isEmpty: false,
      summary: {
        wallsCount: wallsReport.length,
        wallsTotalLengthM: round2(wallsTotalLengthM),
        wallsGrossAreaM2: round2(wallsGrossAreaM2),
        wallsOpeningsAreaM2: round2(wallsOpeningsAreaM2),
        wallsNetAreaM2: round2(wallsNetAreaM2),
        roomsCount: roomsReport.length,
        internalRoomsCount,
        externalRoomsCount,
        totalFloorAreaM2: round2(totalFloorAreaM2),
        internalAreaM2: round2(internalAreaM2),
        externalAreaM2: round2(externalAreaM2),
        totalPerimeterM: round2(totalPerimeterM),
        internalPerimeterM: round2(internalPerimeterM),
        openingsCount: openingsReport.length,
        doorsCount,
        windowsCount,
        openingsTotalAreaM2: round2(openingsTotalAreaM2),
        furnitureCount,
        hasSite,
        siteAreaM2: round2(siteAreaM2),
        sitePerimeterM: round2(sitePerimeterM),
        siteElementsCount: siteReport ? siteReport.elements.length : 0,
        totalEstimatedWeightKg,
        itemsCount: items.length,
      },
      walls: wallsReport,
      rooms: roomsReport,
      openings: openingsReport,
      furniture: furnitureReport,
      site: siteReport,
      items,
      missingData: Array.from(missingDataSet),
    };
  }

  return {
    SCHEMA_VERSION,
    STAGE_LABELS,
    calculateWallQuantities,
    calculateProjectQuantities,
  };
});
