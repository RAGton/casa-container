/**
 * Renderizador das abas Engenharia (Sapatas, Piso 5x3,5m, Corte & Áreas) e Orçamento (R$)
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) node.setAttribute(k, String(attrs[k]));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtNum(v, dec) {
    return safeNum(v).toFixed(dec === undefined ? 2 : dec).replace('.', ',');
  }

  function fmtM(v) {
    return safeNum(v).toFixed(2).replace('.', ',') + ' m';
  }

  function fmtArea(v) {
    return safeNum(v).toFixed(2).replace('.', ',') + ' m²';
  }

  function fmtBRL(v) {
    return safeNum(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  }

  function fmtBRL2(v) {
    return safeNum(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const STREET_ORIENT_LABELS = {
    south: 'Sul (Frente inferior)',
    north: 'Norte (Frente superior)',
    east: 'Leste (Frente direita)',
    west: 'Oeste (Frente esquerda)',
  };

  const SITE_ELEMENT_LABELS = {
    sidewalk: 'Calçada',
    garage: 'Garagem',
    wall_fence: 'Muro / Gradil',
    garden: 'Jardim / Paisagismo',
    pool_deck: 'Piscina / Deck',
    pergola_ext: 'Pergolado Externo',
    water_tower: 'Torre Caixa d’Água',
    septic: 'Fossa / Sumidouro',
  };

  const WALL_SYSTEM_LABELS = {
    alvenaria: 'Alvenaria',
    drywall: 'Drywall',
    steel_frame: 'Steel Frame',
    container: 'Container',
    concreto: 'Concreto',
    madeira: 'Madeira',
  };

  function resolveArchSummary(pq, archModel) {
    const sum = (pq && pq.summary) || pq || {};
    const walls = Array.isArray(pq && pq.walls) ? pq.walls : [];
    const rooms = Array.isArray(pq && pq.rooms) ? pq.rooms : [];
    const openings = Array.isArray(pq && pq.openings) ? pq.openings : [];
    const furniture = Array.isArray(pq && pq.furniture) ? pq.furniture : [];
    const items = Array.isArray(pq && pq.items) ? pq.items : [];

    const internalAreaM2 = Number.isFinite(Number(sum.internalAreaM2))
      ? Number(sum.internalAreaM2)
      : rooms.filter((r) => !r.isExternal).reduce((acc, r) => acc + safeNum(r.areaM2 ?? r.floorArea), 0);
    const externalAreaM2 = Number.isFinite(Number(sum.externalAreaM2))
      ? Number(sum.externalAreaM2)
      : rooms.filter((r) => r.isExternal).reduce((acc, r) => acc + safeNum(r.areaM2 ?? r.floorArea), 0);
    const totalWallLengthM = Number.isFinite(Number(sum.totalWallLengthM))
      ? Number(sum.totalWallLengthM)
      : walls.reduce((acc, w) => acc + safeNum(w.lengthM ?? (w.geometry && w.geometry.lengthM)), 0);
    const totalWallNetAreaM2 = Number.isFinite(Number(sum.totalWallNetAreaM2))
      ? Number(sum.totalWallNetAreaM2)
      : walls.reduce((acc, w) => acc + safeNum(w.netAreaM2 ?? (w.geometry && w.geometry.netAreaM2)), 0);
    const totalEstimatedWeightKg = Number.isFinite(Number(sum.totalEstimatedWeightKg))
      ? Number(sum.totalEstimatedWeightKg)
      : walls.reduce((acc, w) => acc + safeNum(w.estimatedWeightKg ?? w.totalWeightKg), 0);
    const doorCount = Number.isFinite(Number(sum.doorCount))
      ? Number(sum.doorCount)
      : openings.filter((o) => o && o.type === 'door').length;
    const windowCount = Number.isFinite(Number(sum.windowCount))
      ? Number(sum.windowCount)
      : openings.filter((o) => o && o.type !== 'door').length;
    const furnitureCount = Number.isFinite(Number(sum.furnitureCount))
      ? Number(sum.furnitureCount)
      : furniture.reduce((acc, f) => acc + (Number(f && (f.count ?? f.qty)) || 1), 0);
    const defaultCeilingH = safeNum(
      (archModel && Array.isArray(archModel.levels) && archModel.levels[0] && archModel.levels[0].height) || 2.9
    );

    return {
      walls,
      rooms,
      openings,
      furniture,
      items,
      internalAreaM2,
      externalAreaM2,
      totalWallLengthM,
      totalWallNetAreaM2,
      totalEstimatedWeightKg,
      doorCount,
      windowCount,
      furnitureCount,
      defaultCeilingH,
    };
  }

  function normalizeSiteData(pq) {
    const raw = pq && pq.site ? pq.site : null;
    if (!raw) return null;

    const widthM = safeNum(raw.widthM ?? raw.width ?? (raw.lot && raw.lot.width));
    const lengthM = safeNum(raw.lengthM ?? raw.length ?? (raw.lot && raw.lot.length));
    const areaM2 = Number.isFinite(Number(raw.areaM2)) ? Number(raw.areaM2) : widthM * lengthM;
    const streetOrientation = String(raw.streetOrientation || (raw.lot && raw.lot.streetOrientation) || 'south');
    const wallHeightM = safeNum(raw.wallHeightM ?? raw.wallHeight ?? (raw.lot && raw.lot.wallHeight));
    const boundaryWallAreaM2 = Number.isFinite(Number(raw.boundaryWallAreaM2))
      ? Number(raw.boundaryWallAreaM2)
      : Number.isFinite(Number(raw.perimeterWallAreaM2))
        ? Number(raw.perimeterWallAreaM2)
        : Number.isFinite(Number(raw.wallAreaM2))
          ? Number(raw.wallAreaM2)
          : (widthM > 0 && lengthM > 0 && wallHeightM > 0 ? 2 * (widthM + lengthM) * wallHeightM : 0);

    const rawSb = raw.setbacks || null;
    const setbacks = rawSb
      ? {
          hasGeometry: rawSb.hasGeometry !== false,
          front: rawSb.front !== undefined && rawSb.front !== null ? Number(rawSb.front) : null,
          rear:
            rawSb.rear !== undefined && rawSb.rear !== null
              ? Number(rawSb.rear)
              : rawSb.back !== undefined && rawSb.back !== null
                ? Number(rawSb.back)
                : null,
          left: rawSb.left !== undefined && rawSb.left !== null ? Number(rawSb.left) : null,
          right: rawSb.right !== undefined && rawSb.right !== null ? Number(rawSb.right) : null,
          withinLot: rawSb.withinLot,
        }
      : null;

    const elements = Array.isArray(raw.elements)
      ? raw.elements.map((item) => {
          const ew = safeNum(item && (item.widthM ?? item.width));
          const elen = safeNum(item && (item.lengthM ?? item.length));
          const eArea = Number.isFinite(Number(item && item.areaM2)) ? Number(item.areaM2) : ew * elen;
          return {
            id: item && item.id ? String(item.id) : '',
            type: item && item.type ? String(item.type) : 'sidewalk',
            label: item && item.label ? String(item.label) : '',
            widthM: ew,
            lengthM: elen,
            areaM2: eArea,
            material: String((item && (item.material || item.materialId)) || '—'),
          };
        })
      : [];

    return {
      widthM,
      lengthM,
      areaM2,
      streetOrientation,
      wallHeightM,
      boundaryWallAreaM2,
      setbacks,
      elements,
    };
  }

  function groupFurnitureList(furniture) {
    const map = new Map();
    for (const f of furniture || []) {
      if (!f) continue;
      const type = String(f.type || 'custom');
      const label = String(f.label || f.name || type);
      const count = Number(f.count ?? f.qty) || 1;
      const key = `${type}::${label}`;
      if (map.has(key)) {
        map.get(key).count += count;
      } else {
        map.set(key, { type, label, count });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
  }

  function getPriceOriginBadge(priceType, source) {
    const tip = esc(source || '');
    if (priceType === 'user_configured') {
      return `<span class="tag" style="color:#34d399;border-color:rgba(52,211,153,0.45);background:rgba(52,211,153,0.12)" title="${tip}">Usuário</span>`;
    }
    if (priceType === 'commercial_source') {
      return `<span class="tag" style="color:#38bdf8;border-color:rgba(56,189,248,0.45);background:rgba(56,189,248,0.12)" title="${tip}">Fonte comercial</span>`;
    }
    if (priceType === 'unknown') {
      return `<span class="tag tag-warn" title="${tip || 'Preço ainda não informado'}">A informar</span>`;
    }
    return `<span class="tag" title="${tip || 'Estimativa de referência'}">Estimativa</span>`;
  }

  function getPriceOriginText(priceType) {
    if (priceType === 'user_configured') return 'Informado pelo usuário';
    if (priceType === 'commercial_source') return 'Fonte comercial';
    if (priceType === 'unknown') return 'A informar';
    return 'Estimativa';
  }

  function renderSapataDetailSvg(host, footings) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '-40 -20 440 295', preserveAspectRatio: 'xMidYMid meet' }, host);
    const sp = footings.soil.container;

    // Solo e cota 0,00
    el('rect', { x: 0, y: 80, width: 360, height: 155, fill: '#e7e0d3' }, svg);
    el('line', { x1: 0, y1: 80, x2: 360, y2: 80, stroke: '#4d7c0f', 'stroke-width': 2.5 }, svg);
    const tGround = el('text', { x: 8, y: 74, 'font-size': 10, 'font-weight': 700, fill: '#3f6212' }, svg);
    tGround.textContent = 'Nível Solo (0,00 m)';

    // Lastro de brita (5 cm)
    el('rect', { x: 110, y: 205, width: 140, height: 10, fill: '#64748b' }, svg);
    // Sapata tronco/bloco (B x L x H)
    el('rect', { x: 115, y: 155, width: 130, height: 50, fill: '#94a3b8', stroke: '#334155', 'stroke-width': 1.8 }, svg);
    // Ferragem (malha inferior)
    el('line', { x1: 122, y1: 196, x2: 238, y2: 196, stroke: '#dc2626', 'stroke-width': 2.5 }, svg);
    for (let rx = 128; rx <= 232; rx += 16) {
      el('circle', { cx: rx, cy: 192, r: 2.5, fill: '#dc2626' }, svg);
    }

    // Pilar 25x25 cm até +0,50 m
    el('rect', { x: 158, y: 35, width: 44, height: 120, fill: '#cbd5e1', stroke: '#334155', 'stroke-width': 1.8 }, svg);
    // Chapa metálica 200x200x9,5mm + chumbadores
    el('rect', { x: 150, y: 29, width: 60, height: 6, fill: '#0f172a' }, svg);
    el('line', { x1: 162, y1: 25, x2: 162, y2: 52, stroke: '#0284c7', 'stroke-width': 2.2 }, svg);
    el('line', { x1: 198, y1: 25, x2: 198, y2: 52, stroke: '#0284c7', 'stroke-width': 2.2 }, svg);

    // Chassi do Container apoiado
    el('rect', { x: 130, y: 4, width: 100, height: 25, fill: '#333b46', stroke: '#0f172a', 'stroke-width': 1.5 }, svg);
    const tC = el('text', { x: 180, y: 20, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#f8fafc' }, svg);
    tC.textContent = 'Container 40ft HC';

    // Cotas
    const dim = (x1, y1, x2, y2, txt, tx, ty, anchor) => {
      el('line', { x1, y1, x2, y2, stroke: '#1d4ed8', 'stroke-width': 1.4 }, svg);
      const t = el('text', { x: tx, y: ty, 'text-anchor': anchor || 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#1d4ed8' }, svg);
      t.textContent = txt;
    };

    dim(115, 232, 245, 232, `Base ${Math.round(sp.b * 100)} × ${Math.round(sp.l * 100)} cm`, 180, 247, 'middle');
    dim(92, 155, 92, 205, `H = ${Math.round(sp.h * 100)} cm`, 86, 184, 'end');
    dim(268, 80, 268, 205, `Prof. ${fmtM(sp.depth)}`, 275, 145, 'start');
    dim(222, 35, 222, 80, '+0,50 m elev.', 228, 60, 'start');

    const tSteel = el('text', { x: 180, y: 266, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#b91c1c' }, svg);
    tSteel.textContent = `Armadura: ${sp.rebarSpec} (~${sp.rebarKg} kg/sapata)`;
  }

  function renderFloorDetailSvg(host, floorKey) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '-20 -10 440 190', preserveAspectRatio: 'xMidYMid meet' }, host);

    // Containers nas bordas
    el('rect', { x: 0, y: 20, width: 55, height: 110, fill: '#333b46', stroke: '#0f172a', 'stroke-width': 1.5 }, svg);
    el('rect', { x: 345, y: 20, width: 55, height: 110, fill: '#333b46', stroke: '#0f172a', 'stroke-width': 1.5 }, svg);
    const tl = el('text', { x: 27, y: 78, 'text-anchor': 'middle', 'font-size': 9, fill: '#f8fafc', 'font-weight': 700 }, svg);
    tl.textContent = 'Cont. Esq.';
    const tr = el('text', { x: 372, y: 78, 'text-anchor': 'middle', 'font-size': 9, fill: '#f8fafc', 'font-weight': 700 }, svg);
    tr.textContent = 'Cont. Dir.';

    // Solo
    el('line', { x1: 0, y1: 155, x2: 400, y2: 155, stroke: '#4d7c0f', 'stroke-width': 2 }, svg);
    const ts = el('text', { x: 200, y: 170, 'text-anchor': 'middle', 'font-size': 10, fill: '#4d7c0f', 'font-weight': 700 }, svg);
    ts.textContent = 'Vão Central Steel Frame: 3,50 m (largura) × 5,00 m (comp.) = 17,50 m²';

    if (floorKey === 'painel_wall') {
      // Viga metálica U150 + Painel Wall 40mm
      el('rect', { x: 55, y: 108, width: 290, height: 18, fill: '#475569', stroke: '#1e293b', 'stroke-width': 1.2 }, svg);
      el('rect', { x: 55, y: 96, width: 290, height: 12, fill: '#e2c99e', stroke: '#92400e', 'stroke-width': 1.2 }, svg);
      el('rect', { x: 55, y: 90, width: 290, height: 6, fill: '#cbd5e1' }, svg);
      const t1 = el('text', { x: 200, y: 80, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#0f172a' }, svg);
      t1.textContent = 'Painel Wall 40 mm + Piso Vinílico/Porcelanato';
      const t2 = el('text', { x: 200, y: 142, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#1d4ed8' }, svg);
      t2.textContent = '7 Vigas Metálicas U150×60 (vão 3,50 m · livre do solo)';
    } else if (floorKey === 'steel_deck') {
      el('rect', { x: 55, y: 112, width: 290, height: 18, fill: '#334155', stroke: '#0f172a', 'stroke-width': 1.2 }, svg);
      // Chapa trapezoidal MF-50
      let d = 'M 55 112 ';
      for (let x = 55; x < 345; x += 20) d += `L ${x + 5} 102 L ${x + 15} 102 L ${x + 20} 112 `;
      el('path', { d, fill: 'none', stroke: '#0284c7', 'stroke-width': 2 }, svg);
      el('rect', { x: 55, y: 86, width: 290, height: 24, fill: 'rgba(148, 163, 184, 0.72)', stroke: '#475569', 'stroke-width': 1.2 }, svg);
      const t1 = el('text', { x: 200, y: 76, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#0f172a' }, svg);
      t1.textContent = 'Concreto 10 cm + Tela Q-92 sobre Steel Deck MF-50';
      const t2 = el('text', { x: 200, y: 144, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#1d4ed8' }, svg);
      t2.textContent = '4 Vigas Perfil W150×18 (apoiadas nas sapatas/containers)';
    } else {
      // Radier sobre aterro
      el('rect', { x: 55, y: 112, width: 290, height: 43, fill: '#a89076', stroke: '#785a3c', 'stroke-width': 1 }, svg);
      el('rect', { x: 55, y: 92, width: 290, height: 20, fill: '#94a3b8', stroke: '#334155', 'stroke-width': 1.5 }, svg);
      el('line', { x1: 60, y1: 102, x2: 340, y2: 102, stroke: '#dc2626', 'stroke-width': 1.8, 'stroke-dasharray': '5 3' }, svg);
      const t1 = el('text', { x: 200, y: 82, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#0f172a' }, svg);
      t1.textContent = 'Laje Radier 12 cm + Tela Q-138 + Lona';
      const t2 = el('text', { x: 200, y: 136, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#fff' }, svg);
      t2.textContent = 'Aterro Compactado + Brita (38 cm)';
    }
  }

  function renderQdcSvg(host) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '0 0 440 155', preserveAspectRatio: 'xMidYMid meet' }, host);
    el('rect', { x: 8, y: 8, width: 424, height: 139, rx: 6, fill: '#1e293b', stroke: '#0f172a', 'stroke-width': 2 }, svg);
    const title = el('text', { x: 20, y: 24, fill: '#f8fafc', 'font-size': 10, 'font-weight': 700 }, svg);
    title.textContent = 'QDC 24 MÓDULOS DIN — TRILHO 1 (PROTEÇÃO) + TRILHO 2 (12 CIRCUITOS)';

    // Trilho 1: Geral 63A, DPS x2, IDR 63A
    const topMods = [
      ['GERAL', '63A 2P', '#dc2626', 44],
      ['DPS F1', '45kA', '#f59e0b', 34],
      ['DPS F2', '45kA', '#f59e0b', 34],
      ['DPS N', '45kA', '#0284c7', 34],
      ['IDR', '63A 30mA', '#16a34a', 52],
      ['MEDIDOR', 'Wi-Fi', '#7c3aed', 48],
      ['BEP', 'Terra Cont.', '#ca8a04', 64],
    ];
    let tx = 20;
    for (const [l1, l2, col, w] of topMods) {
      el('rect', { x: tx, y: 34, width: w, height: 42, rx: 3, fill: '#f8fafc', stroke: col, 'stroke-width': 2 }, svg);
      el('rect', { x: tx + 3, y: 50, width: w - 6, height: 10, fill: col }, svg);
      const t1 = el('text', { x: tx + w / 2, y: 46, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: '#0f172a' }, svg);
      t1.textContent = l1;
      const t2 = el('text', { x: tx + w / 2, y: 71, 'text-anchor': 'middle', 'font-size': 7, 'font-weight': 700, fill: '#334155' }, svg);
      t2.textContent = l2;
      tx += w + 8;
    }

    // Trilho 2: C1..C12
    const cColors = ['#0284c7', '#0284c7', '#475569', '#475569', '#475569', '#d97706', '#dc2626', '#dc2626', '#059669', '#059669', '#7c3aed', '#0ea5e9'];
    for (let i = 0; i < 12; i++) {
      const bx = 20 + i * 33;
      el('rect', { x: bx, y: 90, width: 29, height: 42, rx: 3, fill: '#f8fafc', stroke: cColors[i], 'stroke-width': 1.8 }, svg);
      el('rect', { x: bx + 4, y: 106, width: 21, height: 9, fill: cColors[i] }, svg);
      const tc = el('text', { x: bx + 14.5, y: 102, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 800, fill: '#0f172a' }, svg);
      tc.textContent = 'C' + (i + 1);
      const ta = el('text', { x: bx + 14.5, y: 127, 'text-anchor': 'middle', 'font-size': 6.8, 'font-weight': 700, fill: '#334155' }, svg);
      ta.textContent = CasaData.ELECTRICAL_SPEC.circuits[i].breaker.split(' ')[0] + 'A';
    }
  }

  function renderHydraulicSvg(host) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '0 0 460 190', preserveAspectRatio: 'xMidYMid meet' }, host);
    el('rect', { x: 0, y: 0, width: 460, height: 190, fill: '#f8fafc' }, svg);

    // 1. Hidrômetro (Rua frente) -> Alimentação Ø25mm -> Torre Fundos 2.000L
    el('rect', { x: 14, y: 18, width: 64, height: 32, rx: 4, fill: '#0f766e' }, svg);
    const th = el('text', { x: 46, y: 32, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: '#fff' }, svg);
    th.textContent = 'Hidrômetro';
    const th2 = el('text', { x: 46, y: 44, 'text-anchor': 'middle', 'font-size': 7.5, fill: '#ccfbf1' }, svg);
    th2.textContent = 'Rua Frente';

    el('line', { x1: 78, y1: 34, x2: 142, y2: 34, stroke: '#0f766e', 'stroke-width': 2.6, 'stroke-dasharray': '5 3' }, svg);
    const ta = el('text', { x: 110, y: 27, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 700, fill: '#0f766e' }, svg);
    ta.textContent = 'Ø25mm';

    // Torre Caixa d'Água 2.000L (Fundos H=4,5m) -> Espera Lavanderia Fundão
    el('rect', { x: 144, y: 10, width: 108, height: 48, rx: 6, fill: '#0284c7', stroke: '#0c4a6e', 'stroke-width': 2 }, svg);
    const tc = el('text', { x: 198, y: 28, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: '#fff' }, svg);
    tc.textContent = "Caixa d'Água 2.000 L";
    const tc2 = el('text', { x: 198, y: 41, 'text-anchor': 'middle', 'font-size': 7.8, fill: '#e0f2fe' }, svg);
    tc2.textContent = 'Torre Fundos (H=4,5m)';
    const tc3 = el('text', { x: 198, y: 52, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 700, fill: '#fde047' }, svg);
    tc3.textContent = 'Barrilete Ø32mm (RG)';

    el('line', { x1: 252, y1: 34, x2: 318, y2: 34, stroke: '#0284c7', 'stroke-width': 2.4, 'stroke-dasharray': '4 3' }, svg);
    const tr4 = el('text', { x: 285, y: 27, 'text-anchor': 'middle', 'font-size': 7.2, 'font-weight': 800, fill: '#0369a1' }, svg);
    tr4.textContent = 'R4 Ø25';
    el('rect', { x: 320, y: 16, width: 126, height: 36, rx: 4, fill: '#e0f2fe', stroke: '#0369a1', 'stroke-width': 1.4, 'stroke-dasharray': '4 2' }, svg);
    const tlf = el('text', { x: 383, y: 31, 'text-anchor': 'middle', 'font-size': 8.0, 'font-weight': 800, fill: '#0c4a6e' }, svg);
    tlf.textContent = 'Espera Lavanderia (Fundão)';
    const tlf2 = el('text', { x: 383, y: 43, 'text-anchor': 'middle', 'font-size': 7.2, fill: '#0369a1' }, svg);
    tlf2.textContent = 'Água Ø25 + Esgoto Ø100';

    // 2. Distribuição Água Fria (Ramal Esq. R1 + Ramal Dir. R2/R3)
    el('path', { d: 'M 198 58 V 74 H 95 V 92 M 198 74 H 282 V 92', fill: 'none', stroke: '#0284c7', 'stroke-width': 2.8 }, svg);
    el('circle', { cx: 198, cy: 67, r: 6.5, fill: '#ef4444' }, svg);
    const trg = el('text', { x: 212, y: 70, 'font-size': 7.5, 'font-weight': 800, fill: '#b91c1c' }, svg);
    trg.textContent = 'RG';

    el('rect', { x: 35, y: 92, width: 120, height: 30, rx: 4, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.5 }, svg);
    const tb1 = el('text', { x: 95, y: 105, 'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 800, fill: '#0369a1' }, svg);
    tb1.textContent = 'Ramal Esq. Ø25 (R1)';
    const tb1b = el('text', { x: 95, y: 116, 'text-anchor': 'middle', 'font-size': 7.2, fill: '#0c4a6e' }, svg);
    tb1b.textContent = 'Banho Suíte (Box/Pia/WC)';

    el('rect', { x: 210, y: 92, width: 144, height: 30, rx: 4, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.5 }, svg);
    const tb2 = el('text', { x: 282, y: 105, 'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 800, fill: '#0369a1' }, svg);
    tb2.textContent = 'Ramal Dir. Ø25 (R2 / R3)';
    const tb2b = el('text', { x: 282, y: 116, 'text-anchor': 'middle', 'font-size': 7.2, fill: '#0c4a6e' }, svg);
    tb2b.textContent = 'Banho Visitas + Despensa + Coz.';

    // 3. Escoamento Esgoto para FRENTE (Lavanderia Fundão -> CI-2/CG -> CI-3 + CI-1 -> Fossa Frontal -> Sumidouro)
    el('path', { d: 'M 383 52 V 156 M 95 122 V 156 H 405 M 282 122 V 156', fill: 'none', stroke: '#92400e', 'stroke-width': 2.5, 'stroke-dasharray': '5 3' }, svg);
    el('rect', { x: 83, y: 146, width: 24, height: 18, rx: 2, fill: '#e2e8f0', stroke: '#475569' }, svg);
    const tci1 = el('text', { x: 95, y: 158, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: '#0f172a' }, svg);
    tci1.textContent = 'CI-1';

    el('circle', { cx: 215, cy: 156, r: 11, fill: '#fef3c7', stroke: '#b45309', 'stroke-width': 1.5 }, svg);
    const tcg = el('text', { x: 215, y: 159, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: '#78350f' }, svg);
    tcg.textContent = 'CG';

    el('rect', { x: 268, y: 146, width: 28, height: 18, rx: 2, fill: '#e2e8f0', stroke: '#475569' }, svg);
    const tci2 = el('text', { x: 282, y: 158, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: '#0f172a' }, svg);
    tci2.textContent = 'CI-2';

    el('rect', { x: 318, y: 138, width: 70, height: 34, rx: 4, fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 1.5 }, svg);
    const tf = el('text', { x: 353, y: 152, 'text-anchor': 'middle', 'font-size': 7.6, 'font-weight': 800, fill: '#0f172a' }, svg);
    tf.textContent = 'Fossa (Frente)';
    const tf2 = el('text', { x: 353, y: 164, 'text-anchor': 'middle', 'font-size': 7, fill: '#334155' }, svg);
    tf2.textContent = '1.500 L + Filtro';

    el('rect', { x: 394, y: 138, width: 54, height: 34, rx: 4, fill: '#d6d3d1', stroke: '#57534e', 'stroke-width': 1.5 }, svg);
    const ts = el('text', { x: 421, y: 158, 'text-anchor': 'middle', 'font-size': 7.8, 'font-weight': 800, fill: '#1c1917' }, svg);
    ts.textContent = 'Sumidouro';
  }

  function renderSteelFrameSvg(host) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '-10 -5 460 195', preserveAspectRatio: 'xMidYMid meet' }, host);
    el('rect', { x: 0, y: 0, width: 440, height: 185, fill: '#0f172a', rx: 6 }, svg);

    // Piso base (Painel Wall +0,50m)
    el('rect', { x: 30, y: 155, width: 380, height: 8, fill: '#c88c4b' }, svg);

    // Guia inferior U90 & Superior inclinada (Fundo esquerda y=30 alt 4,50m -> Frente direita y=70 alt 3,10m)
    el('line', { x1: 40, y1: 155, x2: 395, y2: 155, stroke: '#94a3b8', 'stroke-width': 3 }, svg);
    el('line', { x1: 40, y1: 35, x2: 395, y2: 75, stroke: '#e2e8f0', 'stroke-width': 3 }, svg);
    el('line', { x1: 40, y1: 52, x2: 395, y2: 92, stroke: '#cbd5e1', 'stroke-width': 2.2 }, svg);

    // Montantes C90 a cada 60cm + treliça Warren inclinada superior + X de contraventamento
    for (let i = 0; i <= 10; i++) {
      const x = 40 + i * 35.5;
      const topY = 35 + (i / 10) * 40;
      el('line', { x1: x, y1: topY + 17, x2: x, y2: 155, stroke: '#64748b', 'stroke-width': 2 }, svg);
      if (i < 10) {
        const nx = 40 + (i + 1) * 35.5;
        const nTopY = 35 + ((i + 1) / 10) * 40;
        el('line', { x1: x, y1: topY + 17, x2: nx, y2: nTopY, stroke: '#38bdf8', 'stroke-width': 1.8 }, svg);
      }
    }
    // Contravento em X nas extremidades
    el('line', { x1: 40, y1: 155, x2: 111, y2: 60, stroke: '#f59e0b', 'stroke-width': 1.5, 'stroke-dasharray': '4 2' }, svg);
    el('line', { x1: 40, y1: 52, x2: 111, y2: 155, stroke: '#f59e0b', 'stroke-width': 1.5, 'stroke-dasharray': '4 2' }, svg);

    // Porta ripada de madeira no meio destacada
    el('line', { x1: 185, y1: 68, x2: 185, y2: 155, stroke: '#d97706', 'stroke-width': 2.5, 'stroke-dasharray': '4 2' }, svg);

    const t1 = el('text', { x: 220, y: 18, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: '#f8fafc' }, svg);
    t1.textContent = 'CORTE LONGITUDINAL — ESQUELETO STEEL FRAME (5,00 m + VARANDA 2,50 m)';
    const t2 = el('text', { x: 110, y: 174, 'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 700, fill: '#93c5fd' }, svg);
    t2.textContent = 'Sala Estar/Jantar (Pátio · H=4,50m)';
    const t3 = el('text', { x: 295, y: 174, 'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 700, fill: '#fde68a' }, svg);
    t3.textContent = 'Porta Madeira Ripada → Sala TV + Varanda (H=3,10m)';
  }

  function renderCrossSectionSvg(svgHost, layout) {
    svgHost.innerHTML = '';
    const svg = el('svg', { viewBox: '-145 -100 1090 515', preserveAspectRatio: 'xMidYMid meet' }, svgHost);

    const U = 100;
    const groundY = 340;
    const deckY = groundY - 0.50 * U; // 290
    const roofY = deckY - 2.90 * U; // 0
    const ridgeY = roofY - 0.65 * U;

    // Solo
    el('rect', { x: -80, y: groundY, width: 1000, height: 60, fill: '#d6e3c8' }, svg);
    el('line', { x1: -80, y1: groundY, x2: 920, y2: groundY, stroke: '#4d7c0f', 'stroke-width': 2.5 }, svg);

    // Sapatas de concreto (0,50 m)
    for (const px of [0.22, 2.22, 4.19, 6.16, 8.16]) {
      el('rect', { x: px * U - 16, y: deckY, width: 32, height: 0.50 * U, fill: '#94a3b8', stroke: '#475569', 'stroke-width': 1.5 }, svg);
      el('rect', { x: px * U - 28, y: groundY - 8, width: 56, height: 14, fill: '#64748b' }, svg);
    }

    // Varanda frontal contínua (8,38 m)
    el('rect', { x: -12, y: deckY - 8, width: 8.38 * U + 24, height: 10, fill: '#c88c4b', stroke: '#784c1d', 'stroke-width': 1.4 }, svg);

    // Container Esquerdo
    el('rect', { x: 0, y: roofY, width: 2.44 * U, height: 2.90 * U, fill: '#333b46', stroke: '#0f172a', 'stroke-width': 2 }, svg);
    for (let cx = 14; cx < 244; cx += 14) {
      el('line', { x1: cx, y1: roofY + 2, x2: cx, y2: deckY - 8, stroke: '#475569', 'stroke-width': 2 }, svg);
    }
    const tL = el('text', { x: 122, y: roofY + 135, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 13, 'font-weight': 700 }, svg);
    tL.textContent = 'Container Esq.';
    const tL2 = el('text', { x: 122, y: roofY + 154, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-size': 10.5 }, svg);
    tL2.textContent = 'Quarto / Closet / Banho / Esc.';

    // Container Direito
    el('rect', { x: 5.94 * U, y: roofY, width: 2.44 * U, height: 2.90 * U, fill: '#333b46', stroke: '#0f172a', 'stroke-width': 2 }, svg);
    for (let cx = 594 + 14; cx < 838; cx += 14) {
      el('line', { x1: cx, y1: roofY + 2, x2: cx, y2: deckY - 8, stroke: '#475569', 'stroke-width': 2 }, svg);
    }
    const tR = el('text', { x: 716, y: roofY + 135, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 13, 'font-weight': 700 }, svg);
    tR.textContent = 'Container Dir.';
    const tR2 = el('text', { x: 716, y: roofY + 154, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-size': 10.5 }, svg);
    tR2.textContent = 'Coz. / Despensa / Banho / Visitas';

    // Sobre-telhados ventilados acima dos containers (+24 cm)
    el('rect', { x: -12, y: roofY - 26, width: 262, height: 8, fill: '#1e293b' }, svg);
    el('rect', { x: 588, y: roofY - 26, width: 262, height: 8, fill: '#1e293b' }, svg);
    for (const sx of [15, 122, 228, 608, 716, 822]) {
      el('rect', { x: sx - 3, y: roofY - 18, width: 6, height: 18, fill: '#475569' }, svg);
    }

    // Steel Frame Central + Clerestório elevado + Telhado Diagonal
    el('rect', { x: 2.44 * U, y: roofY, width: 3.50 * U, height: 2.90 * U, fill: '#f4efe6', stroke: '#334155', 'stroke-width': 1.8 }, svg);
    el('rect', { x: 2.44 * U, y: roofY - 95, width: 3.50 * U, height: 95, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.5, opacity: 0.78 }, svg);
    el('rect', { x: 2.38 * U, y: roofY - 103, width: 3.62 * U, height: 10, fill: '#0f172a' }, svg);
    el('rect', { x: 2.44 * U, y: roofY - 93, width: 3.50 * U, height: 6, fill: '#c88e52' }, svg);
    el('rect', { x: 2.62 * U, y: roofY + 35, width: 3.14 * U, height: 2.55 * U - 8, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.5, opacity: 0.7 }, svg);
    el('line', { x1: 4.19 * U, y1: roofY + 35, x2: 4.19 * U, y2: deckY - 8, stroke: '#0369a1', 'stroke-width': 1.8 }, svg);

    const tCler = el('text', { x: 419, y: roofY - 45, 'text-anchor': 'middle', fill: '#0369a1', 'font-size': 10.5, 'font-weight': 700 }, svg);
    tCler.textContent = 'Clerestório + Telhado Diagonal p/ Frente (Forro Ripado)';

    const tC = el('text', { x: 419, y: roofY + 135, 'text-anchor': 'middle', fill: '#0f172a', 'font-size': 13, 'font-weight': 700 }, svg);
    tC.textContent = 'Steel Frame (5,00 × 3,50 m)';
    const tC2 = el('text', { x: 419, y: roofY + 154, 'text-anchor': 'middle', fill: '#334155', 'font-size': 11 }, svg);
    tC2.textContent = 'Sala de Estar & Sala de TV';

    const dimCol = '#1d4ed8';
    const drawDimH = (x0, x1, y, lbl, bold) => {
      el('line', { x1: x0, y1: y, x2: x1, y2: y, stroke: dimCol, 'stroke-width': bold ? 2 : 1.4 }, svg);
      el('line', { x1: x0, y1: y - 7, x2: x0, y2: y + 7, stroke: dimCol, 'stroke-width': 1.5 }, svg);
      el('line', { x1: x1, y1: y - 7, x2: x1, y2: y + 7, stroke: dimCol, 'stroke-width': 1.5 }, svg);
      const t = el('text', { x: (x0 + x1) / 2, y: y - 6, 'text-anchor': 'middle', fill: dimCol, 'font-size': bold ? 13 : 11.5, 'font-weight': 700 }, svg);
      t.textContent = lbl;
    };

    drawDimH(0, 244, 370, '2,44 m');
    drawDimH(244, 594, 370, '3,50 m');
    drawDimH(594, 838, 370, '2,44 m');
    drawDimH(0, 838, 400, '8,38 m (Largura Casa + Varanda)', true);

    el('line', { x1: -36, y1: roofY, x2: -36, y2: deckY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    el('line', { x1: -44, y1: roofY, x2: -28, y2: roofY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    el('line', { x1: -44, y1: deckY, x2: -28, y2: deckY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    const th = el('text', { x: -46, y: (roofY + deckY) / 2, 'text-anchor': 'end', fill: dimCol, 'font-size': 12, 'font-weight': 700 }, svg);
    th.textContent = '2,90 m (HC)';

    el('line', { x1: 870, y1: deckY, x2: 870, y2: groundY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    el('line', { x1: 862, y1: deckY, x2: 878, y2: deckY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    el('line', { x1: 862, y1: groundY, x2: 878, y2: groundY, stroke: dimCol, 'stroke-width': 1.6 }, svg);
    const te = el('text', { x: 882, y: (deckY + groundY) / 2 + 4, fill: dimCol, 'font-size': 11.5, 'font-weight': 700 }, svg);
    te.textContent = '0,50 m';
  }

  function renderEngineeringView(host, layout, footings, state, callbacks) {
    const soil = footings.soil;
    const t = footings.totals;
    const floor = CasaData.FLOOR_SYSTEMS[state.floorSystem] || CasaData.FLOOR_SYSTEMS.painel_wall;
    const L = layout.constants.LOT;
    const elecTakeoff = CasaData.computeElectricalTakeoff(layout);
    const plumbTakeoff = CasaData.computePlumbingTakeoff(layout);

    const soilButtons = Object.values(CasaData.SOIL_TYPES)
      .map((s) => `<button class="eng-pill ${s.key === soil.key ? 'active' : ''}" data-soil="${s.key}">${s.shortLabel}</button>`)
      .join('');

    const floorCards = Object.values(CasaData.FLOOR_SYSTEMS)
      .map((fl) => `
        <div class="floor-option ${fl.key === floor.key ? 'active' : ''}" data-floor="${fl.key}">
          <div class="floor-opt-head">
            <strong>${fl.name}</strong>
            <span class="tag">${fl.badge}</span>
          </div>
          <div class="floor-opt-meta">Capacidade: ${fl.capacity} · Peso próprio: ${fl.deadWeight}</div>
          <p class="muted" style="font-size:12px;margin-top:4px">${fl.summary}</p>
        </div>
      `)
      .join('');

    const sideLabel = { left: 'Esquerda', center: 'Centro', right: 'Direita' };
    const rowsHtml = layout.rooms
      .map((r) => `
        <tr>
          <td><strong>${r.name}</strong></td>
          <td><span class="side-pill ${r.side}">${sideLabel[r.side]}</span></td>
          <td>${fmtM(r.width)} × ${fmtM(r.length)}</td>
          <td>${fmtArea(r.grossArea)}</td>
          <td>${fmtArea(r.netArea)}</td>
        </tr>
      `)
      .join('');

    host.innerHTML = `
      <div class="section-grid two-col">
        <!-- Card 1: Dimensionamento das Sapatas -->
        <div class="card">
          <div class="card-header">
            <h2>Dimensionamento das Sapatas (Fundações)</h2>
            <div class="pill-group">${soilButtons}</div>
          </div>
          <div class="eng-kpis">
            <div class="kpi-box"><span class="kpi-label">Total Sapatas</span><strong>${t.countAll} un</strong><small class="muted">12 cont. + 4 var. + 6 gar.</small></div>
            <div class="kpi-box"><span class="kpi-label">Sapata Container</span><strong>${Math.round(soil.container.b * 100)}×${Math.round(soil.container.l * 100)}×${Math.round(soil.container.h * 100)} cm</strong><small class="muted">Prof. ${fmtM(soil.container.depth)}</small></div>
            <div class="kpi-box"><span class="kpi-label">Concreto fck 25</span><strong>${t.concreteTotalM3.toFixed(2).replace('.', ',')} m³</strong><small class="muted">c/ 10% perda</small></div>
            <div class="kpi-box"><span class="kpi-label">Aço CA-50</span><strong>${t.rebarTotalKg} kg</strong><small class="muted">${soil.container.rebarSpec}</small></div>
          </div>
          <div id="sapataSvgHost" class="section-svg-host" style="margin-top:10px"></div>
          <p class="muted" style="font-size:11.5px;margin-top:8px">
            <strong>Solo:</strong> ${soil.label}. ${soil.note}<br/>
            <em>Pré-dimensionamento estimativo para cargas típicas de container 40ft HC; validar com sondagem SPT e engenheiro civil (ART).</em>
          </p>
        </div>

        <!-- Card 2: Piso do Módulo Central Steel Frame (5,00 x 3,50 m) -->
        <div class="card">
          <div class="card-header">
            <h2>Piso do Steel Frame (5,00 × 3,50 m = 17,50 m²)</h2>
            <span class="tag">Escolha o material estrutural</span>
          </div>
          <div class="floor-options-list">${floorCards}</div>
          <div id="floorSvgHost" class="section-svg-host" style="margin-top:10px"></div>
          <div class="material-box">
            <strong>Lista de materiais (${floor.name}):</strong>
            <ul class="feature-list">
              ${floor.materials.map((m) => `<li>${m}</li>`).join('')}
            </ul>
          </div>
        </div>

        <!-- Card 3: Elétrica (NBR 5410), QDC & Automação -->
        <div class="card">
          <div class="card-header">
            <h2>Elétrica, QDC (24 DIN) &amp; Automação</h2>
            <span class="tag">NBR 5410 · Equipotencialização Containers</span>
          </div>
          <div class="material-box" style="margin-top:0;margin-bottom:10px">
            <div><strong>Entrada:</strong> ${CasaData.ELECTRICAL_SPEC.supply}</div>
            <div><strong>Geral &amp; Proteção:</strong> ${CasaData.ELECTRICAL_SPEC.mainBreaker} · ${CasaData.ELECTRICAL_SPEC.protection}</div>
            <div style="margin-top:4px;color:#fca5a5"><strong>Aterramento:</strong> ${CasaData.ELECTRICAL_SPEC.grounding}</div>
          </div>
          <div id="qdcSvgHost" class="section-svg-host" style="margin-bottom:10px"></div>
          <div style="max-height:230px;overflow-y:auto">
            <table class="area-table" style="font-size:11.5px">
              <thead><tr><th>Circ.</th><th>Carga</th><th>Tensão</th><th>Disj.</th><th>Cabo</th></tr></thead>
              <tbody>
                ${CasaData.ELECTRICAL_SPEC.circuits.map((c) => `<tr><td><strong>${c.id}</strong></td><td>${c.desc}</td><td>${c.volt}</td><td>${c.breaker}</td><td>${c.wire}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="material-box" style="margin-top:10px">
            <strong>Automação Residencial (${CasaData.AUTOMATION_SPEC.hub}):</strong>
            <ul class="feature-list">
              ${CasaData.AUTOMATION_SPEC.items.map((x) => `<li>${x}</li>`).join('')}
            </ul>
          </div>
        </div>

        <!-- Card 4: Hidráulica, Esgoto & Drenagem (NBR 5626 / 8160) -->
        <div class="card">
          <div class="card-header">
            <h2>Hidráulica, Esgoto &amp; Drenagem</h2>
            <span class="tag">NBR 5626 / 8160</span>
          </div>
          <div id="hydraulicSvgHost" class="section-svg-host" style="margin-bottom:10px"></div>
          <div class="material-box" style="margin-top:0">
            <ul class="feature-list" style="margin-top:0">
              <li><strong>Reservatório:</strong> ${CasaData.HYDRAULIC_SPEC.reservoir}</li>
              <li><strong>Água Fria:</strong> ${CasaData.HYDRAULIC_SPEC.coldPipes}</li>
              <li><strong>Água Quente:</strong> ${CasaData.HYDRAULIC_SPEC.hotWater}</li>
              <li><strong>Esgoto:</strong> ${CasaData.HYDRAULIC_SPEC.sewage}</li>
              <li><strong>Caixa de Gordura:</strong> ${CasaData.HYDRAULIC_SPEC.greaseTrap}</li>
              <li><strong>Tratamento:</strong> ${CasaData.HYDRAULIC_SPEC.treatment}</li>
              <li><strong>Águas Pluviais:</strong> ${CasaData.HYDRAULIC_SPEC.stormwater}</li>
            </ul>
          </div>
        </div>

        <!-- Card 4b: Dimensionamento Estrutural Light Steel Framing (NBR 15253) -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Dimensionamento Estrutural Light Steel Framing (Módulo Central 5,00 × 3,50 m)</h2>
            <span class="tag">${CasaData.STEEL_FRAME_SPEC.standard} · ~${CasaData.STEEL_FRAME_SPEC.totalWeightKg} kg aço</span>
          </div>
          <div class="two-subgrid">
            <div>
              <div id="steelFrameSvgHost" class="section-svg-host" style="margin-bottom:8px"></div>
              <div class="muted" style="font-size:11.5px">
                <strong>Geometria:</strong> ${CasaData.STEEL_FRAME_SPEC.module}<br/>
                <strong>Fixação:</strong> ${CasaData.STEEL_FRAME_SPEC.fasteners}
              </div>
            </div>
            <div>
              <table class="area-table" style="font-size:11.5px">
                <thead><tr><th>Elemento LSF</th><th>Perfil Galvanizado</th><th>Espaçamento</th><th>Quant. Est.</th></tr></thead>
                <tbody>
                  ${CasaData.STEEL_FRAME_SPEC.profiles.map((p) => `<tr><td><strong>${p.elem}</strong></td><td>${p.profile}</td><td>${p.spacing}</td><td>${p.qty}</td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Card 5: Tomadas NBR 5410 & Metragem de Fios por Circuito -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Tomadas Dimensionadas (ABNT NBR 5410) &amp; Medição de Fios</h2>
            <div class="budget-actions">
              <span class="tag">${elecTakeoff.totalTugs} TUGs + ${elecTakeoff.totalTues} TUEs · Queda ΔV ≤ 4%</span>
              <button id="btnExportTakeoffCsv" class="tool-btn">Exportar Lista Elétrica + Hidráulica (.CSV)</button>
            </div>
          </div>
          <div class="two-subgrid">
            <div>
              <div class="section-title">Auditoria de Tomadas por Ambiente (NBR 5410)</div>
              <table class="area-table" style="font-size:11.5px">
                <thead><tr><th>Ambiente</th><th>Perím.</th><th>Mín. ABNT</th><th>Projetado</th><th>Pot. TUG</th></tr></thead>
                <tbody>
                  ${elecTakeoff.roomAudit.map((r) => `
                    <tr>
                      <td><strong>${r.roomName}</strong></td>
                      <td>${fmtM(r.perimeterM)}</td>
                      <td>${r.abntMinTugs} un</td>
                      <td><strong>${r.plannedTugs} TUG</strong>${r.plannedTues ? ` + ${r.plannedTues} TUE` : ''} <span style="color:#34d399">✓</span></td>
                      <td>${r.tugPowerVA} VA</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <div>
              <div class="section-title">Lista de Compras — Cabos &amp; Eletrodutos</div>
              <table class="area-table" style="font-size:11.5px">
                <thead><tr><th>Material</th><th>Total (m)</th><th>Compra</th></tr></thead>
                <tbody>
                  ${elecTakeoff.shoppingList.map((s) => `
                    <tr>
                      <td>${s.material}</td>
                      <td><strong>${s.meters} m</strong></td>
                      <td>${s.rolls100m}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="section-title" style="margin-top:14px">Trajeto Completo de Cabeamento &amp; Queda de Tensão por Circuito (QDC → Destinos)</div>
          <div style="overflow-x:auto">
            <table class="area-table" style="font-size:11.5px">
              <thead><tr><th>Circuito</th><th>Trajeto (De → Até)</th><th>Condutores</th><th>Eletroduto</th><th>Fios Totais</th><th>ΔV% (ABNT ≤4%)</th></tr></thead>
              <tbody>
                ${elecTakeoff.routes.map((rt) => `
                  <tr>
                    <td><strong>${rt.id}</strong></td>
                    <td>${rt.route}</td>
                    <td>${rt.wireSpec}</td>
                    <td>${rt.conduitM} m (${rt.conduitType})</td>
                    <td><strong>${rt.wireTotalM} m</strong></td>
                    <td style="color:${rt.okAbnt ? '#34d399' : '#f87171'}"><strong>${rt.deltaVPct.toFixed(2).replace('.', ',')}% ${rt.okAbnt ? 'OK' : 'ALT'}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Card 6: Metragem Completa de Encanamento (Casa + Entorno 50x10 m) -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Metragem Completa de Encanamento — Casa + Entorno (NBR 5626 / 8160 / 10844)</h2>
            <span class="tag">Total Tubos: ${fmtM(plumbTakeoff.totalPipesM)} · Calhas: ${fmtM(plumbTakeoff.totalGuttersM)}</span>
          </div>
          <div style="overflow-x:auto">
            <table class="area-table" style="font-size:12px">
              <thead><tr><th>Trecho</th><th>Sistema</th><th>Trajeto Completo (Com +10% perdas)</th><th>Norma</th><th>Tubulação</th><th>Metragem</th><th>Barras 6 m</th></tr></thead>
              <tbody>
                ${plumbTakeoff.segments.map((p) => `
                  <tr>
                    <td><strong>${p.id}</strong></td>
                    <td>${p.group}</td>
                    <td>${p.route}</td>
                    <td><span class="tag">${p.standard}</span></td>
                    <td>${p.diameter}</td>
                    <td><strong>${fmtM(p.totalM)}</strong> <small class="muted">(líq. ${fmtM(p.netM)})</small></td>
                    <td>${p.id === 'P8' ? `${Math.ceil(p.totalM / 3)} pçs 3m` : `${p.bars6m} barras`}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Card 7: Corte Transversal -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Corte Transversal Esquemático (8,38 m)</h2>
            <span class="tag">Elevação 0,50 m · 40ft High Cube (2,90 m) · Varanda Coberta</span>
          </div>
          <div id="sectionSvgHost" class="section-svg-host"></div>
        </div>

        <!-- Card 4: Quadro de Áreas Completo -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Quadro de Áreas (Casa, Varanda, Garagem &amp; Terreno 50×10 m)</h2>
            <span class="tag">Cálculo em tempo real</span>
          </div>
          <table class="area-table">
            <thead>
              <tr><th>Ambiente</th><th>Bloco</th><th>Dimensões</th><th>Área Bruta</th><th>Área Útil</th></tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr>
                <td><strong>Garagem Separada (Frente do Terreno)</strong></td>
                <td><span class="side-pill right">Terreno</span></td>
                <td>5,80 m × 6,00 m</td>
                <td>${fmtArea(L.GARAGE.area)}</td>
                <td>2 vagas cobertas</td>
              </tr>
              <tr class="total-row">
                <td colspan="3">Total Área Interna Coberta da Casa (Containers + Steel Frame + Recepção)</td>
                <td>${fmtArea(layout.summary.coveredInternalArea)}</td>
                <td>Pátio Aberto: ${fmtArea(layout.summary.patioTotalArea)}</td>
              </tr>
              <tr class="total-row">
                <td colspan="3">Total Edificado Geral (Casa + Varanda ${fmtArea(layout.summary.deckArea)} + Garagem ${fmtArea(L.GARAGE.area)})</td>
                <td>${fmtArea(layout.summary.totalConstructed + L.GARAGE.area)}</td>
                <td>Terreno: ${fmtArea(L.AREA)} (10 × 50 m)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    renderSapataDetailSvg(document.getElementById('sapataSvgHost'), footings);
    renderFloorDetailSvg(document.getElementById('floorSvgHost'), floor.key);
    renderQdcSvg(document.getElementById('qdcSvgHost'));
    renderHydraulicSvg(document.getElementById('hydraulicSvgHost'));
    renderSteelFrameSvg(document.getElementById('steelFrameSvgHost'));
    renderCrossSectionSvg(document.getElementById('sectionSvgHost'), layout);

    host.querySelectorAll('[data-soil]').forEach((btn) => {
      btn.addEventListener('click', () => callbacks.onChangeSoil(btn.getAttribute('data-soil')));
    });
    host.querySelectorAll('[data-floor]').forEach((card) => {
      card.addEventListener('click', () => callbacks.onChangeFloor(card.getAttribute('data-floor')));
    });
    const btnCsv = document.getElementById('btnExportTakeoffCsv');
    if (btnCsv && callbacks.onExportTakeoffCsv) {
      btnCsv.addEventListener('click', callbacks.onExportTakeoffCsv);
    }
  }

  function renderArchEngineeringView(host, archModel, projectQuantities, state, callbacks) {
    if (!host) return;
    const cbs = callbacks || {};
    const projectName = (state && state.activeProjectName) || (archModel && archModel.name) || 'Projeto Ativo';

    if (!projectQuantities || projectQuantities.isEmpty) {
      host.innerHTML = `
        <div class="section-grid">
          <div class="card">
            <div class="card-header">
              <h2>Engenharia &amp; Quantitativos — ${esc(projectName)}</h2>
              <span class="tag">Sem geometria</span>
            </div>
            <div class="eng-kpis" style="margin-bottom:14px">
              <div class="kpi-box"><span class="kpi-label">Área Interna</span><strong>0,00 m²</strong><small class="muted">Área Externa: 0,00 m²</small></div>
              <div class="kpi-box"><span class="kpi-label">Paredes</span><strong>0 paredes</strong><small class="muted">0,00 m · 0,00 m² líq.</small></div>
              <div class="kpi-box"><span class="kpi-label">Aberturas</span><strong>0 aberturas</strong><small class="muted">0 portas · 0 janelas</small></div>
              <div class="kpi-box"><span class="kpi-label">Terreno</span><strong>Sem terreno</strong><small class="muted">Configure na Planta 2D</small></div>
            </div>
            <div class="material-box" style="margin-top:0;padding:16px;text-align:center">
              <p class="muted" style="margin:0;font-size:13px;line-height:1.5">
                Este projeto ainda não possui elementos geométricos. Desenhe paredes, cômodos ou configure um terreno na Planta 2D para gerar os cálculos de engenharia automaticamente.
              </p>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const s = resolveArchSummary(projectQuantities, archModel);
    const site = normalizeSiteData(projectQuantities);
    const groupedFurniture = groupFurnitureList(s.furniture);

    // Card 2: Terreno, Implantação & Recuos
    let siteCardBody = `
      <p class="muted" style="font-size:12.5px;margin:4px 0 0">
        Sem terreno vinculado (configure na Planta 2D se desejar)
      </p>
    `;
    let siteHeaderTag = '<span class="tag">Sem terreno</span>';

    if (site) {
      const streetLabel = STREET_ORIENT_LABELS[site.streetOrientation] || site.streetOrientation;
      siteHeaderTag = `<span class="tag">${fmtM(site.widthM)} × ${fmtM(site.lengthM)} = ${fmtArea(site.areaM2)}</span>`;

      const sb = site.setbacks;
      const renderSetbackBox = (label, val) => {
        if (val === null || val === undefined || !Number.isFinite(Number(val))) {
          return `<div class="kpi-box"><span class="kpi-label">${label}</span><strong>—</strong><small class="muted">Sem edificação</small></div>`;
        }
        const num = Number(val);
        const neg = num < 0;
        const boxStyle = neg
          ? 'style="border-color:rgba(248,113,113,0.65);background:rgba(248,113,113,0.12)"'
          : '';
        const valStyle = neg ? 'style="color:#f87171"' : '';
        const note = neg ? '<small style="color:#f87171;font-weight:600">Fora do lote</small>' : '<small class="muted">Dentro do lote</small>';
        return `<div class="kpi-box" ${boxStyle}><span class="kpi-label">${label}</span><strong ${valStyle}>${fmtM(num)}</strong>${note}</div>`;
      };

      const sbNegative = sb && sb.hasGeometry && [sb.front, sb.rear, sb.left, sb.right].some((v) => Number.isFinite(Number(v)) && Number(v) < 0);

      const siteElementsHtml = site.elements.length > 0
        ? `
          <div class="section-title" style="margin-top:14px">Elementos Externos do Terreno (${site.elements.length})</div>
          <div class="table-wrap" style="overflow-x:auto">
            <table class="area-table" style="font-size:12px">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Descrição</th>
                  <th>Dimensões</th>
                  <th>Área</th>
                  <th>Material</th>
                </tr>
              </thead>
              <tbody>
                ${site.elements.map((elItem) => `
                  <tr>
                    <td><span class="tag">${esc(SITE_ELEMENT_LABELS[elItem.type] || elItem.type)}</span></td>
                    <td><strong>${esc(elItem.label || SITE_ELEMENT_LABELS[elItem.type] || elItem.type)}</strong></td>
                    <td class="nowrap">${fmtM(elItem.widthM)} × ${fmtM(elItem.lengthM)}</td>
                    <td class="nowrap">${fmtArea(elItem.areaM2)}</td>
                    <td>${esc(elItem.material)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `
        : '<p class="muted" style="font-size:12px;margin:10px 0 0">Nenhum elemento externo cadastrado no terreno.</p>';

      siteCardBody = `
        <div class="eng-kpis">
          <div class="kpi-box"><span class="kpi-label">Dimensões do Lote</span><strong>${fmtM(site.widthM)} × ${fmtM(site.lengthM)}</strong><small class="muted">Área total: ${fmtArea(site.areaM2)}</small></div>
          <div class="kpi-box"><span class="kpi-label">Orientação da Rua</span><strong>${esc(streetLabel)}</strong><small class="muted">Referência de recuo frontal</small></div>
          <div class="kpi-box"><span class="kpi-label">Muros de Divisa</span><strong>${fmtArea(site.boundaryWallAreaM2)}</strong><small class="muted">${site.wallHeightM > 0 ? `Alt. ${fmtM(site.wallHeightM)}` : 'Área estimada de divisa'}</small></div>
          <div class="kpi-box" ${sbNegative ? 'style="border-color:rgba(248,113,113,0.65);background:rgba(248,113,113,0.12)"' : ''}>
            <span class="kpi-label">Implantação</span>
            <strong ${sbNegative ? 'style="color:#f87171"' : ''}>${sbNegative ? 'Fora dos limites' : (sb && sb.hasGeometry ? 'Dentro do lote' : 'Sem edificação')}</strong>
            <small class="muted">${site.elements.length} elemento(s) externo(s)</small>
          </div>
        </div>
        ${sb ? `
          <div class="section-title" style="margin-top:12px">Recuos Reais no Terreno</div>
          <div class="eng-kpis">
            ${renderSetbackBox('Recuo Frontal', sb.hasGeometry ? sb.front : null)}
            ${renderSetbackBox('Recuo Fundos', sb.hasGeometry ? sb.rear : null)}
            ${renderSetbackBox('Recuo Esquerdo', sb.hasGeometry ? sb.left : null)}
            ${renderSetbackBox('Recuo Direito', sb.hasGeometry ? sb.right : null)}
          </div>
        ` : ''}
        ${siteElementsHtml}
      `;
    }

    // Card 3: Quadro de Cômodos Reais
    let roomsTotalArea = 0;
    let roomsTotalPerim = 0;
    const roomsRowsHtml = s.rooms.map((r) => {
      const area = safeNum(r.areaM2 ?? r.floorArea);
      const perim = safeNum(r.perimeterM ?? r.perimeter);
      const isExt = Boolean(r.isExternal || r.type === 'external' || r.type === 'externo');
      const floorMat = r.floorMaterial || r.floorMaterialId || r.floor || '—';
      const ceilingH = safeNum(r.ceilingHeightM ?? r.heightM ?? r.height) || s.defaultCeilingH;
      roomsTotalArea += area;
      roomsTotalPerim += perim;
      return `
        <tr>
          <td><strong>${esc(r.name || 'Ambiente')}</strong></td>
          <td><span class="side-pill ${isExt ? 'right' : 'left'}">${isExt ? 'Externo' : 'Interno'}</span></td>
          <td class="nowrap">${fmtArea(area)}</td>
          <td class="nowrap">${fmtM(perim)}</td>
          <td>${esc(floorMat)}</td>
          <td class="nowrap">${fmtM(ceilingH)}</td>
        </tr>
      `;
    }).join('');

    const roomsCardBody = s.rooms.length > 0
      ? `
        <div class="table-wrap" style="overflow-x:auto">
          <table class="area-table" style="font-size:12px">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Tipo</th>
                <th>Área (m²)</th>
                <th>Perímetro (m)</th>
                <th>Piso</th>
                <th>Pé-direito</th>
              </tr>
            </thead>
            <tbody>
              ${roomsRowsHtml}
              <tr class="total-row">
                <td colspan="2">TOTAL (${s.rooms.length} ambiente(s) · Interna: ${fmtArea(s.internalAreaM2)} · Externa: ${fmtArea(s.externalAreaM2)})</td>
                <td class="nowrap">${fmtArea(roomsTotalArea)}</td>
                <td class="nowrap">${fmtM(roomsTotalPerim)}</td>
                <td colspan="2">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      `
      : '<p class="muted" style="font-size:12.5px;margin:4px 0 0">Nenhum cômodo fechado cadastrado ainda.</p>';

    // Card 4: Paredes & Composições Construtivas + Materiais Consolidados
    let wallsTotalLen = 0;
    let wallsTotalOpenings = 0;
    let wallsTotalNet = 0;
    let wallsTotalWeight = 0;
    const wallsRowsHtml = s.walls.map((w, idx) => {
      const geom = w.geometry || w;
      const len = safeNum(w.lengthM ?? geom.lengthM);
      const h = safeNum(w.heightM ?? geom.heightM);
      const th = safeNum(w.thicknessM ?? geom.thicknessM ?? w.thickness);
      const opArea = safeNum(w.openingsAreaM2 ?? geom.openingsAreaM2);
      const netArea = safeNum(w.netAreaM2 ?? geom.netAreaM2);
      const weight = safeNum(w.estimatedWeightKg ?? w.totalWeightKg);
      const sysRaw = w.assemblyName || WALL_SYSTEM_LABELS[w.constructionSystemId] || w.constructionSystemId || w.system || 'Padrão';
      const wallLabel = w.label || w.id || w.wallId || `Parede ${idx + 1}`;
      const wallId = w.wallId || w.id || '';
      const isExplicit = w.specificationSource === 'explicit';
      const specBadge = isExplicit
        ? '<span class="tag" style="color:#34d399;border-color:rgba(52,211,153,0.45);background:rgba(52,211,153,0.10)">Explícita</span>'
        : '<span class="tag tag-warn" title="Não especificada na construção original; hipótese técnica pelo sistema construtivo">Hipótese</span>';
      wallsTotalLen += len;
      wallsTotalOpenings += opArea;
      wallsTotalNet += netArea;
      wallsTotalWeight += weight;
      return `
        <tr>
          <td><strong>${esc(wallLabel)}</strong></td>
          <td>${esc(sysRaw)} ${specBadge}</td>
          <td class="nowrap">${fmtNum(len)} × ${fmtNum(h)} × ${fmtNum(th)} m</td>
          <td class="nowrap">${fmtArea(opArea)}</td>
          <td class="nowrap"><strong>${fmtArea(netArea)}</strong></td>
          <td class="nowrap">${fmtNum(weight, 1)} kg</td>
          <td class="nowrap">${wallId ? `<button type="button" class="mini-btn" data-inspect-wall="${esc(wallId)}">Inspecionar</button>` : '—'}</td>
        </tr>
      `;
    }).join('');

    const materialsRowsHtml = s.items.map((it) => `
      <tr>
        <td><strong>${esc(it.name || it.itemKey || 'Material')}</strong></td>
        <td>${esc(it.spec || '—')}</td>
        <td class="nowrap"><strong>${fmtNum(it.purchaseQuantity)}</strong></td>
        <td class="nowrap">${esc(it.commercialUnit || it.unit || 'un')}</td>
        <td class="nowrap">${it.estimatedWeightKg !== null && it.estimatedWeightKg !== undefined ? `${fmtNum(it.estimatedWeightKg, 1)} kg` : '—'}</td>
      </tr>
    `).join('');

    const wallsCardBody = `
      ${s.walls.length > 0 ? `
        <div class="table-wrap" style="overflow-x:auto">
          <table class="area-table" style="font-size:12px">
            <thead>
              <tr>
                <th>ID / Trecho</th>
                <th>Sistema / Composição</th>
                <th>Comp × Alt × Esp</th>
                <th>Vãos (m²)</th>
                <th>Área Líquida (m²)</th>
                <th>Peso Est. (kg)</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${wallsRowsHtml}
              <tr class="total-row">
                <td colspan="2">TOTAL (${s.walls.length} parede(s))</td>
                <td class="nowrap">${fmtM(wallsTotalLen)}</td>
                <td class="nowrap">${fmtArea(wallsTotalOpenings)}</td>
                <td class="nowrap">${fmtArea(wallsTotalNet)}</td>
                <td class="nowrap">${fmtNum(wallsTotalWeight, 1)} kg</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      ` : '<p class="muted" style="font-size:12.5px;margin:4px 0 0">Nenhuma parede cadastrada ainda.</p>'}
      ${s.items.length > 0 ? `
        <div class="section-title" style="margin-top:14px">Resumo Consolidado de Materiais &amp; Componentes (${s.items.length} itens)</div>
        <div class="table-wrap" style="overflow-x:auto">
          <table class="area-table" style="font-size:12px">
            <thead>
              <tr>
                <th>Material / Componente</th>
                <th>Especificação</th>
                <th>Qtd. Comercial</th>
                <th>Unidade</th>
                <th>Peso Est.</th>
              </tr>
            </thead>
            <tbody>
              ${materialsRowsHtml}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;

    // Card 5: Esquadrias & Mobiliário
    const openingsRowsHtml = s.openings.map((op) => {
      const isDoor = op.type === 'door';
      const ow = safeNum(op.widthM ?? op.width);
      const oh = safeNum(op.heightM ?? op.height);
      const sill = safeNum(op.sillHeightM ?? op.sillHeight);
      return `
        <tr>
          <td><span class="tag">${isDoor ? 'Porta' : 'Janela'}</span></td>
          <td><strong>${esc(op.label || (isDoor ? 'Porta' : 'Janela'))}</strong></td>
          <td class="nowrap">${fmtM(ow)} × ${fmtM(oh)}</td>
          <td class="nowrap">${fmtM(sill)}</td>
        </tr>
      `;
    }).join('');

    const furnitureRowsHtml = groupedFurniture.map((fg) => `
      <tr>
        <td><strong>${esc(fg.label)}</strong></td>
        <td><span class="tag">${esc(fg.type)}</span></td>
        <td class="nowrap"><strong>${fg.count} un</strong></td>
      </tr>
    `).join('');

    host.innerHTML = `
      <div class="section-grid two-col">
        <!-- Card 1: Resumo Arquitetônico & Estrutural do Projeto -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Resumo Arquitetônico &amp; Estrutural — ${esc(projectName)}</h2>
            <div class="budget-actions">
              <span class="tag">Cálculo dinâmico em tempo real</span>
              <button id="btnExportArchTakeoffCsv" class="tool-btn">Exportar Quantitativos CSV</button>
            </div>
          </div>
          <div class="eng-kpis">
            <div class="kpi-box">
              <span class="kpi-label">Área Interna</span>
              <strong>${fmtArea(s.internalAreaM2)}</strong>
              <small class="muted">Área Externa: ${fmtArea(s.externalAreaM2)}</small>
            </div>
            <div class="kpi-box">
              <span class="kpi-label">Paredes (Comp. / Líq.)</span>
              <strong>${fmtM(s.totalWallLengthM)}</strong>
              <small class="muted">Área líq.: ${fmtArea(s.totalWallNetAreaM2)}</small>
            </div>
            <div class="kpi-box">
              <span class="kpi-label">Peso Estimado Total</span>
              <strong>${fmtNum(s.totalEstimatedWeightKg, 1)} kg</strong>
              <small class="muted">${fmtNum(s.totalEstimatedWeightKg / 1000, 2)} t estimadas</small>
            </div>
            <div class="kpi-box">
              <span class="kpi-label">Aberturas &amp; Mobiliário</span>
              <strong>${s.doorCount} portas · ${s.windowCount} janelas</strong>
              <small class="muted">${s.furnitureCount} móveis · ${s.rooms.length} cômodos</small>
            </div>
          </div>
        </div>

        <!-- Card 2: Terreno, Implantação & Recuos -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Terreno, Implantação &amp; Recuos</h2>
            ${siteHeaderTag}
          </div>
          ${siteCardBody}
        </div>

        <!-- Card 3: Quadro de Cômodos Reais -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Quadro de Cômodos Reais</h2>
            <span class="tag">${s.rooms.length} ambiente(s)</span>
          </div>
          ${roomsCardBody}
        </div>

        <!-- Card 4: Paredes & Composições Construtivas -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Paredes &amp; Composições Construtivas</h2>
            <span class="tag">${s.walls.length} parede(s) · ${fmtArea(s.totalWallNetAreaM2)} líq.</span>
          </div>
          ${wallsCardBody}
        </div>

        <!-- Card 5: Esquadrias & Mobiliário -->
        <div class="card span-2">
          <div class="card-header">
            <h2>Esquadrias &amp; Mobiliário</h2>
            <span class="tag">${s.doorCount} portas · ${s.windowCount} janelas · ${s.furnitureCount} móveis</span>
          </div>
          <div class="two-subgrid">
            <div>
              <div class="section-title">Esquadrias (Portas &amp; Janelas)</div>
              ${s.openings.length > 0 ? `
                <div class="table-wrap" style="overflow-x:auto">
                  <table class="area-table" style="font-size:12px">
                    <thead><tr><th>Tipo</th><th>Descrição</th><th>Larg × Alt</th><th>Peitoril</th></tr></thead>
                    <tbody>${openingsRowsHtml}</tbody>
                  </table>
                </div>
              ` : '<p class="muted" style="font-size:12px">Nenhuma abertura cadastrada.</p>'}
            </div>
            <div>
              <div class="section-title">Mobiliário Agrupado (${s.furnitureCount} un)</div>
              ${groupedFurniture.length > 0 ? `
                <div class="table-wrap" style="overflow-x:auto">
                  <table class="area-table" style="font-size:12px">
                    <thead><tr><th>Móvel</th><th>Tipo</th><th>Qtd.</th></tr></thead>
                    <tbody>${furnitureRowsHtml}</tbody>
                  </table>
                </div>
              ` : '<p class="muted" style="font-size:12px">Nenhum móvel inserido.</p>'}
            </div>
          </div>
        </div>

        <!-- Card 6: Eficiência Construtiva — Comparador de Soluções -->
        <div id="engComparatorCard" class="card span-2">
          <div class="card-header">
            <h2>Eficiência Construtiva — Comparador de Soluções</h2>
            <div class="budget-actions">
              <label class="ctrl-field" style="flex-direction:row;align-items:center;gap:6px;">
                <span>Elemento</span>
                <select id="selComparePurpose">
                  <option value="cobertura" selected>Cobertura (4 telhas)</option>
                  <option value="parede">Paredes (4 sistemas)</option>
                </select>
              </label>
              <label class="ctrl-field" style="flex-direction:row;align-items:center;gap:6px;">
                <span>Prioridade</span>
                <select id="selComparePriority">
                  <option value="equilibrado" selected>Equilibrado (Custo-Benefício)</option>
                  <option value="baixo_peso">Menor Peso Estrutural</option>
                  <option value="conforto_termoacustico">Conforto Termoacústico</option>
                  <option value="menor_custo_inicial">Menor Custo Inicial</option>
                </select>
              </label>
            </div>
          </div>
          <div id="engComparatorBody"></div>
        </div>
      </div>
    `;

    const btnArchCsv = document.getElementById('btnExportArchTakeoffCsv');
    if (btnArchCsv && typeof cbs.onExportArchTakeoffCsv === 'function') {
      btnArchCsv.addEventListener('click', cbs.onExportArchTakeoffCsv);
    }

    host.querySelectorAll('[data-inspect-wall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof cbs.onInspectWall === 'function') {
          cbs.onInspectWall(btn.getAttribute('data-inspect-wall'));
        }
      });
    });

    const renderComparator = () => {
      const compBody = document.getElementById('engComparatorBody');
      const mi = root.CasaMaterialIntelligence;
      if (!compBody) return;
      if (!mi || typeof mi.recommendByPriority !== 'function') {
        compBody.innerHTML = '<p class="muted">Módulo MaterialIntelligence não carregado.</p>';
        return;
      }
      const purpose = document.getElementById('selComparePurpose')?.value || 'cobertura';
      const priority = document.getElementById('selComparePriority')?.value || 'equilibrado';
      const refArea = s.internalAreaM2 > 0 ? s.internalAreaM2 : 40;
      const rec = mi.recommendByPriority(purpose, priority, {
        areaM2: refArea,
        customPrices: (state && state.customPrices) || {},
      });
      const rows = (rec.rankedOptions || []).map((opt, idx) => `
        <tr>
          <td><strong>#${idx + 1} · ${esc(opt.name)}</strong><br><small class="muted">Índice: ${opt.efficiencyScore}/100 · Fontes: ${esc((opt.sources || []).join('; '))}</small></td>
          <td class="nowrap"><strong>R$ ${fmtNum(opt.refCostPerM2)}/m²</strong><br><small class="muted">${esc(opt.costRangeBrlM2 ? `Faixa ${opt.costRangeBrlM2.min}–${opt.costRangeBrlM2.max}` : '')}</small></td>
          <td class="nowrap">${fmtNum(opt.weightKgM2, 1)} kg/m²</td>
          <td><strong>${esc(opt.thermalPerformance?.label || '—')}</strong><br><small class="muted">${esc(opt.thermalPerformance?.detail || '')}</small></td>
          <td><strong>${esc(opt.acousticPerformance?.label || '—')}</strong><br><small class="muted">${esc(opt.acousticPerformance?.detail || '')}</small></td>
          <td>${esc(opt.durabilityYears)}<br><small class="muted">Manut.: ${esc(opt.maintenance)}</small></td>
          <td>${esc(opt.structureRequirement)}<br><small class="muted">Exec.: ${esc(opt.installationComplexity)}</small></td>
          <td><small>${esc((opt.limitations || []).join(' '))}</small></td>
        </tr>
      `).join('');

      compBody.innerHTML = `
        <div class="material-box" style="margin-bottom:10px;">
          <strong>Recomendação (${esc(rec.priorityProfile?.label || priority)}):</strong> ${esc(rec.rationale || '')}
          <div class="muted" style="font-size:11.5px;margin-top:4px;">${esc(rec.methodologyNote || '')}</div>
        </div>
        <div class="table-wrap" style="overflow-x:auto">
          <table class="area-table" style="font-size:12px">
            <thead>
              <tr>
                <th>Solução &amp; Índice</th>
                <th>Custo Ref.</th>
                <th>Peso/m²</th>
                <th>Térmico</th>
                <th>Acústico</th>
                <th>Durabilidade &amp; Manutenção</th>
                <th>Estrutura &amp; Instalação</th>
                <th>Limitações &amp; Premissas</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    };
    renderComparator();
    document.getElementById('selComparePurpose')?.addEventListener('change', renderComparator);
    document.getElementById('selComparePriority')?.addEventListener('change', renderComparator);
  }

  function renderDynamicBudgetView(host, budget, state, callbacks) {
    if (!host) return;
    const cbs = callbacks || {};
    const projectName = (state && state.activeProjectName) || 'Projeto Ativo';
    const finishMultipliers =
      (root.CasaCostEngine && root.CasaCostEngine.FINISH_MULTIPLIERS) ||
      (root.CasaBudget && root.CasaBudget.FINISH_MULTIPLIERS) || {
        economico: { key: 'economico', label: 'Econômico (-15%)', factor: 0.85 },
        medio: { key: 'medio', label: 'Padrão Médio (Base)', factor: 1.0 },
        alto: { key: 'alto', label: 'Alto Padrão (+28%)', factor: 1.28 },
      };

    const currentFinish = (state && state.finishLevel) || budget.finishLevel || 'medio';
    const finishOpts = Object.values(finishMultipliers)
      .map((f) => `<option value="${esc(f.key)}" ${currentFinish === f.key ? 'selected' : ''}>${esc(f.label)}</option>`)
      .join('');

    const bOpts = (state && state.budgetOptions) || {};
    const resOpts = (budget && budget.options) || {};
    const includeSite = bOpts.includeSite !== undefined ? Boolean(bOpts.includeSite) : resOpts.includeSite !== false;
    const includeFurniture = bOpts.includeFurniture !== undefined ? Boolean(bOpts.includeFurniture) : resOpts.includeFurniture !== false;
    const includeLabor = bOpts.includeLabor !== undefined ? Boolean(bOpts.includeLabor) : resOpts.includeLabor !== false;

    if (budget.isEmpty) {
      host.innerHTML = `
        <div class="section-grid">
          <div class="card">
            <div class="card-header">
              <h2>Estimativa de Custos — ${esc(projectName)}</h2>
              <div class="budget-actions">
                <span class="tag">${esc(budget.region || 'Estimativa preliminar')}</span>
                <button id="btnResetPrices" class="mini-btn" disabled>Restaurar Preços Padrão</button>
                <button id="btnExportCsv" class="tool-btn" disabled>Exportar .CSV</button>
              </div>
            </div>

            <div class="budget-controls" style="opacity:0.6">
              <label class="ctrl-field">
                <span>Padrão de Acabamento</span>
                <select id="selFinish" disabled>${finishOpts}</select>
              </label>
              <label class="layer-toggle"><input type="checkbox" id="chkSite" ${includeSite ? 'checked' : ''} disabled /> <span>Incluir Terreno &amp; Externos</span></label>
              <label class="layer-toggle"><input type="checkbox" id="chkFurnBudget" ${includeFurniture ? 'checked' : ''} disabled /> <span>Incluir Mobiliário</span></label>
              <label class="layer-toggle"><input type="checkbox" id="chkLabor" ${includeLabor ? 'checked' : ''} disabled /> <span>Incluir Mão de Obra</span></label>
            </div>

            <div class="eng-kpis" style="margin-top:12px">
              <div class="kpi-box"><span class="kpi-label">Total Previsto</span><strong style="font-size:17px">${fmtBRL2(0)}</strong><small class="muted">0 itens</small></div>
              <div class="kpi-box"><span class="kpi-label">Pago Real</span><strong style="font-size:17px;color:#34d399">${fmtBRL2(0)}</strong><small class="muted">0% do previsto</small></div>
              <div class="kpi-box"><span class="kpi-label">Saldo a Investir</span><strong style="font-size:17px;color:#38bdf8">${fmtBRL2(0)}</strong><small class="muted">Mat: R$ 0 · MO: R$ 0</small></div>
              <div class="kpi-box"><span class="kpi-label">Progresso das Etapas</span><strong style="font-size:17px">0/0 concl.</strong><small class="muted">Aguardando geometria</small></div>
            </div>

            <div class="material-box" style="margin-top:14px;padding:16px;text-align:center">
              <p class="muted" style="margin:0;font-size:13px;line-height:1.5">
                Nenhum item no orçamento ainda. Adicione paredes, cômodos, esquadrias ou terreno na Planta 2D para calcular automaticamente todos os itens deste projeto.
              </p>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const stages = Array.isArray(budget.stages) ? budget.stages : [];
    const items = Array.isArray(budget.items) ? budget.items : [];
    const actualMap = (state && state.actualSpent) || {};
    const statusMap = (state && state.stageStatus) || {};
    const monthlyBudget = Math.max(1000, Number(state && state.monthlyBudget) || 15000);

    const stageActual = {};
    for (const st of stages) stageActual[st.step] = 0;
    let totalActual = 0;
    let totalPaidExpected = 0;
    for (const it of items) {
      const act = Math.max(0, Number(actualMap[it.id]) || 0);
      stageActual[it.stage] = (stageActual[it.stage] || 0) + act;
      totalActual += act;
      if (act > 0) totalPaidExpected += safeNum(it.total);
    }

    const doneStages = stages.filter((s) => statusMap[s.step] === 'done').length;
    const balanceRemaining = Math.max(0, safeNum(budget.grandTotal) - totalActual);
    const paidPct = budget.grandTotal > 0 ? Math.round((totalActual / budget.grandTotal) * 100) : 0;
    const totalMonths = budget.grandTotal > 0 ? Math.ceil(budget.grandTotal / monthlyBudget) : 0;

    const maxStageTotal = Math.max(1, ...stages.map((s) => safeNum(s.total)));
    let cumCash = 0;
    const stageBars = stages.map((st) => {
      const stTotal = safeNum(st.total);
      const actS = stageActual[st.step] || 0;
      cumCash += stTotal;
      const estMonth = Math.max(1, Math.ceil(cumCash / monthlyBudget));
      const pct = Math.round((stTotal / maxStageTotal) * 100);
      const actPct = stTotal > 0 ? Math.min(100, Math.round((actS / stTotal) * 100)) : 0;
      const curSt = statusMap[st.step] || 'pending';
      return `
        <div class="stage-bar-row status-${esc(curSt)}">
          <div class="stage-bar-label">
            <strong>${esc(st.short || st.label || `Etapa ${st.step}`)}</strong>
            <div class="stage-meta-right">
              <span class="month-pill" title="Mês estimado investindo ${fmtBRL(monthlyBudget)}/mês">Mês ${estMonth}</span>
              <select class="status-select status-${esc(curSt)}" data-stage-status="${st.step}">
                <option value="pending" ${curSt === 'pending' ? 'selected' : ''}>A fazer</option>
                <option value="in_progress" ${curSt === 'in_progress' ? 'selected' : ''}>Em obra</option>
                <option value="done" ${curSt === 'done' ? 'selected' : ''}>Concluída</option>
              </select>
            </div>
          </div>
          <div class="stage-bar-nums">
            <span>Previsto: <strong>${fmtBRL(stTotal)}</strong> (${st.itemCount || 0} itens)</span>
            <span>Pago: <strong>${fmtBRL(actS)}</strong> (${actPct}%)</span>
          </div>
          <div class="stage-bar-track"><div class="stage-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');

    const itemRows = items.map((it) => {
      const act = Math.max(0, Number(actualMap[it.id]) || 0);
      let diffHtml = '<span class="muted">—</span>';
      if (act > 0) {
        const diff = act - safeNum(it.total);
        const cls = diff > 0.5 ? 'var-over' : diff < -0.5 ? 'var-save' : 'var-ok';
        const sign = diff > 0.5 ? '+' : '';
        diffHtml = `<span class="${cls}">${sign}${fmtBRL(diff)}</span>`;
      }
      const isUnknown = it.priceType === 'unknown';
      const priceValAttr = isUnknown && !it.unitPrice ? '' : safeNum(it.unitPrice);
      return `
        <tr>
          <td><span class="tag nowrap">Etapa ${esc(it.stage)}</span></td>
          <td>
            <div>${esc(it.label)}</div>
            ${it.spec ? `<small class="muted">${esc(it.spec)}</small>` : ''}
          </td>
          <td class="nowrap">${fmtNum(it.qty)} ${esc(it.unit)}</td>
          <td class="nowrap">${getPriceOriginBadge(it.priceType, it.source)}</td>
          <td>
            <input class="price-input" type="number" step="any" min="0" data-price-key="${esc(it.priceKey)}" value="${priceValAttr}" placeholder="${isUnknown ? 'Informar' : '0'}" />
          </td>
          <td class="nowrap">${fmtBRL(it.materialVal)}</td>
          <td class="nowrap">${fmtBRL(it.laborVal)}</td>
          <td class="nowrap"><strong>${fmtBRL(it.total)}</strong></td>
          <td>
            <input class="actual-input" type="number" step="50" min="0" placeholder="0" data-actual-id="${esc(it.id)}" value="${act > 0 ? act : ''}" />
          </td>
          <td class="nowrap">${diffHtml}</td>
        </tr>
      `;
    }).join('');

    const totalVariance = totalActual - totalPaidExpected;
    const totalVarHtml = totalActual > 0
      ? `<span class="${totalVariance > 0.5 ? 'var-over' : 'var-save'}">${totalVariance > 0.5 ? '+' : ''}${fmtBRL(totalVariance)}</span>`
      : '<span class="muted">—</span>';

    const unknownCount = Number(budget.unknownPriceCount) || 0;
    const unknownAlertHtml = unknownCount > 0
      ? `
        <div class="material-box" style="margin-top:12px;border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.08)">
          <strong style="color:var(--accent-warm)">Atenção (${unknownCount} ${unknownCount === 1 ? 'item' : 'itens'} com preço a informar):</strong>
          <span class="muted">Alguns itens deste projeto não possuem preço de referência padrão. Informe o valor unitário na coluna "Unit. Base (R$)" para incluí-los no total.</span>
        </div>
      `
      : '';

    const areaSubtitle = budget.areaBaseM2 > 0
      ? `${fmtBRL(budget.costPerM2)}/m² (${fmtArea(budget.areaBaseM2)})`
      : 'Sem área interna fechada';

    const bySystemList = Array.isArray(budget.bySystem) ? budget.bySystem : [];
    const bySystemHtml = bySystemList.length > 0
      ? `
        <div class="card">
          <div class="card-header">
            <h2>Custo por Sistema Construtivo (Paredes)</h2>
            <span class="tag">${bySystemList.length} sistema(s)</span>
          </div>
          <div class="table-wrap" style="overflow-x:auto">
            <table class="area-table">
              <thead><tr><th>Sistema Construtivo</th><th>Paredes</th><th>Área Líquida</th><th>Material</th><th>Mão de Obra</th><th>Subtotal</th></tr></thead>
              <tbody>
                ${bySystemList.map((sy) => `
                  <tr>
                    <td><strong>${esc(WALL_SYSTEM_LABELS[sy.systemId] || sy.systemId)}</strong></td>
                    <td>${sy.wallsCount}</td>
                    <td class="nowrap">${fmtArea(sy.netAreaM2)}</td>
                    <td class="nowrap">${fmtBRL(sy.materialTotal)}</td>
                    <td class="nowrap">${fmtBRL(sy.laborTotal)}</td>
                    <td class="nowrap"><strong>${fmtBRL(sy.total)}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `
      : '';

    host.innerHTML = `
      <div class="section-grid">
        <div class="card">
          <div class="card-header">
            <h2>Estimativa de Custos &amp; Gestão Real — ${esc(projectName)}</h2>
            <div class="budget-actions">
              <span class="tag">${esc(budget.region || 'Brasil (estimativa preliminar)')}</span>
              <button id="btnResetPrices" class="mini-btn">Restaurar Preços Padrão</button>
              <button id="btnExportCsv" class="tool-btn">Exportar .CSV</button>
            </div>
          </div>

          <div class="budget-controls">
            <label class="ctrl-field">
              <span>Padrão de Acabamento</span>
              <select id="selFinish">${finishOpts}</select>
            </label>
            <label class="layer-toggle"><input type="checkbox" id="chkSite" ${includeSite ? 'checked' : ''} /> <span>Incluir Terreno &amp; Externos</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkFurnBudget" ${includeFurniture ? 'checked' : ''} /> <span>Incluir Mobiliário</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkLabor" ${includeLabor ? 'checked' : ''} /> <span>Incluir Mão de Obra</span></label>
          </div>

          ${unknownAlertHtml}

          <div class="eng-kpis" style="margin-top:12px">
            <div class="kpi-box"><span class="kpi-label">Total Previsto</span><strong style="font-size:17px">${fmtBRL(budget.grandTotal)}</strong><small class="muted">${areaSubtitle}</small></div>
            <div class="kpi-box"><span class="kpi-label">Pago Real</span><strong style="font-size:17px;color:#34d399">${fmtBRL(totalActual)}</strong><small class="muted">${paidPct}% do previsto</small></div>
            <div class="kpi-box"><span class="kpi-label">Saldo a Investir</span><strong style="font-size:17px;color:#38bdf8">${fmtBRL(balanceRemaining)}</strong><small class="muted">Mat: ${fmtBRL(budget.totalMaterial)} · MO: ${fmtBRL(budget.totalLabor)}</small></div>
            <div class="kpi-box"><span class="kpi-label">Progresso das Etapas</span><strong style="font-size:17px">${doneStages}/${stages.length} concl.</strong><small class="muted">${totalMonths > 0 ? `Prazo caixa: ~${totalMonths} meses` : 'Sem saldo previsto'}</small></div>
          </div>
        </div>

        ${stages.length > 0 ? `
          <div class="card">
            <div class="card-header">
              <h2>Distribuição, Checklist &amp; Fluxo de Caixa por Etapa</h2>
              <div class="cashflow-bar">
                <label for="inpMonthlyBudget">Aporte mensal (R$):</label>
                <input id="inpMonthlyBudget" class="price-input" type="number" step="1000" min="1000" value="${monthlyBudget}" />
                <span class="tag">${totalMonths > 0 ? `Obra completa em ~${totalMonths} meses` : 'Sem desembolso previsto'}</span>
              </div>
            </div>
            <div class="stage-bars-grid">${stageBars}</div>
          </div>
        ` : ''}

        ${bySystemHtml}

        <div class="card">
          <div class="card-header">
            <h2>Planilha Detalhada (Previsto vs. Pago Real)</h2>
            <span class="tag">${items.length} itens · lance o Pago Real conforme comprar</span>
          </div>
          ${items.length > 0 ? `
            <div class="table-wrap" style="overflow-x:auto">
              <table class="area-table">
                <thead>
                  <tr>
                    <th>Etapa</th>
                    <th>Descrição</th>
                    <th>Qtd.</th>
                    <th>Origem</th>
                    <th>Unit. Base (R$)</th>
                    <th>Material</th>
                    <th>Mão de Obra</th>
                    <th>Previsto</th>
                    <th>Pago Real (R$)</th>
                    <th>Desvio</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemRows}
                  <tr class="total-row">
                    <td colspan="5">TOTAL GERAL</td>
                    <td class="nowrap">${fmtBRL2(budget.totalMaterial)}</td>
                    <td class="nowrap">${fmtBRL2(budget.totalLabor)}</td>
                    <td class="nowrap">${fmtBRL2(budget.grandTotal)}</td>
                    <td class="nowrap">${fmtBRL2(totalActual)}</td>
                    <td class="nowrap">${totalVarHtml}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ` : '<p class="muted" style="font-size:12.5px;margin:4px 0 0">Todos os grupos deste orçamento estão ocultos pelos filtros acima.</p>'}
        </div>
      </div>
    `;

    const selFinish = document.getElementById('selFinish');
    if (selFinish && cbs.onChangeFinish) {
      selFinish.addEventListener('change', (e) => cbs.onChangeFinish(e.target.value));
    }
    const chkSite = document.getElementById('chkSite');
    if (chkSite && cbs.onToggleOpt) {
      chkSite.addEventListener('change', (e) => cbs.onToggleOpt('includeSite', e.target.checked));
    }
    const chkFurn = document.getElementById('chkFurnBudget');
    if (chkFurn && cbs.onToggleOpt) {
      chkFurn.addEventListener('change', (e) => cbs.onToggleOpt('includeFurniture', e.target.checked));
    }
    const chkLabor = document.getElementById('chkLabor');
    if (chkLabor && cbs.onToggleOpt) {
      chkLabor.addEventListener('change', (e) => cbs.onToggleOpt('includeLabor', e.target.checked));
    }
    const btnReset = document.getElementById('btnResetPrices');
    if (btnReset && cbs.onResetPrices) {
      btnReset.addEventListener('click', cbs.onResetPrices);
    }
    const btnExport = document.getElementById('btnExportCsv');
    if (btnExport && cbs.onExportCsv) {
      btnExport.addEventListener('click', cbs.onExportCsv);
    }
    const inpMonthly = document.getElementById('inpMonthlyBudget');
    if (inpMonthly && cbs.onChangeMonthlyBudget) {
      inpMonthly.addEventListener('change', (e) => {
        cbs.onChangeMonthlyBudget(Math.max(1000, parseFloat(e.target.value) || 15000));
      });
    }
    host.querySelectorAll('[data-stage-status]').forEach((sel) => {
      sel.addEventListener('change', () => {
        if (cbs.onChangeStageStatus) {
          cbs.onChangeStageStatus(parseInt(sel.getAttribute('data-stage-status'), 10), sel.value);
        }
      });
    });
    host.querySelectorAll('.price-input[data-price-key]').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (cbs.onEditPrice) {
          const parsed = parseFloat(inp.value);
          cbs.onEditPrice(inp.getAttribute('data-price-key'), Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        }
      });
    });
    host.querySelectorAll('.actual-input[data-actual-id]').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (cbs.onEditActualSpent) {
          cbs.onEditActualSpent(inp.getAttribute('data-actual-id'), Math.max(0, parseFloat(inp.value) || 0));
        }
      });
    });
  }

  function renderBudgetView(host, budget, state, callbacks) {
    const isDynamic = Boolean(budget && Array.isArray(budget.stages));
    if (isDynamic) {
      renderDynamicBudgetView(host, budget, state, callbacks);
      return;
    }

    const finishOpts = Object.values(CasaBudget.FINISH_MULTIPLIERS)
      .map((f) => `<option value="${f.key}" ${state.finishLevel === f.key ? 'selected' : ''}>${f.label}</option>`)
      .join('');

    const actualMap = state.actualSpent || {};
    const statusMap = state.stageStatus || {};
    const monthlyBudget = Math.max(1000, Number(state.monthlyBudget) || 15000);

    const stageActual = {};
    for (let s = 1; s <= 10; s++) stageActual[s] = 0;
    let totalActual = 0;
    let totalPaidExpected = 0;
    for (const it of budget.items) {
      const act = Math.max(0, Number(actualMap[it.id]) || 0);
      stageActual[it.stage] = (stageActual[it.stage] || 0) + act;
      totalActual += act;
      if (act > 0) totalPaidExpected += it.total;
    }
    const doneStages = CasaData.CONSTRUCTION_STAGES.filter((s) => statusMap[s.step] === 'done').length;
    const balanceRemaining = Math.max(0, budget.grandTotal - totalActual);
    const paidPct = budget.grandTotal > 0 ? Math.round((totalActual / budget.grandTotal) * 100) : 0;
    const totalMonths = Math.ceil(budget.grandTotal / monthlyBudget);

    const maxStageTotal = Math.max(1, ...Object.values(budget.byStage).map((s) => s.total));
    let cumCash = 0;
    const stageBars = CasaData.CONSTRUCTION_STAGES.map((st) => {
      const sb = budget.byStage[st.step];
      const actS = stageActual[st.step] || 0;
      cumCash += sb.total;
      const estMonth = Math.max(1, Math.ceil(cumCash / monthlyBudget));
      const pct = Math.round((sb.total / maxStageTotal) * 100);
      const actPct = sb.total > 0 ? Math.min(100, Math.round((actS / sb.total) * 100)) : 0;
      const curSt = statusMap[st.step] || 'pending';
      return `
        <div class="stage-bar-row status-${curSt}">
          <div class="stage-bar-label">
            <strong>${st.short}</strong>
            <div class="stage-meta-right">
              <span class="month-pill" title="Mês estimado investindo ${fmtBRL(monthlyBudget)}/mês">Mês ${estMonth}</span>
              <select class="status-select status-${curSt}" data-stage-status="${st.step}">
                <option value="pending" ${curSt === 'pending' ? 'selected' : ''}>A fazer</option>
                <option value="in_progress" ${curSt === 'in_progress' ? 'selected' : ''}>Em obra</option>
                <option value="done" ${curSt === 'done' ? 'selected' : ''}>Concluída</option>
              </select>
            </div>
          </div>
          <div class="stage-bar-nums">
            <span>Previsto: <strong>${fmtBRL(sb.total)}</strong></span>
            <span>Pago: <strong>${fmtBRL(actS)}</strong> (${actPct}%)</span>
          </div>
          <div class="stage-bar-track"><div class="stage-bar-fill" style="width:${pct}%"></div></div>
          ${sb.nota ? `<div class="stage-bar-note">${sb.nota}</div>` : ''}
        </div>
      `;
    }).join('');

    const itemRows = budget.items
      .map((it) => {
        const act = Math.max(0, Number(actualMap[it.id]) || 0);
        let diffHtml = '<span class="muted">—</span>';
        if (act > 0) {
          const diff = act - it.total;
          const cls = diff > 0.5 ? 'var-over' : diff < -0.5 ? 'var-save' : 'var-ok';
          const sign = diff > 0.5 ? '+' : '';
          diffHtml = `<span class="${cls}">${sign}${fmtBRL(diff)}</span>`;
        }
        return `
          <tr>
            <td><span class="tag nowrap">Etapa ${it.stage}</span></td>
            <td>${it.label}</td>
            <td class="nowrap">${it.qty.toFixed(2).replace('.', ',')} ${it.unit}</td>
            <td>
              <input class="price-input" type="number" step="10" min="0" data-price-key="${it.priceKey}" value="${it.unitPrice}" />
            </td>
            <td class="nowrap">${fmtBRL(it.materialVal)}</td>
            <td class="nowrap">${fmtBRL(it.laborVal)}</td>
            <td class="nowrap"><strong>${fmtBRL(it.total)}</strong></td>
            <td>
              <input class="actual-input" type="number" step="50" min="0" placeholder="0" data-actual-id="${it.id}" value="${act > 0 ? act : ''}" />
            </td>
            <td class="nowrap">${diffHtml}</td>
          </tr>
        `;
      })
      .join('');

    const totalVariance = totalActual - totalPaidExpected;
    const totalVarHtml = totalActual > 0
      ? `<span class="${totalVariance > 0.5 ? 'var-over' : 'var-save'}">${totalVariance > 0.5 ? '+' : ''}${fmtBRL(totalVariance)}</span>`
      : '<span class="muted">—</span>';

    host.innerHTML = `
      <div class="section-grid">
        <div class="card">
          <div class="card-header">
            <h2>Estimativa de Custos &amp; Gestão Real da Obra (R$)</h2>
            <div class="budget-actions">
              <span class="tag">Base: Pontes e Lacerda/MT · set/2026 (SINAPI-MT + cotação local)</span>
              <span class="tag tag-warn">Cenário alto: container 40ft HC até R$ 18.000/un (frete e içamento inclusos)</span>
              <button id="btnResetPrices" class="mini-btn">Restaurar Preços Padrão</button>
              <button id="btnExportCsv" class="tool-btn">Exportar .CSV</button>
            </div>
          </div>

          <div class="budget-controls">
            <label class="ctrl-field">
              <span>Padrão de Acabamento</span>
              <select id="selFinish">${finishOpts}</select>
            </label>
            <label class="layer-toggle"><input type="checkbox" id="chkWalls" ${state.budgetOptions.includeWalls ? 'checked' : ''} /> <span>Incluir Muros + Portão Único</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkGarage" ${state.budgetOptions.includeGarage ? 'checked' : ''} /> <span>Incluir Garagem Separada</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkLabor" ${state.budgetOptions.includeLabor ? 'checked' : ''} /> <span>Incluir Mão de Obra</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkFurnBudget" ${state.budgetOptions.includeFurniture ? 'checked' : ''} /> <span>Incluir Marcenaria Básica</span></label>
            <label class="layer-toggle"><input type="checkbox" id="chkAuto" ${state.budgetOptions.includeAutomation ? 'checked' : ''} /> <span>Incluir Automação Residencial</span></label>
          </div>

          <div class="eng-kpis" style="margin-top:12px">
            <div class="kpi-box"><span class="kpi-label">Total Previsto</span><strong style="font-size:17px">${fmtBRL(budget.grandTotal)}</strong><small class="muted">${fmtBRL(budget.costPerM2)}/m² (${fmtArea(budget.areaBaseM2)})</small></div>
            <div class="kpi-box"><span class="kpi-label">Pago Real</span><strong style="font-size:17px;color:#34d399">${fmtBRL(totalActual)}</strong><small class="muted">${paidPct}% do previsto</small></div>
            <div class="kpi-box"><span class="kpi-label">Saldo a Investir</span><strong style="font-size:17px;color:#38bdf8">${fmtBRL(balanceRemaining)}</strong><small class="muted">Mat: ${fmtBRL(budget.totalMaterial)} · MO: ${fmtBRL(budget.totalLabor)}</small></div>
            <div class="kpi-box"><span class="kpi-label">Progresso das Etapas</span><strong style="font-size:17px">${doneStages}/10 concl.</strong><small class="muted">Prazo caixa: ~${totalMonths} meses</small></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2>Distribuição, Checklist &amp; Fluxo de Caixa por Etapa</h2>
            <div class="cashflow-bar">
              <label for="inpMonthlyBudget">Aporte mensal (R$):</label>
              <input id="inpMonthlyBudget" class="price-input" type="number" step="1000" min="1000" value="${monthlyBudget}" />
              <span class="tag">Obra completa em ~${totalMonths} meses</span>
            </div>
          </div>
          <div class="stage-bars-grid">${stageBars}</div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2>Planilha Detalhada (Previsto vs. Pago Real)</h2>
            <span class="tag">${budget.items.length} itens · lance o Pago Real conforme comprar</span>
          </div>
          <div style="overflow-x:auto">
            <table class="area-table">
              <thead>
                <tr>
                  <th>Etapa</th>
                  <th>Descrição</th>
                  <th>Qtd.</th>
                  <th>Unit. Base (R$)</th>
                  <th>Material</th>
                  <th>Mão de Obra</th>
                  <th>Previsto</th>
                  <th>Pago Real (R$)</th>
                  <th>Desvio</th>
                </tr>
              </thead>
              <tbody>
                ${itemRows}
                <tr class="total-row">
                  <td colspan="4">TOTAL GERAL</td>
                  <td class="nowrap">${fmtBRL2(budget.totalMaterial)}</td>
                  <td class="nowrap">${fmtBRL2(budget.totalLabor)}</td>
                  <td class="nowrap">${fmtBRL2(budget.grandTotal)}</td>
                  <td class="nowrap">${fmtBRL2(totalActual)}</td>
                  <td class="nowrap">${totalVarHtml}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('selFinish').addEventListener('change', (e) => callbacks.onChangeFinish(e.target.value));
    document.getElementById('chkWalls').addEventListener('change', (e) => callbacks.onToggleOpt('includeWalls', e.target.checked));
    document.getElementById('chkGarage').addEventListener('change', (e) => callbacks.onToggleOpt('includeGarage', e.target.checked));
    document.getElementById('chkLabor').addEventListener('change', (e) => callbacks.onToggleOpt('includeLabor', e.target.checked));
    document.getElementById('chkFurnBudget').addEventListener('change', (e) => callbacks.onToggleOpt('includeFurniture', e.target.checked));
    document.getElementById('chkAuto').addEventListener('change', (e) => callbacks.onToggleOpt('includeAutomation', e.target.checked));
    document.getElementById('btnResetPrices').addEventListener('click', callbacks.onResetPrices);
    document.getElementById('btnExportCsv').addEventListener('click', callbacks.onExportCsv);

    document.getElementById('inpMonthlyBudget').addEventListener('change', (e) => {
      if (callbacks.onChangeMonthlyBudget) callbacks.onChangeMonthlyBudget(Math.max(1000, parseFloat(e.target.value) || 15000));
    });
    host.querySelectorAll('[data-stage-status]').forEach((sel) => {
      sel.addEventListener('change', () => {
        if (callbacks.onChangeStageStatus) callbacks.onChangeStageStatus(parseInt(sel.getAttribute('data-stage-status'), 10), sel.value);
      });
    });
    host.querySelectorAll('.price-input[data-price-key]').forEach((inp) => {
      inp.addEventListener('change', () => {
        callbacks.onEditPrice(inp.getAttribute('data-price-key'), parseFloat(inp.value) || 0);
      });
    });
    host.querySelectorAll('.actual-input[data-actual-id]').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (callbacks.onEditActualSpent) callbacks.onEditActualSpent(inp.getAttribute('data-actual-id'), Math.max(0, parseFloat(inp.value) || 0));
      });
    });
  }

  function buildArchDossierHtml(state, svgHouseHtml, archData) {
    const name = esc((state && state.activeProjectName) || 'Projeto');
    const dateStr = new Date().toLocaleDateString('pt-BR');
    const q = archData.projectQuantities || { isEmpty: true, items: [], summary: {} };
    const b = archData.archBudget || { isEmpty: true, items: [], grandTotal: 0 };
    const sm = q.summary || {};
    const itemRows = (q.items || []).map((it) => `<tr><td>${esc(it.stageLabel || '')}</td><td>${esc(it.name)}</td><td>${fmtNum(it.purchaseQuantity)} ${esc(it.commercialUnit || it.unit || '')}</td></tr>`).join('');
    const budRows = (b.items || []).map((it) => `<tr><td>${esc(it.label)}</td><td>${fmtNum(it.qty)} ${esc(it.unit)}</td><td>${fmtBRL2(it.unitPrice)}</td><td>${fmtBRL2(it.total)}</td></tr>`).join('');
    const site = archData.archModel && archData.archModel.site;
    const siteTxt = site && site.lot ? `Terreno ${fmtNum(site.lot.width)} × ${fmtNum(site.lot.length)} m` : 'Sem terreno vinculado';
    return `
      <div class="dossier-page">
        <header class="dossier-head"><h1>Dossiê Técnico &amp; Orçamento — ${name}</h1><p class="muted">Emitido em ${dateStr} · ${esc(siteTxt)}</p></header>
        <section><h2>Planta 2D</h2><div class="dossier-svg">${svgHouseHtml || '<p class="muted">Sem planta.</p>'}</div></section>
        <section><h2>Resumo</h2>
          <p>Área interna: ${fmtNum(sm.internalAreaM2 || 0)} m² · Área externa: ${fmtNum(sm.externalAreaM2 || 0)} m²</p></section>
        <section><h2>Quantitativos</h2>
          ${itemRows ? `<table class="dossier-table"><thead><tr><th>Etapa</th><th>Item</th><th>Compra</th></tr></thead><tbody>${itemRows}</tbody></table>` : '<p class="muted">Nenhum item.</p>'}</section>
        <section><h2>Orçamento Estimado</h2>
          ${budRows ? `<table class="dossier-table"><thead><tr><th>Item</th><th>Qtd.</th><th>Unit.</th><th>Total</th></tr></thead><tbody>${budRows}<tr class="dossier-total"><td colspan="3">TOTAL GERAL ESTIMADO</td><td>${fmtBRL2(b.grandTotal || 0)}</td></tr></tbody></table>` : '<p class="muted">Orçamento vazio (R$ 0,00).</p>'}
          <p class="dossier-note"><strong>Nota técnica:</strong> estimativas preliminares; validar com projeto executivo (ART/RRT).</p></section>
      </div>`;
  }

  function buildDossierHtml(layout, footings, budget, state, svgHouseHtml, svgLotHtml, archData) {
    if (state && state.projectMode === 'free_cad' && archData) {
      return buildArchDossierHtml(state, svgHouseHtml, archData);
    }
    const L = layout.constants.LOT;
    const s = layout.summary;
    const elec = CasaData.computeElectricalTakeoff(layout);
    const plumb = CasaData.computePlumbingTakeoff(layout);
    const actualMap = state.actualSpent || {};
    const statusMap = state.stageStatus || {};
    const monthlyBudget = Math.max(1000, Number(state.monthlyBudget) || 15000);
    const dateStr = new Date().toLocaleDateString('pt-BR');
    const stLabel = { pending: 'A fazer', in_progress: 'Em obra', done: 'Concluída' };

    let cum = 0;
    const stageRows = CasaData.CONSTRUCTION_STAGES.map((st) => {
      const sb = budget.byStage[st.step];
      cum += sb.total;
      const act = budget.items.filter((i) => i.stage === st.step).reduce((a, i) => a + (Number(actualMap[i.id]) || 0), 0);
      const mes = Math.max(1, Math.ceil(cum / monthlyBudget));
      return `<tr>
        <td><strong>Etapa ${st.step}</strong></td>
        <td>${st.title}</td>
        <td>${stLabel[statusMap[st.step] || 'pending']}</td>
        <td>Mês ${mes}</td>
        <td>${fmtBRL2(sb.total)}</td>
        <td>${fmtBRL2(act)}</td>
      </tr>`;
    }).join('');

    const elecList = elec.shoppingList.map((r) => `<tr><td>${r.material}</td><td>${r.meters} m</td><td>${r.rolls100m}</td></tr>`).join('');
    const plumbList = plumb.segments.map((p) => `<tr><td>${p.group}</td><td>${p.diameter}</td><td>${p.totalM.toFixed(1).replace('.', ',')} m (${p.bars6m} br.)</td></tr>`).join('');
    const budgetRows = budget.items.map((it) => `<tr>
      <td>Et. ${it.stage}</td>
      <td>${it.label}</td>
      <td>${it.qty.toFixed(2).replace('.', ',')} ${it.unit}</td>
      <td>${fmtBRL2(it.unitPrice)}</td>
      <td>${fmtBRL2(it.total)}</td>
    </tr>`).join('');

    return `
      <div class="dossier-doc">
        <header class="dossier-head">
          <div>
            <h1>Dossiê Técnico &amp; Orçamento — Casa Container 2×40ft HC + Terreno 10×50 m</h1>
            <p>Gerado em ${dateStr} · Piso Central: ${CasaData.FLOOR_SYSTEMS[state.floorSystem].name} · Solo: ${footings.soil.label}</p>
          </div>
          <div class="dossier-kpis">
            <div><span>Área Interna</span><strong>${fmtArea(s.coveredInternalArea)}</strong></div>
            <div><span>Varanda</span><strong>${fmtArea(s.deckArea)}</strong></div>
            <div><span>Garagem</span><strong>${fmtArea(L.GARAGE.area)}</strong></div>
            <div><span>Total Previsto</span><strong>${fmtBRL2(budget.grandTotal)}</strong></div>
          </div>
        </header>

        <section class="dossier-sec">
          <h2>1. Pranchas Arquitetônicas (Planta Baixa + Implantação 50×10 m)</h2>
          <div class="dossier-svgs">
            <div class="dossier-svg-box"><h3>Planta Casa 2D</h3>${svgHouseHtml}</div>
            <div class="dossier-svg-box"><h3>Implantação Lote 10×50 m</h3>${svgLotHtml}</div>
          </div>
        </section>

        <section class="dossier-sec page-break">
          <h2>2. Cronograma Físico-Financeiro (10 Etapas · Caixa ${fmtBRL(monthlyBudget)}/mês)</h2>
          <table class="dossier-table">
            <thead><tr><th>Etapa</th><th>Descrição</th><th>Status</th><th>Mês Est.</th><th>Previsto</th><th>Pago Real</th></tr></thead>
            <tbody>${stageRows}</tbody>
          </table>
        </section>

        <section class="dossier-sec">
          <h2>3. Listas de Compra Técnicas (ABNT NBR 5410 / NBR 5626 / NBR 8160)</h2>
          <div class="dossier-two">
            <div>
              <h3>Elétrica (${elec.totalTugs} TUGs + ${elec.totalTues} TUEs)</h3>
              <table class="dossier-table"><thead><tr><th>Material</th><th>Metragem</th><th>Embalagem</th></tr></thead><tbody>${elecList}</tbody></table>
            </div>
            <div>
              <h3>Hidráulica, Esgoto &amp; Pluvial (${plumb.totalPipesM.toFixed(0)} m)</h3>
              <table class="dossier-table"><thead><tr><th>Subsistema</th><th>Bitola</th><th>Compra (+10%)</th></tr></thead><tbody>${plumbList}</tbody></table>
            </div>
          </div>
        </section>

        <section class="dossier-sec page-break">
          <h2>4. Planilha Completa para Cotação (${budget.items.length} Itens)</h2>
          <table class="dossier-table">
            <thead><tr><th>Etapa</th><th>Item / Serviço</th><th>Qtd.</th><th>Unit. Base</th><th>Total Estimado</th></tr></thead>
            <tbody>
              ${budgetRows}
              <tr class="dossier-total"><td colspan="4">TOTAL GERAL ESTIMADO</td><td>${fmtBRL2(budget.grandTotal)}</td></tr>
            </tbody>
          </table>
          <p class="dossier-note"><strong>Nota técnica:</strong> Estimativas paramétricas baseadas em referências de mercado (SINAPI/BR). Exige ensaio de sondagem SPT do terreno e projeto executivo assinado por engenheiro/arquiteto (ART/RRT) antes da execução.</p>
        </section>
      </div>
    `;
  }

  root.SectionRenderer = {
    renderEngineeringView,
    renderArchEngineeringView,
    renderBudgetView,
    buildDossierHtml,
    // Alias de compatibilidade
    renderSectionAndTable: function () {},
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
