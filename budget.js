/**
 * Estimador de Custos Paramétrico (SINAPI/Mercado BR) para Casa Container + Terreno 50x10m
 *
 * BASE DE PREÇOS ATUALIZADA — Pontes e Lacerda / MT (interior), referência set/2026
 * ------------------------------------------------------------------------------
 * Container 40ft HC usado .... R$ 15.000/un — TUDO INCLUSO: compra + transporte até P&L
 *                            + descarregamento/posicionamento com munck
 *                            cenário alto: até R$ 18.000/un (negociação/setor do frete)
 *                            (o munck NÃO é item separado — já está nos 15 mil)
 * Cimento CP II-32 (50 kg) ... R$ 64,50/saco (faixa R$ 59,00–70,00 · média)
 *                            ref. SINAPI MT set/2026: R$ 55,00/saco (1,10/kg)
 *                            compras públicas MT: R$ 49,00/saco
 * Concreto fck 25 MPa em obra . R$ 757,80/m³ = cimento R$ 412,80 (6,4 sacos/m³)
 *                            + areia/brita/mão de obra R$ 345,09
 *                            ref. SINAPI MT 94965 (set/2026): R$ 697,09/m³ com cimento a R$ 55
 * Aço CA-50 armado ........... R$ 7,00/kg material (vergalhão 12,5mm 12m a R$ 75–86,50,
 *                            11,56 kg) + R$ 6,55/kg de corte/dobra/colocação
 *                            (Sinfra-MT 10/2026: R$ 13,55/kg) → total R$ 13,51/kg
 * Muro de alvenaria ........... R$ 300/m² pronto (bloco 14x19x39 R$ 5,95/un, ~13 un/m²,
 *                            + pilaretes + cinta + reboco; mercado R$ 160–420/m² em 2026)
 * Pintura interna ............. R$ 38/m² (SINAPI 95622 com material R$ 17,47/m² + M.O. R$ 14–30)
 * Esquadrias + vidro .......... R$ 900/m² (alumínio R$ 450–600/m² + temperado 6mm R$ 225,54/m²)
 * Caixa d'água 2.000 L ........ R$ 1.055–1.364 (Fortlev 2.000L) + torre + barrilete + instalação
 * Elétrica .................... QDC 24 disj. R$ 197–884 + DPS R$ 38 + IDR R$ 60–196
 *                            + cabo flex 2,5mm² R$ 74,99/100m e 6mm² R$ 116,75/100m
 *                            (material ~R$ 4.500) + instalação → R$ 16.200 mantida
 * Hidráulica ................. biodigestor 1.500L Fortlev R$ 2.574–2.987 (c/ sumidouro ~R$ 3.500)
 *                            + caixa de gordura 42L R$ 59,99 + ramais/CI + instalação → R$ 15.800 mantida
 * Pintura dos containers ..... epóxi R$ 69,44/l (18L) + PU R$ 350,66/3,6L (rendimento 30m²)
 *                            + jateamento Sa 2 R$ 6,44/m² (SICRO-SP abr/2026)
 * Grama ...................... R$ 12/m² (SINAPI 060386) · muda de árvore R$ 63,79–127,58/un (SINAPI 00000358)
 * Ripas (piso) ............... perfil U enrijecido Ue 127×50×20 R$ 192,01/6m + chapa MDF/compensado
 */
