(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let CasaComponentRegistry = null;
    let CasaAssemblyEngine = null;
    let CasaQuantityEngine = null;
    let CasaCostEngine = null;
    try { CasaComponentRegistry = require('./component-registry.js'); } catch (_) {}
    try { CasaAssemblyEngine = require('./assembly-engine.js'); } catch (_) {}
    try { CasaQuantityEngine = require('../engineering/quantity-engine.js'); } catch (_) {}
    try { CasaCostEngine = require('../engineering/cost-engine.js'); } catch (_) {}
    module.exports = factory(CasaComponentRegistry, CasaAssemblyEngine, CasaQuantityEngine, CasaCostEngine);
  } else {
    root.CasaMaterialIntelligence = factory(
      root.CasaComponentRegistry || null,
      root.CasaAssemblyEngine || null,
      root.CasaQuantityEngine || null,
      root.CasaCostEngine || null
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DefaultComponentRegistry, DefaultAssemblyEngine, DefaultQuantityEngine, DefaultCostEngine) {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';

  const PRIORITY_PROFILES = {
    equilibrado: {
      id: 'equilibrado',
      label: 'Equilibrado (Custo-Benefício Geral)',
      description: 'Equilibra custo total, desempenho térmico/acústico, durabilidade e alívio de carga na estrutura.',
      weights: { cost: 0.22, weight: 0.18, thermal: 0.20, acoustic: 0.15, durability: 0.15, ease: 0.10 },
    },
    baixo_peso: {
      id: 'baixo_peso',
      label: 'Menor Peso Estrutural',
      description: 'Prioriza baixo peso próprio para reduzir fundações, sapatas e estrutura metálica ou de madeira.',
      weights: { cost: 0.15, weight: 0.42, thermal: 0.13, acoustic: 0.10, durability: 0.10, ease: 0.10 },
    },
    conforto_termoacustico: {
      id: 'conforto_termoacustico',
      label: 'Conforto Térmico e Acústico',
      description: 'Prioriza redução de ganho térmico solar e atenuação de ruído de chuva/tráfego.',
      weights: { cost: 0.10, weight: 0.10, thermal: 0.35, acoustic: 0.30, durability: 0.10, ease: 0.05 },
    },
    menor_custo_inicial: {
      id: 'menor_custo_inicial',
      label: 'Menor Custo Inicial de Material',
      description: 'Prioriza desembolso imediato reduzido (cuidado: pode elevar custo estrutural ou de climatização).',
      weights: { cost: 0.50, weight: 0.15, thermal: 0.10, acoustic: 0.05, durability: 0.10, ease: 0.10 },
    },
  };

  const ROOFING_SOLUTIONS = [
    {
      id: 'telha_metalica',
      componentId: 'cob-telha-metalica-tp40',
      name: 'Telha Metálica Galvalume Trapezoidal (TP-40)',
      category: 'cobertura',
      costRangeBrlM2: { min: 45, max: 70, unit: 'R$/m²', note: 'Somente telha (sem terças/isolamento); estimativa BR 2026.' },
      fallbackWeightKgM2: 4.5,
      scores: { thermal: 2.5, acoustic: 2.0, durability: 8.0, ease: 8.5 },
      thermalPerformance: { score: 2.5, label: 'Baixo sem isolamento', detail: 'Alta condutividade; exige forro + manta térmica ou ventilação cruzada.' },
      acousticPerformance: { score: 2.0, label: 'Baixo sob chuva', detail: 'Ruído elevado sob chuva intensa caso instalada sem camada acústica/forro.' },
      durabilityYears: '25–40 anos (Galvalume AZ150 em zona não marítima)',
      maintenance: 'Baixa (reaperto periódico de parafusos e verificação de vedações EPDM a cada 5 anos).',
      installationComplexity: 'Baixa — peças leves, grande vão livre entre terças e execução rápida.',
      structureRequirement: 'Leve — reduz significativamente terças, tesouras e fundações.',
      pros: ['Mais leve (~4,5 kg/m²)', 'Vencimento de grandes vãos com baixa inclinação (>= 5%)', 'Montagem muito rápida'],
      cons: ['Desempenho térmico e acústico ruim sem manta/forro adicional', 'Risco de condensação sem barreira de vapor'],
      sources: ['ABNT NBR 14514 (Telhas de aço revestido)', 'Referência composições BR 2026'],
      assumptions: ['Chapa 0,43 mm Galvalume AZ150', 'Não considera estrutura metálica de apoio nem forro interno'],
      limitations: ['Em regiões litorâneas ou quentes, exige revestimento adicional ou upgrade para painel PIR.'],
    },
    {
      id: 'painel_termoacustico',
      componentId: 'cob-painel-termoacustico-pir',
      name: 'Painel Termoacústico (Telha Sanduíche PIR/PU 30 mm)',
      category: 'cobertura',
      costRangeBrlM2: { min: 130, max: 185, unit: 'R$/m²', note: 'Painel dupla face com núcleo isolante; estimativa BR 2026.' },
      fallbackWeightKgM2: 10.5,
      scores: { thermal: 9.2, acoustic: 7.8, durability: 8.8, ease: 8.2 },
      thermalPerformance: { score: 9.2, label: 'Excelente', detail: 'Núcleo PIR/PU 30 mm reduz drasticamente transmissão de calor solar (ideal para container/clima quente).' },
      acousticPerformance: { score: 7.8, label: 'Bom', detail: 'Amortecimento expressivo de ruído de impacto de chuva frente à telha simples.' },
      durabilityYears: '30–45 anos (chapa pré-pintada ou Galvalume com vedação contínua)',
      maintenance: 'Baixa — inspeção de rufos e selantes nos transpasses a cada 5 anos.',
      installationComplexity: 'Baixa a Média — painéis modulares rígidos; requer cuidado no içamento de peças longas.',
      structureRequirement: 'Leve a Moderada — dispensa subcobertura pesada mantendo estrutura esbelta.',
      pros: ['Melhor eficiência energética/térmica (economiza ar-condicionado)', 'Leve (~10,5 kg/m²)', 'Dispensa manta isolante separada', 'Inclinação baixa (>= 5%)'],
      cons: ['Maior investimento inicial por m²', 'Recortes em água furtada exigem funilaria cuidadosa'],
      sources: ['Catálogos técnicos painéis PIR/PUR Brasil', 'Referência mercado BR 2026'],
      assumptions: ['Núcleo PIR 30 mm entre chapas metálicas 0,43 mm'],
      limitations: ['Preço sofre variação regional com frete de painéis de grande comprimento.'],
    },
    {
      id: 'fibrocimento',
      componentId: 'cob-telha-fibrocimento-6mm',
      name: 'Telha Ondulada de Fibrocimento 6 mm (sem amianto)',
      category: 'cobertura',
      costRangeBrlM2: { min: 30, max: 48, unit: 'R$/m²', note: 'Somente telha 6 mm; estimativa BR 2026.' },
      fallbackWeightKgM2: 12.0,
      scores: { thermal: 4.5, acoustic: 5.5, durability: 6.5, ease: 7.5 },
      thermalPerformance: { score: 4.5, label: 'Moderado a Baixo', detail: 'Aquece menos que metal sem isolamento, mas requer forro/manta para conforto.' },
      acousticPerformance: { score: 5.5, label: 'Moderado', detail: 'Menor reverberação de chuva do que telha metálica simples.' },
      durabilityYears: '20–30 anos',
      maintenance: 'Média — limpeza de fungos/limo, pintura acrílica opcional e troca eventual de telhas trincadas por granizo/pisoteio.',
      installationComplexity: 'Baixa — corte simples e fixação tradicional, porém frágil ao pisoteio direto.',
      structureRequirement: 'Moderada — ~12 kg/m², exige apoios mais próximos que telha metálica (<= 1,69 m).',
      pros: ['Menor custo inicial de telha', 'Acústica sob chuva melhor que aço simples', 'Não oxida'],
      cons: ['Fragilidade mecânica (risco de trinca ao caminhar)', 'Estética simples e retenção de sujeira sem pintura'],
      sources: ['ABNT NBR 15210 (Telhas de fibrocimento CRFS)', 'Referência mercado BR 2026'],
      assumptions: ['Espessura 6 mm CRFS (sem amianto)'],
      limitations: ['Inclinação mínima 9%–15% exige cumeeira mais alta que solução metálica.'],
    },
    {
      id: 'telha_ceramica',
      componentId: 'cob-telha-ceramica-portuguesa',
      name: 'Telha Cerâmica Portuguesa / Romana',
      category: 'cobertura',
      costRangeBrlM2: { min: 55, max: 90, unit: 'R$/m²', note: 'Telha (~17 un/m²) + ripas; NÃO inclui caibros/tesouras reforçadas.' },
      fallbackWeightKgM2: 42.0,
      scores: { thermal: 7.2, acoustic: 7.5, durability: 8.5, ease: 4.5 },
      thermalPerformance: { score: 7.2, label: 'Bom (inércia térmica)', detail: 'Inércia térmica natural da cerâmica, especialmente com subcobertura ventilada.' },
      acousticPerformance: { score: 7.5, label: 'Bom', detail: 'Boa massa para atenuar chuva e ruído externo.' },
      durabilityYears: '40–60 anos (peças individuais substituíveis)',
      maintenance: 'Média — reposição ocasional de telhas deslocadas por vento e limpeza periódica.',
      installationComplexity: 'Média a Alta — requer carpintaria completa (terças, caibros, ripas) e inclinação >= 30%.',
      structureRequirement: 'Pesada (~42 kg/m² seca; >50 kg/m² saturada) — encarece fortemente madeiramento, vigas e sapatas.',
      pros: ['Longa vida útil e manutenção pontual fácil', 'Bom comportamento termoacústico natural', 'Estética tradicional'],
      cons: ['Peso elevado (~9× mais pesada que metálica e ~4× mais que PIR)', 'Exige inclinação >= 30% e estrutura pesada', 'Mão de obra mais lenta'],
      sources: ['ABNT NBR 15310 (Componentes cerâmicos — Telhas)', 'SINAPI / Referência BR 2026'],
      assumptions: ['17 telhas/m² sobre ripamento de madeira sem hidrofugante'],
      limitations: ['Custo final de obra frequentemente supera o do painel PIR ao somar madeiramento/aço reforçado e fundação.'],
    },
  ];

  const WALL_COMPARISON_META = [
    {
      id: 'wall-drywall-standard',
      name: 'Parede Drywall Estruturada (Perfis 70 mm + Lã Mineral)',
      category: 'parede',
      scores: { thermal: 7.6, acoustic: 7.8, durability: 7.5, ease: 9.2 },
      thermalPerformance: { score: 7.6, label: 'Bom (com lã mineral)', detail: 'Cavidade preenchida reduz trocas térmicas frente à alvenaria sem isolamento.' },
      acousticPerformance: { score: 7.8, label: 'Bom (sistema massa-mola-massa)', detail: 'Duas chapas separadas com lã mineral atingem boa isolação acústica com baixo peso.' },
      durabilityYears: '35–50 anos em áreas internas secas (ou RU em áreas úmidas)',
      maintenance: 'Baixa — fácil abertura e recomposição para reparos hidráulicos/elétricos.',
      installationComplexity: 'Baixa — obra seca, limpa, até 3× mais rápida que alvenaria.',
      structureRequirement: 'Muito leve (~20–25 kg/m²) — ideal para lajes leves, mezaninos e módulos container/steel frame.',
      pros: ['Baixíssimo peso próprio', 'Rapidez executiva e passagem limpa de instalações', 'Fácil manutenção'],
      cons: ['Uso restrito a paredes internas (não estrutural)', 'Requer buchas específicas para cargas suspensas'],
      sources: ['ABNT NBR 15758 (Sistemas construtivos em chapas de gesso)', 'ABNT NBR 15217 / NBR 14715'],
      assumptions: ['Montantes 70 mm @ 0,60 m, chapa ST 12,5 mm em cada face, lã de vidro 50 mm.'],
      limitations: ['Para fachadas externas ou impacto severo, usar Steel Frame com placa cimentícia ou Alvenaria.'],
    },
    {
      id: 'wall-masonry-ceramic',
      name: 'Alvenaria Bloco Cerâmico 14 cm + Reboco 2 Faces',
      category: 'parede',
      scores: { thermal: 6.5, acoustic: 7.4, durability: 9.2, ease: 5.0 },
      thermalPerformance: { score: 6.5, label: 'Moderado a Bom', detail: 'Boa inércia térmica em climas com amplitude diária, porém retém calor noturno sem sombreamento.' },
      acousticPerformance: { score: 7.4, label: 'Bom (por massa)', detail: 'Boa atenuação por densidade (~180–210 kg/m² rebocada).' },
      durabilityYears: '50+ anos com reboco e pintura íntegros',
      maintenance: 'Baixa — exige apenas repintura periódica; rasgos para elétrica/hidráulica geram entulho.',
      installationComplexity: 'Média a Alta — obra úmida com argamassa, chapisco, emboço/reboco e tempo de cura.',
      structureRequirement: 'Pesada (~190–220 kg/m²) — exige vigas baldrame e fundações dimensionadas para carga linear alta.',
      pros: ['Altíssima robustez mecânica e resistência a impactos', 'Aceita cargas pesadas sem reforço especial', 'Mão de obra amplamente disponível'],
      cons: ['Peso ~8× maior que drywall', 'Maior geração de resíduo e tempo de obra'],
      sources: ['ABNT NBR 15270 (Blocos cerâmicos)', 'Referência execução alvenaria BR'],
      assumptions: ['Bloco cerâmico 14×19×29 cm (16,5 un/m²) com argamassa e reboco 15 mm em 2 faces.'],
      limitations: ['Paredes internas sem função estrutural demandam baldrames ou reforço de laje.'],
    },
    {
      id: 'wall-steel-frame',
      name: 'Light Steel Frame (Montantes 90 mm + OSB + Placa Cimentícia)',
      category: 'parede',
      scores: { thermal: 8.6, acoustic: 8.2, durability: 8.8, ease: 7.4 },
      thermalPerformance: { score: 8.6, label: 'Muito Bom', detail: 'Cavidade contínua isolada com lã mineral reduz ponte térmica.' },
      acousticPerformance: { score: 8.2, label: 'Muito Bom', detail: 'Multicamada (cimentícia + OSB + lã + gesso) entrega excelente desempenho acústico.' },
      durabilityYears: '50+ anos (aço Z275 protegido com barreira de vapor e junta tratada)',
      maintenance: 'Baixa a Média — atenção às juntas flexíveis da placa cimentícia externa.',
      installationComplexity: 'Média — exige mão de obra especializada, prumo preciso e tratamento de juntas.',
      structureRequirement: 'Leve (~45–55 kg/m²) — estrutural com redução significativa de fundação.',
      pros: ['Uso estrutural e externo', 'Alto desempenho termoacústico', 'Precisão dimensional milimétrica'],
      cons: ['Mão de obra mais especializada', 'Exige rigor na impermeabilização e juntas externas'],
      sources: ['ABNT NBR 16970 (Light Steel Framing)', 'Referência mercado BR 2026'],
      assumptions: ['Montantes 90 mm @ 0,40 m, OSB 11 mm + cimentícia 10 mm externa + drywall ST interna + lã 50 mm.'],
      limitations: ['Custo de insumos secos sofre variação cambial/aço regional.'],
    },
    {
      id: 'wall-wood-frame',
      name: 'Wood Frame Pinus Autoclavado + Compensado + Lã Mineral',
      category: 'parede',
      scores: { thermal: 8.8, acoustic: 7.9, durability: 7.6, ease: 7.2 },
      thermalPerformance: { score: 8.8, label: 'Excelente', detail: 'Madeira possui baixíssima condutividade térmica, minimizando pontes térmicas.' },
      acousticPerformance: { score: 7.9, label: 'Bom', detail: 'Bom comportamento associado à lã mineral na cavidade.' },
      durabilityYears: '35–50 anos (madeira tratada CCA protegida contra umidade direta)',
      maintenance: 'Média — inspeção periódica de vedação externa e cupins em regiões úmidas.',
      installationComplexity: 'Média — carpintaria modulada e proteção contra umidade na base.',
      structureRequirement: 'Leve (~38–48 kg/m²) — baixa carga sobre sapatas.',
      pros: ['Baixíssima condutividade térmica', 'Pegada de carbono reduzida', 'Execução limpa'],
      cons: ['Sensível a falhas de estanqueidade em contato com solo', 'Menor padronização de fornecedores que alvenaria'],
      sources: ['ABNT NBR 16936 / SINAT Diretriz Wood Frame', 'Referência mercado BR 2026'],
      assumptions: ['Pontaletes pinus autoclavado @ 0,40 m, fechamento duplo compensado 15 mm, lã de vidro 50 mm.'],
      limitations: ['Exige impermeabilização rigorosa de baldrame/soleira e tratamento autoclavado certificado.'],
    },
  ];

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function normalizeScores(options) {
    const validCosts = options.map((o) => o.refCostPerM2).filter((v) => Number.isFinite(v) && v > 0);
    const minCost = validCosts.length ? Math.min(...validCosts) : 1;
    const maxCost = validCosts.length ? Math.max(...validCosts) : 1;

    const validWeights = options.map((o) => o.weightKgM2).filter((v) => Number.isFinite(v) && v > 0);
    const minW = validWeights.length ? Math.min(...validWeights) : 1;
    const maxW = validWeights.length ? Math.max(...validWeights) : 1;

    return options.map((o) => {
      const costScore = maxCost > minCost
        ? 10 - ((o.refCostPerM2 - minCost) / (maxCost - minCost)) * 7.5
        : 8;
      const weightScore = maxW > minW
        ? 10 - ((o.weightKgM2 - minW) / (maxW - minW)) * 8.0
        : 8;
      return Object.assign({}, o, {
        normalizedMetrics: {
          cost: round2(costScore),
          weight: round2(weightScore),
          thermal: o.scores.thermal,
          acoustic: o.scores.acoustic,
          durability: o.scores.durability,
          ease: o.scores.ease,
        },
      });
    });
  }

  function compareSolutions(purpose = 'cobertura', options = {}) {
    const safeOpts = options && typeof options === 'object' ? options : {};
    const key = String(purpose || 'cobertura').trim().toLowerCase();
    const cr = safeOpts.componentRegistry || (DefaultComponentRegistry ? new DefaultComponentRegistry.ComponentRegistry() : null);
    const areaM2 = Number(safeOpts.areaM2) > 0 ? Number(safeOpts.areaM2) : null;

    if (key === 'parede' || key === 'paredes' || key === 'wall') {
      const ae = safeOpts.assemblyEngine || (DefaultAssemblyEngine ? new DefaultAssemblyEngine.AssemblyEngine({ componentRegistry: cr }) : null);
      const len = Number(safeOpts.lengthM) > 0 ? Number(safeOpts.lengthM) : (areaM2 ? round2(areaM2 / 2.7) : 5.0);
      const height = Number(safeOpts.heightM) > 0 ? Number(safeOpts.heightM) : 2.7;
      const refWall = { id: 'compare_ref', start: { x: 0, y: 0 }, end: { x: len, y: 0 }, height };
      const customPrices = safeOpts.customPrices || {};

      const enriched = WALL_COMPARISON_META.map((meta) => {
        let weightKgM2 = 40;
        let refCostPerM2 = 120;
        let sampleTotalCost = null;
        let sampleWeightKg = null;
        let sampleNetAreaM2 = round2(len * height);

        if (ae && DefaultQuantityEngine && DefaultCostEngine && ae.has(meta.id)) {
          const resolved = ae.resolveAssembly(meta.id, {});
          const q = DefaultQuantityEngine.calculateWallQuantities(refWall, [], resolved, cr);
          const c = DefaultCostEngine.estimateWallCost(q, cr, { customPrices });
          weightKgM2 = q.weightPerM2Kg || 0;
          refCostPerM2 = c.costPerM2 || 0;
          sampleTotalCost = c.totalEstimatedCost;
          sampleWeightKg = q.totalWeightKg;
          sampleNetAreaM2 = q.geometry.netAreaM2;
        }

        return Object.assign({}, meta, {
          weightKgM2,
          refCostPerM2,
          costRangeBrlM2: {
            min: round2(refCostPerM2 * 0.85),
            max: round2(refCostPerM2 * 1.15),
            unit: 'R$/m² (Mat. + M.O. preliminar)',
            note: `Calculado para parede referência ${len.toFixed(2)}×${height.toFixed(2)} m (${sampleNetAreaM2.toFixed(2)} m²).`,
          },
          sampleCalculation: {
            areaM2: sampleNetAreaM2,
            estimatedWeightKg: sampleWeightKg,
            estimatedCostBrl: sampleTotalCost,
          },
        });
      });

      const normalized = normalizeScores(enriched);
      return {
        schemaVersion: SCHEMA_VERSION,
        purpose: 'parede',
        title: 'Comparativo de Soluções Construtivas — Paredes',
        areaReferenceM2: round2(len * height),
        methodologyNote: 'Quantitativos, peso/m² e custo/m² calculados diretamente pelos motores Assembly, Quantity e Cost para uma parede de referência.',
        options: normalized,
      };
    }

    // Default: Cobertura (telha metálica vs painel termoacústico vs fibrocimento vs cerâmica)
    const enrichedRoof = ROOFING_SOLUTIONS.map((sol) => {
      const comp = cr ? cr.get(sol.componentId) : null;
      const weightKgM2 = comp && comp.mass && Number.isFinite(Number(comp.mass.kgPerM2))
        ? Number(comp.mass.kgPerM2)
        : sol.fallbackWeightKgM2;
      const customPrice = safeOpts.customPrices && safeOpts.customPrices[sol.componentId];
      const refCostPerM2 = Number.isFinite(Number(customPrice))
        ? Number(customPrice)
        : (comp && comp.unitCost && Number.isFinite(Number(comp.unitCost.amount))
          ? Number(comp.unitCost.amount)
          : round2((sol.costRangeBrlM2.min + sol.costRangeBrlM2.max) / 2));

      return Object.assign({}, sol, {
        weightKgM2,
        refCostPerM2,
        priceType: Number.isFinite(Number(customPrice)) ? 'user_configured' : (comp?.unitCost?.priceType || 'reference_estimate'),
        sampleCalculation: areaM2 ? {
          areaM2: round2(areaM2),
          estimatedWeightKg: round2(areaM2 * weightKgM2),
          estimatedMaterialCostBrl: round2(areaM2 * refCostPerM2),
        } : null,
      });
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      purpose: 'cobertura',
      title: 'Comparativo de Soluções Construtivas — Coberturas',
      areaReferenceM2: areaM2,
      methodologyNote: 'Avaliação multicritério comparando custo de referência, peso próprio (carga estrutural), desempenho térmico/acústico, durabilidade e complexidade executiva.',
      options: normalizeScores(enrichedRoof),
    };
  }

  function recommendByPriority(purpose = 'cobertura', priorityOrWeights = 'equilibrado', options = {}) {
    const profile = typeof priorityOrWeights === 'string'
      ? (PRIORITY_PROFILES[priorityOrWeights] || PRIORITY_PROFILES.equilibrado)
      : { id: 'personalizado', label: 'Critérios personalizados', description: 'Pesos definidos na chamada.', weights: priorityOrWeights || PRIORITY_PROFILES.equilibrado.weights };

    const comp = compareSolutions(purpose, options);
    const w = profile.weights;
    const wSum = (w.cost || 0) + (w.weight || 0) + (w.thermal || 0) + (w.acoustic || 0) + (w.durability || 0) + (w.ease || 0) || 1;

    const ranked = comp.options
      .map((opt) => {
        const m = opt.normalizedMetrics;
        const raw =
          m.cost * (w.cost || 0) +
          m.weight * (w.weight || 0) +
          m.thermal * (w.thermal || 0) +
          m.acoustic * (w.acoustic || 0) +
          m.durability * (w.durability || 0) +
          m.ease * (w.ease || 0);
        const efficiencyScore = round2((raw / wSum) * 10);
        return Object.assign({}, opt, { efficiencyScore });
      })
      .sort((a, b) => b.efficiencyScore - a.efficiencyScore);

    const winner = ranked[0] || null;
    const rationale = winner
      ? `${winner.name} obteve maior índice (${winner.efficiencyScore}/100) para o perfil "${profile.label}", considerando equilíbrio entre desempenho, peso (${winner.weightKgM2} kg/m²) e custo de referência (R$ ${winner.refCostPerM2.toFixed(2)}/m²).`
      : 'Sem opções disponíveis para recomendação.';

    return Object.assign({}, comp, {
      priorityProfile: profile,
      rankedOptions: ranked,
      recommended: winner,
      rationale,
    });
  }

  return {
    SCHEMA_VERSION,
    PRIORITY_PROFILES,
    compareSolutions,
    recommendByPriority,
  };
});
