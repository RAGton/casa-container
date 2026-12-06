/**
 * Modelo paramétrico da Casa Container (2x 40ft HC + Módulo Central Steel Frame)
 * Sistema de coordenadas em metros (Y cresce de cima/fundo para baixo/frente).
 * Largura total: 8.38 m (2.44 + 3.50 + 2.44)
 * Comprimento dos containers: 12.19 m (+ 2.00 m Deck frontal = 14.19 m)
 */
(function (root) {
  'use strict';

  const CONSTANTS = {
    CONTAINER_LEN: 12.19,
    CONTAINER_W: 2.44,
    CONTAINER_H: 2.90,
    PATIO_W: 3.50,
    TOTAL_W: 8.38,
    STEEL_FRAME_LEN: 5.00,
    PATIO_TOTAL_LEN: 7.19,
    PERGOLA_LEN: 2.20,
    RECEP_LEN: 1.00,
    DECK_LEN: 2.50,
    GARDEN_LEN: 1.15,
    ELEVATION_H: 0.50,
    OUTER_WALL: 0.10,
    INNER_WALL: 0.08,
    LOT: {
      W: 10.00,
      L: 50.00,
      AREA: 500.00,
      WALL_T: 0.18,
      WALL_H: 2.20,
      PILLAR_STEP: 3.50,
      GATE: { x0: 0.40, x1: 4.80, width: 4.40, trackX1: 9.20, y: 49.91, label: 'Portão de Correr Único (4,40 m)' },
      GARAGE: { x0: 0.20, x1: 6.00, y0: 38.50, y1: 44.50, w: 5.80, l: 6.00, area: 34.80, h: 2.80, label: 'Garagem Separada (2 vagas)' },
      HOUSE_X0: 0.32,
      HOUSE_Y0: 12.00,
      SIDEWALK_W: 1.20,
      RIGHT_WALKWAY: { x0: 8.72, x1: 9.82, y0: 12.00, y1: 26.69, clearW: 1.12, label: 'Passarela Lateral Paisagística' },
      RIGHT_CASCADE: { x0: 9.48, x1: 9.82, y0: 16.20, y1: 20.20, label: 'Cascata / Fonte Lateral' },
      WATER_TOWER: { x: 4.51, y: 10.25, localX: 4.19, localY: -1.75, capacityL: 2000, heightM: 4.50, label: "Torre Caixa d'Água 2.000 L" },
      METER: { x: 9.55, y: 49.60, label: 'Hidrômetro' },
      POWER_METER: { x: 9.62, y: 49.00, label: 'Padrão Energia 63A' },
      SEPTIC: { x0: 7.40, y0: 44.80, x1: 9.40, y1: 48.20, label: 'Fossa 1.500L + Filtro + Sumidouro (Frente)' },
      LAUNDRY_STUB: { x: 8.00, y: 2.00, localX: 7.68, localY: -10.00, label: 'Espera Lavanderia (Fundão)' },
    },
    MIN_ROOM_LEFT: {
      quarto: 2.70,
      banheiro: 2.20,
      closet: 1.50,
      escritorio: 2.40,
    },
    MIN_ROOM_RIGHT: {
      cozinha: 3.00,
      despensa: 1.10,
      ti: 1.50,
      banheiro: 1.50,
      visitas: 3.00,
    },
  };

  const DEFAULT_CONFIG = {
    // Lado esquerdo (de baixo para cima: Quarto -> Closet -> Banheiro Suíte -> Escritório Duplo)
    leftQuartoLen: 3.50,
    leftBanheiroLen: 2.80,
    leftClosetLen: 2.00,
    // Lado direito (de baixo para cima: Cozinha c/ Ilha -> Despensa -> Banheiro Social compacto -> Quarto de Visitas)
    rightCozinhaLen: 3.50,
    rightDespensaLen: 1.55,
    rightTiLen: 1.90,
    rightBanheiroLen: 1.80,
  };

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function clampConfig(raw) {
    const cfg = Object.assign({}, DEFAULT_CONFIG, raw || {});
    const L = CONSTANTS.CONTAINER_LEN;

    // Clamping esquerdo garantindo mínimo para Escritório Duplo
    let lQ = Math.max(CONSTANTS.MIN_ROOM_LEFT.quarto, Number(cfg.leftQuartoLen) || DEFAULT_CONFIG.leftQuartoLen);
    let lB = Math.max(CONSTANTS.MIN_ROOM_LEFT.banheiro, Number(cfg.leftBanheiroLen) || DEFAULT_CONFIG.leftBanheiroLen);
    let lC = Math.max(CONSTANTS.MIN_ROOM_LEFT.closet, Number(cfg.leftClosetLen) || DEFAULT_CONFIG.leftClosetLen);

    const maxLeftSum = L - CONSTANTS.MIN_ROOM_LEFT.escritorio;
    if (lQ + lB + lC > maxLeftSum) {
      const excess = lQ + lB + lC - maxLeftSum;
      const takeQ = Math.min(lQ - CONSTANTS.MIN_ROOM_LEFT.quarto, excess);
      lQ -= takeQ;
      const rem1 = excess - takeQ;
      const takeB = Math.min(lB - CONSTANTS.MIN_ROOM_LEFT.banheiro, rem1);
      lB -= takeB;
      const rem2 = rem1 - takeB;
      lC = Math.max(CONSTANTS.MIN_ROOM_LEFT.closet, lC - rem2);
    }

    // Clamping direito garantindo mínimo para Quarto de Visitas
    let rC = Math.max(CONSTANTS.MIN_ROOM_RIGHT.cozinha, Number(cfg.rightCozinhaLen) || DEFAULT_CONFIG.rightCozinhaLen);
    let rD = Math.max(CONSTANTS.MIN_ROOM_RIGHT.despensa, Number(cfg.rightDespensaLen) || DEFAULT_CONFIG.rightDespensaLen);
    let rT = Math.max(CONSTANTS.MIN_ROOM_RIGHT.ti, Number(cfg.rightTiLen) || DEFAULT_CONFIG.rightTiLen);
    let rB = Math.max(CONSTANTS.MIN_ROOM_RIGHT.banheiro, Number(cfg.rightBanheiroLen) || DEFAULT_CONFIG.rightBanheiroLen);

    const maxRightSum = L - CONSTANTS.MIN_ROOM_RIGHT.visitas;
    if (rC + rD + rT + rB > maxRightSum) {
      let excess = rC + rD + rT + rB - maxRightSum;
      const takeC = Math.min(rC - CONSTANTS.MIN_ROOM_RIGHT.cozinha, excess);
      rC -= takeC;
      excess -= takeC;
      const takeD = Math.min(rD - CONSTANTS.MIN_ROOM_RIGHT.despensa, excess);
      rD -= takeD;
      excess -= takeD;
      const takeT = Math.min(rT - CONSTANTS.MIN_ROOM_RIGHT.ti, excess);
      rT -= takeT;
      excess -= takeT;
      rB = Math.max(CONSTANTS.MIN_ROOM_RIGHT.banheiro, rB - excess);
    }

    return {
      leftQuartoLen: round2(lQ),
      leftBanheiroLen: round2(lB),
      leftClosetLen: round2(lC),
      rightCozinhaLen: round2(rC),
      rightDespensaLen: round2(rD),
      rightTiLen: round2(rT),
      rightBanheiroLen: round2(rB),
    };
  }

  function computeLayout(rawConfig) {
    const cfg = clampConfig(rawConfig);
    const C = CONSTANTS;
    const L = C.CONTAINER_LEN;
    const W = C.CONTAINER_W;
    const OW = C.OUTER_WALL;
    const IW = C.INNER_WALL;

    // Coordenadas X dos 3 blocos
    const leftX0 = 0;
    const leftX1 = W; // 2.44
    const leftInX0 = OW; // 0.10
    const leftInX1 = W - OW; // 2.34
    const leftNetW = round2(leftInX1 - leftInX0); // 2.24

    const midX0 = W; // 2.44
    const midX1 = W + C.PATIO_W; // 5.94

    const rightX0 = midX1; // 5.94
    const rightX1 = C.TOTAL_W; // 8.38
    const rightInX0 = rightX0 + OW; // 6.04
    const rightInX1 = rightX1 - OW; // 8.28
    const rightNetW = round2(rightInX1 - rightInX0); // 2.24

    // ================= LADO ESQUERDO =================
    // Ordem de baixo (12.19) para cima (0.00):
    // Quarto -> Closet -> Banheiro (WC + Pia + Banho) -> Escritório Duplo
    const lQuartoLen = cfg.leftQuartoLen;
    const lClosetLen = cfg.leftClosetLen;
    const lBanhoLen = cfg.leftBanheiroLen;
    const lEscritorioLen = round2(L - (lQuartoLen + lClosetLen + lBanhoLen));

    const lQuartoY1 = L; // 12.19
    const lQuartoY0 = round2(lQuartoY1 - lQuartoLen);
    const lClosetY1 = lQuartoY0;
    const lClosetY0 = round2(lClosetY1 - lClosetLen);
    const lBanhoY1 = lClosetY0;
    const lBanhoY0 = round2(lBanhoY1 - lBanhoLen);
    const lEscY1 = lBanhoY0;
    const lEscY0 = 0;
    const lEscMidY = round2((lEscY0 + lEscY1) / 2); // divisória dos 2 gabinetes
    const lEscPartitionX1 = round2(leftInX1 - 0.90); // drywall+vidro até aqui (depois: passagem de 0,90 m pro pátio)

    // Subdivisão ergonômica do Banheiro Suíte (2 cabines amplas à esquerda + corredor 0,80 m + bancada 1,44 m à direita):
    const wetSplitX = round2(leftInX0 + 0.98); // 1.08
    const banhoH = round2(lBanhoLen * 0.54); // ~1.51 m (Box walk-in espaçoso)
    const wcH = round2(lBanhoLen - banhoH); // ~1.29 m (Cabine WC privativa)

    const boxY0 = lBanhoY0;
    const boxY1 = round2(lBanhoY0 + banhoH);
    const wcY0 = boxY1;
    const wcY1 = lBanhoY1;
    const lavX0 = round2(leftInX1 - 0.48); // 1.86
    const lavY0 = round2(lBanhoY0 + 0.68);
    const lavY1 = round2(lBanhoY1 - 0.68);

    // ================= LADO DIREITO =================
    // Ordem de baixo (12.19) para cima (0.00):
    // Cozinha -> Despensa -> Banheiro Social -> Quarto de Visitas
    const rCozinhaLen = cfg.rightCozinhaLen;
    const rDespensaLen = cfg.rightDespensaLen;
    const rTiLen = cfg.rightTiLen;
    const rBanhoLen = cfg.rightBanheiroLen;
    const rVisitasLen = round2(L - (rCozinhaLen + rDespensaLen + rTiLen + rBanhoLen));

    const rCozY1 = L; // 12.19
    const rCozY0 = round2(rCozY1 - rCozinhaLen);
    const rDespY1 = rCozY0;
    const rDespY0 = round2(rDespY1 - rDespensaLen);
    const rTiY1 = rDespY0;
    const rTiY0 = round2(rTiY1 - rTiLen);
    const rBanhoY1 = rTiY0;
    const rBanhoY0 = round2(rBanhoY1 - rBanhoLen);
    const rVisitasY1 = rBanhoY0;
    const rVisitasY0 = 0;

    // ================= EIXO CENTRAL =================
    const steelY0 = round2(L - C.STEEL_FRAME_LEN); // 7.19
    const steelY1 = L; // 12.19
    const salaSplitY = round2(steelY0 + 2.45); // 9.64 (Sala Estar/Jantar 7.19..9.64 | Divisória Vidro | Sala TV 9.64..12.19)
    const patioY0 = C.PERGOLA_LEN; // 2.20
    const patioY1 = steelY0; // 7.19
    const pergolaY0 = 0;
    const pergolaY1 = C.PERGOLA_LEN; // 2.20
    const recepY0 = steelY1; // 12.19
    const recepY1 = round2(steelY1 + C.RECEP_LEN); // 13.19
    const recepWallX0 = round2(midX0 + 0.95); // 3.39 (0,95 m passagem esquerda)
    const recepWallX1 = round2(midX1 - 0.95); // 4.99 (0,95 m passagem direita)
    const recepDoorX0 = round2(midX0 + 1.20); // 3.64
    const recepDoorX1 = round2(midX1 - 1.20); // 4.74 (1,10 m porta central abrindo p/ fora)
    const deckY0 = L; // 12.19
    const deckY1 = round2(L + C.DECK_LEN); // 14.69
    const gardenY0 = deckY1;
    const gardenY1 = round2(deckY1 + C.GARDEN_LEN);

    const patioWalkway = {
      elev: C.ELEVATION_H,
      wings: [
        { id: 'pw_left', x0: midX0, y0: 1.40, x1: round2(midX0 + 0.90), y1: steelY0 },
        { id: 'pw_right', x0: round2(midX1 - 0.90), y0: 1.40, x1: midX1, y1: steelY0 },
        { id: 'pw_south', x0: midX0, y0: round2(steelY0 - 0.90), x1: midX1, y1: steelY0 },
      ],
      stairs: [
        { id: 'st_patio_main', x0: 3.44, x1: 4.94, yTop: round2(steelY0 - 0.90), yBottom: round2(steelY0 - 1.80), steps: 3 },
        { id: 'st_patio_left', x0: midX0, x1: round2(midX0 + 0.90), yTop: 1.40, yBottom: 0.50, steps: 3 },
        { id: 'st_patio_right', x0: round2(midX1 - 0.90), x1: midX1, yTop: 1.40, yBottom: 0.50, steps: 3 },
      ],
    };

    const rooms = [
      // Esquerda
      {
        id: 'escritorio_duplo',
        name: 'Escritório Duplo',
        shortName: 'Escritório Duplo',
        side: 'left',
        floor: 'wood',
        x0: leftX0,
        y0: lEscY0,
        x1: leftX1,
        y1: lEscY1,
        inX0: leftInX0,
        inY0: round2(lEscY0 + OW),
        inX1: leftInX1,
        inY1: round2(lEscY1 - IW / 2),
        length: lEscritorioLen,
        width: W,
        grossArea: round2(W * lEscritorioLen),
        netArea: round2(leftNetW * Math.max(0.1, lEscritorioLen - OW - IW / 2)),
        description: 'Sobra integral do container esquerdo convertida em estação dupla para 2 pessoas, com porta de vidro para o pátio/pérgola e acesso interno pelo corredor do banheiro.',
        features: ['2 estações de trabalho (3,00 m)', 'Acesso direto ao pátio/pérgola', 'Porta interna ligada ao corredor do banheiro'],
      },
      {
        id: 'banheiro_suite',
        name: 'Banheiro Suíte (Vaso Separado)',
        shortName: 'Banho Suíte',
        side: 'left',
        floor: 'tile',
        x0: leftX0,
        y0: lBanhoY0,
        x1: leftX1,
        y1: lBanhoY1,
        inX0: leftInX0,
        inY0: round2(lBanhoY0 + IW / 2),
        inX1: leftInX1,
        inY1: round2(lBanhoY1 - IW / 2),
        length: lBanhoLen,
        width: W,
        grossArea: round2(W * lBanhoLen),
        netArea: round2(leftNetW * Math.max(0.1, lBanhoLen - IW)),
        description: 'Banheiro suíte otimizado entre o Closet e o Escritório: Box walk-in amplo em vidro (esquerda), Cabine WC privativa fechada (esquerda), corredor reto livre de 0,80 m e bancada espelhada ampla (1,44 m) na parede oposta.',
        features: ['Box walk-in amplo em blindex', 'Cabine WC independente fechada', 'Bancada longa 1,44 m na parede direita'],
        subZones: [
          {
            id: 'banho_box',
            label: 'Box / Banho Walk-in',
            x0: leftInX0,
            y0: boxY0,
            x1: wetSplitX,
            y1: boxY1,
            area: round2((wetSplitX - leftInX0) * (boxY1 - boxY0)),
          },
          {
            id: 'lavatorio',
            label: 'Bancada / Lavatório',
            x0: lavX0,
            y0: lavY0,
            x1: leftInX1,
            y1: lavY1,
            area: round2((leftInX1 - lavX0) * (lavY1 - lavY0)),
          },
          {
            id: 'wc_cabine',
            label: 'Cabine Vaso (WC)',
            x0: leftInX0,
            y0: wcY0,
            x1: wetSplitX,
            y1: wcY1,
            area: round2((wetSplitX - leftInX0) * (wcY1 - wcY0)),
          },
        ],
      },
      {
        id: 'closet',
        name: 'Closet',
        shortName: 'Closet',
        side: 'left',
        floor: 'wood',
        x0: leftX0,
        y0: lClosetY0,
        x1: leftX1,
        y1: lClosetY1,
        inX0: leftInX0,
        inY0: round2(lClosetY0 + IW / 2),
        inX1: leftInX1,
        inY1: round2(lClosetY1 - IW / 2),
        length: lClosetLen,
        width: W,
        grossArea: round2(W * lClosetLen),
        netArea: round2(leftNetW * Math.max(0.1, lClosetLen - IW)),
        description: 'Closet passante aberto e funcional logo após o Quarto Suíte, com armário principal em madeira, módulo gaveteiro com espelho, pufe e corredor livre de 1,04 m até o Banheiro.',
        features: ['Armário aberto com cabideiro + gavetas', 'Gaveteiro / sapateira + espelho em L', 'Pufe central e corredor 1,04 m'],
      },
      {
        id: 'quarto_suite',
        name: 'Quarto (Suíte Principal)',
        shortName: 'Quarto',
        side: 'left',
        floor: 'wood',
        x0: leftX0,
        y0: lQuartoY0,
        x1: leftX1,
        y1: lQuartoY1,
        inX0: leftInX0,
        inY0: round2(lQuartoY0 + IW / 2),
        inX1: leftInX1,
        inY1: round2(lQuartoY1 - OW),
        length: lQuartoLen,
        width: W,
        grossArea: round2(W * lQuartoLen),
        netArea: round2(leftNetW * Math.max(0.1, lQuartoLen - OW - IW / 2)),
        description: 'Quarto principal próximo da sala de TV, com acesso direto à sala e passagem privativa para o Closet e Banheiro.',
        features: ['Cama Queen (1,58 × 1,98 m)', 'Porta para Sala de TV', 'Passagem direta p/ Closet'],
      },

      // Centro
      {
        id: 'pergola',
        name: 'Pérgola Aberta',
        shortName: 'Pérgola',
        side: 'center',
        floor: 'pergola',
        x0: midX0,
        y0: pergolaY0,
        x1: midX1,
        y1: pergolaY1,
        inX0: midX0,
        inY0: pergolaY0,
        inX1: midX1,
        inY1: pergolaY1,
        length: C.PERGOLA_LEN,
        width: C.PATIO_W,
        grossArea: round2(C.PATIO_W * C.PERGOLA_LEN),
        netArea: round2(C.PATIO_W * C.PERGOLA_LEN),
        description: 'Pérgola em madeira conectando o topo dos dois containers, filtrando o sol sobre o pátio.',
        features: ['Vigamento em madeira tratada', 'Vegetação trepadeira', 'Iluminação pendente noturna'],
      },
      {
        id: 'patio',
        name: 'Pátio Interno + Calçada Alta',
        shortName: 'Pátio Interno',
        side: 'center',
        floor: 'grass',
        x0: midX0,
        y0: patioY0,
        x1: midX1,
        y1: patioY1,
        inX0: midX0,
        inY0: patioY0,
        inX1: midX1,
        inY1: patioY1,
        length: round2(patioY1 - patioY0),
        width: C.PATIO_W,
        grossArea: round2(C.PATIO_W * (patioY1 - patioY0)),
        netArea: round2(C.PATIO_W * (patioY1 - patioY0)),
        description: 'Jardim central rebaixado (0,00 m) contornado por calçada alta em U (+0,50 m) no nível das portas do Escritório, Sala, Banho Social e Visitas, com escadinha de 3 degraus descendo para a árvore e gramado.',
        features: ['Calçada alta +0,50 m nas portas', 'Escadinha de 3 degraus p/ o jardim', 'Vão livre de 3,50 m + árvore focal'],
      },
      {
        id: 'sala',
        name: 'Sala de Estar & Sala de TV',
        shortName: 'Sala Estar / TV',
        side: 'center',
        floor: 'steel',
        x0: midX0,
        y0: steelY0,
        x1: midX1,
        y1: steelY1,
        inX0: midX0,
        inY0: round2(steelY0 + 0.08),
        inX1: midX1,
        inY1: round2(steelY1 - 0.08),
        length: C.STEEL_FRAME_LEN,
        width: C.PATIO_W,
        grossArea: round2(C.PATIO_W * C.STEEL_FRAME_LEN),
        netArea: round2(C.PATIO_W * C.STEEL_FRAME_LEN),
        description: 'Módulo central em Steel Frame (5,00 × 3,50 m) com acesso pelas duas passagens laterais da Recepção (0,95 m cada) e dividido por grande porta deslizante de madeira ripada com frestas: Sala de TV à frente e Sala de Estar/Jantar nos fundos.',
        features: ['2 acessos laterais vindos da Recepção', 'Porta ripada deslizante de madeira', 'Sala Estar: mesa + passagem aberta p/ Cozinha'],
      },
      {
        id: 'deck',
        name: 'Varanda Frontal Coberta',
        shortName: 'Varanda Coberta',
        side: 'center',
        floor: 'deck',
        x0: 0,
        y0: deckY0,
        x1: C.TOTAL_W,
        y1: deckY1,
        inX0: 0,
        inY0: deckY0,
        inX1: C.TOTAL_W,
        inY1: deckY1,
        length: C.DECK_LEN,
        width: C.TOTAL_W,
        grossArea: round2(C.TOTAL_W * C.DECK_LEN - round2(C.PATIO_W * C.RECEP_LEN)),
        netArea: round2(C.TOTAL_W * C.DECK_LEN - round2(C.PATIO_W * C.RECEP_LEN)),
        description: 'Varanda coberta frontal em deck de madeira (+0,50 m) envolvendo a Recepção frontal, com abas laterais de 2,50 m e 1,50 m livre à frente da porta principal.',
        features: ['17,45 m² livres (abas + hall frontal)', 'Cobertura em telha termoacústica', '4 pilares metálicos + escada central'],
      },
      {
        id: 'recepcao',
        name: 'Recepção / Hall de Entrada',
        shortName: 'Recepção',
        side: 'center',
        floor: 'steel',
        x0: midX0,
        y0: recepY0,
        x1: midX1,
        y1: recepY1,
        inX0: round2(midX0 + 0.06),
        inY0: round2(recepY0 + 0.06),
        inX1: round2(midX1 - 0.06),
        inY1: round2(recepY1 - 0.06),
        length: C.RECEP_LEN,
        width: C.PATIO_W,
        grossArea: round2(C.PATIO_W * C.RECEP_LEN),
        netArea: round2(C.PATIO_W * C.RECEP_LEN),
        description: 'Corredor de recepção em Steel Frame fechado total na varanda (3,50 × 1,00 m) sem vidros: apenas porta central (1,10 m) abrindo para fora, parede central fechada em drywall (1,60 m) com aparador e duas passagens laterais livres (0,95 m) para entrar na Sala de TV.',
        features: ['Paredes fechadas Steel Frame + Drywall', 'Apenas porta central abrindo p/ fora (1,10 m)', 'Entradas laterais 0,95 m p/ Sala de TV'],
      },

      // Direita
      {
        id: 'quarto_visitas',
        name: 'Quarto de Visitas',
        shortName: 'Quarto Visitas',
        side: 'right',
        floor: 'wood',
        x0: rightX0,
        y0: rVisitasY0,
        x1: rightX1,
        y1: rVisitasY1,
        inX0: rightInX0,
        inY0: round2(rVisitasY0 + OW),
        inX1: rightInX1,
        inY1: round2(rVisitasY1 - IW / 2),
        length: rVisitasLen,
        width: W,
        grossArea: round2(W * rVisitasLen),
        netArea: round2(rightNetW * Math.max(0.1, rVisitasLen - OW - IW / 2)),
        description: 'Quarto de hóspedes amplo no fundo direito com porta de vidro voltada para o pátio interno e guarda-roupa acústico.',
        features: ['Cama Queen + Poltrona de leitura', 'Vista direta para o pátio', 'Armário encostado no banheiro'],
      },
      {
        id: 'banheiro_visitas',
        name: 'Banheiro Social / Visitas',
        shortName: 'Banho Visitas',
        side: 'right',
        floor: 'tile',
        x0: rightX0,
        y0: rBanhoY0,
        x1: rightX1,
        y1: rBanhoY1,
        inX0: rightInX0,
        inY0: round2(rBanhoY0 + IW / 2),
        inX1: rightInX1,
        inY1: round2(rBanhoY1 - IW / 2),
        length: rBanhoLen,
        width: W,
        grossArea: round2(W * rBanhoLen),
        netArea: round2(rightNetW * Math.max(0.1, rBanhoLen - IW)),
        description: 'Banheiro social completo com acesso pela varanda/beiral lateral coberto do pátio.',
        features: ['Box blindex, vaso e bancada', 'Acesso protegido pelo beiral coberto', 'Ventilação direta externa'],
      },
      {
        id: 'sala_ti',
        name: 'Sala de TI / Home Lab',
        shortName: 'Sala de TI',
        side: 'right',
        floor: 'tile',
        x0: rightX0,
        y0: rTiY0,
        x1: rightX1,
        y1: rTiY1,
        inX0: rightInX0,
        inY0: round2(rTiY0 + IW / 2),
        inX1: rightInX1,
        inY1: round2(rTiY1 - IW / 2),
        length: rTiLen,
        width: W,
        grossArea: round2(W * rTiLen),
        netArea: round2(rightNetW * Math.max(0.1, rTiLen - IW)),
        description: 'Sala de TI dedicated e FECHADA para o home lab: rack 19\" com servidores/NAS, bancada de trabalho, bancada de reparos, roteador PoE, nobreak dedicado e ar-condicionado para manter a temperatura baixa o ano todo. A sala tem UMA única porta de madeira maciça opaca abrindo direto para o Pátio Interno — sem janelas e sem comunicação interna com Banheiro ou Despensa.',
        features: ['Rack 19" com ventilação e aterramento', 'Bancada de trabalho + bancada de reparos', 'Circuito C12 exclusivo (10 A) para rack e nobreak', 'Split 9.000 BTUs para controle térmico', 'Porta única de madeira opaca pro Pátio (sala fechada, sem janelas)'],
      },
      {
        id: 'despensa',
        name: 'Despensa de Alimentos',
        shortName: 'Despensa',
        side: 'right',
        floor: 'tile',
        x0: rightX0,
        y0: rDespY0,
        x1: rightX1,
        y1: rDespY1,
        inX0: rightInX0,
        inY0: round2(rDespY0 + IW / 2),
        inX1: rightInX1,
        inY1: round2(rDespY1 - IW / 2),
        length: rDespensaLen,
        width: W,
        grossArea: round2(W * rDespensaLen),
        netArea: round2(rightNetW * Math.max(0.1, rDespensaLen - IW)),
        description: 'Despensa fechada contígua à cozinha com porta de correr interna e prateleiras nos dois lados para mantimentos e eletros.',
        features: ['Porta de correr direta da cozinha', 'Prateleiras bilaterais (4 níveis)', 'Tomada exclusiva para freezer'],
      },
      {
        id: 'cozinha',
        name: 'Cozinha',
        shortName: 'Cozinha',
        side: 'right',
        floor: 'tile',
        x0: rightX0,
        y0: rCozY0,
        x1: rightX1,
        y1: rCozY1,
        inX0: rightInX0,
        inY0: round2(rCozY0 + IW / 2),
        inX1: rightInX1,
        inY1: round2(rCozY1 - OW),
        length: rCozinhaLen,
        width: W,
        grossArea: round2(W * rCozinhaLen),
        netArea: round2(rightNetW * Math.max(0.1, rCozinhaLen - OW - IW / 2)),
        description: 'Cozinha gourmet com ilha central (pia + cooktop + coifa suspensa), torre de fornos, passagem aberta para Sala de Estar/Jantar e acesso interno à Despensa.',
        features: ['Ilha central (Pia + Cooktop + Coifa)', 'Geladeira + Torre quente embutida', 'Passagem aberta p/ Sala + Despensa'],
      },
    ];

    // ================= PORTAS E ABERTURAS =================
    const rBanhoDoorY0 = round2(rBanhoY1 - 0.74);
    const rBanhoDoorCovered = true;

    // Passagem pequena aberta (sem porta) entre Sala de Estar/Jantar e Cozinha
    const cozPassY0 = round2(Math.max(rCozY0 + 0.14, salaSplitY - 1.05));
    const cozPassY1 = round2(Math.min(salaSplitY - 0.10, cozPassY0 + 0.95));
    const cozCounterY0 = round2(cozPassY1 + 0.14);
    const cozCounterY1 = round2(rCozY1 - 0.18);

    const suiteDoorY0 = round2(Math.max(lQuartoY0 + 0.10, salaSplitY - 0.88));

    const doors = [
      // Porta Sala de Estar -> Quarto Suíte
      {
        id: 'd_sala_suite',
        type: 'swing',
        x: leftX1,
        y0: suiteDoorY0,
        y1: round2(suiteDoorY0 + 0.78),
        orientation: 'vertical',
        swingDir: 'left-down',
      },
      // Grande porta deslizante de madeira com frestas separando Sala de TV e Sala de Estar
      {
        id: 'd_sala_divisoria',
        type: 'slatted_wood_sliding',
        x0: midX0,
        x1: midX1,
        doorX0: round2(midX0 + 0.20),
        doorX1: round2(midX1 - 0.20),
        y: salaSplitY,
        orientation: 'horizontal',
      },
      // Passagem Suíte -> Closet (porta de correr alinhada ao corredor reto)
      {
        id: 'd_suite_closet',
        type: 'pocket',
        x0: round2(wetSplitX + 0.08),
        x1: round2(lavX0 - 0.04),
        y: lQuartoY0,
        orientation: 'horizontal',
      },
      // Passagem Closet -> Banho Suíte (porta de correr alinhada ao corredor reto)
      {
        id: 'd_closet_banho',
        type: 'pocket',
        x0: round2(wetSplitX + 0.08),
        x1: round2(lavX0 - 0.04),
        y: lClosetY0,
        orientation: 'horizontal',
      },
      // Porta no corredor do Banheiro -> Escritório Duplo
      {
        id: 'd_banho_escritorio',
        type: 'swing',
        x0: round2(wetSplitX + 0.08),
        x1: round2(lavX0 - 0.04),
        y: lEscY1,
        orientation: 'horizontal',
        swingDir: 'up-left',
      },
      // Porta Cabine Vaso (WC) -> Corredor
      {
        id: 'd_wc_cabine',
        type: 'swing',
        x: wetSplitX,
        y0: round2(wcY0 + 0.25),
        y1: round2(Math.min(wcY1 - 0.12, wcY0 + 0.87)),
        orientation: 'vertical',
        swingDir: 'right-down',
      },
      // Porta de correr em blindex do Box Walk-in -> Corredor
      {
        id: 'd_box_cabine',
        type: 'sliding_glass',
        x: wetSplitX,
        y0: round2(boxY0 + 0.06),
        y1: round2(boxY1 - 0.06),
        orientation: 'vertical',
      },
      // Porta de vidro Escritório Duplo -> Pátio / Pérgola
      {
        id: 'd_escritorio_patio',
        type: 'sliding_glass',
        x: leftX1,
        y0: round2(Math.max(0.50, lEscY1 - 1.85)),
        y1: round2(Math.max(0.50, lEscY1 - 1.85) + 1.40),
        orientation: 'vertical',
      },
      // Recepção -> Varanda: porta central abrindo para fora (+Y)
      {
        id: 'd_recepcao_ext',
        type: 'swing',
        x0: recepDoorX0,
        x1: recepDoorX1,
        y: recepY1,
        orientation: 'horizontal',
        swingDir: 'down-right',
      },
      // Recepção -> Sala de TV: 2 passagens abertas laterais (esq./dir.) ao redor do painel central
      {
        id: 'd_recepcao_esq',
        type: 'open_pass',
        x0: midX0,
        x1: recepWallX0,
        y: steelY1,
        orientation: 'horizontal',
      },
      {
        id: 'd_recepcao_dir',
        type: 'open_pass',
        x0: recepWallX1,
        x1: midX1,
        y: steelY1,
        orientation: 'horizontal',
      },
      // Porta de correr vidro Sala -> Pátio Interno
      {
        id: 'd_sala_patio',
        type: 'sliding_glass',
        x0: round2(midX0 + 0.18),
        x1: round2(midX1 - 0.18),
        y: steelY0,
        orientation: 'horizontal',
      },
      // Passagem aberta Cozinha <-> Sala
      {
        id: 'd_cozinha_pass',
        type: 'open_pass',
        x: rightX0,
        y0: cozPassY0,
        y1: cozPassY1,
        orientation: 'vertical',
      },
      // Porta de correr Cozinha -> Despensa de Alimentos
      {
        id: 'd_coz_despensa',
        type: 'pocket',
        x0: round2(rightInX0 + 0.14),
        x1: round2(rightInX0 + 0.94),
        y: rCozY0,
        orientation: 'horizontal',
      },
      // Porta ÚNICA da Sala de TI (Home Lab): madeira maciça opaca, abrindo direto para o Pátio Interno
      // (sem porta interna p/ Banheiro ou Despensa, sem vidro e sem janela — sala fechada e climatizada)
      {
        id: 'd_ti_patio',
        type: 'wood_panel',
        x: rightX0,
        y0: round2(rTiY0 + 0.42),
        y1: round2(rTiY0 + 1.62),
        orientation: 'vertical',
        swingDir: 'left-down',
        label: 'Porta de Madeira (Sala de TI)',
      },
      // Porta Banheiro Visitas
      {
        id: 'd_banho_visitas',
        type: 'swing',
        x: rightX0,
        y0: rBanhoDoorY0,
        y1: round2(rBanhoDoorY0 + 0.66),
        orientation: 'vertical',
        swingDir: 'right-up',
        covered: rBanhoDoorCovered,
      },
      // Porta de vidro Quarto de Visitas -> Pátio
      {
        id: 'd_visitas_patio',
        type: 'sliding_glass',
        x: rightX0,
        y0: round2(Math.max(1.40, rVisitasY1 - 2.10)),
        y1: round2(Math.max(1.40, rVisitasY1 - 2.10) + 1.40),
        orientation: 'vertical',
      },
    ];

    const windows = [
      // Esquerda: Escritório frente pátio/fundo, Banho basculantes, Quarto frente + lateral
      { x0: 0.45, x1: 1.95, y: 0.05, orientation: 'horizontal' },
      { x: 0.05, y0: round2(boxY0 + 0.35), y1: round2(boxY0 + 0.95), orientation: 'vertical' },
      { x: 0.05, y0: round2(wcY0 + 0.32), y1: round2(wcY0 + 0.85), orientation: 'vertical' },
      { x: 0.05, y0: round2(lQuartoY0 + 0.90), y1: round2(lQuartoY0 + 2.20), orientation: 'vertical' },
      { x0: 0.48, x1: 1.96, y: 12.14, orientation: 'horizontal' },
      // Direita: Visitas fundo, Banho Social basculante, Despensa basculante, Cozinha frente + lateral
      { x0: 6.45, x1: 7.90, y: 0.05, orientation: 'horizontal' },
      { x: 8.33, y0: round2(rBanhoY0 + 0.30), y1: round2(rBanhoY0 + 0.85), orientation: 'vertical' },
      { x: 8.33, y0: round2(rDespY0 + 0.35), y1: round2(rDespY0 + 0.95), orientation: 'vertical' },
      { x: 8.33, y0: round2(rCozY0 + 1.15), y1: round2(rCozY0 + 2.65), orientation: 'vertical' },
      { x0: 6.18, x1: 7.42, y: 12.14, orientation: 'horizontal' },
    ];

    // ================= PAREDES =================
    // Paredes internas (divisórias) para 2D e 3D
    const interiorWalls = [
      // Esquerda: divisórias transversais (Escritório | Banheiro | Closet | Quarto)
      { x0: leftInX0, y0: lEscY1 - IW / 2, x1: leftInX1, y1: lEscY1 + IW / 2, role: 'partition', doorId: 'd_banho_escritorio' },
      { x0: leftInX0, y0: lClosetY0 - IW / 2, x1: leftInX1, y1: lClosetY0 + IW / 2, role: 'partition', doorId: 'd_closet_banho' },
      { x0: leftInX0, y0: lQuartoY0 - IW / 2, x1: leftInX1, y1: lQuartoY0 + IW / 2, role: 'partition', doorId: 'd_suite_closet' },
      // Esquerda: divisória do Escritório em 2 Gabinetes (miolo em drywall 1,20 m + vidro 1,00 m acima)
      { x0: leftInX0, y0: lEscMidY - 0.04, x1: lEscPartitionX1, y1: lEscMidY + 0.04, role: 'partition_glass_half' },
      // Esquerda: divisórias internas do Banho Suíte (Box walk-in + Cabine WC fechada à esquerda)
      { x0: leftInX0, y0: boxY1 - 0.03, x1: wetSplitX, y1: boxY1 + 0.03, role: 'wet_partition' },
      { x0: wetSplitX - 0.03, y0: wcY0, x1: wetSplitX + 0.03, y1: wcY1, role: 'wet_partition', doorId: 'd_wc_cabine' },
      // Direita: divisórias transversais (Visitas | Banho | Sala de TI | Despensa | Cozinha)
      // NOTA: a parede Banho|Despensa original foi substituida pela parede Banho|Sala de TI
      { x0: rightInX0, y0: rVisitasY1 - IW / 2, x1: rightInX1, y1: rVisitasY1 + IW / 2, role: 'partition' },
      { x0: rightInX0, y0: rTiY0 - IW / 2, x1: rightInX1, y1: rTiY0 + IW / 2, role: 'partition' },
      { x0: rightInX0, y0: rTiY1 - IW / 2, x1: rightInX1, y1: rTiY1 + IW / 2, role: 'partition' },
      { x0: rightInX0, y0: rCozY0 - IW / 2, x1: rightInX1, y1: rCozY0 + IW / 2, role: 'partition', doorId: 'd_coz_despensa' },
    ];

    // ================= HIDRÁULICA & ESGOTO =================
    // Com HOUSE_X0 = 0.32 m, o corredor lateral direito tem 1,30 m (1,12 m livre) e recebe o coletor tronco até a Fossa na FRENTE do lote.
    const plumbing = {
      waterTower: { x: 4.19, y: -1.75, capacityL: 2000, heightM: 4.50, label: "CAIXA D'ÁGUA 2.000 L" },
      streetSupply: [
        { x1: 9.08, y1: 14.80, x2: 9.08, y2: -1.75, diam: 'Ø25' },
        { x1: 9.08, y1: -1.75, x2: 4.19, y2: -1.75, diam: 'Ø25' },
      ],
      barrilete: [
        { x1: 4.19, y1: -1.75, x2: 4.19, y2: -0.25, diam: 'Ø32' },
        { x1: 4.19, y1: -0.25, x2: 0.14, y2: -0.25, diam: 'Ø25' },
        { x1: 4.19, y1: -0.25, x2: 8.24, y2: -0.25, diam: 'Ø25' },
      ],
      laundryCold: [
        { x1: 4.19, y1: -1.75, x2: 7.68, y2: -1.75, diam: 'Ø25' },
        { x1: 7.68, y1: -1.75, x2: 7.68, y2: -3.20, diam: 'Ø25' },
      ],
      coldLines: [
        // Coluna esquerda vinda do barrilete (Escritório -> Banho Suíte [Box/WC esq + Pia dir] -> Varanda)
        { x1: 0.14, y1: -0.25, x2: 0.14, y2: wcY1 - 0.25, diam: 'Ø25' },
        { x1: 0.14, y1: boxY0 + 0.45, x2: 0.55, y2: boxY0 + 0.45, diam: 'Ø20' },
        { x1: 0.14, y1: (wcY0 + wcY1) / 2, x2: 0.50, y2: (wcY0 + wcY1) / 2, diam: 'Ø20' },
        { x1: 0.14, y1: lBanhoY0 + 0.12, x2: 2.28, y2: lBanhoY0 + 0.12, diam: 'Ø20' },
        { x1: 2.28, y1: lBanhoY0 + 0.12, x2: 2.28, y2: (lavY0 + lavY1) / 2, diam: 'Ø20' },
        { x1: 0.14, y1: wcY1 - 0.25, x2: 0.14, y2: 12.40, diam: 'Ø20' },
        // Coluna direita vinda do barrilete (Visitas -> Banho Social -> Despensa -> Ilha Cozinha -> Varanda)
        { x1: 8.24, y1: -0.25, x2: 8.24, y2: rCozY0 + 1.45, diam: 'Ø25' },
        { x1: 8.24, y1: rBanhoY0 + 0.40, x2: 6.26, y2: rBanhoY0 + 0.40, diam: 'Ø20' },
        { x1: 8.24, y1: rBanhoY0 + 0.85, x2: 7.80, y2: rBanhoY0 + 0.85, diam: 'Ø20' },
        { x1: 8.24, y1: rDespY0 + 0.65, x2: 7.90, y2: rDespY0 + 0.65, diam: 'Ø20' },
        { x1: 8.24, y1: rCozY0 + 1.45, x2: 7.16, y2: rCozY0 + 1.45, diam: 'Ø20' },
        { x1: 8.24, y1: rCozY0 + 1.45, x2: 8.24, y2: 12.40, diam: 'Ø20' },
      ],
      valves: [
        { x: 4.19, y: -0.95, label: 'RG' },
        { x: 0.14, y: round2(boxY0 - 0.20), label: 'R1' },
        { x: 8.24, y: round2(rBanhoY0 - 0.20), label: 'R2' },
        { x: 8.24, y: round2(rCozY0 - 0.20), label: 'R3' },
        { x: 6.30, y: -1.75, label: 'R4' },
      ],
      drainLines: [
        // Esquerda: Banho Suíte -> sob chassi (+0,50m) para frente -> CI-1 -> travessa até CI-3 -> Fossa Frontal
        { x1: 0.36, y1: boxY0 + 0.45, x2: 0.36, y2: 14.90 },
        { x1: 0.36, y1: 14.90, x2: 8.68, y2: 15.10 },
        // Direita: Espera Lavanderia (Fundão y=-3.20 local) -> CI-2 (Banho Social) -> CG (Ilha Cozinha) -> CI-3 -> Fossa Frontal
        { x1: 7.68, y1: -3.20, x2: 8.68, y2: -1.20 },
        { x1: 8.68, y1: -1.20, x2: 8.68, y2: rBanhoY0 + 0.90 },
        { x1: 7.80, y1: rBanhoY0 + 0.40, x2: 8.68, y2: rBanhoY0 + 0.90 },
        { x1: 6.26, y1: rBanhoY0 + 0.40, x2: 7.80, y2: rBanhoY0 + 0.40 },
        { x1: 7.16, y1: rCozY0 + 1.45, x2: 8.68, y2: rCozY0 + 1.45 },
        { x1: 8.68, y1: rBanhoY0 + 0.90, x2: 8.68, y2: rCozY0 + 1.45 },
        { x1: 8.68, y1: rCozY0 + 1.45, x2: 8.68, y2: 15.10 },
      ],
      greaseTrap: { x: 8.68, y: round2(rCozY0 + 1.45), label: 'CG' },
      inspectionBoxes: [
        { x: 0.36, y: 14.90, label: 'CI-1' },
        { x: 8.68, y: round2(rBanhoY0 + 0.90), label: 'CI-2' },
        { x: 8.68, y: 15.10, label: 'CI-3' },
      ],
      vents: [
        { x: 0.08, y: round2(boxY0 + 0.16), label: 'V1' },
        { x: 8.30, y: round2(rBanhoY0 + 0.16), label: 'V2' },
      ],
    };

    const electrical = {
      panel: { x: 2.30, y: round2(steelY0 + 0.45), label: 'QDC' },
      bepGrounding: { x: 2.30, y: round2(steelY0 + 0.05), label: 'BEP Terra' },
      conduitRoutes: [
        // QDC -> Quarto Suíte / Closet / Banho Suíte / Escritório Duplo
        { circuit: 'C3/C9', points: [[2.30, steelY0 + 0.45], [2.20, lQuartoY0 + 1.20], [0.22, lQuartoY0 + 1.20], [0.22, lQuartoY1 - 0.50]] },
        { circuit: 'C7/C3', points: [[2.30, steelY0 + 0.45], [2.20, lClosetY0 + 1.00], [2.20, lBanhoY0 + 1.40], [0.22, boxY0 + 0.45]] },
        { circuit: 'C4/C9', points: [[2.30, steelY0 + 0.45], [2.20, lEscY1 - 0.60], [0.22, lEscY1 - 0.60], [0.22, 0.80]] },
        // QDC -> Sala de Estar & TV -> Recepção -> Varanda
        { circuit: 'C3/C10', points: [[2.30, steelY0 + 0.45], [2.60, steelY0 + 0.45], [2.60, steelY0 + 4.40], [5.80, steelY0 + 4.40], [5.80, 12.65]] },
        // QDC -> Cozinha / Despensa / Banho Social / Visitas (atravessando forro do Steel Frame)
        { circuit: 'C5/C6', points: [[2.30, steelY0 + 0.45], [5.94, steelY0 + 0.45], [8.18, steelY0 + 0.45], [8.18, rCozY1 - 0.60]] },
        { circuit: 'C8/C10', points: [[5.94, steelY0 + 0.45], [8.18, steelY0 + 0.45], [8.18, rBanhoY0 + 0.60], [8.18, 1.15], [6.18, 1.15]] },
      ],
      lights: [
        { x: 1.22, y: lEscY0 + lEscritorioLen * 0.48, roomId: 'escritorio_duplo', r: 1.65 },
        { x: 6.60, y: round2(rTiY0 + rTiLen * 0.50), roomId: 'sala_ti', r: 1.05 },
        { x: 1.22, y: lClosetY0 + lClosetLen * 0.50, roomId: 'closet', r: 1.15 },
        { x: 0.60, y: (boxY0 + boxY1) / 2, roomId: 'banheiro_suite', r: 0.90 },
        { x: 1.56, y: (lavY0 + lavY1) / 2, roomId: 'banheiro_suite', r: 1.25 },
        { x: 0.60, y: (wcY0 + wcY1) / 2, roomId: 'banheiro_suite', r: 0.85 },
        { x: 1.22, y: lQuartoY0 + lQuartoLen * 0.48, roomId: 'quarto_suite', r: 1.65 },
        { x: 4.19, y: steelY0 + 1.45, roomId: 'sala', r: 1.95 },
        { x: 4.19, y: steelY0 + 3.65, roomId: 'sala', r: 1.95 },
        { x: 7.16, y: rCozY0 + rCozinhaLen * 0.50, roomId: 'cozinha', r: 1.75 },
        { x: 7.16, y: rDespY0 + rDespensaLen * 0.50, roomId: 'despensa', r: 1.10 },
        { x: 7.16, y: rBanhoY0 + rBanhoLen * 0.50, roomId: 'banheiro_visitas', r: 1.20 },
        { x: 7.16, y: rVisitasY0 + rVisitasLen * 0.48, roomId: 'quarto_visitas', r: 1.75 },
        { x: 3.40, y: 1.10, roomId: 'pergola', r: 1.30 },
        { x: 4.98, y: 1.10, roomId: 'pergola', r: 1.30 },
        { x: 4.19, y: round2(recepY0 + 0.50), roomId: 'recepcao', r: 1.25 },
        { x: 1.22, y: 13.44, roomId: 'deck', r: 1.55 },
        { x: 4.19, y: 14.00, roomId: 'deck', r: 1.55 },
        { x: 7.16, y: 13.44, roomId: 'deck', r: 1.55 },
      ],
      outlets: [
        // Escritório Duplo (6 TUGs 20A C4 + 1 Split C9)
        { x: 0.18, y: 0.55, roomId: 'escritorio_duplo', circuit: 'C4', height: 'media', heightM: 0.75, powerVA: 300, type: 'TUG', label: 'Estação 1 (PC)' },
        { x: 0.18, y: 1.15, roomId: 'escritorio_duplo', circuit: 'C4', height: 'media', heightM: 0.75, powerVA: 300, type: 'TUG', label: 'Estação 1 (Mon.)' },
        { x: 0.18, y: 2.05, roomId: 'escritorio_duplo', circuit: 'C4', height: 'media', heightM: 0.75, powerVA: 300, type: 'TUG', label: 'Estação 2 (PC)' },
        { x: 0.18, y: 2.65, roomId: 'escritorio_duplo', circuit: 'C4', height: 'media', heightM: 0.75, powerVA: 300, type: 'TUG', label: 'Estação 2 (Mon.)' },
        { x: 0.18, y: round2(lEscY1 - 0.45), roomId: 'escritorio_duplo', circuit: 'C4', height: 'baixa', heightM: 0.30, powerVA: 300, type: 'TUG', label: 'Nobreak / Impr.' },
        { x: 2.24, y: 1.10, roomId: 'escritorio_duplo', circuit: 'C4', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio / Wi-Fi' },
        { x: 1.20, y: 0.16, roomId: 'escritorio_duplo', circuit: 'C9', height: 'alta', heightM: 2.20, powerVA: 1200, type: 'TUE', label: 'Split 12k BTU' },
        // Sala de TI / Home Lab (circuito C12 exclusivo + split C10)
        { x: 8.20, y: round2(rTiY0 + 1.46), roomId: 'sala_ti', circuit: 'C12', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Rack TI (PDU)' },
        { x: 6.60, y: round2(rTiY0 + 0.10), roomId: 'sala_ti', circuit: 'C12', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Bancada TI / Osciloscópio' },
        { x: 6.95, y: round2(rTiY0 + 0.10), roomId: 'sala_ti', circuit: 'C12', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Nobreak / Switch PoE' },
        { x: 8.20, y: round2(rTiY0 + 0.22), roomId: 'sala_ti', circuit: 'C10', height: 'alta', heightM: 2.20, powerVA: 1000, type: 'TUE', label: 'Split 9k BTU TI' },
        // Banheiro Suíte (2 TUGs 600VA na bancada ampla direita + Chuveiro C7)
        { x: 2.26, y: round2(lavY0 + 0.25), roomId: 'banheiro_suite', circuit: 'C3', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Bancada Pia 1 (20A)' },
        { x: 2.26, y: round2(lavY1 - 0.25), roomId: 'banheiro_suite', circuit: 'C3', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Bancada Pia 2 (20A)' },
        { x: 0.50, y: round2(boxY0 + 0.24), roomId: 'banheiro_suite', circuit: 'C7', height: 'alta', heightM: 2.20, powerVA: 6800, type: 'TUE', label: 'Chuveiro Suíte 220V' },
        // Closet (2 TUGs C3)
        { x: 1.35, y: round2(lClosetY0 + 0.55), roomId: 'closet', circuit: 'C3', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Vaporizador / Ferro' },
        { x: 2.24, y: round2(lClosetY1 - 0.45), roomId: 'closet', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio Closet' },
        // Quarto Suíte (5 TUGs C3 + Split C9)
        { x: 0.18, y: round2(lQuartoY1 - 0.40), roomId: 'quarto_suite', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Cabeceira Esq.' },
        { x: 1.80, y: round2(lQuartoY1 - 0.32), roomId: 'quarto_suite', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Cabeceira Dir.' },
        { x: 0.85, y: round2(lQuartoY0 + 0.18), roomId: 'quarto_suite', circuit: 'C3', height: 'media', heightM: 1.10, powerVA: 200, type: 'TUG', label: 'TV Quarto' },
        { x: 0.18, y: round2(lQuartoY0 + 0.85), roomId: 'quarto_suite', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio Janela' },
        { x: 2.24, y: round2(lQuartoY1 - 1.25), roomId: 'quarto_suite', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio Lateral' },
        { x: 1.22, y: round2(lQuartoY1 - 0.18), roomId: 'quarto_suite', circuit: 'C9', height: 'alta', heightM: 2.20, powerVA: 1200, type: 'TUE', label: 'Split 12k BTU' },
        // Sala de Estar & Sala de TV (6 TUGs C3 + Split C10)
        { x: 2.54, y: round2(salaSplitY + 0.65), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.45, powerVA: 200, type: 'TUG', label: 'Rack / TV Sala' },
        { x: 2.54, y: round2(salaSplitY + 1.25), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.45, powerVA: 200, type: 'TUG', label: 'Soundbar / Console' },
        { x: 2.54, y: round2(salaSplitY + 1.85), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.45, powerVA: 100, type: 'TUG', label: 'Modem / Automação' },
        { x: 5.82, y: round2(salaSplitY + 1.95), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Sofá / Abajur' },
        { x: 2.54, y: round2(steelY0 + 0.75), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Sala Estar (Apoio)' },
        { x: 5.84, y: round2(steelY0 + 0.70), roomId: 'sala', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Estar / Passagem' },
        { x: 2.54, y: round2(steelY0 + 0.95), roomId: 'sala', circuit: 'C10', height: 'alta', heightM: 2.20, powerVA: 1800, type: 'TUE', label: 'Split 18k BTU' },
        // Cozinha com Ilha Central (6 TUGs 20A C5 + Cooktop/Forno C6)
        { x: 8.20, y: round2(rCozY0 + 0.45), roomId: 'cozinha', circuit: 'C5', height: 'baixa', heightM: 0.30, powerVA: 600, type: 'TUG', label: 'Geladeira Duplex' },
        { x: 8.20, y: round2(rCozY1 - 0.45), roomId: 'cozinha', circuit: 'C5', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Torre Forno / Micro' },
        { x: 7.16, y: round2(rCozY0 + 1.35), roomId: 'cozinha', circuit: 'C5', height: 'media', heightM: 0.88, powerVA: 600, type: 'TUG', label: 'Ilha Gourmet 1 (20A)' },
        { x: 7.16, y: round2(rCozY0 + 2.00), roomId: 'cozinha', circuit: 'C5', height: 'media', heightM: 0.88, powerVA: 600, type: 'TUG', label: 'Ilha Gourmet 2 (20A)' },
        { x: 7.16, y: round2(rCozY0 + 2.65), roomId: 'cozinha', circuit: 'C5', height: 'alta', heightM: 2.05, powerVA: 300, type: 'TUG', label: 'Coifa Ilha Suspensa' },
        { x: 6.12, y: round2(rCozY1 - 0.65), roomId: 'cozinha', circuit: 'C5', height: 'media', heightM: 1.10, powerVA: 200, type: 'TUG', label: 'Apoio Cozinha' },
        { x: 7.16, y: round2(rCozY0 + 2.55), roomId: 'cozinha', circuit: 'C6', height: 'baixa', heightM: 0.60, powerVA: 4500, type: 'TUE', label: 'Cooktop Ilha 220V' },
        // Despensa de Alimentos (3 TUGs 20A C5 — NBR 5410 1/3,5m perím.)
        { x: 8.20, y: round2(rDespY0 + 0.45), roomId: 'despensa', circuit: 'C5', height: 'baixa', heightM: 0.30, powerVA: 600, type: 'TUG', label: 'Freezer Vertical' },
        { x: 8.20, y: round2(rDespY1 - 0.45), roomId: 'despensa', circuit: 'C5', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Filtro / Eletros' },
        { x: 6.18, y: round2(rDespY0 + 0.55), roomId: 'despensa', circuit: 'C5', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Apoio Despensa' },
        // Banheiro Social compacto 1,80m (1 TUG 600VA + Chuveiro C8)
        { x: 6.12, y: round2(rBanhoY0 + 0.42), roomId: 'banheiro_visitas', circuit: 'C3', height: 'media', heightM: 1.10, powerVA: 600, type: 'TUG', label: 'Bancada Pia (20A)' },
        { x: 8.15, y: round2(rBanhoY0 + 0.85), roomId: 'banheiro_visitas', circuit: 'C8', height: 'alta', heightM: 2.20, powerVA: 5500, type: 'TUE', label: 'Chuveiro Social 220V' },
        // Quarto de Visitas (4 TUGs C3 + Split C10)
        { x: 6.18, y: round2(rVisitasY0 + 0.38), roomId: 'quarto_visitas', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Cabeceira Esq.' },
        { x: 8.20, y: round2(rVisitasY0 + 0.38), roomId: 'quarto_visitas', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Cabeceira Dir.' },
        { x: 6.18, y: round2(rVisitasY1 - 1.20), roomId: 'quarto_visitas', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio Poltrona' },
        { x: 8.20, y: round2(rVisitasY1 - 1.20), roomId: 'quarto_visitas', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Apoio Lateral' },
        { x: 7.16, y: round2(rVisitasY0 + 0.16), roomId: 'quarto_visitas', circuit: 'C10', height: 'alta', heightM: 2.20, powerVA: 1000, type: 'TUE', label: 'Split 9k BTU' },
        // Recepção Frontal (2 TUGs C3 no painel central - NBR 5410 mín. 2 para perímetro 8,52m)
        { x: 3.62, y: round2(recepY0 + 0.12), roomId: 'recepcao', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Aparador Recepção Esq.' },
        { x: 4.76, y: round2(recepY0 + 0.12), roomId: 'recepcao', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Aparador / Interfone Dir.' },
        // Varanda Frontal (2 TUGs IP55 C3)
        { x: 2.20, y: 12.26, roomId: 'deck', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Varanda Esq. IP55' },
        { x: 6.18, y: 12.26, roomId: 'deck', circuit: 'C3', height: 'baixa', heightM: 0.30, powerVA: 100, type: 'TUG', label: 'Varanda Dir. IP55' },
      ],
    };

    // ================= MOBILIÁRIO PADRÃO =================
    const defaultFurniture = buildDefaultFurniture({
      leftInX0,
      leftInX1,
      wetSplitX,
      lEscY0,
      lEscY1,
      lEscMidY,
      lEscritorioLen,
      lClosetY0,
      lClosetY1,
      lClosetLen,
      lBanhoY0,
      lBanhoY1,
      boxY0,
      boxY1,
      lavX0,
      lavY0,
      lavY1,
      wcY0,
      wcY1,
      lQuartoY0,
      lQuartoY1,
      midX0,
      midX1,
      steelY0,
      steelY1,
      salaSplitY,
      recepY0,
      recepY1,
      recepWallX0,
      recepWallX1,
      recepDoorX0,
      recepDoorX1,
      rightInX0,
      rightInX1,
      rightX0,
      rVisitasY0,
      rVisitasY1,
      rVisitasLen,
      rBanhoY0,
      rBanhoY1,
      rBanhoLen,
      rDespY0,
      rDespY1,
      rDespensaLen,
      rTiY0,
      rTiY1,
      rTiLen,
      rCozY0,
      rCozY1,
      cozCounterY0,
      cozCounterY1,
    });

    // ================= ALERTAS ERGONÔMICOS =================
    const warnings = [];
    if (lEscritorioLen < 2.80) {
      warnings.push('Escritório Duplo abaixo de 2,80 m — duas cadeiras lado a lado ficam justas.');
    }
    if (lBanhoLen < 2.50) {
      warnings.push('Banheiro da Suíte abaixo de 2,50 m — cabines separadas de WC e Box ficam compactas.');
    }
    if (rVisitasLen < 3.40) {
      warnings.push('Quarto de Visitas abaixo de 3,40 m — circulação aos pés da cama fica reduzida.');
    }

    // ================= TOTAIS DE ÁREA =================
    const containersArea = round2(2 * W * L); // 59.49 m²
    const steelArea = round2(C.PATIO_W * C.STEEL_FRAME_LEN); // 17.50 m²
    const recepArea = round2(C.PATIO_W * C.RECEP_LEN); // 3.50 m²
    const coveredInternalArea = round2(containersArea + steelArea + recepArea); // 80.49 m²
    const patioTotalArea = round2(C.PATIO_W * C.PATIO_TOTAL_LEN); // 25.17 m²
    const deckArea = round2(C.TOTAL_W * C.DECK_LEN - recepArea); // 17.45 m²

    return {
      config: cfg,
      constants: C,
      bounds: {
        leftX0,
        leftX1,
        leftInX0,
        leftInX1,
        midX0,
        midX1,
        rightX0,
        rightX1,
        rightInX0,
        rightInX1,
        steelY0,
        steelY1,
        salaSplitY,
        recepY0,
        recepY1,
        recepWallX0,
        recepWallX1,
        recepDoorX0,
        recepDoorX1,
        patioY0,
        patioY1,
        pergolaY0,
        pergolaY1,
        deckY0,
        deckY1,
        gardenY0,
        gardenY1,
        wetSplitX,
        boxY0,
        boxY1,
        lavX0,
        lavY0,
        lavY1,
        wcY0,
        wcY1,
        cozCounterY0,
        cozCounterY1,
      },
      rooms,
      doors,
      windows,
      interiorWalls,
      patioWalkway,
      plumbing,
      electrical,
      defaultFurniture,
      warnings,
      summary: {
        containersArea,
        steelArea,
        recepArea,
        coveredInternalArea,
        patioTotalArea,
        deckArea,
        totalConstructed: round2(coveredInternalArea + deckArea),
        leftTotal: round2(lQuartoLen + lClosetLen + lBanhoLen + lEscritorioLen),
        rightTotal: round2(rCozinhaLen + rDespensaLen + rBanhoLen + rVisitasLen),
      },
    };
  }

  function buildDefaultFurniture(b) {
    const items = [];
    const add = (id, kind, label, x, y, w, h, rot, roomId, fixed) => {
      items.push({
        id,
        kind,
        label,
        x: round2(x),
        y: round2(y),
        w: round2(w),
        h: round2(h),
        rot: rot || 0,
        roomId,
        fixed: Boolean(fixed),
      });
    };

    // 1. ESCRITÓRIO DIVIDIDO EM 2 GABINETES (divisória drywall 1,20 m + vidro 1,00 m) - 1 mesa em L por gabinete
    const lDeskW = 1.60;
    const lDeskH = 1.20;
    const escMidY = b.lEscMidY;
    // Gabinete A (fundo do container, y menor)
    add('f_esc_deskA', 'l_desk', 'Mesa em L — Gabinete A', b.leftInX0 + 0.06, round2(b.lEscY0 + 0.16), lDeskW, lDeskH, 0, 'escritorio_duplo', false);
    add('f_esc_chairA', 'office_chair', 'Cadeira Gabinete A', round2(b.leftInX0 + 0.62), round2(b.lEscY0 + 0.98), 0.52, 0.52, 180, 'escritorio_duplo', false);
    add('f_esc_shelfA', 'bookshelf', 'Estante / Arquivo A', b.leftInX0 + 0.04, round2(escMidY - 0.40), 1.14, 0.34, 0, 'escritorio_duplo', false);
    // Gabinete B (junto à divisória e à porta do pátio)
    add('f_esc_deskB', 'l_desk', 'Mesa em L — Gabinete B', b.leftInX0 + 0.06, round2(escMidY + 0.20), lDeskW, lDeskH, 0, 'escritorio_duplo', false);
    add('f_esc_chairB', 'office_chair', 'Cadeira Gabinete B', round2(b.leftInX0 + 0.62), round2(escMidY + 1.02), 0.52, 0.52, 180, 'escritorio_duplo', false);
    add('f_esc_shelfB', 'bookshelf', 'Estante / Arquivo B', b.leftInX0 + 0.04, round2(b.lEscY1 - 0.42), 1.14, 0.34, 0, 'escritorio_duplo', false);

    // 2. CLOSET (entre Quarto Suíte e Banheiro Suíte; corredor livre à direita em x=1.30..2.34)
    const closetArmLen = round2(Math.max(1.10, b.lClosetLen - 0.16));
    add('f_closet_l', 'wardrobe', 'Armário Principal Aberto', b.leftInX0 + 0.02, b.lClosetY0 + 0.08, 0.52, closetArmLen, 0, 'closet', true);
    add('f_closet_r', 'dresser', 'Gaveteiro / Sapateira Closet', b.leftInX0 + 0.58, b.lClosetY0 + 0.08, 0.64, 0.40, 0, 'closet', true);
    if (b.lClosetLen >= 1.85) {
      add('f_closet_puff', 'puff', 'Pufe Closet', b.leftInX0 + 0.72, b.lClosetY1 - 0.62, 0.44, 0.44, 0, 'closet', false);
    }

    // 3. BANHEIRO SUÍTE (Box Walk-In amplo + Cabine WC fechada à esquerda + Bancada longa 1,44m na parede direita)
    add('f_banho_shower', 'shower', 'Box Walk-in Suíte', b.leftInX0 + 0.03, b.boxY0 + 0.04, round2(b.wetSplitX - b.leftInX0 - 0.06), round2(b.boxY1 - b.boxY0 - 0.08), 0, 'banheiro_suite', true);
    // Bancada espelhada na parede direita: rot=180 posiciona espelho à direita (+X) e cuba voltada p/ corredor (-X)
    add('f_banho_vanity', 'vanity', 'Bancada / Lavatório Amplo', b.leftInX1 - 0.46, round2((b.lBanhoY0 + b.lBanhoY1) / 2 - 0.66), 0.44, 1.32, 180, 'banheiro_suite', true);
    // Vaso sanitário na parede esquerda: rot=270 coloca caixa acoplada à esquerda (-X) e bacia voltada à direita (+X)
    add('f_banho_toilet', 'toilet', 'Vaso Sanitário (WC)', b.leftInX0 + 0.14, round2((b.wcY0 + b.wcY1) / 2 - 0.31), 0.42, 0.62, 270, 'banheiro_suite', true);

    // 4. QUARTO SUÍTE (Left bottom) - cama vertical (1.58 x 1.98) com cabeceira na parede inferior
    add('f_suite_bed', 'bed_queen', 'Cama Queen (Suíte)', b.leftInX0 + 0.06, b.lQuartoY1 - 2.08, 1.58, 1.98, 180, 'quarto_suite', false);
    add('f_suite_night', 'nightstand', 'Criado-mudo', b.leftInX0 + 1.70, b.lQuartoY1 - 0.52, 0.44, 0.42, 0, 'quarto_suite', false);
    add('f_suite_tv', 'tv_console', 'Painel TV Quarto', b.leftInX0 + 0.34, b.lQuartoY0 + 0.10, 1.00, 0.24, 0, 'quarto_suite', false);

    // 5. SALA DE ESTAR / JANTAR (Fundo: y=7.19..9.64) + PORTA RIPADA DESLIZANTE + SALA DE TV (Frente: y=9.64..12.19)
    // Deslocado ligeiramente ao norte para deixar circulação livre >= 0,73 m atrás das duas entradas laterais da Recepção
    add('f_sala_rug', 'rug', 'Tapete Sala TV', b.midX0 + 0.48, b.salaSplitY + 0.12, 2.30, 1.76, 0, 'sala', false);
    add('f_sala_tvpanel', 'tv_console', 'Painel + Rack TV', b.midX0 + 0.06, b.salaSplitY + 0.14, 0.34, 1.62, 0, 'sala', false);
    // Sofá (rot=90 -> encosto à direita +X, assento VIRADO PARA A TELEVISÃO à esquerda -X!)
    add('f_sala_sofa', 'sofa3', 'Sofá 3 Lugares', b.midX0 + 2.13, b.salaSplitY + 0.54, 1.70, 0.86, 90, 'sala', false);
    add('f_sala_coffee', 'coffee_table', 'Mesa de Centro', b.midX0 + 1.24, b.salaSplitY + 0.48, 0.54, 0.96, 0, 'sala', false);

    // Sala de Estar / Jantar (mesa com 4 cadeiras voltada p/ Pátio e passagem aberta da Cozinha)
    add('f_estar_dining', 'dining_table', 'Mesa de Jantar / Estar', b.midX0 + 1.15, b.steelY0 + 0.84, 1.20, 0.78, 0, 'sala', false);
    add('f_estar_ch1', 'dining_chair', 'Cadeira Estar 1', b.midX0 + 1.24, b.steelY0 + 0.48, 0.44, 0.44, 0, 'sala', false);
    add('f_estar_ch2', 'dining_chair', 'Cadeira Estar 2', b.midX0 + 1.82, b.steelY0 + 0.48, 0.44, 0.44, 0, 'sala', false);
    add('f_estar_ch3', 'dining_chair', 'Cadeira Estar 3', b.midX0 + 1.24, b.steelY0 + 1.53, 0.44, 0.44, 180, 'sala', false);
    add('f_estar_ch4', 'dining_chair', 'Cadeira Estar 4', b.midX0 + 1.82, b.steelY0 + 1.53, 0.44, 0.44, 180, 'sala', false);
    add('f_estar_plant', 'plant', 'Vaso Planta Estar', b.midX1 - 0.48, b.steelY0 + 0.14, 0.38, 0.38, 0, 'sala', false);

    // 6. COZINHA GOURMET (Ilha central com Pia + Cooktop + Coifa, Geladeira e Torre Quente)
    const islandH = round2(Math.min(2.20, Math.max(1.55, b.rCozY1 - b.rCozY0 - 2.15)));
    add('f_coz_ilha', 'kitchen_island', 'Ilha Central (Pia + Cooktop + Coifa)', round2((b.rightInX0 + b.rightInX1) / 2 - 0.38), round2(b.rCozY0 + 1.08), 0.76, islandH, 0, 'cozinha', true);
    add('f_coz_fridge', 'fridge', 'Geladeira Duplex', b.rightInX1 - 0.68, b.rCozY0 + 0.10, 0.66, 0.74, 0, 'cozinha', false);
    add('f_coz_tower', 'oven_tower', 'Torre Forno / Micro-ondas', b.rightInX1 - 0.64, b.rCozY1 - 0.74, 0.62, 0.64, 0, 'cozinha', true);

    // 6b. DESPENSA DE ALIMENTOS (Right above kitchen)
    const despShelfLen = round2(Math.max(0.75, b.rDespensaLen - 0.22));
    add('f_desp_shelf_r', 'pantry_shelf', 'Estante Mantimentos Dir.', b.rightInX1 - 0.48, b.rDespY0 + 0.11, 0.46, despShelfLen, 0, 'despensa', true);
    add('f_desp_shelf_l', 'pantry_shelf', 'Estante Mantimentos Esq.', b.rightInX0 + 0.04, b.rDespY0 + 0.11, 0.36, round2(Math.max(0.55, despShelfLen - 0.36)), 0, 'despensa', true);

    // 6c. SALA DE TI / HOME LAB (rack 19" NO FUNDO da sala, encostado na parede oposta à porta e
    // centralizado no eixo da sala; bancada de trabalho junto à divisória com o Banheiro + cadeira)
    add('f_ti_rack', 'server_rack', 'Rack de TI 19" (4 Servers + NAS)', round2(b.rightInX1 - 1.05), round2(b.rTiY0 + 0.64), 1.05, 0.62, 180, 'sala_ti', true);
    // (rack encostado na parede do fundo, oposta à porta; 1,05 m de profundidade em X e 0,62 m de largura frontal em Y)
    add('f_ti_bench', 'ti_bench', 'Bancada de Trabalho TI', round2(b.rightInX0 + 0.06), round2(b.rTiY0 + 0.05), 0.90, 0.58, 0, 'sala_ti', true);
    add('f_ti_chair', 'office_chair', 'Cadeira TI', round2(b.rightInX0 + 0.41), round2(b.rTiY0 + 0.81), 0.52, 0.52, 180, 'sala_ti', false);

    // 7. BANHEIRO SOCIAL / VISITAS COMPACTO (1,80 m — pia esq., vaso topo, box amplo à direita)
    add('f_bvis_vanity', 'vanity', 'Bancada / Pia', b.rightInX0 + 0.04, b.rBanhoY0 + 0.08, 0.44, 0.66, 0, 'banheiro_visitas', true);
    add('f_bvis_toilet', 'toilet', 'Vaso Sanitário', b.rightInX0 + 0.68, b.rBanhoY0 + 0.08, 0.42, 0.60, 0, 'banheiro_visitas', true);
    add('f_bvis_shower', 'shower', 'Box Banho Visitas', b.rightInX1 - 0.88, b.rBanhoY0 + 0.08, 0.86, round2(Math.max(1.10, b.rBanhoLen - 0.18)), 180, 'banheiro_visitas', true);

    // 8. QUARTO DE VISITAS (Right top) - cama vertical (1.58 x 1.98) com cabeceira na parede superior
    add('f_vis_bed', 'bed_queen', 'Cama Queen (Visitas)', b.rightInX1 - 1.66, b.rVisitasY0 + 0.12, 1.58, 1.98, 0, 'quarto_visitas', false);
    add('f_vis_night', 'nightstand', 'Criado-mudo', b.rightInX0 + 0.08, b.rVisitasY0 + 0.14, 0.44, 0.42, 0, 'quarto_visitas', false);
    add('f_vis_wardrobe', 'wardrobe', 'Guarda-Roupa Visitas', b.rightInX0 + 0.12, b.rVisitasY1 - 0.64, 2.00, 0.56, 0, 'quarto_visitas', false);
    if (b.rVisitasLen >= 4.00) {
      add('f_vis_armchair', 'armchair', 'Poltrona Leitura', b.rightInX1 - 0.84, b.rVisitasY1 - 1.48, 0.72, 0.72, 235, 'quarto_visitas', false);
    }

    // 9. RECEPÇÃO FRONTAL (3,50 × 1,00 m) & VARANDA FRONTAL COBERTA (abas livres)
    add('f_rec_console', 'console_table', 'Aparador Recepção', b.recepWallX0 + 0.20, b.recepY0 + 0.06, 1.20, 0.28, 0, 'recepcao', true);
    add('f_deck_table', 'round_table', 'Mesa Bistrô Varanda', 0.96, b.steelY1 + 1.11, 0.72, 0.72, 0, 'deck', false);
    add('f_deck_chair1', 'armchair', 'Poltrona Varanda 1', 0.18, b.steelY1 + 1.13, 0.68, 0.68, 90, 'deck', false);
    add('f_deck_chair2', 'armchair', 'Poltrona Varanda 2', 1.74, b.steelY1 + 1.13, 0.68, 0.68, 270, 'deck', false);
    add('f_deck_plant1', 'plant', 'Vaso Entrada Esq.', 2.54, b.recepY1 + 0.26, 0.42, 0.42, 0, 'deck', false);
    add('f_deck_plant2', 'plant', 'Vaso Entrada Dir.', 5.42, b.recepY1 + 0.26, 0.42, 0.42, 0, 'deck', false);

    return items;
  }

  const FURNITURE_CATALOG = [
    { kind: 'armchair', label: 'Poltrona', w: 0.78, h: 0.78 },
    { kind: 'sofa3', label: 'Sofá 3 Lugares', w: 2.05, h: 0.90 },
    { kind: 'dining_table', label: 'Mesa de Jantar', w: 1.20, h: 0.78 },
    { kind: 'dining_chair', label: 'Cadeira Jantar', w: 0.44, h: 0.44 },
    { kind: 'round_table', label: 'Mesa Redonda', w: 0.75, h: 0.75 },
    { kind: 'coffee_table', label: 'Mesa de Centro', w: 0.58, h: 0.95 },
    { kind: 'console_table', label: 'Aparador Recepção', w: 1.20, h: 0.28 },
    { kind: 'double_desk', label: 'Mesa Escritório', w: 0.65, h: 1.50 },
    { kind: 'office_chair', label: 'Cadeira Giratória', w: 0.52, h: 0.52 },
    { kind: 'bed_queen', label: 'Cama Queen', w: 1.58, h: 1.98 },
    { kind: 'wardrobe', label: 'Armário / Módulo', w: 1.20, h: 0.55 },
    { kind: 'dresser', label: 'Gaveteiro Closet', w: 0.64, h: 0.40 },
    { kind: 'bookshelf', label: 'Estante / Aparador', w: 1.20, h: 0.38 },
    { kind: 'kitchen_island', label: 'Ilha Gourmet', w: 0.76, h: 2.00 },
    { kind: 'oven_tower', label: 'Torre Fornos', w: 0.62, h: 0.64 },
    { kind: 'plant', label: 'Vaso de Planta', w: 0.44, h: 0.44 },
    { kind: 'puff', label: 'Pufe', w: 0.46, h: 0.46 },
    { kind: 'stool', label: 'Banqueta', w: 0.34, h: 0.34 },
    { kind: 'l_desk', label: 'Mesa em L (Escritório)', w: 1.60, h: 1.20 },
    { kind: 'server_rack', label: 'Rack de TI 19" (1,05 × 0,62)', w: 1.05, h: 0.62 },
    { kind: 'ti_bench', label: 'Bancada de TI (0,90 × 0,58)', w: 0.90, h: 0.58 },
  ];

  // ================= DIMENSIONAMENTO DE SAPATAS =================
  const SOIL_TYPES = {
    firme: {
      key: 'firme',
      label: 'Solo Firme / Argila Rija (2,0 kgf/cm²)',
      shortLabel: 'Solo Firme',
      sigmaAdm: '2,0 kgf/cm² (200 kPa)',
      container: { b: 0.60, l: 0.60, h: 0.30, depth: 0.85, pier: 0.25, rebarKg: 12, rebarSpec: 'Ø 8 mm c/ 12 cm' },
      auxiliary: { b: 0.50, l: 0.50, h: 0.25, depth: 0.75, pier: 0.20, rebarKg: 8, rebarSpec: 'Ø 6,3 mm c/ 14 cm' },
      note: 'Solo competente; sapatas isoladas sem necessidade de baldrame contínuo.',
    },
    medio: {
      key: 'medio',
      label: 'Solo Médio (1,5 kgf/cm²) — Padrão',
      shortLabel: 'Solo Médio',
      sigmaAdm: '1,5 kgf/cm² (150 kPa)',
      container: { b: 0.70, l: 0.70, h: 0.35, depth: 1.00, pier: 0.25, rebarKg: 15, rebarSpec: 'Ø 8 mm c/ 12 cm' },
      auxiliary: { b: 0.60, l: 0.60, h: 0.30, depth: 0.85, pier: 0.20, rebarKg: 10, rebarSpec: 'Ø 8 mm c/ 15 cm' },
      note: 'Padrão mais comum em terrenos residenciais firmes após limpeza da camada vegetal.',
    },
    fraco: {
      key: 'fraco',
      label: 'Solo Arenoso / Fraco (1,0 kgf/cm²)',
      shortLabel: 'Solo Fraco',
      sigmaAdm: '1,0 kgf/cm² (100 kPa)',
      container: { b: 0.85, l: 0.85, h: 0.40, depth: 1.20, pier: 0.25, rebarKg: 22, rebarSpec: 'Ø 10 mm c/ 12 cm' },
      auxiliary: { b: 0.70, l: 0.70, h: 0.35, depth: 1.00, pier: 0.22, rebarKg: 14, rebarSpec: 'Ø 8 mm c/ 12 cm' },
      note: 'Recomenda-se viga baldrame de travamento ou radier caso haja recalque diferencial ou aterro recente.',
    },
  };

  function computeFootings(layout, soilKey) {
    const soil = SOIL_TYPES[soilKey] || SOIL_TYPES.medio;
    const L = CONSTANTS.LOT;
    const elev = CONSTANTS.ELEVATION_H;
    const list = [];

    const addFooting = (id, group, phase, x, y, spec) => {
      const colH = group === 'garage' ? 0.35 : elev;
      const concreteBase = spec.b * spec.l * spec.h;
      const concreteCol = spec.pier * spec.pier * (spec.depth - spec.h + colH);
      list.push({
        id,
        group,
        phase,
        x: round2(x),
        y: round2(y),
        lotX: round2(L.HOUSE_X0 + x),
        lotY: round2(L.HOUSE_Y0 + y),
        b: spec.b,
        l: spec.l,
        h: spec.h,
        depth: spec.depth,
        pier: spec.pier,
        colH,
        rebarKg: spec.rebarKg,
        rebarSpec: spec.rebarSpec,
        concreteM3: concreteBase + concreteCol,
        excavationM3: (spec.b + 0.20) * (spec.l + 0.20) * spec.depth,
      });
    };

    // 12 sapatas para os 2 Containers 40ft HC (6 Container 1 Esquerdo na Etapa 2 + 6 Container 2 Direito na Etapa 5)
    const ysCont = [0.22, 6.10, 11.97];
    const xsLeft = [0.22, 2.22];
    const xsRight = [6.16, 8.16];
    let idx = 1;
    for (const y of ysCont) {
      for (const x of xsLeft) addFooting('S' + idx++, 'container', 2, x, y, soil.container);
    }
    for (const y of ysCont) {
      for (const x of xsRight) addFooting('S' + idx++, 'container', 5, x, y, soil.container);
    }

    // 4 sapatas para Módulo Central Steel Frame (Etapa 4) + Varanda Frontal Coberta (Etapa 5)
    const auxPoints = [
      [3.35, 14.52, 4],
      [5.03, 14.52, 4],
      [0.25, 14.52, 5],
      [8.13, 14.52, 5],
    ];
    for (const [x, y, ph] of auxPoints) {
      addFooting('S' + idx++, 'varanda', ph, x, y, soil.auxiliary);
    }

    // 6 sapatas para Garagem Separada (executada por último na Etapa 10 para liberar caminhão munck!)
    const gx0 = L.GARAGE.x0 + 0.25;
    const gx1 = L.GARAGE.x1 - 0.25;
    const gys = [L.GARAGE.y0 + 0.25, (L.GARAGE.y0 + L.GARAGE.y1) / 2, L.GARAGE.y1 - 0.25];
    for (const gy of gys) {
      for (const gx of [gx0, gx1]) {
        const spec = soil.auxiliary;
        const concreteBase = spec.b * spec.l * spec.h;
        const concreteCol = spec.pier * spec.pier * spec.depth;
        list.push({
          id: 'G' + (idx - 16),
          group: 'garage',
          phase: 10,
          x: round2(gx - L.HOUSE_X0),
          y: round2(gy - L.HOUSE_Y0),
          lotX: round2(gx),
          lotY: round2(gy),
          b: spec.b,
          l: spec.l,
          h: spec.h,
          depth: spec.depth,
          pier: spec.pier,
          colH: 0.20,
          rebarKg: spec.rebarKg,
          rebarSpec: spec.rebarSpec,
          concreteM3: concreteBase + concreteCol,
          excavationM3: (spec.b + 0.20) * (spec.l + 0.20) * spec.depth,
        });
        idx++;
      }
    }

    const houseFootings = list.filter((f) => f.group !== 'garage');
    const garageFootings = list.filter((f) => f.group === 'garage');
    const ph2Footings = houseFootings.filter((f) => f.phase === 2);
    const ph45Footings = houseFootings.filter((f) => f.phase === 4 || f.phase === 5);
    const sumField = (arr, k) => arr.reduce((a, b) => a + b[k], 0);

    return {
      soil,
      list,
      houseFootings,
      garageFootings,
      totals: {
        countAll: list.length,
        countHouse: houseFootings.length,
        countGarage: garageFootings.length,
        anchorPlates: 16, // 12 containers + 4 pilares varanda
        concreteHouseM3: round2(sumField(houseFootings, 'concreteM3') * 1.10),
        concreteGarageM3: round2(sumField(garageFootings, 'concreteM3') * 1.10),
        concreteTotalM3: round2(sumField(list, 'concreteM3') * 1.10),
        rebarHouseKg: Math.ceil(sumField(houseFootings, 'rebarKg')),
        rebarGarageKg: Math.ceil(sumField(garageFootings, 'rebarKg')),
        rebarTotalKg: Math.ceil(sumField(list, 'rebarKg')),
        excavationTotalM3: round2(sumField(list, 'excavationM3')),
        concretePhase2M3: round2(sumField(ph2Footings, 'concreteM3') * 1.10),
        rebarPhase2Kg: Math.ceil(sumField(ph2Footings, 'rebarKg')),
        excavationPhase2M3: round2(sumField(ph2Footings, 'excavationM3')),
        concretePhase5M3: round2(sumField(ph45Footings, 'concreteM3') * 1.10),
        rebarPhase5Kg: Math.ceil(sumField(ph45Footings, 'rebarKg')),
        excavationPhase5M3: round2(sumField(ph45Footings, 'excavationM3')),
      },
    };
  }

  // ================= DIMENSIONAMENTO DO PISO DO STEEL FRAME (5,00 x 3,50 m = 17,50 m²) =================
  const FLOOR_SYSTEMS = {
    painel_wall: {
      key: 'painel_wall',
      name: 'Vigas Metálicas + Painel Wall 40 mm',
      badge: 'Recomendado · Obra Seca',
      area: 17.50,
      capacity: '450 kg/m² (sobrecarga residencial)',
      deadWeight: '38 kg/m²',
      thickness: '19 cm total (viga U150 + placa 40 mm)',
      summary: 'Sistema leve, 100% seco e rápido (2 dias). Alinha perfeitamente com os containers a 0,50 m do solo sem precisar aterro nem escoramento.',
      materials: [
        '7 vigas metálicas U150×60×3,0 mm de 3,50 m (espaçadas a cada 0,83 m)',
        '2 longarinas laterais U150 fixadas nos chassis dos containers (5,00 m)',
        '6 placas Painel Wall 40 mm (1,20 × 2,50 m · miolo madeira/OSB + cimentícia)',
        'Parafusos autobrocantes ponta asa + manta acústica + porcelanato/vinílico',
      ],
      pros: ['Montagem em 2 dias sem umidade', 'Acompanha a elevação de 0,50 m ventilada', 'Peso mínimo nas sapatas'],
      cons: ['Som levemente oco se não usar manta acústica sob o piso'],
    },
    steel_deck: {
      key: 'steel_deck',
      name: 'Steel Deck MF-50 + Concreto 10 cm',
      badge: 'Sensação Maciça de Laje',
      area: 17.50,
      capacity: '600 kg/m²',
      deadWeight: '215 kg/m²',
      thickness: '15 cm de laje + viga W150',
      summary: 'Chapa metálica trapezoidal colaborante apoiada em perfis W150 com concreto armado fck 25 MPa. Zero vibração ao caminhar.',
      materials: [
        '4 vigas perfil W150×18 de 3,50 m + 2 vigas de borda',
        '17,5 m² de forma Steel Deck MF-50 (espessura 0,80 mm)',
        'Tela soldada Q-92 (18 m²) + 1,40 m³ de concreto usinado fck 25 MPa',
        'Contrapiso de nivelamento + porcelanato',
      ],
      pros: ['Sensação sólida idêntica a laje tradicional', 'Isolamento acústico natural', 'Dispensa escoramento no vão de 3,50 m'],
      cons: ['Cura do concreto leva 7 dias', 'Maior custo com aço e concreto'],
    },
    radier: {
      key: 'radier',
      name: 'Laje Radier / Contrapiso Armado 12 cm',
      badge: 'Base Direta no Solo',
      area: 17.50,
      capacity: '500 kg/m²',
      deadWeight: '290 kg/m²',
      thickness: '12 cm concreto + aterro 38 cm',
      summary: 'Fechamento de alvenaria nas bordas até 0,50 m, aterro compactado com brita e laje armada de 12 cm no nível da sala.',
      materials: [
        'Mureta de contenção em bloco de concreto (17 m²)',
        '7,0 m³ de aterro compactado em camadas + 1,2 m³ brita nº 1 + lona 200 micras',
        'Tela soldada Q-138 (18 m²) + 2,10 m³ de concreto fck 25 MPa',
      ],
      pros: ['Custo de aço menor se já houver terra disponível', 'Piso 100% rígido sem vão livre'],
      cons: ['Bloqueia ventilação sob o vão central', 'Exige compactação mecânica rigorosa'],
    },
  };

  // ================= ETAPAS MODULARES DA CONSTRUÇÃO (1 A 10 — PASSO A PASSO REAL) =================
  const CONSTRUCTION_STAGES = [
    {
      step: 1,
      title: 'Terreno, Muros & Portão (Pátio Livre p/ Munck)',
      short: '1. Muros',
      duration: '2 a 3 semanas',
      summary: 'Limpeza do lote 10×50 m, muros perimetrais e portão de correr único (4,40 m) na esquerda. A garagem frontal fica p/ o fim para não bloquear a entrada do caminhão munck/guindaste.',
      checklist: ['Limpeza mecanizada de 500 m²', 'Muro perimetral H=2,20 m (~115,6 m)', 'Portão único 4,40 m alinhado ao corredor esquerdo'],
    },
    {
      step: 2,
      title: '6 Sapatas do Container 1 (Esquerdo) + Apoios SF',
      short: '2. 6 Sapatas C1',
      duration: '1 semana',
      summary: 'Escavação e concretagem apenas das 6 sapatas do 1º Container (lado esquerdo: Suíte, Banho Suíte, Closet e Escritório) + 2 sapatinhas de apoio da borda direita do futuro Steel Frame.',
      checklist: ['6 sapatas S1–S6 (Container Esquerdo)', '2 sapatinhas auxiliares (x=5,90 m) p/ Steel Frame', 'Chapas niveladas a +0,50 m (lado direito ainda livre)'],
    },
    {
      step: 3,
      title: 'Içamento do 1º Container (Esquerdo — Suíte & Escritório)',
      short: '3. Container 1',
      duration: '3 dias',
      summary: 'Chegada e fixação do 1º Container 40ft HC entrando reto pelo portão esquerdo sobre S1–S6. Com Suíte, Banho Suíte, Closet e Escritório no mesmo módulo, já serve de apoio/escritório de obra mantendo o lado direito aberto.',
      checklist: ['1× Container 40ft HC Esquerdo (Suíte/Escritório)', 'Solda/chumbadores nas 6 chapas S1–S6', 'Lado direito totalmente aberto para obra do Steel Frame'],
    },
    {
      step: 4,
      title: 'Piso Central + Steel Frame Auto-Portante (Antes do C2)',
      short: '4. Steel Frame',
      duration: '1 a 2 semanas',
      summary: 'SIM, dá para montar todo o Steel Frame (Sala 5×3,5 m + Recepção 1 m) ANTES do 2º Container! Basta usar 3 pilares metálicos próprios na borda direita (x=5,90 m) sobre as 2 sapatinhas e fechamento lateral provisório.',
      checklist: ['Piso 5,00×3,50 m + 3 pilares auto-portantes na dir.', 'Montantes C90, tesouras Warren e esqueleto da Recepção', 'Painel lateral provisório protegendo Sala até chegar o C2'],
    },
    {
      step: 5,
      title: '+6 Sapatas do Container 2 (Direito) & Varanda',
      short: '5. +6 Sapatas C2',
      duration: '1 semana',
      summary: 'Agora que o Steel Frame está firme, executam-se as 6 sapatas do Container 2 (Cozinha/Ilha, Despensa, Banho Social e Visitas) + sapatas dos pilares da varanda sem atrapalhar a primeira etapa.',
      checklist: ['+6 sapatas S7–S12 (Container Direito)', 'Sapatas frontais dos pilares da Varanda', 'Chapas niveladas em +0,50 m alinhadas ao Piso Central'],
    },
    {
      step: 6,
      title: 'Içamento do 2º Container (Direito — Cozinha & Visitas)',
      short: '6. Container 2',
      duration: '2 a 3 dias',
      summary: 'Com o pátio frontal livre (ainda sem garagem!), o munck iça o 2º Container sobre S7–S12, acopla-se nos pilares da borda direita do Steel Frame e retira-se a vedação provisória.',
      checklist: ['1× Container 40ft HC Direito (Cozinha/Visitas)', 'Acoplamento ao módulo Steel Frame central', 'Remoção do fechamento provisório da Sala'],
    },
    {
      step: 7,
      title: 'Telhados, Varanda, Calçada Alta & Pérgola',
      short: '7. Telhados',
      duration: '2 semanas',
      summary: 'Instalação da cobertura diagonal única (Sala + Recepção + Varanda), sobre-telhados ventilados nos 2 containers, fechamento lateral alto do telhado, deck da varanda, calçada alta do pátio e pérgola.',
      checklist: ['Telhado diagonal + sobre-telhados dos 2 containers', 'Varanda frontal + calçada alta +0,50 m no pátio', 'Pérgola traseira em madeira tratada'],
    },
    {
      step: 8,
      title: 'Drywall Integral, Recepção Fechada & Instalações',
      short: '8. Drywall/Inst.',
      duration: '2 a 3 semanas',
      summary: 'Lã de rocha e drywall interno tampando 100% do aço dos containers por dentro, paredes fechadas da Recepção, Torre 2.000 L + encanamentos + Fossa frontal e Elétrica NBR 5410 (QDC + 46 tomadas).',
      checklist: ['Drywall integral (sem container aparente por dentro)', 'Recepção fechada em Steel Frame + Drywall', 'Torre 2.000 L, Fossa frontal, QDC & 46 tomadas'],
    },
    {
      step: 9,
      title: 'Pisos Acabados, Esquadrias, Porta Recepção & Louças',
      short: '9. Acabamento',
      duration: '2 a 3 semanas',
      summary: 'Pisos vinílicos e porcelanatos sem frestas, esquadrias pátio/janelas, porta pivotante da Recepção abrindo para fora, porta ripada deslizante da Sala, louças e pintura interna.',
      checklist: ['Porta pivotante Recepção (para fora) + porta ripada', 'Pisos nivelados + revestimentos molhados', 'Louças, box walk-in suíte e pintura acrílica'],
    },
    {
      step: 10,
      title: 'Garagem Separada, Paver, Móveis & Paisagismo',
      short: '10. Garagem/Final',
      duration: '2 semanas',
      summary: 'Com o guindaste já liberado, concretam-se as 6 sapatas e a Garagem frontal (2 carros), paver de acesso, marcenaria planejada (ilha cozinha/closet/escritório), passarela + cascata direita e LEDs.',
      checklist: ['Garagem separada (5,80×6,00 m · feita por último)', 'Ilha cozinha, closet, escritório e sala', 'Passarela arborizada + cascata d’água lateral'],
    },
  ];

  // ================= ELÉTRICA, QDC (NBR 5410) & AUTOMAÇÃO =================
  const ELECTRICAL_SPEC = {
    supply: 'Bifásico 127/220 V (Trifásico opcional p/ carregador EV 7,4 kW)',
    mainBreaker: '63 A Bipolar (ramal 16 mm² cobre isolação 0,6/1 kV)',
    qdcModel: 'QDC de Embutir 24 Módulos DIN (barramento cobre 100 A)',
    protection: 'DPS Classe II (275 V / 45 kA) + IDR Geral 63 A / 30 mA',
    grounding: '3 hastes Copperweld Ø 5/8" × 2,40 m (triângulo 3 m) + Equipotencialização (BEP) interligando o chassi metálico dos 2 containers ao terra.',
    circuits: [
      { id: 'C1', desc: 'Iluminação Interna (12 pontos LED)', volt: '127 V', breaker: '10 A (1P)', wire: '1,5 mm²', dr: 'Sim' },
      { id: 'C2', desc: 'Iluminação Externa (Muros 50m, Jardim, Garagem)', volt: '127 V', breaker: '16 A (1P)', wire: '4,0 mm²', dr: 'Sim' },
      { id: 'C3', desc: 'TUGs Sala, Quartos, Closet, Banhos & Varanda', volt: '127 V', breaker: '16 A (1P)', wire: '2,5 mm²', dr: 'Sim' },
      { id: 'C4', desc: 'TUGs Escritório Duplo (Estação c/ Nobreak)', volt: '127 V', breaker: '20 A (1P)', wire: '2,5 mm²', dr: 'Sim' },
      { id: 'C5', desc: 'TUGs Cozinha & Despensa (Geladeira/Freezer)', volt: '127 V', breaker: '20 A (1P)', wire: '4,0 mm²', dr: 'Sim' },
      { id: 'C6', desc: 'Cooktop Indução / Forno Elétrico', volt: '220 V', breaker: '25 A (2P)', wire: '4,0 mm²', dr: 'Sim' },
      { id: 'C7', desc: 'Chuveiro Suíte (6800 W)', volt: '220 V', breaker: '32 A (2P)', wire: '6,0 mm²', dr: 'Sim' },
      { id: 'C8', desc: 'Chuveiro Banheiro Social (5500 W)', volt: '220 V', breaker: '32 A (2P)', wire: '6,0 mm²', dr: 'Sim' },
      { id: 'C9', desc: 'Ar-Cond. Split Suíte + Escritório Duplo', volt: '220 V', breaker: '20 A (2P)', wire: '2,5 mm²', dr: 'Sim' },
      { id: 'C10', desc: 'Ar-Cond. Split Sala + Quarto Visitas', volt: '220 V', breaker: '20 A (2P)', wire: '2,5 mm²', dr: 'Sim' },
      { id: 'C11', desc: 'Garagem Separada + Portão Único + Tomada EV', volt: '220 V', breaker: '25 A (2P)', wire: '6,0 mm²', dr: 'Sim' },
      { id: 'C12', desc: 'Rack TI, Roteador PoE & Hub Automação', volt: '127 V', breaker: '10 A (1P)', wire: '1,5 mm²', dr: 'Sim' },
    ],
  };

  const AUTOMATION_SPEC = {
    hub: 'Hub Local Home Assistant / Zigbee 3.0 + Matter (funciona mesmo offline)',
    network: '2× Access Points Wi-Fi 6 (Sala + Garagem) + Switch PoE 8 portas',
    items: [
      'Interruptores inteligentes touch/relé Zigbee (sem fio neutro opcional) com cenas: Cinema, Noite, Chegando e Trabalho',
      'Fechadura digital biométrica na porta principal + módulo relé Wi-Fi no Portão de Correr Único',
      '4× Câmeras IP PoE Full HD (Portão/Garagem, Varanda Frontal, Pátio Interno e Quintal)',
      'Sensores de presença Zigbee no Closet e nos Banheiros (acendimento automático noturno suave)',
      'Sensores de vazamento de água sob a pia da Cozinha, Despensa e Banheiro Suíte',
      'Medidor inteligente de energia no QDC com histórico por circuito no celular',
    ],
  };

  // ================= DIMENSIONAMENTO LIGHT STEEL FRAMING (ABNT NBR 15253) =================
  const STEEL_FRAME_SPEC = {
    module: '5,00 m (comp.) × 3,50 m (vão livre) · Pé-direito inclinado: 4,50 m (fundo/clerestório) → 3,10 m (frente)',
    standard: 'ABNT NBR 15253 / NBR 6355 (Aço estrutural ZAR 230 / Z275 galvanizado a fogo)',
    // Versão leve dimensionada para o vão real de 3,50 m: pórticos de perfil U 100×50 a cada
    // 1,25 m (em vez de 7 tesouras treliçadas a cada 83 cm) + terças a cada 1,20 m.
    // Reduz o aço do módulo de 620 kg para ~320 kg (−48%): 3 tesouras Warren (alt. 0,45 m) no lugar
    // de 5 treliças + 7 tesouras, terças a cada 1,20 m — validar com o calculista (NBR 15253 + vento de MT).
    totalWeightKg: 320,
    fasteners: 'Parafusos autobrocantes cabeça lentilha/sextavada Ø 4,8 × 19 mm (~1.600 un)',
    profiles: [
      { elem: 'Montantes Verticais (Painéis)', profile: 'Perfil Ue 90 × 40 × 12 × 0,95 mm', spacing: 'A cada 60 cm (eixo)', qty: '34 peças (3,1–4,5 m)' },
      { elem: 'Guias Inferior e Superior', profile: 'Perfil U 90 × 40 × 0,95 mm', spacing: 'Base e topo das paredes', qty: '32 m lineares' },
      { elem: 'Vergas Vãos / Portas Vidro', profile: 'Caixa Dupla 2×Ue 200 × 50 × 1,25 mm', spacing: 'Vão livre 3,50 m e 1,30 m', qty: '14 m lineares' },
      { elem: 'Tesouras de Cobertura (vão 3,50 m)', profile: 'Treliça Warren: 2 banzos + montantes/diagonais, altura 0,45 m', spacing: 'A cada 1,60 m (3 tesouras)', qty: '3 tesouras (em vez de 5 treliças + 7 tesouras)' },
      { elem: 'Terças & Ripa de Cobertura', profile: 'Perfil Cartola 50 × 30 × 0,95 mm', spacing: 'A cada 1,20 m (inclinação 12%)', qty: '5 linhas (20 m)' },
      { elem: 'Contraventamento em X', profile: 'Fita Aço Galvanizado 50 × 0,95 mm', spacing: 'Cantos estruturais + platibanda', qty: '25 m lineares' },
    ],
  };

  // ================= HIDRÁULICA & ESGOTO (NBR 5626 / 8160) =================
  const HYDRAULIC_SPEC = {
    reservoir: 'Torre metálica nos fundos (H = 4,50 m · 1,75 m atrás da pérgola) c/ Caixa d’água 2.000 L alimentada por linha Ø 25 mm vinda do Hidrômetro frontal',
    coldPipes: 'Barrilete Ø 32 mm (RG) → Ramal Esq. Ø 25 mm (R1: Banho Suíte) + Ramal Dir. Ø 25 mm (R2/R3: Banho Visitas, Despensa, Cozinha) + Espera Lavanderia Fundão Ø 25 mm (R4 até y=2,0 m)',
    hotWater: 'Opcional: Aquecedor a gás de passagem (20 L/min) ou Boiler Solar 200 L com tubulação PPR/CPVC Ø 22 mm',
    sewage: 'Vasos Ø 100 mm (caimento 1%) · Espera futura Lavanderia no fundão (Ø 100 mm) descendo pelo corredor direito amplo (1,12 m livre) até a CI-2 / CG',
    greaseTrap: 'Caixa de Gordura (CG) na saída da Cozinha no corredor lateral direito (1,12 m livre) ligada ao coletor principal rumo à frente',
    treatment: 'Caixas de Inspeção CI-2 (dir.), CI-1 (frente esq.) e CI-3 (passarela dir.) conduzindo por gravidade (caimento 1,5%) à Fossa Séptica 1.500 L + Filtro + Sumidouro na FRENTE do terreno (fácil acesso limpa-fossa)',
    stormwater: 'Calhas frontais na Varanda Diagonal e laterais nos sobre-telhados + drenagem da Cascata lateral com recirculação em reservatório próprio',
  };

  // ================= MEDIÇÕES ABNT NBR 5410 (ELÉTRICA) & NBR 5626 / 8160 / 10844 (HIDRÁULICA) =================
  function computeElectricalTakeoff(layout) {
    const L = CONSTANTS.LOT;
    const qdc = layout.electrical.panel;
    const qdcLotX = L.HOUSE_X0 + qdc.x;
    const qdcLotY = L.HOUSE_Y0 + qdc.y;

    // 1. Auditoria de Tomadas por Ambiente (NBR 5410 item 9.5.2.2)
    const roomAudit = [];
    for (const r of layout.rooms) {
      if (r.id === 'pergola' || r.id === 'patio') continue;
      const perim = round2(2 * ((r.inX1 - r.inX0) + (r.inY1 - r.inY0)));
      let abntMin = 1;
      if (r.id === 'cozinha' || r.id === 'despensa') {
        abntMin = Math.max(2, Math.ceil(perim / 3.5));
      } else if (r.id === 'banheiro_suite' || r.id === 'banheiro_visitas') {
        abntMin = 1;
      } else if (r.id === 'closet' || r.id === 'deck') {
        abntMin = r.grossArea > 6 ? 2 : 1;
      } else {
        abntMin = Math.max(2, Math.ceil(perim / 5.0));
      }
      const roomOutlets = layout.electrical.outlets.filter((o) => o.roomId === r.id);
      const tugs = roomOutlets.filter((o) => o.type === 'TUG');
      const tues = roomOutlets.filter((o) => o.type === 'TUE');
      const tugPowerVA = tugs.reduce((a, b) => a + b.powerVA, 0);
      roomAudit.push({
        roomId: r.id,
        roomName: r.name,
        perimeterM: perim,
        abntMinTugs: abntMin,
        plannedTugs: tugs.length,
        plannedTues: tues.length,
        tugPowerVA,
        compliant: tugs.length >= abntMin,
      });
    }

    // 2. Roteamento e Metragem exata de Eletrodutos e Fios por Circuito
    const manhattan = (x1, y1, x2, y2) => Math.abs(x2 - x1) + Math.abs(y2 - y1);
    const maxDistInGroup = (list) =>
      list.reduce((m, pt) => Math.max(m, manhattan(qdc.x, qdc.y, pt.x, pt.y)), 4.0);

    const outByCirc = (cid) => layout.electrical.outlets.filter((o) => o.circuit === cid);
    const b = layout.bounds;

    // Medições exatas em metros (conduíte inclui subidas/descidas de 2,8m + 15% folga técnica)
    const entConduit = Math.ceil((Math.abs(L.POWER_METER.x - qdcLotX) + Math.abs(L.POWER_METER.y - qdcLotY) + 4.5) * 1.12);
    const c1Conduit = Math.ceil((maxDistInGroup(layout.electrical.lights) * 2.4 + 14) * 1.15);
    const c2Conduit = Math.ceil((Math.abs(L.L - qdcLotY) + 50 + 18) * 1.10); // muros 50m + jardim + garagem
    const c3Conduit = Math.ceil((maxDistInGroup(outByCirc('C3')) * 2.6 + 16) * 1.15);
    const c4Conduit = Math.ceil((maxDistInGroup(outByCirc('C4')) + 9.0) * 1.15);
    const c5Conduit = Math.ceil((maxDistInGroup(outByCirc('C5')) + 11.0) * 1.15);
    const c6Out = outByCirc('C6')[0] || { x: 8.20, y: 10.2 };
    const c7Out = outByCirc('C7')[0] || { x: 0.55, y: 4.1 };
    const c8Out = outByCirc('C8')[0] || { x: 7.75, y: 4.8 };
    const c6Conduit = Math.ceil((manhattan(qdc.x, qdc.y, c6Out.x, c6Out.y) + 4.0) * 1.15);
    const c7Conduit = Math.ceil((manhattan(qdc.x, qdc.y, c7Out.x, c7Out.y) + 3.5) * 1.15);
    const c8Conduit = Math.ceil((manhattan(qdc.x, qdc.y, c8Out.x, c8Out.y) + 4.5) * 1.15);
    const c9Conduit = Math.ceil((manhattan(qdc.x, qdc.y, 1.20, 0.16) + 8.0) * 1.15);
    const c10Conduit = Math.ceil((manhattan(qdc.x, qdc.y, 7.16, 0.16) + 8.0) * 1.15);
    const c11Conduit = Math.ceil((Math.abs(L.GATE.x1 - qdcLotX) + Math.abs(L.L - qdcLotY) + 8.0) * 1.12);
    const c12Conduit = Math.ceil((Math.abs(L.GARAGE.y0 - qdcLotY) + 22.0) * 1.15);

    const calcDrop = (conduitM, currentA, gaugeMm2, volts, branchFactor) => {
      // Queda de tensão ABNT NBR 5410 (<= 4%): L efetivo considerando ramificações paralelas
      const lEff = conduitM * (branchFactor || 0.85);
      const pct = ((2 * 0.020 * lEff * currentA) / (gaugeMm2 * volts)) * 100;
      return round2(pct);
    };

    const routes = [
      { id: 'ENTRADA', route: 'Padrão Rua (9,62; 49,0) → QDC Sala', gauge: 16.0, wires: 3, wireSpec: '2F + N (16 mm²) + Terra 16 mm²', volts: 220, currentA: 50, conduitM: entConduit, conduitType: 'Eletroduto PEAD Ø40mm', branchFactor: 1.0 },
      { id: 'C1', route: 'QDC → 12 Pontos Iluminação Interna', gauge: 1.5, wires: 3, wireSpec: 'F + N + T (1,5 mm²)', volts: 127, currentA: 4.5, conduitM: c1Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.35 },
      { id: 'C2', route: 'QDC → Varanda, Pérgola, Muros 50m & Garagem', gauge: 4.0, wires: 3, wireSpec: 'F + N + T (4,0 mm²)', volts: 127, currentA: 5.5, conduitM: c2Conduit, conduitType: 'PEAD Ø25mm (enterrado)', branchFactor: 0.50 },
      { id: 'C3', route: 'QDC → TUGs Suíte, Sala, Quartos, Banhos & Varanda', gauge: 2.5, wires: 3, wireSpec: 'F + N + T (2,5 mm²)', volts: 127, currentA: 12.0, conduitM: c3Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.35 },
      { id: 'C4', route: 'QDC → Escritório Duplo (6 TUGs 20A + Nobreak)', gauge: 2.5, wires: 3, wireSpec: 'F + N + T (2,5 mm²)', volts: 127, currentA: 14.0, conduitM: c4Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.75 },
      { id: 'C5', route: 'QDC → Cozinha & Despensa (8 TUGs 20A)', gauge: 4.0, wires: 3, wireSpec: 'F + N + T (4,0 mm²)', volts: 127, currentA: 16.5, conduitM: c5Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.75 },
      { id: 'C6', route: 'QDC → Cooktop Indução / Forno (Cozinha)', gauge: 4.0, wires: 3, wireSpec: '2F + T (4,0 mm²)', volts: 220, currentA: 20.5, conduitM: c6Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 1.0 },
      { id: 'C7', route: 'QDC → Chuveiro Suíte 6.800 W', gauge: 6.0, wires: 3, wireSpec: '2F + T (6,0 mm²)', volts: 220, currentA: 30.9, conduitM: c7Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 1.0 },
      { id: 'C8', route: 'QDC → Chuveiro Banho Social 5.500 W', gauge: 6.0, wires: 3, wireSpec: '2F + T (6,0 mm²)', volts: 220, currentA: 25.0, conduitM: c8Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 1.0 },
      { id: 'C9', route: 'QDC → Splits Suíte + Escritório Duplo', gauge: 2.5, wires: 3, wireSpec: '2F + T (2,5 mm²)', volts: 220, currentA: 11.0, conduitM: c9Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.75 },
      { id: 'C10', route: 'QDC → Splits Sala + Quarto Visitas', gauge: 2.5, wires: 3, wireSpec: '2F + T (2,5 mm²)', volts: 220, currentA: 12.7, conduitM: c10Conduit, conduitType: 'Corrugado Ø25mm', branchFactor: 0.75 },
      { id: 'C11', route: 'QDC → Garagem Separada + Portão + EV (38 m)', gauge: 6.0, wires: 4, wireSpec: '2F + N + T (6,0 mm²)', volts: 220, currentA: 20.0, conduitM: c11Conduit, conduitType: 'PEAD Ø32mm (enterrado)', branchFactor: 0.95 },
      { id: 'C12', route: 'QDC → Rack TI, 4 Câmeras PoE & AP Garagem', gauge: 0, wires: 1, wireSpec: 'Cabo UTP Cat6 Blindado', volts: 48, currentA: 1.0, conduitM: c12Conduit, conduitType: 'Corrugado/PEAD Ø25mm', branchFactor: 1.0 },
    ].map((rt) => {
      const wireTotalM = Math.ceil(rt.conduitM * rt.wires);
      const deltaVPct = rt.gauge > 0 ? calcDrop(rt.conduitM, rt.currentA, rt.gauge, rt.volts, rt.branchFactor) : 0;
      return Object.assign({}, rt, { wireTotalM, deltaVPct, okAbnt: deltaVPct <= 4.0 });
    });

    // 3. Lista consolidada de compras (cabos por bitola + rolos 100 m + eletrodutos)
    const gaugeTotals = {};
    let totalConduit25 = 0;
    let totalConduitUnder = 0;
    for (const rt of routes) {
      const key = rt.gauge === 0 ? 'Cabo Rede UTP Cat6' : `Cabo Flexível ${rt.gauge.toFixed(1).replace('.', ',')} mm² (750V)`;
      gaugeTotals[key] = (gaugeTotals[key] || 0) + rt.wireTotalM;
      if (rt.id === 'ENTRADA' || rt.id === 'C2' || rt.id === 'C11') totalConduitUnder += rt.conduitM;
      else totalConduit25 += rt.conduitM;
    }
    // Somar cabo terra 16mm² da entrada + equipotencialização BEP dos 2 containers
    gaugeTotals['Cabo Flexível 16,0 mm² (750V)'] = (gaugeTotals['Cabo Flexível 16,0 mm² (750V)'] || 0) + entConduit + 14;

    const shoppingList = Object.entries(gaugeTotals).map(([material, meters]) => ({
      material,
      meters,
      rolls100m: Math.ceil(meters / 100) + ' rolo(s) 100m',
    }));
    shoppingList.push({ material: 'Eletroduto Corrugado Antichama Ø 25 mm', meters: totalConduit25, rolls100m: Math.ceil(totalConduit25 / 50) + ' rolo(s) 50m' });
    shoppingList.push({ material: 'Eletroduto PEAD Enterrado Ø 25–40 mm', meters: totalConduitUnder, rolls100m: Math.ceil(totalConduitUnder / 50) + ' rolo(s) 50m' });

    return {
      roomAudit,
      routes,
      shoppingList,
      totalTugs: roomAudit.reduce((a, b) => a + b.plannedTugs, 0),
      totalTues: roomAudit.reduce((a, b) => a + b.plannedTues, 0),
    };
  }

  function computePlumbingTakeoff(layout) {
    const L = CONSTANTS.LOT;
    const pl = layout.plumbing;
    const segLen = (arr) => arr.reduce((a, l) => a + Math.hypot(l.x2 - l.x1, l.y2 - l.y1), 0);

    // 1. Alimentação Rua: Hidrômetro (9.55, 49.60) -> Garagem -> Torre Fundos (5.00, 10.25) + subida 4,5m
    const streetNet = round2(
      Math.hypot(9.50 - L.METER.x, L.WATER_TOWER.y - L.METER.y) +
      Math.hypot(9.50 - L.WATER_TOWER.x, 0) +
      (L.GARAGE.x1 < 9.50 ? 9.50 - L.GARAGE.x1 : 0) +
      4.50
    );

    // 2. Barrilete Ø 32 mm (descida Torre 4,5m + ligação até divisor atrás da pérgola)
    const barrileteNet = round2(4.50 + Math.abs(pl.waterTower.y - (-0.25)));

    // 3. Distribuição Água Fria Ø 25 mm (divisor traseiro + colunas principais esq/dir)
    const cold25Lines = [...pl.barrilete.slice(1), ...pl.coldLines.filter((l) => l.diam === 'Ø25')];
    const cold25Net = round2(segLen(cold25Lines) + 2.50);

    // 4. Ramais internos e pontos Varanda Ø 20 mm (+ subidas 1,5m por ponto)
    const cold20Lines = pl.coldLines.filter((l) => l.diam === 'Ø20');
    const cold20Net = round2(segLen(cold20Lines) + cold20Lines.length * 1.40);

    // 5. Esgoto Primário Ø 100 mm (CI-1 + CI-2/CG -> CI-3 -> Fossa Frontal y=44.80)
    const ci3 = pl.inspectionBoxes.find((c) => c.label === 'CI-3') || { x: 8.68, y: 15.10 };
    const ci3LotY = L.HOUSE_Y0 + ci3.y;
    const septicRunM = Math.hypot((L.SEPTIC.x0 + L.SEPTIC.x1) / 2 - (L.HOUSE_X0 + ci3.x), L.SEPTIC.y0 - ci3LotY);
    const drain100Net = round2(segLen(pl.drainLines.slice(0, 2)) + segLen(pl.drainLines.slice(7)) + septicRunM + 4.50);

    // 5b. Espera Lavanderia no Fundão (Água Fria Ø25 Torre -> Fundão + Esgoto Ø100 Fundão -> CI-2)
    const laundryWaterM = round2(Math.hypot(L.LAUNDRY_STUB.x - L.WATER_TOWER.x, L.WATER_TOWER.y - L.LAUNDRY_STUB.y) + 2.50);
    const laundryDrainM = round2(segLen(pl.drainLines.slice(2, 4)) + Math.abs(L.HOUSE_Y0 - 3.20 - L.LAUNDRY_STUB.y) + 2.00);

    // 6. Esgoto Secundário & Ventilação Ø 50 / Ø 40 mm (Pias, Box, CG + V1/V2 até 3,6m)
    const drain50Net = round2(segLen(pl.drainLines.slice(4, 7)) + 8.50 + 2 * 3.60);

    // 7. Águas Pluviais do Entorno (NBR 10844): Calhas (Containers + Varanda + Garagem) + Condutores & Dreno lateral Ø 100 mm até rua
    const guttersNet = round2(12.19 * 2 + 8.38 + 5.80); // ~38.56 m de calha metálica
    const storm100Net = round2(4 * 3.50 + (L.L - L.HOUSE_Y0) * 1.15); // descidas + coletores laterais até sarjeta

    const mk = (id, group, route, standard, diameter, netM) => {
      const totalM = round2(netM * 1.10); // +10% perdas/conexões
      return {
        id,
        group,
        route,
        standard,
        diameter,
        netM,
        totalM,
        bars6m: Math.ceil(totalM / 6),
      };
    };

    const segments = [
      mk('P1', 'Água Fria', 'Hidrômetro Rua → Corredor Dir. → Torre Fundos 2.000 L', 'NBR 5626', 'PVC Marrom Ø 25 mm', streetNet),
      mk('P2', 'Água Fria', 'Descida Torre (H=4,5m) → Registro Geral (RG)', 'NBR 5626', 'PVC Marrom Ø 32 mm', barrileteNet),
      mk('P3', 'Água Fria', 'Barrilete → Colunas Banho Suíte (R1) + Dir. (R2/R3)', 'NBR 5626', 'PVC Marrom Ø 25 mm', cold25Net),
      mk('P4', 'Água Fria', 'Pontos internos (Chuveiros, Pias, Vasos, Despensa, Varanda)', 'NBR 5626', 'PVC Marrom Ø 20 mm', cold20Net),
      mk('P5', 'Esgoto', 'Coletor Principal CI-1 + CI-2/CG → CI-3 → Fossa Frontal', 'NBR 8160', 'PVC Esgoto Ø 100 mm', drain100Net),
      mk('P5b', 'Lavanderia Fut.', `Espera Fundão (y=2,0m): Água Ø25 (${laundryWaterM.toFixed(1)}m) + Esgoto Ø100 (${laundryDrainM.toFixed(1)}m)`, 'NBR 5626/8160', 'PVC Ø 25 / Ø 100 mm', round2(laundryWaterM + laundryDrainM)),
      mk('P6', 'Esgoto/Vent.', 'Ramais Pias/Ralos → CG + Colunas Ventilação V1/V2', 'NBR 8160', 'PVC Esgoto Ø 50/40 mm', drain50Net),
      mk('P7', 'Pluvial', 'Condutores + Drenagem lateral até sarjeta frontal', 'NBR 10844', 'PVC Esgoto Ø 100 mm', storm100Net),
      mk('P8', 'Calhas', 'Calhas Containers, Varanda Diagonal & Garagem', 'NBR 10844', 'Calha Galv. 30 cm', guttersNet),
    ];

    return {
      segments,
      totalPipesM: round2(segments.filter((s) => s.id !== 'P8').reduce((a, b) => a + b.totalM, 0)),
      totalGuttersM: round2(guttersNet * 1.10),
    };
  }

  function takeoffToCsv(elec, plumb) {
    const lines = ['DISCIPLINA;ITEM_OU_CIRCUITO;NORMA;ESPECIFICACAO;METROS_OU_QTD;UNIDADE_COMPRA;OBSERVACAO'];
    for (const r of elec.routes) {
      lines.push(`ELETRICA_CIRCUITO;"${r.id} - ${r.route}";NBR 5410;"${r.wireSpec} / ${r.conduitType}";${r.wireTotalM};"Eletroduto: ${r.conduitM} m";"Queda tensao: ${r.deltaVPct}% (<=4%)"`);
    }
    for (const s of elec.shoppingList) {
      lines.push(`ELETRICA_COMPRA;"${s.material}";NBR 5410;"Compra consolidada";${s.meters};"${s.rolls100m}";"Inclui sobras tecnicas"`);
    }
    for (const p of plumb.segments) {
      lines.push(`HIDRAULICA;"${p.group} - ${p.route}";${p.standard};"${p.diameter}";${p.totalM};"${p.bars6m} barras 6m";"Liquido ${p.netM} m + 10%"`);
    }
    return lines.join('\n');
  }

  const api = {
    CONSTANTS,
    DEFAULT_CONFIG,
    FURNITURE_CATALOG,
    SOIL_TYPES,
    FLOOR_SYSTEMS,
    CONSTRUCTION_STAGES,
    ELECTRICAL_SPEC,
    AUTOMATION_SPEC,
    HYDRAULIC_SPEC,
    STEEL_FRAME_SPEC,
    clampConfig,
    computeLayout,
    computeFootings,
    computeElectricalTakeoff,
    computePlumbingTakeoff,
    takeoffToCsv,
    round2,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaData = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