(function (root) {
  'use strict';

  const FINISH_MULTIPLIERS = {
    economico: { key: 'economico', label: 'Econômico (0,82×)', factor: 0.82 },
    medio: { key: 'medio', label: 'Padrão Médio (1,00×)', factor: 1.00 },
    alto: { key: 'alto', label: 'Alto Padrão (1,32×)', factor: 1.32 },
  };

  // Base de preços regional (Pontes e Lacerda/MT · set/2026).
  // A "version" controla a migração: preço customizado salvo antes da reprecificação é descartado,
  // senão ele continuaria vencendo o padrão novo e a tela mostraria valor antigo (ex.: container 20.000).
  const PRICE_BASE = {
    regiao: 'Pontes e Lacerda/MT',
    ref: 'set/2026',
    version: 'mt-2026-09c',
    rebasedKeys: [
      'container_40hc',
      'frete_munck',
      'cimento_cp2_saco50',
      'concreto_fck25_sem_cimento',
      'aco_ca50',
      'muro_alvenaria',
      'torre_caixa_agua',
      'esquadrias_vidro',
      'pisos_revest',
      'pintura_interna',
    ],
  };

  // Preços unitários de referência editáveis pelo usuário (em R$)
  const DEFAULT_PRICES = {
    limpeza_terreno: 6.50,         // m²
    muro_alvenaria: 300.00,        // m² pronto (bloco 14x19x39 + pilar + cinta + reboco) · mercado R$ 160–420/m²
    portao_correr: 6800.00,        // vb (4,40m + trilho + motor)
    escavacao_sapata: 85.00,       // m³
    cimento_cp2_saco50: 64.50,    // un (saco 50 kg · CP II-32 · faixa 59–70 em MT/2026)
    // Concreto fck 25 MPa feito em obra (betoneira): material SEM cimento (areia + brita + outros)
    // = SINAPI MT 94965 (R$ 605,63 de material − R$ 352,00 de cimento) · mão de obra à parte (R$ 91,46/m³)
    concreto_fck25_sem_cimento: 253.63, // m³ (material: areia + brita, SEM cimento)
    aco_ca50: 7.00,                // kg de material (vergalhão CA-50) · M.O. entra por labourRatio
    chapas_ancoragem: 240.00,      // un (chapa 200x200 + chumbadores)
    piso_painel_wall: 490.00,      // m² (vigas Ue 127×50×20 R$ 192,01/6m + ripas + placa 40mm)
    piso_steel_deck: 610.00,       // m² (MF50 R$ 129,60–167,91/m² + vigas W150 + concreto 10 cm)
    piso_radier: 360.00,           // m² (mureta + aterro + radier)
    garagem_estrutura: 1150.00,    // m² (piso + pilares + cobertura)
    paver_acesso: 145.00,          // m²
    container_40hc: 15000.00,      // un (40ft HC usado · compra + frete até P&L + içamento munck, TUDO INCLUSO)
    pintura_pu_container: 4800.00, // un (jateamento Sa 2 R$ 6,44/m² + fundo epóxi R$ 69,44/l + PU R$ 350,66/3,6L · ~85 m² de fachada)
    cortes_requadros: 5500.00,     // vb (corte + metalon estrutural)
    // Estrutura leve (380 kg no módulo, vão 3,50 m) + telha sanduíche EPS 50 mm + solda/montagem
    // material R$ 229/m² (320 kg a R$ 12,50) + telha R$ 130/m² + M.O. R$ 151/m²
    steel_frame_telhado: 510.00,   // m² (3 tesouras Warren alt. 0,45 m + telha sanduíche EPS 50 mm + montagem)
    sf_autoportante: 2800.00,      // vb (3 pilares borda dir. + 2 sapatinhas + placa provisória)
    sobretelhado_containers: 295.00,// m² (sobre-telhado ventilado sobre containers)
    varanda_coberta: 740.00,       // m² (deck madeira + pilares + cobertura)
    pergola_madeira: 420.00,       // m²
    isolamento_drywall: 185.00,    // m² (lã de rocha + placas ST/RU)
    torre_caixa_agua: 4200.00,     // vb (torre metálica 4,5m + caixa 2.000L Fortlev ~R$ 1.200 + barrilete Ø32mm + instalação)
    hidraulica_fossa: 15800.00,    // vb (biodigestor 1.500L Fortlev R$ 2.574–2.987 + sumidouro + CG 42L + ramais/CI + instalação)
    eletrica_qdc: 16200.00,        // vb (QDC 24 DIN R$ 197–884 + DPS R$ 38 + IDR R$ 60–196 + cabo flex 2,5/6mm² + fiação e instalação)
    automacao_residencial: 11800.00,// vb (Hub Zigbee/Matter, Wi-Fi 6, cenas, fechadura, 4 câmeras PoE)
    esquadrias_vidro: 900.00,      // m² (portas/janelas alumínio R$ 450–600/m² + vidro temperado 6mm R$ 225,54/m² + instalação)
    pisos_revest: 155.00,          // m² (vinílico click R$ 46,90–129,90 ou porcelanato autocolante R$ 103–159 + argamassa/M.O.)
    loucas_metais_box: 11200.00,   // vb (2 banhos completos + WC separado)
    pintura_interna: 38.00,        // m² (massa corrida + tinta + M.O. · SINAPI 95622 com material R$ 17,47/m²)
    marcenaria_basica: 24500.00,   // vb (cozinha, closet, bancada dupla)
    divisoria_vidro: 780.00,       // m² (divisória drywall 1,20 m + vidro 1,00 m do Escritório)
    porta_madeira_ti: 1250.00,     // un (porta de madeira maciça opaca 0,90×2,10 da Sala de TI)
    sala_ti_equip: 9800.00,        // vb (rack 19" + nobreak + switch PoE + split 9k da Sala de TI)
    paisagismo_iluminacao: 6800.00,// vb (grama R$ 12/m² + muda de árvore R$ 63,79–127,58/un + LEDs + cascata)
    mao_obra_percent: 0.32,        // fração estimada sobre serviços não-fornecidos instalados
  };

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function computeBudget(layout, footings, options) {
    const opts = Object.assign(
      {
        floorSystem: 'painel_wall',
        finishLevel: 'medio',
        includeWalls: true,
        includeGarage: true,
        includeLabor: true,
        includeFurniture: true,
        includeAutomation: true,
        customPrices: {},
      },
      options || {}
    );

    const prices = Object.assign({}, DEFAULT_PRICES, opts.customPrices || {});
    const finishFactor = (FINISH_MULTIPLIERS[opts.finishLevel] || FINISH_MULTIPLIERS.medio).factor;
    const L = layout.constants.LOT;

    const items = [];
    const add = (id, stage, label, unit, qty, priceKey, optsItem) => {
      const o = optsItem || {};
      if (o.enabled === false) return;
      const unitPrice = Number(prices[priceKey]) || 0;
      const mult = o.applyFinish ? finishFactor : 1;
      const materialVal = round2(qty * unitPrice * mult * (o.laborIncludedInUnit ? 0.68 : 1));
      // laborRatio 0 é válido (ex.: container é produto, sem mão de obra embutida) — não cair no padrão 0,25
      const laborRatio = o.laborIncludedInUnit ? 0.32 : (o.laborRatio !== undefined ? o.laborRatio : 0.25);
      const laborVal = opts.includeLabor ? round2(qty * unitPrice * mult * laborRatio) : 0;
      const total = round2(materialVal + laborVal);

      items.push({
        id,
        stage,
        label,
        unit,
        qty: round2(qty),
        priceKey,
        unitPrice: round2(unitPrice),
        finishMult: mult,
        materialVal,
        laborVal,
        total,
      });
    };

    // Etapa 1: Terreno, Muros & Portão
    add('b_limpeza', 1, 'Limpeza e locação do terreno (10×50 m)', 'm²', L.AREA, 'limpeza_terreno', { laborIncludedInUnit: true });
    const wallPerimeter = 2 * L.L + 2 * L.W - L.GATE.width; // ~115.6 m
    const wallArea = round2(wallPerimeter * L.WALL_H);
    add('b_muros', 1, 'Muros de alvenaria (laterais, fundos e frente)', 'm²', wallArea, 'muro_alvenaria', {
      enabled: opts.includeWalls,
      laborIncludedInUnit: true,
    });
    add('b_portao', 1, 'Portão de correr único (4,40 m) + trilho + motor', 'vb', 1, 'portao_correr', {
      enabled: opts.includeWalls,
      laborIncludedInUnit: true,
    });

    // Etapa 2: 6 Sapatas Container 1 (Esquerdo) + 2 apoios SF
    add('b_escav1', 2, 'Escavação das 6 sapatas do Container 1 (Esquerdo)', 'm³', footings.totals.excavationPhase2M3, 'escavacao_sapata', { laborIncludedInUnit: true });
    add('b_cimento1', 2, 'Cimento CP II-32 (saco 50 kg · 6,4 sacos/m³) — 6 sapatas C1 + pilares', 'un', round2(footings.totals.concretePhase2M3 * 6.4), 'cimento_cp2_saco50', { laborRatio: 0.0 });
    add('b_concreto1', 2, 'Concreto fck 25 MPa feito em obra (betoneira: areia + brita + mão de obra, sem cimento)', 'm³', footings.totals.concretePhase2M3, 'concreto_fck25_sem_cimento', { laborRatio: 0.3606 });
    add('b_aco1', 2, 'Aço CA-50 armado (6 sapatas C1)', 'kg', footings.totals.rebarPhase2Kg, 'aco_ca50', { laborRatio: 0.93 });
    add('b_chapas1', 2, 'Chapas metálicas 200×200 mm + chumbadores (C1)', 'un', 6, 'chapas_ancoragem', { laborRatio: 0.15 });

    // Etapa 3: 1º Container (Esquerdo — Suíte & Escritório)
    add('b_cont1', 3, '1× Container Marítimo 40ft High Cube (Esquerdo · Suíte/Escritório)', 'un', 1, 'container_40hc', { laborRatio: 0.0 });
    add('b_pint_cont1', 3, 'Jateamento, fundo epóxi e pintura PU (Container 1)', 'un', 1, 'pintura_pu_container', { laborIncludedInUnit: true });

    // Etapa 4: Piso Central + Steel Frame Auto-Portante (antes do Container 2)
    const floorKeyMap = {
      painel_wall: ['Piso Central: Vigas Metálicas + Painel Wall 40 mm', 'piso_painel_wall'],
      steel_deck: ['Piso Central: Steel Deck MF-50 + Concreto 10 cm', 'piso_steel_deck'],
      radier: ['Piso Central: Radier 12 cm sobre Aterro Compactado', 'piso_radier'],
    };
    const fl = floorKeyMap[opts.floorSystem] || floorKeyMap.painel_wall;
    add('b_piso_sf', 4, fl[0], 'm²', 17.50, fl[1], { laborIncludedInUnit: true });
    add('b_telhado_sf', 4, 'Esqueleto Light Steel Framing (5,00×3,50 m) · 4 pórticos + telha EPS 50 mm', 'm²', layout.summary.steelArea, 'steel_frame_telhado', { laborIncludedInUnit: true });
    add('b_sf_autoport', 4, 'Sistema Auto-Portante SF (3 pilares borda dir. + 2 apoios + painel provisório)', 'vb', 1, 'sf_autoportante', { laborIncludedInUnit: true });

    // Etapa 5: +6 Sapatas Container 2 (Direito) + 4 Varanda
    add('b_escav2', 5, 'Escavação das +6 sapatas do Container 2 (Direito) + Varanda', 'm³', footings.totals.excavationPhase5M3, 'escavacao_sapata', { laborIncludedInUnit: true });
    add('b_cimento2', 5, 'Cimento CP II-32 (saco 50 kg · 6,4 sacos/m³) — +6 sapatas C2 + 4 Varanda', 'un', round2(footings.totals.concretePhase5M3 * 6.4), 'cimento_cp2_saco50', { laborRatio: 0.0 });
    add('b_concreto2', 5, 'Concreto fck 25 MPa feito em obra (betoneira: areia + brita + mão de obra, sem cimento)', 'm³', footings.totals.concretePhase5M3, 'concreto_fck25_sem_cimento', { laborRatio: 0.3606 });
    add('b_aco2', 5, 'Aço CA-50 armado (+6 sapatas C2 + Varanda)', 'kg', footings.totals.rebarPhase5Kg, 'aco_ca50', { laborRatio: 0.93 });
    add('b_chapas2', 5, 'Chapas metálicas 200×200 mm + chumbadores (C2 + Varanda)', 'un', 10, 'chapas_ancoragem', { laborRatio: 0.15 });

    // Etapa 6: 2º Container (Direito — Cozinha & Visitas)
    add('b_cont2', 6, '1× Container Marítimo 40ft High Cube (Direito · Cozinha/Visitas)', 'un', 1, 'container_40hc', { laborRatio: 0.0 });
    add('b_pint_cont2', 6, 'Jateamento, fundo epóxi e pintura PU (Container 2)', 'un', 1, 'pintura_pu_container', { laborIncludedInUnit: true });

    // Etapa 7: Telhados, Varanda, Calçada Alta Pátio & Pérgola
    add('b_cortes', 7, 'Cortes estruturais e requadros em metalon nos 2 containers', 'vb', 1, 'cortes_requadros', { laborIncludedInUnit: true });
    add('b_sobretelhado', 7, 'Sobre-telhado termoacústico ventilado + Telhado diagonal', 'm²', layout.summary.containersArea, 'sobretelhado_containers', { laborIncludedInUnit: true });
    add('b_varanda', 7, 'Varanda Frontal Coberta + Recepção (3,50×1,00m) + Calçada Alta Pátio', 'm²', round2(layout.summary.deckArea + 3.50 + 8.50), 'varanda_coberta', { laborIncludedInUnit: true });
    add('b_pergola', 7, 'Pérgola em madeira tratada sobre o pátio', 'm²', 7.70, 'pergola_madeira', { laborIncludedInUnit: true });

    // Etapa 8: Drywall Integral, Recepção Fechada, Hidráulica, Elétrica & Automação
    const wallSurfaceM2 = 174; // paredes internas + forro dos dois containers + sala + despensa + recepção
    add('b_drywall', 8, 'Isolamento lã de rocha + Drywall interno integral (containers + Recepção)', 'm²', wallSurfaceM2, 'isolamento_drywall', { laborIncludedInUnit: true });
    // Divisória do Escritório em 2 gabinetes: drywall 1,20 m + vidro 1,00 m acima (1,44 m de largura)
    add('b_divisoria', 8, 'Divisória do Escritório (drywall 1,20 m + vidro 1,00 m acima)', 'm²', 2.88, 'divisoria_vidro', { laborIncludedInUnit: true });
    // Sala de TI / Home Lab: porta de madeira opaca (única saída) + equipamentos de TI e climatização
    add('b_porta_ti', 8, 'Porta de madeira maciça opaca da Sala de TI (saída única pro Pátio)', 'un', 1, 'porta_madeira_ti', { laborIncludedInUnit: true });
    add('b_sala_ti', 8, 'Sala de TI / Home Lab (rack 19", 4 servers, NAS, nobreak, switch PoE, split 9k)', 'vb', 1, 'sala_ti_equip', { laborIncludedInUnit: true });
    add('b_torre_agua', 8, 'Torre metálica (H=4,5m) + Caixa d’água 2.000 L + Barrilete Ø32mm', 'vb', 1, 'torre_caixa_agua', { laborIncludedInUnit: true });
    add('b_hidra', 8, 'Ramais água fria, espera Lavanderia fundão, esgoto, CG e Fossa Frontal', 'vb', 1, 'hidraulica_fossa', { laborIncludedInUnit: true });
    add('b_elet', 8, 'Elétrica NBR 5410: QDC 24 DIN, DPS/IDR e Equipotencialização', 'vb', 1, 'eletrica_qdc', { laborIncludedInUnit: true });
    add('b_automacao', 8, 'Automação Residencial (Hub, Wi-Fi 6, Cenas, Fechadura, 4 Câmeras)', 'vb', 1, 'automacao_residencial', {
      enabled: opts.includeAutomation,
      laborIncludedInUnit: true,
    });

    // Etapa 9: Esquadrias, Pisos, Banheiros & Pintura
    add('b_esquad', 9, 'Esquadrias alumínio + porta pivotante Recepção + fechamento lateral telhado', 'm²', 30.5, 'esquadrias_vidro', {
      applyFinish: true,
      laborIncludedInUnit: true,
    });
    add('b_pisos', 9, 'Pisos e revestimentos (vinílico/porcelanato/azulejo)', 'm²', layout.summary.coveredInternalArea, 'pisos_revest', {
      applyFinish: true,
      laborIncludedInUnit: true,
    });
    add('b_loucas', 9, 'Louças, metais, box walk-in suíte, bancada 1,44m e banho visitas', 'vb', 1, 'loucas_metais_box', {
      applyFinish: true,
      laborIncludedInUnit: true,
    });
    add('b_pint_int', 9, 'Massa corrida e pintura acrílica interna', 'm²', 165, 'pintura_interna', {
      applyFinish: true,
      laborIncludedInUnit: true,
    });

    // Etapa 10: Garagem Separada (pós-guindaste), Paver, Marcenaria & Paisagismo
    const garExcM3 = round2(footings.garageFootings.reduce((a, b) => a + b.excavationM3, 0));
    add('b_gar_escav', 10, 'Escavação das 6 sapatas da Garagem Separada', 'm³', garExcM3, 'escavacao_sapata', { enabled: opts.includeGarage, laborIncludedInUnit: true });
    add('b_gar_cim', 10, 'Cimento CP II-32 (saco 50 kg · 6,4 sacos/m³) — 6 sapatas Garagem', 'un', round2(footings.totals.concreteGarageM3 * 6.4), 'cimento_cp2_saco50', { enabled: opts.includeGarage, laborRatio: 0.0 });
    add('b_gar_conc', 10, 'Concreto fck 25 MPa feito em obra (betoneira: areia + brita + mão de obra, sem cimento)', 'm³', footings.totals.concreteGarageM3, 'concreto_fck25_sem_cimento', { enabled: opts.includeGarage, laborRatio: 0.3606 });
    add('b_gar_aco', 10, 'Aço CA-50 armado (6 sapatas Garagem)', 'kg', footings.totals.rebarGarageKg, 'aco_ca50', { enabled: opts.includeGarage, laborRatio: 0.93 });
    add('b_garagem', 10, 'Garagem separada (5,80 × 6,00 m · piso + pilares + cobertura)', 'm²', L.GARAGE.area, 'garagem_estrutura', {
      enabled: opts.includeGarage,
      laborIncludedInUnit: true,
    });
    add('b_paver', 10, 'Pavimentação em paver (acesso portão + passeio)', 'm²', opts.includeGarage ? 28 : 16, 'paver_acesso', {
      laborIncludedInUnit: true,
    });
    add('b_marcenaria', 10, 'Marcenaria: Ilha central cozinha (pia/cooktop/coifa), porta ripada madeira, closet e escritório', 'vb', 1, 'marcenaria_basica', {
      enabled: opts.includeFurniture,
      applyFinish: true,
      laborIncludedInUnit: true,
    });
    add('b_paisagismo', 10, 'Paisagismo, Passarela Direita, Cascata lateral d’água e LEDs', 'vb', 1, 'paisagismo_iluminacao', {
      applyFinish: true,
      laborIncludedInUnit: true,
    });

    // Agregar por etapa (1 a 10)
    const byStage = {};
    for (let s = 1; s <= 10; s++) {
      byStage[s] = { stage: s, material: 0, labor: 0, total: 0, items: [] };
    }
    let totalMaterial = 0;
    let totalLabor = 0;
    let grandTotal = 0;

    for (const it of items) {
      byStage[it.stage].material = round2(byStage[it.stage].material + it.materialVal);
      byStage[it.stage].labor = round2(byStage[it.stage].labor + it.laborVal);
      byStage[it.stage].total = round2(byStage[it.stage].total + it.total);
      byStage[it.stage].items.push(it);

      totalMaterial = round2(totalMaterial + it.materialVal);
      totalLabor = round2(totalLabor + it.laborVal);
      grandTotal = round2(grandTotal + it.total);
    }

    // Decomposição da etapa (3 maiores itens) — evita confundir "item" com "total da etapa"
    for (let s = 1; s <= 10; s++) {
      const top = byStage[s].items
        .slice()
        .sort((a, b) => b.total - a.total)
        .slice(0, 3);
      byStage[s].nota = top
        .map((i) => {
          const nome = i.label.replace(/\s*\(.*?\)\s*/g, ' ').trim();
          const val = 'R$ ' + i.total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          return nome.length > 40 ? nome.slice(0, 40) + '… ' + val : nome + ' ' + val;
        })
        .join('  ·  ');
    }

    const totalAreaForM2 = round2(layout.summary.coveredInternalArea + layout.summary.deckArea + (opts.includeGarage ? L.GARAGE.area : 0));

    return {
      options: opts,
      items,
      byStage,
      totalMaterial,
      totalLabor,
      grandTotal,
      costPerM2: totalAreaForM2 > 0 ? round2(grandTotal / totalAreaForM2) : 0,
      areaBaseM2: totalAreaForM2,
    };
  }

  function budgetToCsv(budget) {
    const header = ['Etapa', 'Item', 'Unidade', 'Quantidade', 'Preco_Unitario_BRL', 'Material_BRL', 'Mao_Obra_BRL', 'Total_BRL'];
    const lines = [header.join(';')];
    for (const it of budget.items) {
      lines.push([
        it.stage,
        `"${it.label.replace(/"/g, '""')}"`,
        it.unit,
        it.qty.toFixed(2).replace('.', ','),
        it.unitPrice.toFixed(2).replace('.', ','),
        it.materialVal.toFixed(2).replace('.', ','),
        it.laborVal.toFixed(2).replace('.', ','),
        it.total.toFixed(2).replace('.', ','),
      ].join(';'));
    }
    lines.push(['TOTAL', '"Total Geral Estimado"', '', '', '', budget.totalMaterial.toFixed(2).replace('.', ','), budget.totalLabor.toFixed(2).replace('.', ','), budget.grandTotal.toFixed(2).replace('.', ',')].join(';'));
    return lines.join('\n');
  }

  const api = {
    DEFAULT_PRICES,
    FINISH_MULTIPLIERS,
    PRICE_BASE,
    computeBudget,
    budgetToCsv,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaBudget = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
