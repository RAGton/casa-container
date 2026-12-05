/**
 * Renderizador SVG 2D do Terreno Completo (10,00 m × 50,00 m = 500 m²)
 * Mostra muros de alvenaria nas laterais/fundos/frente, portão de correr único (4,40 m),
 * garagem separada na frente (5,80 × 6,00 m), casa container centralizada e quintal nos fundos.
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const U = 30; // 1 m = 30 SVG units (10m = 300, 50m = 1500)

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) node.setAttribute(k, String(attrs[k]));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmtM(v) {
    return v.toFixed(2).replace('.', ',') + ' m';
  }

  class Lot2DRenderer {
    constructor(hostEl, callbacks) {
      this.host = hostEl;
      this.cb = callbacks || {};
      this.defaultVB = { x: -135, y: -155, w: 600, h: 1815 };
      this.vb = Object.assign({}, this.defaultVB);
      this.layout = null;
      this.footings = null;
      this.nightMode = false;
      this.showHydraulics = true;
      this.showElectrical = true;
      this.selectedZone = null;
      this.dragState = null;

      this._buildSvg();
      this._bindEvents();
    }

    _buildSvg() {
      this.host.innerHTML = '';
      this.svg = el('svg', {
        id: 'lotSvg',
        viewBox: `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`,
        preserveAspectRatio: 'xMidYMid meet',
      }, this.host);

      const defs = el('defs', {}, this.svg);
      const patGrass = el('pattern', { id: 'lotGrass', width: 24, height: 24, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 24, height: 24, fill: '#7cb553' }, patGrass);
      el('circle', { cx: 6, cy: 8, r: 1.2, fill: '#659c3f', opacity: 0.6 }, patGrass);
      el('circle', { cx: 18, cy: 19, r: 1.4, fill: '#8cc961', opacity: 0.5 }, patGrass);

      const patPaver = el('pattern', { id: 'lotPaver', width: 16, height: 12, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 16, height: 12, fill: '#cbd5e1' }, patPaver);
      el('path', { d: 'M0 0 H16 M0 6 H16 M8 0 V6 M0 6 V12', stroke: '#94a3b8', 'stroke-width': 0.8, fill: 'none' }, patPaver);

      const markerArrow = el('marker', {
        id: 'lotArrow',
        viewBox: '0 0 10 10',
        refX: 7,
        refY: 5,
        markerWidth: 5,
        markerHeight: 5,
        orient: 'auto',
      }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#ef4444' }, markerArrow);

      for (const [id, col] of [['lotWater', '#0284c7'], ['lotSupply', '#0f766e'], ['lotSewage', '#92400e'], ['lotElec', '#d97706']]) {
        const mk = el('marker', { id, viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto' }, defs);
        el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: col }, mk);
      }

      this.gScene = el('g', {}, this.svg);
    }

    _applyViewBox() {
      this.svg.setAttribute('viewBox', `${this.vb.x.toFixed(1)} ${this.vb.y.toFixed(1)} ${this.vb.w.toFixed(1)} ${this.vb.h.toFixed(1)}`);
    }

    zoomBy(factor, clientX, clientY) {
      let cx = this.vb.x + this.vb.w / 2;
      let cy = this.vb.y + this.vb.h / 2;
      if (clientX !== undefined && clientY !== undefined) {
        const rect = this.svg.getBoundingClientRect();
        cx = this.vb.x + ((clientX - rect.left) / rect.width) * this.vb.w;
        cy = this.vb.y + ((clientY - rect.top) / rect.height) * this.vb.h;
      }
      const nw = Math.max(180, Math.min(1800, this.vb.w * factor));
      const nh = Math.max(450, Math.min(4500, this.vb.h * factor));
      const rx = (cx - this.vb.x) / this.vb.w;
      const ry = (cy - this.vb.y) / this.vb.h;
      this.vb.w = nw;
      this.vb.h = nh;
      this.vb.x = cx - rx * nw;
      this.vb.y = cy - ry * nh;
      this._applyViewBox();
    }

    resetView() {
      this.vb = Object.assign({}, this.defaultVB);
      this._applyViewBox();
    }

    _bindEvents() {
      this.svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY > 0 ? 1.12 : 0.89, e.clientX, e.clientY);
      }, { passive: false });

      this.svg.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const zoneEl = e.target.closest('[data-lot-zone]');
        this.dragState = {
          sx: e.clientX,
          sy: e.clientY,
          ox: this.vb.x,
          oy: this.vb.y,
          moved: false,
          zone: zoneEl ? zoneEl.getAttribute('data-lot-zone') : null,
        };
        this.svg.setPointerCapture(e.pointerId);
      });

      this.svg.addEventListener('pointermove', (e) => {
        if (!this.dragState) return;
        const dx = e.clientX - this.dragState.sx;
        const dy = e.clientY - this.dragState.sy;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          this.dragState.moved = true;
          const rect = this.svg.getBoundingClientRect();
          this.vb.x = this.dragState.ox - (dx / rect.width) * this.vb.w;
          this.vb.y = this.dragState.oy - (dy / rect.height) * this.vb.h;
          this._applyViewBox();
        }
      });

      this.svg.addEventListener('pointerup', () => {
        if (!this.dragState) return;
        const st = this.dragState;
        this.dragState = null;
        if (!st.moved && st.zone) {
          this.selectedZone = st.zone;
          if (this.cb.onSelectLotZone) this.cb.onSelectLotZone(st.zone);
          this.render();
        }
      });
    }

    setState(state) {
      this.layout = state.layout;
      this.footings = state.footings;
      this.nightMode = state.nightMode;
      if (typeof state.lotHydraulics === 'boolean') this.showHydraulics = state.lotHydraulics;
      if (typeof state.lotElectrical === 'boolean') this.showElectrical = state.lotElectrical;
      this.render();
    }

    render() {
      if (!this.layout) return;
      const g = this.gScene;
      g.innerHTML = '';

      const C = this.layout.constants;
      const L = C.LOT;

      // Fundo geral + Calçada Frontal exata de 1,20 m + Rua frontal
      const sw = L.SIDEWALK_W || 1.20;
      el('rect', { x: -135, y: -155, width: 600, height: 1815, fill: this.nightMode ? '#0b111a' : '#f1f5f9' }, g);
      // Calçada frontal 1,20 m (apenas na frente do muro)
      el('rect', { x: 0, y: L.L * U, width: L.W * U, height: sw * U, fill: '#cbd5e1', stroke: '#64748b', 'stroke-width': 1.2 }, g);
      const tSw = el('text', { x: (L.W / 2) * U, y: (L.L + sw * 0.68) * U, 'text-anchor': 'middle', fill: '#1e293b', 'font-size': 9.5, 'font-weight': 800 }, g);
      tSw.textContent = 'CALÇADA FRONTAL (1,20 m)';
      // Rua / Asfalto após a calçada de 1,20 m
      el('rect', { x: -40, y: (L.L + sw) * U, width: (L.W + 2.6) * U, height: 75, fill: '#334155' }, g);
      el('line', { x1: -40, y1: (L.L + sw + 1.25) * U, x2: (L.W + 1.4) * U, y2: (L.L + sw + 1.25) * U, stroke: '#facc15', 'stroke-width': 2, 'stroke-dasharray': '18 14' }, g);
      const tStreet = el('text', { x: (L.W / 2) * U, y: (L.L + sw + 2.15) * U, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 11.5, 'font-weight': 700 }, g);
      tStreet.textContent = 'RUA / VIA PÚBLICA (FRENTE DO TERRENO)';

      // 1. Solo / Gramado do lote 10 x 50 m
      el('rect', { x: 0, y: 0, width: L.W * U, height: L.L * U, fill: 'url(#lotGrass)' }, g);

      // 1b. Passarela Lateral Paisagística na Direita + Cascata de Água na Parede Lateral
      const rw = L.RIGHT_WALKWAY;
      const rc = L.RIGHT_CASCADE;
      if (rw) {
        const gWalk = el('g', { 'data-lot-zone': 'passarela', style: 'cursor:pointer' }, g);
        el('rect', {
          x: rw.x0 * U,
          y: rw.y0 * U,
          width: (rw.x1 - rw.x0) * U,
          height: (rw.y1 - rw.y0) * U,
          fill: '#e2e8f0',
          stroke: '#94a3b8',
          'stroke-width': 1,
          opacity: 0.92,
        }, gWalk);
        // Pisadas alternadas + jardim lateral
        for (let py = rw.y0 + 0.55; py < rw.y1 - 0.50; py += 0.85) {
          el('rect', {
            x: (rw.x0 + 0.14) * U,
            y: py * U,
            width: 0.58 * U,
            height: 0.48 * U,
            fill: '#64748b',
            stroke: '#334155',
            'stroke-width': 0.9,
            rx: 2,
          }, gWalk);
          el('circle', { cx: (rw.x1 - 0.16) * U, cy: (py + 0.25) * U, r: 4.5, fill: '#22c55e', opacity: 0.9 }, gWalk);
        }
        if (rc) {
          el('rect', {
            x: rc.x0 * U,
            y: rc.y0 * U,
            width: (rc.x1 - rc.x0) * U,
            height: (rc.y1 - rc.y0) * U,
            fill: '#0ea5e9',
            stroke: '#0369a1',
            'stroke-width': 1.4,
            rx: 2,
          }, gWalk);
          const tc = el('text', {
            x: (rc.x0 - 0.12) * U,
            y: ((rc.y0 + rc.y1) / 2) * U,
            'text-anchor': 'middle',
            'font-size': 7.5,
            'font-weight': 800,
            fill: '#0369a1',
            transform: `rotate(-90 ${(rc.x0 - 0.12) * U} ${((rc.y0 + rc.y1) / 2) * U})`,
          }, gWalk);
          tc.textContent = 'Cascata Lateral';
        }
      }

      // 2. Caminho de entrada paver (Portão -> Garagem) e passeio frente até a Casa e Passarela Direita
      el('rect', {
        x: L.GATE.x0 * U,
        y: L.GARAGE.y1 * U,
        width: L.GATE.width * U,
        height: (L.L - L.GARAGE.y1) * U,
        fill: 'url(#lotPaver)',
        stroke: '#94a3b8',
        'stroke-width': 1,
      }, g);
      // Caminho de pedestres livre da Fossa Frontal até a varanda e passarela direita
      el('rect', {
        x: 6.18 * U,
        y: (L.HOUSE_Y0 + C.CONTAINER_LEN + C.DECK_LEN) * U,
        width: 1.05 * U,
        height: (L.L - (L.HOUSE_Y0 + C.CONTAINER_LEN + C.DECK_LEN)) * U,
        fill: 'url(#lotPaver)',
        opacity: 0.9,
      }, g);

      // 3. Fossa Séptica + Filtro + Sumidouro na FRENTE do terreno (fácil limpeza pela rua)
      const sep = L.SEPTIC;
      const gSep = el('g', { 'data-lot-zone': 'fossa_frente', style: 'cursor:pointer' }, g);
      el('rect', {
        x: sep.x0 * U,
        y: sep.y0 * U,
        width: (sep.x1 - sep.x0) * U,
        height: (sep.y1 - sep.y0) * U,
        fill: '#94a3b8',
        stroke: '#334155',
        'stroke-width': 1.5,
        rx: 3,
      }, gSep);
      const tSep = el('text', { x: ((sep.x0 + sep.x1) / 2) * U, y: ((sep.y0 + sep.y1) / 2 + 0.15) * U, 'text-anchor': 'middle', fill: '#0f172a', 'font-size': 8.0, 'font-weight': 800 }, gSep);
      tSep.textContent = 'Fossa / Sumidouro (Frente)';

      // 3b. Espera Lavanderia Futura no Fundão (y = 2,00 m)
      const lnd = L.LAUNDRY_STUB;
      if (lnd) {
        const gLnd = el('g', { 'data-lot-zone': 'lavanderia_futura', style: 'cursor:pointer' }, g);
        el('rect', {
          x: (lnd.x - 1.30) * U,
          y: (lnd.y - 1.20) * U,
          width: 2.60 * U,
          height: 2.10 * U,
          fill: 'rgba(14,165,233,0.12)',
          stroke: '#0369a1',
          'stroke-width': 1.4,
          'stroke-dasharray': '5 3',
          rx: 4,
        }, gLnd);
        const tl1 = el('text', { x: lnd.x * U, y: (lnd.y - 0.10) * U, 'text-anchor': 'middle', fill: '#0c4a6e', 'font-size': 8.2, 'font-weight': 800 }, gLnd);
        tl1.textContent = 'ESPERA LAVANDERIA';
        const tl2 = el('text', { x: lnd.x * U, y: (lnd.y + 0.35) * U, 'text-anchor': 'middle', fill: '#0369a1', 'font-size': 7.5, 'font-weight': 700 }, gLnd);
        tl2.textContent = '(Futura · Fundão)';
      }

      // Árvores no terreno (sem conflitar com Fossa frontal nem Lavanderia fundão)
      for (const [ax, ay, ar] of [[2.2, 4.4, 24], [6.6, 5.8, 21], [8.3, 33.0, 22]]) {
        el('circle', { cx: ax * U, cy: ay * U, r: ar, fill: '#3f7d20', opacity: 0.9 }, g);
        el('circle', { cx: ax * U - 5, cy: ay * U - 4, r: ar * 0.65, fill: '#559e2b', opacity: 0.85 }, g);
      }

      // 4. Casa Container + Varanda Frontal Coberta (posicionada em HOUSE_X0, HOUSE_Y0)
      const gHouse = el('g', {
        transform: `translate(${L.HOUSE_X0 * U}, ${L.HOUSE_Y0 * U})`,
        'data-lot-zone': 'casa',
        style: 'cursor:pointer',
      }, g);
      for (const r of this.layout.rooms) {
        const colMap = {
          wood: '#e6caa1',
          tile: '#f1f5f9',
          steel: '#f4efe6',
          deck: '#c88c4b',
          grass: '#6daa42',
          pergola: '#7cb553',
        };
        el('rect', {
          x: r.x0 * U,
          y: r.y0 * U,
          width: (r.x1 - r.x0) * U,
          height: (r.y1 - r.y0) * U,
          fill: colMap[r.floor] || '#fff',
          stroke: '#334155',
          'stroke-width': 0.9,
        }, gHouse);
        const tr = el('text', {
          x: ((r.x0 + r.x1) / 2) * U,
          y: ((r.y0 + r.y1) / 2 + 0.1) * U,
          'text-anchor': 'middle',
          'font-size': 7.5,
          'font-weight': 700,
          fill: '#0f172a',
        }, gHouse);
        tr.textContent = r.shortName;
      }
      // Contorno externo dos dois containers na planta do terreno
      el('rect', { x: 0, y: 0, width: C.CONTAINER_W * U, height: C.CONTAINER_LEN * U, fill: 'none', stroke: '#1e293b', 'stroke-width': 2.2 }, gHouse);
      el('rect', { x: (C.CONTAINER_W + C.PATIO_W) * U, y: 0, width: C.CONTAINER_W * U, height: C.CONTAINER_LEN * U, fill: 'none', stroke: '#1e293b', 'stroke-width': 2.2 }, gHouse);
      // Projeção cobertura da varanda
      el('rect', {
        x: 0,
        y: C.CONTAINER_LEN * U,
        width: C.TOTAL_W * U,
        height: C.DECK_LEN * U,
        fill: 'none',
        stroke: '#475569',
        'stroke-width': 1.4,
        'stroke-dasharray': '5 3',
      }, gHouse);

      // 5. Garagem Separada na Frente (5,80 x 6,00 m)
      const G = L.GARAGE;
      const gGar = el('g', { 'data-lot-zone': 'garagem', style: 'cursor:pointer' }, g);
      el('rect', {
        x: G.x0 * U,
        y: G.y0 * U,
        width: G.w * U,
        height: G.l * U,
        fill: '#cbd5e1',
        stroke: '#1e293b',
        'stroke-width': 2,
      }, gGar);
      // Projeção do telhado da garagem
      el('rect', {
        x: (G.x0 - 0.10) * U,
        y: (G.y0 - 0.10) * U,
        width: (G.w + 0.20) * U,
        height: (G.l + 0.20) * U,
        fill: 'rgba(100, 116, 139, 0.22)',
        stroke: '#0f172a',
        'stroke-width': 1.4,
        'stroke-dasharray': '6 3',
      }, gGar);
      // 2 carros estilizados dentro da garagem
      for (const cx of [G.x0 + 1.45, G.x1 - 1.45]) {
        el('rect', { x: (cx - 0.90) * U, y: (G.y0 + 0.85) * U, width: 1.80 * U, height: 4.20 * U, rx: 10, fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.2 }, gGar);
        el('rect', { x: (cx - 0.72) * U, y: (G.y0 + 1.65) * U, width: 1.44 * U, height: 1.95 * U, rx: 4, fill: '#94a3b8' }, gGar);
      }
      const tg = el('text', { x: ((G.x0 + G.x1) / 2) * U, y: (G.y0 - 0.35) * U, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 800, fill: '#0f172a' }, gGar);
      tg.textContent = 'GARAGEM SEPARADA (5,80 × 6,00 m · 2 vagas)';

      // 6. Muros de Alvenaria nas laterais, fundos e frente (exceto vão do portão)
      const gWall = el('g', { 'data-lot-zone': 'muros', style: 'cursor:pointer' }, g);
      const wt = L.WALL_T * U;
      const wallCol = '#475569';
      // Lateral esquerda e direita (50 m)
      el('rect', { x: 0, y: 0, width: wt, height: L.L * U, fill: wallCol, stroke: '#0f172a', 'stroke-width': 0.8 }, gWall);
      el('rect', { x: L.W * U - wt, y: 0, width: wt, height: L.L * U, fill: wallCol, stroke: '#0f172a', 'stroke-width': 0.8 }, gWall);
      // Fundo (10 m)
      el('rect', { x: 0, y: 0, width: L.W * U, height: wt, fill: wallCol, stroke: '#0f172a', 'stroke-width': 0.8 }, gWall);
      // Frente esquerda (0 .. 0.40) e frente direita após o portão (4.80 .. 10.00)
      el('rect', { x: 0, y: L.L * U - wt, width: L.GATE.x0 * U, height: wt, fill: wallCol, stroke: '#0f172a', 'stroke-width': 0.8 }, gWall);
      el('rect', { x: L.GATE.x1 * U, y: L.L * U - wt, width: (L.W - L.GATE.x1) * U, height: wt, fill: wallCol, stroke: '#0f172a', 'stroke-width': 0.8 }, gWall);

      // Pilares de concreto do muro a cada 3,5 m
      for (let py = 0; py <= L.L; py += L.PILLAR_STEP) {
        el('rect', { x: -1, y: py * U - 3, width: wt + 2, height: 6, fill: '#0f172a' }, gWall);
        el('rect', { x: L.W * U - wt - 1, y: py * U - 3, width: wt + 2, height: 6, fill: '#0f172a' }, gWall);
      }

      // 7. Portão de Correr Único (4,40 m) + trilho de abertura atrás do muro direito
      const gGate = el('g', { 'data-lot-zone': 'portao', style: 'cursor:pointer' }, g);
      el('rect', {
        x: L.GATE.x0 * U,
        y: (L.L - 0.16) * U,
        width: L.GATE.width * U,
        height: 6,
        fill: '#0284c7',
        stroke: '#0c4a6e',
        'stroke-width': 1,
      }, gGate);
      // Trilho interno do portão deslizando para a direita
      el('line', {
        x1: L.GATE.x0 * U,
        y1: (L.L - 0.30) * U,
        x2: L.GATE.trackX1 * U,
        y2: (L.L - 0.30) * U,
        stroke: '#ef4444',
        'stroke-width': 2,
        'stroke-dasharray': '6 4',
        'marker-end': 'url(#lotArrow)',
      }, gGate);
      const tGate = el('text', {
        x: ((L.GATE.x0 + L.GATE.x1) / 2) * U,
        y: (L.L - 0.60) * U,
        'text-anchor': 'middle',
        'font-size': 10,
        'font-weight': 800,
        fill: '#0369a1',
      }, gGate);
      tGate.textContent = 'PORTÃO DE CORRER ÚNICO (4,40 m)';

      // 8. Rede Hidráulica Completa no Terreno (Hidrômetro -> Torre 2.000L Fundos -> Distribuição -> Esgoto -> Fossa)
      if (this.showHydraulics) {
        this._renderLotHydraulics(g, L, C);
      }
      if (this.showElectrical) {
        this._renderLotElectrical(g, L);
      }

      // 9. Cotas Principais do Terreno 10 x 50 m
      const rightRecuo = L.W - L.HOUSE_X0 - C.TOTAL_W;
      this._dimH(g, 0, L.W, -1.2, '10,00 m (Largura Terreno)');
      this._dimH(g, 0, L.HOUSE_X0, 18.0, fmtM(L.HOUSE_X0));
      this._dimH(g, L.HOUSE_X0 + C.TOTAL_W, L.W, 18.0, fmtM(rightRecuo) + ' (Passarela)');

      this._dimV(g, 0, L.L, -2.5, '50,00 m (Comprimento Total)', true);
      this._dimV(g, 0, L.HOUSE_Y0, -1.2, '12,00 m (Quintal)');
      this._dimV(g, L.HOUSE_Y0, L.HOUSE_Y0 + C.CONTAINER_LEN, -1.2, '12,19 m (Casa)');
      this._dimV(g, L.HOUSE_Y0 + C.CONTAINER_LEN, L.HOUSE_Y0 + C.CONTAINER_LEN + C.DECK_LEN, -1.2, '2,50 m (Varanda)');
      this._dimV(g, L.HOUSE_Y0 + C.CONTAINER_LEN + C.DECK_LEN, L.GARAGE.y0, -1.2, '11,81 m (Jardim)');
      this._dimV(g, L.GARAGE.y0, L.GARAGE.y1, -1.2, '6,00 m (Garagem)');
      this._dimV(g, L.GARAGE.y1, L.L, -1.2, '5,50 m (Recuo)');
      this._dimV(g, L.L, L.L + sw, -1.2, '1,20 m (Calçada)');
    }

    _renderLotHydraulics(g, L, C) {
      const gH = el('g', { id: 'lotHydraulics' }, g);
      const wt = L.WATER_TOWER;
      const mt = L.METER;
      const hx = L.HOUSE_X0;
      const hy = L.HOUSE_Y0;
      const pl = this.layout.plumbing;

      // 1. Hidrômetro frontal -> Alimentação Rua Ø25mm (lateral direita até Torre nos fundos + torneira garagem)
      el('rect', { x: mt.x * U - 7, y: mt.y * U - 7, width: 14, height: 14, fill: '#0f766e', stroke: '#fff', 'stroke-width': 1.2, rx: 2 }, gH);
      const thid = el('text', { x: mt.x * U - 10, y: mt.y * U + 3, 'text-anchor': 'end', 'font-size': 8.5, 'font-weight': 800, fill: '#0f766e' }, gH);
      thid.textContent = 'HID (Rua)';

      el('polyline', {
        points: `${mt.x * U},${mt.y * U} ${9.50 * U},${wt.y * U} ${wt.x * U},${wt.y * U}`,
        fill: 'none',
        stroke: '#0f766e',
        'stroke-width': 2.2,
        'stroke-dasharray': '7 4',
        'marker-end': 'url(#lotSupply)',
      }, gH);
      // Ponto direto da rua na Garagem
      el('line', {
        x1: 9.50 * U,
        y1: (L.GARAGE.y0 + 1.0) * U,
        x2: L.GARAGE.x1 * U,
        y2: (L.GARAGE.y0 + 1.0) * U,
        stroke: '#0f766e',
        'stroke-width': 1.8,
        'marker-end': 'url(#lotSupply)',
      }, gH);

      // 2. Torre Caixa d'Água 2.000 L nos fundos (clicável)
      const gTower = el('g', { 'data-lot-zone': 'caixa_agua', style: 'cursor:pointer' }, gH);
      el('rect', { x: (wt.x - 0.85) * U, y: (wt.y - 0.85) * U, width: 1.70 * U, height: 1.70 * U, fill: 'rgba(14,165,233,0.18)', stroke: '#0369a1', 'stroke-width': 1.4, rx: 3 }, gTower);
      el('circle', { cx: wt.x * U, cy: wt.y * U, r: 0.65 * U, fill: '#0284c7', stroke: '#0c4a6e', 'stroke-width': 1.8 }, gTower);
      const twl = el('text', { x: wt.x * U, y: (wt.y - 1.05) * U, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: '#0369a1' }, gTower);
      twl.textContent = "TORRE CX. ÁGUA 2.000 L (H=4,5m)";

      // 3. Barrilete e Ramais de Distribuição (Água Fria vindo dos fundos para a Casa)
      for (const l of pl.barrilete) {
        el('line', {
          x1: (hx + l.x1) * U,
          y1: (hy + l.y1) * U,
          x2: (hx + l.x2) * U,
          y2: (hy + l.y2) * U,
          stroke: '#0284c7',
          'stroke-width': l.diam === 'Ø32' ? 3.2 : 2.4,
          'marker-end': 'url(#lotWater)',
        }, gH);
      }
      for (const l of pl.coldLines) {
        if (l.diam !== 'Ø25') continue;
        el('line', {
          x1: (hx + l.x1) * U,
          y1: (hy + l.y1) * U,
          x2: (hx + l.x2) * U,
          y2: (hy + l.y2) * U,
          stroke: '#0284c7',
          'stroke-width': 2.2,
          'marker-end': 'url(#lotWater)',
        }, gH);
      }

      // 3b. Espera Água Fria Ø25mm -> Lavanderia Fundão (y=2,00m)
      for (const l of pl.laundryCold || []) {
        el('line', {
          x1: (hx + l.x1) * U,
          y1: (hy + l.y1) * U,
          x2: (hx + l.x2) * U,
          y2: (hy + l.y2) * U,
          stroke: '#0284c7',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#lotWater)',
        }, gH);
      }
      if (L.LAUNDRY_STUB) {
        el('line', {
          x1: L.LAUNDRY_STUB.x * U,
          y1: (hy - 3.20) * U,
          x2: L.LAUNDRY_STUB.x * U,
          y2: L.LAUNDRY_STUB.y * U,
          stroke: '#0284c7',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#lotWater)',
        }, gH);
      }

      // 4. Esgoto Sanitário (Lavanderia Fundão -> CI-2/CG -> CI-3 -> Fossa/Sumidouro na FRENTE)
      if (L.LAUNDRY_STUB) {
        el('polyline', {
          points: `${(L.LAUNDRY_STUB.x + 0.40) * U},${L.LAUNDRY_STUB.y * U} ${(L.LAUNDRY_STUB.x + 0.40) * U},${(hy - 3.20) * U} ${(hx + 7.68) * U},${(hy - 3.20) * U}`,
          fill: 'none',
          stroke: '#92400e',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#lotSewage)',
        }, gH);
      }
      for (const l of pl.drainLines) {
        el('line', {
          x1: (hx + l.x1) * U,
          y1: (hy + l.y1) * U,
          x2: (hx + l.x2) * U,
          y2: (hy + l.y2) * U,
          stroke: '#92400e',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#lotSewage)',
        }, gH);
      }
      // Ligação CI-3 -> Fossa na FRENTE do terreno
      const ci3 = pl.inspectionBoxes.find((c) => c.label === 'CI-3');
      if (ci3) {
        el('polyline', {
          points: `${(hx + ci3.x) * U},${(hy + ci3.y) * U} ${(hx + ci3.x) * U},${L.SEPTIC.y0 * U} ${((L.SEPTIC.x0 + L.SEPTIC.x1) / 2) * U},${L.SEPTIC.y0 * U}`,
          fill: 'none',
          stroke: '#92400e',
          'stroke-width': 2.6,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#lotSewage)',
        }, gH);
      }

      // 5. Drenagem Pluvial do entorno (NBR 10844: calhas -> condutores laterais Ø100mm -> sarjeta frontal)
      for (const px of [0.22, 9.65]) {
        el('line', {
          x1: px * U,
          y1: (hy + 1.0) * U,
          x2: px * U,
          y2: (L.L - 0.15) * U,
          stroke: '#38bdf8',
          'stroke-width': 1.5,
          'stroke-dasharray': '3 3',
          opacity: 0.75,
        }, gH);
      }
    }

    _renderLotElectrical(g, L) {
      const gE = el('g', { id: 'lotElectrical' }, g);
      const pm = L.POWER_METER;
      const qdc = this.layout.electrical.panel;
      const qx = (L.HOUSE_X0 + qdc.x) * U;
      const qy = (L.HOUSE_Y0 + qdc.y) * U;

      // Padrão de Energia frontal -> Ramal 16mm² enterrado -> QDC Sala
      el('rect', { x: pm.x * U - 7, y: pm.y * U - 7, width: 14, height: 14, fill: '#d97706', stroke: '#fff', 'stroke-width': 1.2, rx: 2 }, gE);
      const tpm = el('text', { x: pm.x * U - 10, y: pm.y * U + 3, 'text-anchor': 'end', 'font-size': 8.5, 'font-weight': 800, fill: '#b45309' }, gE);
      tpm.textContent = 'PADRÃO 63A';

      el('polyline', {
        points: `${pm.x * U},${pm.y * U} ${9.35 * U},${pm.y * U} ${9.35 * U},${qy} ${qx},${qy}`,
        fill: 'none',
        stroke: '#d97706',
        'stroke-width': 2.4,
        'stroke-dasharray': '8 3',
        'marker-end': 'url(#lotElec)',
      }, gE);

      // Circuito C11 (Garagem + Portão + EV 6mm²) + C12 (Cat6) saindo do QDC para frente
      el('polyline', {
        points: `${qx},${qy} ${(L.GARAGE.x1 - 0.25) * U},${qy} ${(L.GARAGE.x1 - 0.25) * U},${L.GARAGE.y1 * U} ${L.GATE.x1 * U},${(L.L - 0.35) * U}`,
        fill: 'none',
        stroke: '#7c3aed',
        'stroke-width': 2.0,
        'stroke-dasharray': '5 3',
        'marker-end': 'url(#lotElec)',
      }, gE);

      // Pontos de iluminação C2 nos muros laterais (a cada 10 m)
      for (let my = 5; my <= 45; my += 10) {
        el('circle', { cx: 0.32 * U, cy: my * U, r: 3.5, fill: '#facc15', stroke: '#854d0e', 'stroke-width': 1 }, gE);
        el('circle', { cx: 9.68 * U, cy: my * U, r: 3.5, fill: '#facc15', stroke: '#854d0e', 'stroke-width': 1 }, gE);
      }
    }

    _dimH(parent, x0, x1, y, text) {
      const col = '#1d4ed8';
      el('line', { x1: x0 * U, y1: y * U, x2: x1 * U, y2: y * U, stroke: col, 'stroke-width': 1.4 }, parent);
      el('line', { x1: x0 * U, y1: (y - 0.25) * U, x2: x0 * U, y2: (y + 0.25) * U, stroke: col, 'stroke-width': 1.4 }, parent);
      el('line', { x1: x1 * U, y1: (y - 0.25) * U, x2: x1 * U, y2: (y + 0.25) * U, stroke: col, 'stroke-width': 1.4 }, parent);
      const t = el('text', { x: ((x0 + x1) / 2) * U, y: (y - 0.28) * U, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: col }, parent);
      t.textContent = text;
    }

    _dimV(parent, y0, y1, x, text, bold) {
      const col = '#1d4ed8';
      el('line', { x1: x * U, y1: y0 * U, x2: x * U, y2: y1 * U, stroke: col, 'stroke-width': bold ? 2 : 1.3 }, parent);
      el('line', { x1: (x - 0.25) * U, y1: y0 * U, x2: (x + 0.25) * U, y2: y0 * U, stroke: col, 'stroke-width': 1.3 }, parent);
      el('line', { x1: (x - 0.25) * U, y1: y1 * U, x2: (x + 0.25) * U, y2: y1 * U, stroke: col, 'stroke-width': 1.3 }, parent);
      const mx = x * U;
      const my = ((y0 + y1) / 2) * U;
      const t = el('text', {
        x: mx,
        y: my - 5,
        'text-anchor': 'middle',
        'font-size': bold ? 12 : 9.5,
        'font-weight': bold ? 800 : 700,
        fill: col,
        transform: `rotate(-90 ${mx} ${my})`,
      }, parent);
      t.textContent = text;
    }
  }

  root.Lot2DRenderer = Lot2DRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
