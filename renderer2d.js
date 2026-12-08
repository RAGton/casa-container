/**
 * Renderizador SVG 2D interativo (1 metro = 100 unidades SVG)
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const U = 100; // 1 m = 100 SVG units

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        node.setAttribute(k, String(attrs[k]));
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmtM(m) {
    return m.toFixed(2).replace('.', ',') + ' m';
  }

  function fmtArea(a) {
    return a.toFixed(2).replace('.', ',') + ' m²';
  }

  class Renderer2D {
    constructor(hostEl, callbacks) {
      this.host = hostEl;
      this.cb = callbacks || {};
      this.callbacks = this.cb;
      this.state = {};
      this.defaultVB = { x: -165, y: -265, w: 1170, h: 1975 };
      this.vb = Object.assign({}, this.defaultVB);

      this.layout = null;
      this.footings = null;
      this.furniture = [];
      this.layers = {};
      this.nightMode = false;
      this.roomLights = {};
      this.selectedRoomId = 'sala';
      this.selectedFurnId = null;
      this.editFurnMode = false;
      this.measureMode = false;
      this.measurePts = [];
      this.measureHover = null;
      this.measureSnap = null;
      this.cadHoverSnap = null;
      this.cadHoverTarget = null;

      this.dragState = null;
      this._lastDragMoved = false;
      this._lastRect = null;
      this._lastLodTier = null;
      this._rendering = false;
      this._resizeObserver = null;
      this._buildSvg();
      this._bindEvents();
    }

    _buildSvg() {
      this.host.innerHTML = '';
      this.svg = el('svg', {
        id: 'floorplanSvg',
        viewBox: `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`,
        preserveAspectRatio: 'xMidYMid meet',
      }, this.host);

      const defs = el('defs', {}, this.svg);

      // Piso Madeira
      const patWood = el('pattern', { id: 'patWood', width: 60, height: 18, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 60, height: 18, fill: '#e6caa1' }, patWood);
      el('path', { d: 'M0 0 H60 M0 9 H60 M30 0 V9 M10 9 V18 M48 9 V18', stroke: '#d2ae7c', 'stroke-width': 0.8, fill: 'none' }, patWood);

      // Piso Cerâmico / Porcelanato
      const patTile = el('pattern', { id: 'patTile', width: 45, height: 45, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 45, height: 45, fill: '#f1f5f9' }, patTile);
      el('path', { d: 'M0 0 H45 V45', stroke: '#cbd5e1', 'stroke-width': 0.9, fill: 'none' }, patTile);

      // Piso Steel Frame (Concreto / Travertino claro)
      const patSteel = el('pattern', { id: 'patSteel', width: 70, height: 70, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 70, height: 70, fill: '#f4efe6' }, patSteel);
      el('path', { d: 'M0 0 H70 V70', stroke: '#dfd6c7', 'stroke-width': 0.9, fill: 'none' }, patSteel);

      // Piso Deck Externo
      const patDeck = el('pattern', { id: 'patDeck', width: 90, height: 16, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 90, height: 16, fill: '#c88c4b' }, patDeck);
      el('path', { d: 'M0 0 H90 M0 8 H90 M45 0 V8 M20 8 V16', stroke: '#9f692f', 'stroke-width': 1, fill: 'none' }, patDeck);

      // Grama Pátio
      const patGrass = el('pattern', { id: 'patGrass', width: 40, height: 40, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 40, height: 40, fill: '#6daa42' }, patGrass);
      el('circle', { cx: 10, cy: 12, r: 1.5, fill: '#5b9633', opacity: 0.6 }, patGrass);
      el('circle', { cx: 28, cy: 27, r: 1.8, fill: '#7ec04f', opacity: 0.55 }, patGrass);
      el('circle', { cx: 34, cy: 8, r: 1.2, fill: '#4f852a', opacity: 0.5 }, patGrass);

      // Corrugado Container Vertical
      const patCorr = el('pattern', { id: 'patCorr', width: 10, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
      el('rect', { width: 10, height: 10, fill: '#2c333c' }, patCorr);
      el('line', { x1: 5, y1: 0, x2: 5, y2: 10, stroke: '#4b5563', 'stroke-width': 2 }, patCorr);

      // Gradiente Luz Quente (Modo Noite)
      const radLight = el('radialGradient', { id: 'gradWarmLight', cx: '50%', cy: '50%', r: '50%' }, defs);
      el('stop', { offset: '0%', 'stop-color': '#fde68a', 'stop-opacity': '0.58' }, radLight);
      el('stop', { offset: '55%', 'stop-color': '#f59e0b', 'stop-opacity': '0.22' }, radLight);
      el('stop', { offset: '100%', 'stop-color': '#f59e0b', 'stop-opacity': '0' }, radLight);

      // Seta Entrada
      const markerArrow = el('marker', {
        id: 'arrowBlue',
        viewBox: '0 0 10 10',
        refX: 6,
        refY: 5,
        markerWidth: 6,
        markerHeight: 6,
        orient: 'auto-start-reverse',
      }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#0284c7' }, markerArrow);

      const markerFlow = el('marker', {
        id: 'arrowFlow',
        viewBox: '0 0 10 10',
        refX: 7,
        refY: 5,
        markerWidth: 5,
        markerHeight: 5,
        orient: 'auto',
      }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#0ea5e9' }, markerFlow);

      const mkSupply = el('marker', { id: 'arrowSupply', viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto' }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#0f766e' }, mkSupply);

      const mkWater = el('marker', { id: 'arrowWater', viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto' }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#0284c7' }, mkWater);

      const mkSewage = el('marker', { id: 'arrowSewage', viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto' }, defs);
      el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: '#92400e' }, mkSewage);

      this.gScene = el('g', { id: 'sceneRoot' }, this.svg);
    }

    _getTransformApi() {
      return root.CasaViewportTransform || null;
    }

    _getWallGeometryApi() {
      return root.CasaWallGeometry || null;
    }

    _getWallDraftProps() {
      const p = (this.state && this.state.wallDraftProps) || {};
      return {
        thickness: Math.max(0.05, Number(p.thickness) || 0.15),
        height: Math.max(0.5, Number(p.height) || 2.9),
        elevation: Number.isFinite(Number(p.elevation)) ? Number(p.elevation) : 0,
        alignment: p.alignment || 'center',
        constructionSystemId: p.constructionSystemId || 'alvenaria',
        materialId: p.materialId || 'reboco_branco',
        wallCreateMode: p.wallCreateMode || (this.state && this.state.wallCreateMode) || 'two_points',
        offsetM: Math.max(0.05, Number(p.offsetM) || 1.0),
        lengthM: p.lengthM !== null && p.lengthM !== undefined && Number.isFinite(Number(p.lengthM)) ? Number(p.lengthM) : null,
        angleDeg: p.angleDeg !== null && p.angleDeg !== undefined && Number.isFinite(Number(p.angleDeg)) ? Number(p.angleDeg) : null,
      };
    }

    _findNearestWallInLevel(pt, lvl, maxDistM) {
      if (!lvl || !lvl.entities) return null;
      const limit = Number(maxDistM) > 0 ? Number(maxDistM) : 0.45;
      let best = null;
      for (const w of lvl.entities.walls || []) {
        const vx = w.end.x - w.start.x;
        const vy = w.end.y - w.start.y;
        const len2 = vx * vx + vy * vy;
        if (len2 < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((pt.x - w.start.x) * vx + (pt.y - w.start.y) * vy) / len2));
        const px = w.start.x + t * vx;
        const py = w.start.y + t * vy;
        const dist = Math.hypot(pt.x - px, pt.y - py);
        if (dist <= limit && (!best || dist < best.dist)) {
          best = {
            wall: w,
            point: { x: Math.round(px * 1000) / 1000, y: Math.round(py * 1000) / 1000 },
            t,
            dist,
            pos: t * Math.sqrt(len2),
          };
        }
      }
      return best;
    }

    _getSvgRect() {
      if (!this.svg || typeof this.svg.getBoundingClientRect !== 'function') return null;
      const r = this.svg.getBoundingClientRect();
      if (!r || !(r.width > 0) || !(r.height > 0)) return null;
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    }

    _getPlacement() {
      return (this.archModel && this.archModel.site && this.archModel.site.placement) || null;
    }

    screenToWorld(clientX, clientY, opts) {
      if (clientX && typeof clientX === 'object' && 'clientX' in clientX) {
        opts = clientY;
        clientY = clientX.clientY;
        clientX = clientX.clientX;
      }
      const o = opts || {};
      const rect = this._getSvgRect();
      if (!rect) return { x: 0, y: 0, worldX: 0, worldY: 0, svgX: 0, svgY: 0 };
      const placement = o.local === true ? this._getPlacement() : (o.placement || null);
      const VT = this._getTransformApi();
      if (VT) {
        return VT.screenToWorld(clientX, clientY, this.vb, rect, {
          unitsPerMeter: U,
          preserveAspectRatio: 'xMidYMid meet',
          placement,
        });
      }
      const scale = Math.min(rect.width / this.vb.w, rect.height / this.vb.h);
      const offsetX = (rect.width - this.vb.w * scale) / 2;
      const offsetY = (rect.height - this.vb.h * scale) / 2;
      const svgX = this.vb.x + (clientX - rect.left - offsetX) / scale;
      const svgY = this.vb.y + (clientY - rect.top - offsetY) / scale;
      return { x: svgX / U, y: svgY / U, worldX: svgX / U, worldY: svgY / U, svgX, svgY };
    }

    worldToScreen(x, y, opts) {
      const o = opts || {};
      const rect = this._getSvgRect();
      if (!rect) return { clientX: 0, clientY: 0, svgX: 0, svgY: 0, worldX: 0, worldY: 0 };
      const placement = o.local === true ? this._getPlacement() : (o.placement || null);
      const VT = this._getTransformApi();
      if (VT) {
        return VT.worldToScreen(x, y, this.vb, rect, {
          unitsPerMeter: U,
          preserveAspectRatio: 'xMidYMid meet',
          placement,
        });
      }
      const scale = Math.min(rect.width / this.vb.w, rect.height / this.vb.h);
      const offsetX = (rect.width - this.vb.w * scale) / 2;
      const offsetY = (rect.height - this.vb.h * scale) / 2;
      const svgX = x * U;
      const svgY = y * U;
      return {
        clientX: rect.left + offsetX + (svgX - this.vb.x) * scale,
        clientY: rect.top + offsetY + (svgY - this.vb.y) * scale,
        svgX,
        svgY,
        worldX: x,
        worldY: y,
      };
    }

    _clientToWorld(clientX, clientY) {
      return this.screenToWorld(clientX, clientY, { local: false });
    }

    _applyViewBox() {
      this.svg.setAttribute(
        'viewBox',
        `${this.vb.x.toFixed(4)} ${this.vb.y.toFixed(4)} ${this.vb.w.toFixed(4)} ${this.vb.h.toFixed(4)}`
      );
      const rect = this._getSvgRect();
      if (rect) this._lastRect = rect;

      const P2D = root.CasaPlan2DGeometry;
      if (P2D && this._isFreeCad() && !this._rendering && !this.dragState) {
        const tier = P2D.computeZoomLod(this._getPxPerMeter()).tier;
        if (this._lastLodTier && this._lastLodTier !== tier) {
          this.render();
        }
      }
    }

    zoomBy(factor, centerClientX, centerClientY) {
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      if (VT && rect) {
        this.vb = VT.zoomViewBox(this.vb, rect, factor, centerClientX, centerClientY, {
          unitsPerMeter: U,
          preserveAspectRatio: 'xMidYMid meet',
          minSpanM: 0.5,
          maxSpanM: 180,
        });
        this._applyViewBox();
        return;
      }
      const cx = this.vb.x + this.vb.w / 2;
      const cy = this.vb.y + this.vb.h / 2;
      const newW = this.vb.w * factor;
      const newH = this.vb.h * factor;
      this.vb.x = cx - newW / 2;
      this.vb.y = cy - newH / 2;
      this.vb.w = newW;
      this.vb.h = newH;
      this._applyViewBox();
    }

    _isFreeCad() {
      if (this.archModel && this.archModel.metadata && this.archModel.metadata.projectMode === 'free_cad') {
        return true;
      }
      return Boolean(this.state && this.state.projectMode === 'free_cad');
    }

    _isMeasureActive() {
      return Boolean(this.measureMode || (this._isFreeCad() && this.activeTool === 'measure'));
    }

    _getPxPerMeter() {
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      if (VT && rect) {
        return VT.computeViewportMetrics(this.vb, rect, 'xMidYMid meet', U).pxPerMeter;
      }
      if (rect && rect.width > 0 && this.vb && this.vb.w > 0) {
        return (Math.min(rect.width / this.vb.w, rect.height / this.vb.h)) * U;
      }
      return U;
    }

    _snapBuildingPoint(pt, lvl, extraOpts) {
      const round3 = (n) => Math.round(Number(n) * 1000) / 1000;
      const pxPerMeter = this._getPxPerMeter();
      const draftStart = extraOpts && extraOpts.draftStart
        ? extraOpts.draftStart
        : (this.cadDraft && this.cadDraft.start ? this.cadDraft.start : null);
      if (this.snapEngine) {
        if (typeof this.snapEngine.isEnabled === 'function' && !this.snapEngine.isEnabled()) {
          return {
            point: { x: round3(pt.x), y: round3(pt.y) },
            snapped: false,
            type: 'none',
            indicator: null,
          };
        }
        if (typeof this.snapEngine.snapPoint === 'function') {
          return this.snapEngine.snapPoint(pt, lvl, { pxPerMeter, draftStart });
        }
        if (typeof this.snapEngine.snap === 'function') {
          const res = this.snapEngine.snap(pt, lvl, { pxPerMeter });
          if (res && res.point) return res;
          if (res && typeof res.x === 'number' && typeof res.y === 'number') {
            return { point: res, snapped: true, type: 'custom', indicator: null };
          }
        }
      }
      return {
        point: { x: round3(pt.x), y: round3(pt.y) },
        snapped: false,
        type: 'none',
        indicator: null,
      };
    }

    formatCadLength(meters) {
      const m = Number(meters);
      const val = Number.isFinite(m) ? m : 0;
      const arch = this.archModel || (this.state && this.state.archModel) || null;
      const unitRaw = (this.state && this.state.cadMeasureUnit) || (arch && arch.units) || 'm';
      const unitStr = String(unitRaw).toLowerCase();
      const unit = (unitStr === 'cm' || unitStr === 'mm') ? unitStr : 'm';
      const rawPrec = this.state && this.state.cadMeasurePrec;
      let prec;
      if (rawPrec !== undefined && rawPrec !== null && rawPrec !== '' && Number.isFinite(Number(rawPrec))) {
        prec = Math.max(0, Math.min(4, Math.floor(Number(rawPrec))));
      } else {
        prec = unit === 'm' ? 2 : 0;
      }
      if (unit === 'cm') {
        return (val * 100).toFixed(prec).replace('.', ',') + ' cm';
      }
      if (unit === 'mm') {
        return (val * 1000).toFixed(prec).replace('.', ',') + ' mm';
      }
      return val.toFixed(prec).replace('.', ',') + ' m';
    }

    _fitViewBoxToAspect(cx, cy, minW, minH) {
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      if (VT) {
        this.vb = VT.fitViewBoxToAspect(cx, cy, minW, minH, rect);
        this._applyViewBox();
        return;
      }
      let vbW = minW;
      let vbH = minH;
      if (rect && rect.width > 50 && rect.height > 50) {
        const aspect = rect.width / rect.height;
        if (vbW / vbH < aspect) {
          vbW = vbH * aspect;
        } else {
          vbH = vbW / aspect;
        }
      }
      this.vb = {
        x: cx - vbW / 2,
        y: cy - vbH / 2,
        w: vbW,
        h: vbH,
      };
      this._applyViewBox();
    }

    _localToWorldPt(lx, ly, pl) {
      const x = Number(lx);
      const y = Number(ly);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      if (!pl) return { x, y };
      const rad = ((Number(pl.rotationDeg) || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      return {
        x: (Number(pl.x) || 0) + x * cos - y * sin,
        y: (Number(pl.y) || 0) + x * sin + y * cos,
      };
    }

    _computeBuildingBoundsWorld() {
      const lvl = this.archModel && this.archModel.levels && this.archModel.levels[0];
      if (!lvl || !lvl.entities) return null;
      const pl = this._getPlacement();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let hasAny = false;
      const expandLocal = (lx, ly) => {
        const w = this._localToWorldPt(lx, ly, pl);
        if (!w) return;
        hasAny = true;
        if (w.x < minX) minX = w.x;
        if (w.y < minY) minY = w.y;
        if (w.x > maxX) maxX = w.x;
        if (w.y > maxY) maxY = w.y;
      };
      for (const w of lvl.entities.walls || []) {
        if (w && w.start) expandLocal(w.start.x, w.start.y);
        if (w && w.end) expandLocal(w.end.x, w.end.y);
      }
      for (const r of lvl.entities.rooms || []) {
        for (const p of (r && r.boundary) || []) {
          if (p) expandLocal(p.x, p.y);
        }
      }
      for (const f of lvl.entities.furniture || []) {
        if (!f || !f.position) continue;
        const fx = Number(f.position.x);
        const fy = Number(f.position.y);
        const hw = (Number(f.dimensions && f.dimensions.w) || 0.8) / 2;
        const hh = (Number(f.dimensions && f.dimensions.h) || 0.8) / 2;
        if (Number.isFinite(fx) && Number.isFinite(fy)) {
          expandLocal(fx - hw, fy - hh);
          expandLocal(fx + hw, fy + hh);
        }
      }
      return hasAny ? { minX, minY, maxX, maxY } : null;
    }

    _computeLotBoundsWorld() {
      const lot = this.archModel && this.archModel.site && this.archModel.site.lot;
      if (!lot || !(Number(lot.width) > 0) || !(Number(lot.length) > 0)) return null;
      return {
        minX: 0,
        minY: 0,
        maxX: Number(lot.width),
        maxY: Number(lot.length),
      };
    }

    _computeAllBoundsWorld() {
      const b = this._computeBuildingBoundsWorld();
      const l = this._computeLotBoundsWorld();
      const site = this.archModel && this.archModel.site;
      const exts = (site && Array.isArray(site.elements)) ? site.elements : [];
      if (!b && !l && exts.length === 0) return null;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const merge = (box) => {
        if (!box) return;
        if (box.minX < minX) minX = box.minX;
        if (box.minY < minY) minY = box.minY;
        if (box.maxX > maxX) maxX = box.maxX;
        if (box.maxY > maxY) maxY = box.maxY;
      };
      merge(b);
      merge(l);
      for (const ext of exts) {
        const ex = Number(ext.x), ey = Number(ext.y);
        const ew = Number(ext.width) || 0, elen = Number(ext.length) || 0;
        if (Number.isFinite(ex) && Number.isFinite(ey)) {
          merge({ minX: ex, minY: ey, maxX: ex + ew, maxY: ey + elen });
        }
      }
      return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
    }

    fitBuilding() {
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      const b = this._computeBuildingBoundsWorld();
      if (b) {
        if (VT) {
          this.vb = VT.fitBoundsToViewport(b, rect, {
            unitsPerMeter: U,
            paddingRatio: 0.14,
            minMarginM: 1.0,
            minSpanM: 2.0,
          });
          this._applyViewBox();
        } else {
          const spanX = Math.max(2.0, b.maxX - b.minX);
          const spanY = Math.max(2.0, b.maxY - b.minY);
          const margin = Math.max(1.0, Math.max(spanX, spanY) * 0.14);
          this._fitViewBoxToAspect(((b.minX + b.maxX) / 2) * U, ((b.minY + b.maxY) / 2) * U, (spanX + margin * 2) * U, (spanY + margin * 2) * U);
        }
        return;
      }
      const l = this._computeLotBoundsWorld();
      if (l) {
        this.fitLot();
        return;
      }
      this._fitViewBoxToAspect(0, 0, 12 * U, 8 * U);
    }

    fitLot() {
      const l = this._computeLotBoundsWorld();
      if (!l) {
        this.fitBuilding();
        return;
      }
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      if (VT) {
        this.vb = VT.fitBoundsToViewport(l, rect, {
          unitsPerMeter: U,
          paddingRatio: 0.08,
          minMarginM: 1.4,
          minSpanM: 4.0,
        });
        this._applyViewBox();
        return;
      }
      const cx = (l.maxX * U) / 2;
      const cy = (l.maxY * U) / 2;
      this._fitViewBoxToAspect(cx, cy, (l.maxX + 2.8) * U, (l.maxY + 3.2) * U);
    }

    fitAll() {
      const all = this._computeAllBoundsWorld();
      if (!all) {
        this.fitBuilding();
        return;
      }
      const rect = this._getSvgRect();
      const VT = this._getTransformApi();
      if (VT) {
        this.vb = VT.fitBoundsToViewport(all, rect, {
          unitsPerMeter: U,
          paddingRatio: 0.08,
          minMarginM: 1.4,
          minSpanM: 4.0,
        });
        this._applyViewBox();
        return;
      }
      this._fitViewBoxToAspect(((all.minX + all.maxX) / 2) * U, ((all.minY + all.maxY) / 2) * U, (all.maxX - all.minX + 3) * U, (all.maxY - all.minY + 3) * U);
    }

    resetView(mode) {
      if (this._isFreeCad()) {
        if (mode === 'lot') {
          this.fitLot();
          return;
        }
        if (mode === 'all') {
          this.fitAll();
          return;
        }
        // Padrão prioriza a construção (se não houver geometria mas houver lote, fitLot)
        this.fitBuilding();
        return;
      }
      const cx = this.defaultVB.x + this.defaultVB.w / 2;
      const cy = this.defaultVB.y + this.defaultVB.h / 2;
      this._fitViewBoxToAspect(cx, cy, this.defaultVB.w, this.defaultVB.h);
    }

    _clientToBuilding(clientX, clientY) {
      return this.screenToWorld(clientX, clientY, { local: true });
    }

    _emitPointerHud(rawPt, snapRes) {
      if (typeof this.cb.onPointerHud !== 'function') return;
      if (!this._isFreeCad()) return;
      const pt = (snapRes && snapRes.point) || rawPt || { x: 0, y: 0 };
      const draft = this.cadDraft;
      const isDrawing = Boolean(draft && draft.start);
      let distance = null;
      let dx = null;
      let dy = null;
      let angleDeg = null;
      if (isDrawing) {
        dx = pt.x - draft.start.x;
        dy = pt.y - draft.start.y;
        distance = Math.hypot(dx, dy);
        angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
      this.cb.onPointerHud({
        x: pt.x,
        y: pt.y,
        rawX: rawPt ? rawPt.x : pt.x,
        rawY: rawPt ? rawPt.y : pt.y,
        snapped: Boolean(snapRes && snapRes.snapped),
        snapType: (snapRes && snapRes.type) || 'none',
        snapLabel: (snapRes && snapRes.indicator && snapRes.indicator.label) || '',
        snapEnabled: Boolean(this.snapEngine && typeof this.snapEngine.isEnabled === 'function' ? this.snapEngine.isEnabled() : this.snapEngine),
        drawing: isDrawing,
        draftTool: draft ? draft.tool : null,
        start: isDrawing ? draft.start : null,
        distance,
        dx,
        dy,
        angleDeg,
        pxPerMeter: this._getPxPerMeter(),
      });
    }

    destroy() {
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
        this._resizeObserver = null;
      }
    }

    _bindEvents() {
      if (typeof ResizeObserver === 'function' && this.host) {
        this._resizeObserver = new ResizeObserver(() => {
          const rect = this._getSvgRect();
          if (!rect || rect.width <= 50 || rect.height <= 50) return;
          if (
            this._lastRect &&
            Math.abs(rect.width - this._lastRect.width) < 0.5 &&
            Math.abs(rect.height - this._lastRect.height) < 0.5 &&
            Math.abs(rect.left - this._lastRect.left) < 0.5 &&
            Math.abs(rect.top - this._lastRect.top) < 0.5
          ) {
            return;
          }
          const VT = this._getTransformApi();
          if (VT) {
            this.vb = VT.syncViewBoxToResize(this.vb, this._lastRect, rect, {
              unitsPerMeter: U,
              preserveAspectRatio: 'xMidYMid meet',
            });
            this._applyViewBox();
          } else {
            this._lastRect = rect;
          }
        });
        this._resizeObserver.observe(this.host);
      }

      this.svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.12 : 0.89;
        this.zoomBy(factor, e.clientX, e.clientY);
      }, { passive: false });

      this.svg.addEventListener('contextmenu', (e) => {
        if (this.cadDraft) {
          e.preventDefault();
          this.cadDraft = null;
          this._emitPointerHud(this._clientToBuilding(e), null);
          this.render();
        }
      });

      this.svg.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this._lastDragMoved = false;

        // Modo Ferramentas CAD em projetos free_cad
        if (this._isFreeCad()) {
          const tool = this.activeTool || 'select';
          const lvl = this.archModel && this.archModel.levels && this.archModel.levels[0];
          const draftProps = this._getWallDraftProps();
          const WG = this._getWallGeometryApi();

          if (lvl && tool === 'wall') {
            const pt = this._clientToBuilding(e);
            const snapRes = this._snapBuildingPoint(pt, lvl);
            const mode = draftProps.wallCreateMode || 'two_points';

            // 1) Parede paralela por offset
            if (mode === 'parallel_offset') {
              if (!this.cadDraft || this.cadDraft.tool !== 'wall' || this.cadDraft.mode !== 'parallel_offset') {
                const hit = this._findNearestWallInLevel(pt, lvl, 0.65);
                if (hit) {
                  this.cadDraft = {
                    tool: 'wall',
                    mode: 'parallel_offset',
                    sourceWall: hit.wall,
                    hover: pt,
                    side: 1,
                    snap: null,
                  };
                  this._emitPointerHud(pt, snapRes);
                  this.render();
                }
              } else {
                const sw = this.cadDraft.sourceWall;
                const b = WG && WG.computeWallBasis(sw);
                const side = b && ((pt.x - b.sx) * b.nx + (pt.y - b.sy) * b.ny) >= 0 ? 1 : -1;
                const wData = WG
                  ? WG.buildParallelWall(sw, draftProps.offsetM, side, {
                      thickness: draftProps.thickness,
                      height: draftProps.height,
                      elevation: draftProps.elevation,
                      alignment: draftProps.alignment,
                      constructionSystemId: draftProps.constructionSystemId,
                      materialId: draftProps.materialId,
                    })
                  : null;
                this.cadDraft = null;
                if (wData && this.cb.onCadAction) {
                  this.cb.onCadAction(Object.assign({ type: 'add_wall' }, wData));
                }
                this._emitPointerHud(pt, snapRes);
                this.render();
              }
              return;
            }

            // 2) Continuação de parede existente
            if (mode === 'continue_wall' && (!this.cadDraft || this.cadDraft.tool !== 'wall')) {
              let bestAnchor = null;
              let bestWall = null;
              let fromEnd = 'end';
              let bestDist = 0.65;
              for (const w of lvl.entities.walls || []) {
                const dS = Math.hypot(pt.x - w.start.x, pt.y - w.start.y);
                const dE = Math.hypot(pt.x - w.end.x, pt.y - w.end.y);
                if (dS < bestDist) { bestDist = dS; bestAnchor = { x: w.start.x, y: w.start.y }; bestWall = w; fromEnd = 'start'; }
                if (dE < bestDist) { bestDist = dE; bestAnchor = { x: w.end.x, y: w.end.y }; bestWall = w; fromEnd = 'end'; }
              }
              const startPt = bestAnchor || snapRes.point;
              this.cadDraft = {
                tool: 'wall',
                mode: 'continue_wall',
                sourceWall: bestWall,
                fromEnd,
                start: startPt,
                hover: startPt,
                snap: snapRes.indicator,
              };
              this._emitPointerHud(pt, snapRes);
              this.render();
              return;
            }

            // 3) Comprimento e ângulo (1º clique define origem; 2º clique opcional ou Enter/Confirmar cria)
            if (mode === 'length_angle') {
              if (!this.cadDraft || this.cadDraft.tool !== 'wall' || this.cadDraft.mode !== 'length_angle') {
                this.cadDraft = {
                  tool: 'wall',
                  mode: 'length_angle',
                  start: snapRes.point,
                  hover: snapRes.point,
                  snap: snapRes.indicator,
                };
                this._emitPointerHud(pt, snapRes);
                this.render();
              } else {
                const s = this.cadDraft.start;
                const f = snapRes.point;
                const len = draftProps.lengthM !== null && draftProps.lengthM >= 0.05 ? draftProps.lengthM : Math.hypot(f.x - s.x, f.y - s.y);
                const ang = draftProps.angleDeg !== null
                  ? draftProps.angleDeg
                  : (Math.atan2(f.y - s.y, f.x - s.x) * 180) / Math.PI;
                if (len >= 0.05 && WG) {
                  const built = WG.buildWallFromLengthAngle(s, len, ang);
                  this.cadDraft = null;
                  if (this.cb.onCadAction) this.cb.onCadAction(Object.assign({}, draftProps, { type: 'add_wall', start: built.start, end: built.end }));
                } else {
                  this.cadDraft = null;
                }
                this._emitPointerHud(pt, snapRes);
                this.render();
              }
              return;
            }

            // 4) Retângulo de paredes (2 cantos -> 4 paredes conectadas)
            if (mode === 'rectangle') {
              if (!this.cadDraft || this.cadDraft.tool !== 'wall' || this.cadDraft.mode !== 'rectangle') {
                this.cadDraft = { tool: 'wall', mode: 'rectangle', start: snapRes.point, hover: snapRes.point, snap: snapRes.indicator };
                this._emitPointerHud(pt, snapRes);
                this.render();
              } else {
                const s = this.cadDraft.start;
                const f = snapRes.point;
                this.cadDraft = null;
                if (Math.abs(f.x - s.x) >= 0.1 && Math.abs(f.y - s.y) >= 0.1 && WG && this.cb.onCadAction) {
                  const rectWalls = WG.buildRectangleWalls(s, f, {
                    thickness: draftProps.thickness,
                    height: draftProps.height,
                    elevation: draftProps.elevation,
                    alignment: draftProps.alignment,
                    constructionSystemId: draftProps.constructionSystemId,
                    materialId: draftProps.materialId,
                  });
                  this.cb.onCadAction({ type: 'add_walls_batch', walls: rectWalls, description: 'Criar retângulo de 4 paredes' });
                }
                this._emitPointerHud(pt, snapRes);
                this.render();
              }
              return;
            }

            // 5) Dois pontos / Contínua / fechamento de Continuação
            if (!this.cadDraft || this.cadDraft.tool !== 'wall') {
              this.cadDraft = { tool: 'wall', mode, start: snapRes.point, hover: snapRes.point, snap: snapRes.indicator };
              this._emitPointerHud(pt, snapRes);
              this.render();
            } else {
              const s = this.cadDraft.start;
              const f = snapRes.point;
              const prevDraft = this.cadDraft;
              if (Math.hypot(f.x - s.x, f.y - s.y) >= 0.05 && this.cb.onCadAction) {
                if (prevDraft.mode === 'continue_wall' && prevDraft.sourceWall && WG) {
                  const cont = WG.buildWallContinuation(prevDraft.sourceWall, prevDraft.fromEnd, f);
                  this.cb.onCadAction(Object.assign({ type: 'add_wall' }, cont));
                } else {
                  this.cb.onCadAction({ type: 'add_wall', start: s, end: f });
                }
              }
              if (mode === 'continuous') {
                this.cadDraft = { tool: 'wall', mode: 'continuous', start: f, hover: f, snap: snapRes.indicator };
              } else {
                this.cadDraft = null;
              }
              this._emitPointerHud(pt, snapRes);
              this.render();
            }
            return;
          }

          if (lvl && tool === 'room') {
            const pt = this._clientToBuilding(e);
            const snapRes = this._snapBuildingPoint(pt, lvl);
            if (!this.cadDraft || this.cadDraft.tool !== tool) {
              this.cadDraft = { tool, start: snapRes.point, hover: snapRes.point, snap: snapRes.indicator };
              this._emitPointerHud(pt, snapRes);
              this.render();
            } else {
              const s = this.cadDraft.start;
              const f = snapRes.point;
              this.cadDraft = null;
              const x0 = Math.min(s.x, f.x), x1 = Math.max(s.x, f.x);
              const y0 = Math.min(s.y, f.y), y1 = Math.max(s.y, f.y);
              if (x1 - x0 >= 0.2 && y1 - y0 >= 0.2 && this.cb.onCadAction) {
                this.cb.onCadAction({
                  type: 'add_room',
                  boundary: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
                });
              }
              this._emitPointerHud(pt, snapRes);
              this.render();
            }
            return;
          }

          if (lvl && (tool === 'door' || tool === 'window')) {
            const pt = this._clientToBuilding(e);
            const best = this._findNearestWallInLevel(pt, lvl, 0.60);
            if (best && this.cb.onCadAction) {
              this.cb.onCadAction({ type: 'add_opening', openingType: tool, hostWallId: best.wall.id, position: best.pos });
            }
            return;
          }

          // Ferramenta MOVER (G): ponto-base -> ponto-destino
          if (lvl && tool === 'move') {
            const pt = this._clientToBuilding(e);
            const snapRes = this._snapBuildingPoint(pt, lvl);
            const hasSel = this.selectionManager && this.selectionManager.getSelected().length > 0;
            if (!hasSel) {
              const hitEnt = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-entity-type]') : null;
              if (hitEnt && this.selectionManager) {
                const et = hitEnt.getAttribute('data-entity-type');
                const eid = hitEnt.getAttribute('data-entity-id');
                this.selectionManager.select({ entityType: et, entityId: eid, levelId: et === 'site_element' ? 'site' : lvl.id }, false);
                if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
                  this.callbacks.onSelectEntity(et, eid);
                }
              }
              this.render();
              return;
            }
            if (!this.cadDraft || this.cadDraft.tool !== 'move') {
              this.cadDraft = { tool: 'move', start: snapRes.point, hover: snapRes.point, snap: snapRes.indicator };
              this._emitPointerHud(pt, snapRes);
              this.render();
            } else {
              const s = this.cadDraft.start;
              const f = snapRes.point;
              const dx = Math.round((f.x - s.x) * 1000) / 1000;
              const dy = Math.round((f.y - s.y) * 1000) / 1000;
              this.cadDraft = null;
              if ((Math.abs(dx) >= 0.001 || Math.abs(dy) >= 0.001) && this.cb.onCadAction) {
                this.cb.onCadAction({ type: 'move_selected', dx, dy });
              }
              this._emitPointerHud(pt, snapRes);
              this.render();
            }
            return;
          }

          // Ferramenta DIVIDIR PAREDE (S)
          if (lvl && tool === 'split') {
            const pt = this._clientToBuilding(e);
            const hit = this._findNearestWallInLevel(pt, lvl, 0.45);
            if (hit && this.cb.onCadAction) {
              this.cb.onCadAction({ type: 'split_wall', wallId: hit.wall.id, point: hit.point });
              this.cadHoverSplit = null;
              this.render();
            }
            return;
          }

          // Ferramentas APARAR / ESTENDER
          if (lvl && (tool === 'trim' || tool === 'extend')) {
            const pt = this._clientToBuilding(e);
            const hit = this._findNearestWallInLevel(pt, lvl, 0.50);
            if (!hit) return;
            if (!this.cadDraft || this.cadDraft.tool !== tool || !this.cadDraft.boundaryWallId) {
              this.cadDraft = {
                tool,
                boundaryWallId: hit.wall.id,
                start: hit.point,
                hover: pt,
                snap: null,
              };
              this.render();
            } else if (hit.wall.id !== this.cadDraft.boundaryWallId) {
              const boundaryWallId = this.cadDraft.boundaryWallId;
              this.cadDraft = null;
              if (this.cb.onCadAction) {
                this.cb.onCadAction({
                  type: 'trim_extend_wall',
                  mode: tool,
                  boundaryWallId,
                  targetWallId: hit.wall.id,
                  clickPoint: pt,
                });
              }
              this.render();
            }
            return;
          }
        }

        // Modo Trena
        if (this._isMeasureActive()) {
          if (this._isFreeCad()) {
            const pt = this._clientToBuilding(e);
            const lvl = this.archModel && this.archModel.levels && this.archModel.levels[0];
            const snapRes = this._snapBuildingPoint(pt, lvl);
            const snapped = snapRes.point;
            if (this.measurePts.length >= 2) {
              this.measurePts = [snapped];
            } else {
              this.measurePts.push(snapped);
            }
            this.measureHover = snapped;
            this.measureSnap = snapRes.indicator || null;
            this.render();
            return;
          }
          const pt = this._clientToWorld(e.clientX, e.clientY);
          const snapped = { x: Math.round(pt.x * 20) / 20, y: Math.round(pt.y * 20) / 20 };
          if (this.measurePts.length >= 2) {
            this.measurePts = [snapped];
          } else {
            this.measurePts.push(snapped);
          }
          this.measureHover = snapped;
          this.render();
          return;
        }

        // Verificar se clicou em um móvel no modo Edição (parametric_v14)
        const furnEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-furn-id]') : null;
        if (this.editFurnMode && furnEl) {
          const fid = furnEl.getAttribute('data-furn-id');
          this.selectedFurnId = fid;
          if (this.cb.onSelectFurniture) this.cb.onSelectFurniture(fid);
          const item = this.furniture.find((f) => f.id === fid);
          if (item) {
            const pt = this._clientToWorld(e.clientX, e.clientY);
            this.dragState = {
              type: 'furn',
              id: fid,
              startX: pt.x,
              startY: pt.y,
              origX: item.x,
              origY: item.y,
              moved: false,
            };
            this.svg.setPointerCapture(e.pointerId);
            this.render();
            return;
          }
        }

        // Caso contrário, preparar Pan ou clique em cômodo / entidade
        const roomEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-room-id]') : null;
        const entityEl = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-entity-type]') : null;
        this.dragState = {
          type: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          origVB: { x: this.vb.x, y: this.vb.y, w: this.vb.w, h: this.vb.h },
          roomId: roomEl ? roomEl.getAttribute('data-room-id') : null,
          entityType: entityEl ? entityEl.getAttribute('data-entity-type') : null,
          entityId: entityEl ? entityEl.getAttribute('data-entity-id') : null,
          moved: false,
        };
      });

      this.svg.addEventListener('pointermove', (e) => {
        const isFreeCad = this._isFreeCad();
        const lvl = isFreeCad && this.archModel && this.archModel.levels ? this.archModel.levels[0] : null;
        if (isFreeCad && !this.dragState) {
          const pt = this._clientToBuilding(e);
          const snapRes = this._snapBuildingPoint(pt, lvl);
          this._emitPointerHud(pt, snapRes);

          if (this.cadDraft) {
            this.cadDraft.hover = snapRes.point;
            this.cadDraft.rawHover = pt;
            this.cadDraft.snap = snapRes.indicator;
            if ((this.cadDraft.tool === 'trim' || this.cadDraft.tool === 'extend') && this.cadDraft.boundaryWallId && lvl) {
              const hitT = this._findNearestWallInLevel(pt, lvl, 0.50);
              this.cadHoverTarget = hitT && hitT.wall.id !== this.cadDraft.boundaryWallId
                ? { kind: this.cadDraft.tool, wall: hitT.wall, point: pt }
                : null;
            } else {
              this.cadHoverTarget = null;
            }
            this.cadHoverSnap = snapRes.indicator || null;
            this.render();
            return;
          }

          if (this.activeTool === 'split' && lvl) {
            const hit = this._findNearestWallInLevel(pt, lvl, 0.45);
            this.cadHoverSplit = hit || null;
            this.cadHoverSnap = null;
            this.cadHoverTarget = null;
            this.render();
            return;
          } else if (this.cadHoverSplit) {
            this.cadHoverSplit = null;
          }

          const interactiveTools = ['wall', 'room', 'move', 'door', 'window', 'trim', 'extend'];
          if (interactiveTools.includes(this.activeTool) && lvl) {
            let nextTarget = null;
            if (this.activeTool === 'wall') {
              const draftProps = this._getWallDraftProps();
              if (draftProps.wallCreateMode === 'parallel_offset') {
                const hitW = this._findNearestWallInLevel(pt, lvl, 0.65);
                if (hitW) nextTarget = { kind: 'parallel_source', wall: hitW.wall };
              } else if (draftProps.wallCreateMode === 'continue_wall') {
                let bestD = 0.65, bestPt = null, bestW = null;
                for (const w of lvl.entities.walls || []) {
                  for (const ep of [w.start, w.end]) {
                    const d = Math.hypot(pt.x - ep.x, pt.y - ep.y);
                    if (d < bestD) { bestD = d; bestPt = ep; bestW = w; }
                  }
                }
                if (bestPt) nextTarget = { kind: 'continue_anchor', point: bestPt, wall: bestW };
              }
            } else if (this.activeTool === 'trim' || this.activeTool === 'extend') {
              const hitB = this._findNearestWallInLevel(pt, lvl, 0.50);
              if (hitB) nextTarget = { kind: 'boundary_pick', wall: hitB.wall, point: pt };
            }
            this.cadHoverSnap = snapRes.indicator || null;
            this.cadHoverTarget = nextTarget;
            this.render();
            return;
          } else if (this.cadHoverSnap || this.cadHoverTarget || this.cadHoverSplit) {
            this.cadHoverSnap = null;
            this.cadHoverTarget = null;
            this.cadHoverSplit = null;
            this.render();
          }

          if (this._isMeasureActive()) {
            this.measureHover = snapRes.point;
            this.measureSnap = snapRes.indicator || null;
            this._renderMeasureOverlay();
            return;
          }
          return;
        }

        if (this._isMeasureActive()) {
          if (isFreeCad) {
            const pt = this._clientToBuilding(e);
            const snapRes = this._snapBuildingPoint(pt, lvl);
            this._emitPointerHud(pt, snapRes);
            this.measureHover = snapRes.point;
            this.measureSnap = snapRes.indicator || null;
            this._renderMeasureOverlay();
            return;
          }
          if (this.measurePts.length === 1) {
            const pt = this._clientToWorld(e.clientX, e.clientY);
            this.measureHover = { x: Math.round(pt.x * 20) / 20, y: Math.round(pt.y * 20) / 20 };
            this._renderMeasureOverlay();
            return;
          }
        }

        if (!this.dragState) return;

        if (this.dragState.type === 'furn') {
          const pt = this._clientToWorld(e.clientX, e.clientY);
          const dx = pt.x - this.dragState.startX;
          const dy = pt.y - this.dragState.startY;
          if (Math.abs(dx) > 0.02 || Math.abs(dy) > 0.02) this.dragState.moved = true;
          const item = this.furniture.find((f) => f.id === this.dragState.id);
          if (item) {
            item.x = Math.round((this.dragState.origX + dx) * 20) / 20;
            item.y = Math.round((this.dragState.origY + dy) * 20) / 20;
            this.render();
          }
        } else if (this.dragState.type === 'pan') {
          const dxPx = e.clientX - this.dragState.startClientX;
          const dyPx = e.clientY - this.dragState.startClientY;
          if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
            if (!this.dragState.moved) {
              try { this.svg.setPointerCapture(e.pointerId); } catch (_) {}
            }
            this.dragState.moved = true;
            const rect = this._getSvgRect();
            const VT = this._getTransformApi();
            if (VT && rect) {
              this.vb = VT.panViewBox(this.dragState.origVB, rect, dxPx, dyPx, {
                unitsPerMeter: U,
                preserveAspectRatio: 'xMidYMid meet',
              });
            } else if (rect) {
              this.vb.x = this.dragState.origVB.x - (dxPx / rect.width) * this.dragState.origVB.w;
              this.vb.y = this.dragState.origVB.y - (dyPx / rect.height) * this.dragState.origVB.h;
            }
            this._applyViewBox();
            if (isFreeCad) {
              const pt = this._clientToBuilding(e);
              const snapRes = this._snapBuildingPoint(pt, lvl);
              this._emitPointerHud(pt, snapRes);
            }
          }
        }
      });

      this.svg.addEventListener('pointerup', (e) => {
        if (!this.dragState) return;
        const st = this.dragState;
        this.dragState = null;
        this._lastDragMoved = Boolean(st.moved);

        if (st.type === 'furn' && st.moved && this.cb.onFurnitureChanged) {
          this.cb.onFurnitureChanged();
        } else if (st.type === 'pan' && !st.moved) {
          if (this._isFreeCad()) {
            const tool = this.activeTool || 'select';
            if (tool === 'select' && !this._isMeasureActive() && !st.entityType) {
              if (this.selectionManager && typeof this.selectionManager.clear === 'function') {
                this.selectionManager.clear();
              }
              if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
                this.callbacks.onSelectEntity(null, null);
              }
              this.render();
            }
          } else if (st.roomId) {
            this.selectedRoomId = st.roomId;
            if (this.cb.onSelectRoom) this.cb.onSelectRoom(st.roomId);
            this.render();
          } else if (this.editFurnMode) {
            this.selectedFurnId = null;
            if (this.cb.onSelectFurniture) this.cb.onSelectFurniture(null);
            this.render();
          }
        }
      });

      this.svg.addEventListener('pointerleave', () => {
        if (!this.dragState && !this.cadDraft && (this.cadHoverSnap || this.cadHoverTarget || this.cadHoverSplit)) {
          this.cadHoverSnap = null;
          this.cadHoverTarget = null;
          this.cadHoverSplit = null;
          this.render();
        }
      });
    }

    setState(state) {
      this.state = state || {};
      this.layout = state.layout;
      this.archModel = state.archModel || null;
      this.selectionManager = state.selectionManager || null;
      this.snapEngine = state.snapEngine || null;
      if (this.activeTool !== (state.activeTool || 'select')) {
        this.cadDraft = null;
        this.cadHoverSplit = null;
        this.cadHoverSnap = null;
        this.cadHoverTarget = null;
      }
      if (this.wallCreateMode !== (state.wallCreateMode || 'two_points') && this.cadDraft && this.cadDraft.tool === 'wall') {
        this.cadDraft.mode = state.wallCreateMode || 'two_points';
      }
      this.wallCreateMode = state.wallCreateMode || 'two_points';
      this.activeTool = state.activeTool || 'select';
      this.footings = state.footings || null;
      this.furniture = state.furniture;
      this.layers = state.layers;
      this.nightMode = state.nightMode;
      this.roomLights = state.roomLights || {};
      this.selectedRoomId = state.selectedRoomId;
      this.selectedFurnId = state.selectedFurnId;
      this.editFurnMode = state.editFurnMode;
      this.measureMode = state.measureMode;
      if (!this._isMeasureActive()) {
        this.measurePts = [];
        this.measureHover = null;
        this.measureSnap = null;
      }
      this.render();
    }

    render() {
      if (this._isFreeCad()) {
        this._renderGenericArchModel();
        return;
      }
      if (!this.layout) return;
      const g = this.gScene;
      g.innerHTML = '';

      const b = this.layout.bounds;
      const C = this.layout.constants;

      // 0. Fundo da prancha / terreno externo
      const bgFill = this.nightMode ? '#0b111a' : '#f8fafc';
      el('rect', { x: -165, y: -265, width: 1170, height: 1975, fill: bgFill }, g);

      // Área ajardinada frontal (Entrada Principal)
      if (this.layers.paisagismo !== false) {
        el('rect', {
          x: -20,
          y: b.gardenY0 * U,
          width: (C.TOTAL_W + 0.40) * U,
          height: C.GARDEN_LEN * U,
          fill: 'url(#patGrass)',
          rx: 4,
        }, g);
        // Caminho de pisadas na Entrada Principal
        for (let i = 0; i < 3; i++) {
          el('rect', {
            x: 3.74 * U,
            y: (b.gardenY0 + 0.14 + i * 0.32) * U,
            width: 0.90 * U,
            height: 0.22 * U,
            fill: '#cbd5e1',
            stroke: '#64748b',
            'stroke-width': 1,
            rx: 2,
          }, g);
        }
      }

      // 1. Pisos dos cômodos
      const gFloors = el('g', { id: 'layerFloors' }, g);
      for (const room of this.layout.rooms) {
        const fillMap = {
          wood: 'url(#patWood)',
          tile: 'url(#patTile)',
          steel: 'url(#patSteel)',
          deck: 'url(#patDeck)',
          grass: 'url(#patGrass)',
          pergola: 'url(#patGrass)',
        };
        const rEl = el('rect', {
          x: room.x0 * U,
          y: room.y0 * U,
          width: (room.x1 - room.x0) * U,
          height: (room.y1 - room.y0) * U,
          fill: fillMap[room.floor] || '#fff',
          'data-room-id': room.id,
          style: 'cursor:pointer',
        }, gFloors);

        // Destaque sutil do ambiente selecionado
        if (room.id === this.selectedRoomId) {
          el('rect', {
            x: room.x0 * U + 2,
            y: room.y0 * U + 2,
            width: (room.x1 - room.x0) * U - 4,
            height: (room.y1 - room.y0) * U - 4,
            fill: 'rgba(56, 189, 248, 0.14)',
            stroke: '#0284c7',
            'stroke-width': 3,
            'stroke-dasharray': '8 4',
            'pointer-events': 'none',
          }, gFloors);
        }
      }

      // 2. Paisagismo (pisadas no pátio, árvore central, arbustos, pérgola)
      if (this.layers.paisagismo !== false) {
        this._renderLandscaping(g, b);
      }

      // 3. Subzonas do Banheiro Suíte (box / lavatório / WC) + corredor
      this._renderSuiteBathZones(g, b);

      // 4. Mobiliário
      if (this.layers.mobiliario !== false) {
        const gFurn = el('g', { id: 'layerFurniture' }, g);
        for (const item of this.furniture) {
          this._renderFurnitureItem(gFurn, item);
        }
      }

      // 5. Paredes, Janelas, Portas e Pilares da Varanda
      this._renderStructure(g, b);

      // 5b. Sapatas / Fundações (camada opcional)
      if (this.layers.sapatas && this.footings) {
        this._renderFootings(g);
      }

      // 6. Fluxos de Circulação
      if (this.layers.circulacao) {
        this._renderCirculation(g, b);
      }

      // 7. Hidráulica
      if (this.layers.hidraulica) {
        this._renderPlumbing(g);
      }

      // 8. Elétrica
      if (this.layers.eletrica) {
        this._renderElectrical(g);
      }

      // 9. Pérgola (vigas aéreas sobre o topo do pátio)
      if (this.layers.paisagismo !== false) {
        this._renderPergolaBeams(g, b);
      }

      // 10. Iluminação Noturna (se Modo Noite ativo)
      if (this.nightMode) {
        this._renderNightOverlay(g, b);
      }

      // 11. Rótulos dos Cômodos (sempre legíveis acima do piso/móveis)
      this._renderLabels(g, b);

      // 12. Cotas e Medidas
      if (this.layers.cotas !== false) {
        this._renderDimensions(g, b, C);
      }

      // 13. Camada Trena
      this.gMeasure = el('g', { id: 'layerMeasure' }, g);
      this._renderMeasureOverlay();
    }

    _renderLandscaping(g, b) {
      const gLand = el('g', { id: 'layerLandscaping', 'pointer-events': 'none' }, g);

      // Calçada alta externa em U no Pátio Interno (+0,50 m no nível das portas) + escadinhas descendo para 0,00 m
      const pw = this.layout.patioWalkway;
      if (pw) {
        for (const wing of pw.wings) {
          el('rect', {
            x: wing.x0 * U,
            y: wing.y0 * U,
            width: (wing.x1 - wing.x0) * U,
            height: (wing.y1 - wing.y0) * U,
            fill: 'url(#patDeck)',
            stroke: '#784c1d',
            'stroke-width': 1.4,
          }, gLand);
        }
        // Degraus descendo (+0,50 m -> 0,00 m)
        for (const st of pw.stairs) {
          const w = (st.x1 - st.x0) * U;
          const h = (st.yTop - st.yBottom) * U;
          const sy = st.yBottom * U;
          el('rect', {
            x: st.x0 * U,
            y: sy,
            width: w,
            height: h,
            fill: '#d9a464',
            stroke: '#784c1d',
            'stroke-width': 1.3,
          }, gLand);
          const stepH = h / st.steps;
          for (let i = 1; i < st.steps; i++) {
            el('line', {
              x1: st.x0 * U,
              y1: sy + i * stepH,
              x2: st.x1 * U,
              y2: sy + i * stepH,
              stroke: '#784c1d',
              'stroke-width': 1.1,
            }, gLand);
          }
          if (st.id === 'st_patio_main') {
            const ts = el('text', {
              x: ((st.x0 + st.x1) / 2) * U,
              y: sy + h / 2 + 3,
              'text-anchor': 'middle',
              'font-size': 7.2,
              'font-weight': 800,
              fill: '#451a03',
            }, gLand);
            ts.textContent = 'DESCE ↑ (+0,50→0,00)';
          }
        }
      }

      // Árvore focal no centro do pátio rebaixado (clara da escadinha)
      const tx = 4.19 * U;
      const ty = 3.95 * U;
      el('circle', { cx: tx + 10, cy: ty + 14, r: 78, fill: 'rgba(0,0,0,0.16)' }, gLand);
      el('circle', { cx: tx, cy: ty, r: 74, fill: '#3f7d20', opacity: 0.92 }, gLand);
      el('circle', { cx: tx - 20, cy: ty - 16, r: 52, fill: '#559e2b', opacity: 0.88 }, gLand);
      el('circle', { cx: tx + 22, cy: ty - 12, r: 46, fill: '#65b336', opacity: 0.85 }, gLand);
      el('circle', { cx: tx + 3, cy: ty + 18, r: 42, fill: '#4b8f24', opacity: 0.85 }, gLand);
      el('circle', { cx: tx, cy: ty, r: 9, fill: '#6d4c3d' }, gLand);

      // Arbustos jardim frontal (Entrada Principal)
      const shrubs = [
        [0.65, b.gardenY0 + 0.55, 28],
        [1.35, b.gardenY0 + 0.60, 22],
        [7.05, b.gardenY0 + 0.60, 24],
        [7.72, b.gardenY0 + 0.55, 28],
      ];
      for (const [sx, sy, sr] of shrubs) {
        el('circle', { cx: sx * U, cy: sy * U, r: sr, fill: '#2f6f26', opacity: 0.9 }, gLand);
        el('circle', { cx: sx * U - 5, cy: sy * U - 5, r: sr * 0.65, fill: '#4ca638', opacity: 0.85 }, gLand);
      }
    }

    _renderPergolaBeams(g, b) {
      const gP = el('g', { id: 'layerPergola', 'pointer-events': 'none' }, g);
      // Vigas longarinas laterais
      el('rect', { x: b.midX0 * U, y: b.pergolaY0 * U, width: 12, height: (b.pergolaY1 - b.pergolaY0) * U, fill: '#7c4a21', opacity: 0.85 }, gP);
      el('rect', { x: b.midX1 * U - 12, y: b.pergolaY0 * U, width: 12, height: (b.pergolaY1 - b.pergolaY0) * U, fill: '#7c4a21', opacity: 0.85 }, gP);
      // Ripas transversais
      for (let y = 0.14; y <= b.pergolaY1 - 0.10; y += 0.28) {
        el('rect', {
          x: b.midX0 * U,
          y: y * U,
          width: (b.midX1 - b.midX0) * U,
          height: 8,
          fill: '#925a2b',
          stroke: '#5c3515',
          'stroke-width': 0.8,
          opacity: 0.85,
        }, gP);
      }
    }

    _renderSuiteBathZones(g, b) {
      const gZ = el('g', { 'pointer-events': 'none' }, g);
      // Sombreado sutil das áreas molhadas (Box Walk-in e Cabine WC fechada à esquerda)
      el('rect', {
        x: b.leftInX0 * U,
        y: b.boxY0 * U,
        width: (b.wetSplitX - b.leftInX0) * U,
        height: (b.boxY1 - b.boxY0) * U,
        fill: 'rgba(14, 165, 233, 0.09)',
      }, gZ);
      el('rect', {
        x: b.leftInX0 * U,
        y: b.wcY0 * U,
        width: (b.wetSplitX - b.leftInX0) * U,
        height: (b.wcY1 - b.wcY0) * U,
        fill: 'rgba(148, 163, 184, 0.12)',
      }, gZ);
      // Espelho amplo iluminado na parede direita junto à bancada
      el('rect', {
        x: b.leftInX1 * U - 5,
        y: (b.lavY0 + 0.08) * U,
        width: 4,
        height: (b.lavY1 - b.lavY0 - 0.16) * U,
        fill: '#38bdf8',
      }, gZ);
    }

    _renderFurnitureItem(parent, item) {
      const cx = (item.x + item.w / 2) * U;
      const cy = (item.y + item.h / 2) * U;
      const w = item.w * U;
      const h = item.h * U;
      const x = -w / 2;
      const y = -h / 2;

      const grp = el('g', {
        transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${item.rot || 0})`,
        'data-furn-id': item.id,
        style: this.editFurnMode ? 'cursor:move' : 'cursor:pointer',
      }, parent);

      const stroke = '#334155';
      const sw = 1.4;

      switch (item.kind) {
        case 'rug':
          el('rect', { x, y, width: w, height: h, fill: '#ddd6ce', stroke: '#b8aea2', 'stroke-width': 1.2, rx: 4, opacity: 0.9 }, grp);
          el('rect', { x: x + 8, y: y + 8, width: w - 16, height: h - 16, fill: 'none', stroke: '#c7bdb1', 'stroke-width': 1, 'stroke-dasharray': '4 3' }, grp);
          break;

        case 'bed_queen':
          // Base / colchão
          el('rect', { x, y, width: w, height: h, fill: '#f8fafc', stroke, 'stroke-width': sw, rx: 4 }, grp);
          // Cabeceira
          el('rect', { x, y, width: w, height: 10, fill: '#64748b', stroke, 'stroke-width': 1, rx: 2 }, grp);
          // Travesseiros
          el('rect', { x: x + 12, y: y + 14, width: w / 2 - 18, height: 34, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 1, rx: 5 }, grp);
          el('rect', { x: x + w / 2 + 6, y: y + 14, width: w / 2 - 18, height: 34, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 1, rx: 5 }, grp);
          // Edredom
          el('rect', { x: x + 3, y: y + 62, width: w - 6, height: h - 65, fill: '#cbd5e1', stroke: '#94a3b8', 'stroke-width': 1, rx: 3 }, grp);
          el('line', { x1: x + 3, y1: y + 76, x2: x + w - 3, y2: y + 76, stroke: '#94a3b8', 'stroke-width': 1 }, grp);
          break;

        case 'sofa3':
          el('rect', { x, y, width: w, height: h, fill: '#94a3b8', stroke, 'stroke-width': sw, rx: 6 }, grp);
          el('rect', { x: x + 4, y: y + 4, width: w - 8, height: 18, fill: '#64748b', stroke, 'stroke-width': 1, rx: 3 }, grp);
          el('rect', { x: x + 4, y: y + 20, width: 16, height: h - 24, fill: '#64748b', stroke, 'stroke-width': 1, rx: 3 }, grp);
          el('rect', { x: x + w - 20, y: y + 20, width: 16, height: h - 24, fill: '#64748b', stroke, 'stroke-width': 1, rx: 3 }, grp);
          // Divisórias das 3 almofadas
          const seg = (w - 40) / 3;
          el('line', { x1: x + 20 + seg, y1: y + 22, x2: x + 20 + seg, y2: y + h - 3, stroke: '#475569', 'stroke-width': 1 }, grp);
          el('line', { x1: x + 20 + seg * 2, y1: y + 22, x2: x + 20 + seg * 2, y2: y + h - 3, stroke: '#475569', 'stroke-width': 1 }, grp);
          break;

        case 'armchair':
          el('rect', { x, y, width: w, height: h, fill: '#d6b384', stroke, 'stroke-width': sw, rx: 7 }, grp);
          el('rect', { x: x + 5, y: y + 5, width: w - 10, height: 16, fill: '#b8905c', stroke, 'stroke-width': 1, rx: 4 }, grp);
          el('rect', { x: x + 5, y: y + 18, width: 12, height: h - 24, fill: '#b8905c', stroke, 'stroke-width': 1, rx: 3 }, grp);
          el('rect', { x: x + w - 17, y: y + 18, width: 12, height: h - 24, fill: '#b8905c', stroke, 'stroke-width': 1, rx: 3 }, grp);
          break;

        case 'l_desk': {
          // Tampo principal (faixa X) + retorno (faixa Y) formando o L (medidas em unidades SVG)
          const armD = Math.min(60, h);
          const armW = Math.min(60, w);
          el('rect', { x, y, width: w, height: armD, fill: '#c99b66', stroke, 'stroke-width': sw, rx: 3 }, grp);
          el('rect', { x, y, width: armW, height: h - armD, fill: '#c99b66', stroke, 'stroke-width': sw, rx: 3 }, grp);
          el('rect', { x: x + 6, y: y + 6, width: w - 12, height: armD - 12, fill: 'none', stroke: '#a46c3b', 'stroke-width': 0.9, rx: 2 }, grp);
          // Monitor + teclado
          el('rect', { x: x + w * 0.22, y: y + armD * 0.2, width: 26, height: 16, fill: '#0f172a', rx: 2 }, grp);
          el('rect', { x: x + w * 0.22 + 4, y: y + armD * 0.2 + 3, width: 18, height: 10, fill: '#334155', rx: 1 }, grp);
          el('rect', { x: x + w * 0.20, y: y + armD * 0.62, width: 20, height: 7, fill: '#64748b', rx: 1.5 }, grp);
          break;
        }

        case 'server_rack': {
          // Rack 19" encostado na parede do fundo: 1,05 m de profundidade (X) × 0,62 m de largura (Y)
          // Face frontal (servidores + LEDs) no lado +X LOCAL do grupo (igual ao 3D);
          // com rot=180 o +X local vira -X do mundo, apontando para o interior da sala.
          const fx = x + w - 9;
          el('rect', { x, y, width: w, height: h, fill: '#1e293b', stroke, 'stroke-width': sw, rx: 2 }, grp);
          el('rect', { x: fx, y: y + 2, width: 7, height: h - 4, fill: '#334155', stroke: '#475569', 'stroke-width': 0.6 }, grp);
          for (let uy = y + 6; uy < y + h - 5; uy += 9) {
            el('rect', { x: fx + 1, y: uy, width: 5, height: 5, fill: '#0f172a' }, grp);
            el('circle', { cx: fx + 3, cy: uy + 2.5, r: 1.4, fill: '#22c55e' }, grp);
            el('circle', { cx: fx + 6, cy: uy + 2.5, r: 1.2, fill: '#38bdf8' }, grp);
          }
          break;
        }

        case 'ti_bench':
          el('rect', { x, y, width: w, height: h, fill: '#c99b66', stroke, 'stroke-width': sw, rx: 2 }, grp);
          el('rect', { x: x + 3, y: y + 3, width: w - 6, height: h - 6, fill: '#2f4858', stroke: '#1e293b', 'stroke-width': 0.8, rx: 1 }, grp);
          el('rect', { x: x + 4, y: y + 6, width: 18, height: 12, fill: '#0f172a', rx: 1.5 }, grp);
          el('rect', { x: x + w - 20, y: y + h - 16, width: 14, height: 10, fill: '#f59e0b', rx: 1.5 }, grp);
          break;

        case 'double_desk':
          el('rect', { x, y, width: w, height: h, fill: '#c99b66', stroke, 'stroke-width': sw, rx: 3 }, grp);
          // 2 Monitores + teclados (estação dupla)
          for (const frac of [0.25, 0.75]) {
            const my = y + h * frac;
            el('rect', { x: x + 8, y: my - 26, width: 6, height: 52, fill: '#0f172a', rx: 1.5 }, grp);
            el('rect', { x: x + 24, y: my - 16, width: 13, height: 32, fill: '#334155', rx: 2 }, grp);
          }
          break;

        case 'office_chair':
          el('circle', { cx: 0, cy: 0, r: Math.min(w, h) * 0.44, fill: '#334155', stroke: '#0f172a', 'stroke-width': 1.2 }, grp);
          el('rect', { x: x + 6, y: y + 4, width: w - 12, height: 10, fill: '#1e293b', rx: 4 }, grp);
          break;

        case 'wardrobe':
          el('rect', { x, y, width: w, height: h, fill: '#e8d7bc', stroke, 'stroke-width': sw, rx: 2 }, grp);
          // Barra cabideiro e cabides estilizados
          if (h >= w) {
            el('line', { x1: 0, y1: y + 4, x2: 0, y2: y + h - 4, stroke: '#64748b', 'stroke-width': 1.6 }, grp);
            for (let hy = y + 8; hy < y + h - 6; hy += 9) {
              el('line', { x1: x + 4, y1: hy, x2: x + w - 4, y2: hy, stroke: '#94a3b8', 'stroke-width': 1.2 }, grp);
            }
          } else {
            el('line', { x1: x + 4, y1: 0, x2: x + w - 4, y2: 0, stroke: '#64748b', 'stroke-width': 1.6 }, grp);
            for (let hx = x + 8; hx < x + w - 6; hx += 9) {
              el('line', { x1: hx, y1: y + 4, x2: hx, y2: y + h - 4, stroke: '#94a3b8', 'stroke-width': 1.2 }, grp);
            }
          }
          break;

        case 'dresser':
          el('rect', { x, y, width: w, height: h, fill: '#d6be9c', stroke, 'stroke-width': sw, rx: 3 }, grp);
          el('line', { x1: x + 4, y1: y + 3, x2: x + w - 4, y2: y + 3, stroke: '#38bdf8', 'stroke-width': 2.2 }, grp);
          el('rect', { x: x + 5, y: y + 7, width: w - 10, height: h - 10, fill: '#e7d3b3', stroke: '#94a3b8', 'stroke-width': 0.8, rx: 2 }, grp);
          break;

        case 'dining_table':
          el('rect', { x, y, width: w, height: h, fill: '#c99b66', stroke, 'stroke-width': sw, rx: 6 }, grp);
          el('rect', { x: x + 4, y: y + 4, width: w - 8, height: h - 8, fill: 'none', stroke: '#a46c3b', 'stroke-width': 0.9, rx: 4 }, grp);
          el('circle', { cx: 0, cy: 0, r: 6, fill: '#e2e8f0', stroke: '#64748b', 'stroke-width': 1 }, grp);
          break;

        case 'dining_chair':
          el('circle', { cx: 0, cy: 2, r: Math.min(w, h) * 0.42, fill: '#b8905c', stroke, 'stroke-width': 1.2 }, grp);
          el('path', { d: `M ${x + 3} ${y + 8} Q 0 ${y - 2} ${x + w - 3} ${y + 8}`, fill: 'none', stroke: '#451a03', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, grp);
          break;

        case 'pantry_shelf':
          el('rect', { x, y, width: w, height: h, fill: '#e7d3b3', stroke: '#78350f', 'stroke-width': 1.2, rx: 2 }, grp);
          for (let py = y + 10; py < y + h - 8; py += 16) {
            el('circle', { cx: x + w * 0.35, cy: py, r: 4, fill: '#f59e0b', opacity: 0.85 }, grp);
            el('rect', { x: x + w * 0.58, y: py - 4, width: 9, height: 8, fill: '#0284c7', rx: 1, opacity: 0.75 }, grp);
          }
          break;

        case 'bookshelf':
        case 'tv_console':
          el('rect', { x, y, width: w, height: h, fill: item.kind === 'tv_console' ? '#334155' : '#b88958', stroke, 'stroke-width': sw, rx: 2 }, grp);
          if (item.kind === 'tv_console') {
            if (h > w) {
              el('rect', { x: x + 4, y: y + 18, width: 6, height: h - 36, fill: '#0ea5e9', rx: 1.5 }, grp);
            } else {
              el('rect', { x: x + 14, y: y + 4, width: w - 28, height: 6, fill: '#0ea5e9', rx: 1.5 }, grp);
            }
          }
          break;

        case 'nightstand':
          el('rect', { x, y, width: w, height: h, fill: '#d6be9c', stroke, 'stroke-width': sw, rx: 3 }, grp);
          el('circle', { cx: 0, cy: 0, r: 8, fill: '#fef3c7', stroke: '#d97706', 'stroke-width': 1 }, grp);
          break;

        case 'coffee_table':
        case 'island':
          el('rect', { x, y, width: w, height: h, fill: item.kind === 'island' ? '#e2e8f0' : '#c99b66', stroke, 'stroke-width': sw, rx: 3 }, grp);
          break;

        case 'round_table':
          el('circle', { cx: 0, cy: 0, r: w / 2, fill: '#d6b07c', stroke, 'stroke-width': sw }, grp);
          break;

        case 'stool':
        case 'puff':
          el('circle', { cx: 0, cy: 0, r: w / 2, fill: item.kind === 'stool' ? '#475569' : '#b8905c', stroke, 'stroke-width': 1.2 }, grp);
          break;

        case 'plant':
          el('circle', { cx: 0, cy: 0, r: w / 2, fill: '#92400e', stroke: '#451a03', 'stroke-width': 1 }, grp);
          el('circle', { cx: -4, cy: -3, r: w * 0.36, fill: '#22c55e', opacity: 0.9 }, grp);
          el('circle', { cx: 5, cy: 4, r: w * 0.32, fill: '#16a34a', opacity: 0.9 }, grp);
          break;

        case 'shower':
          el('rect', { x, y, width: w, height: h, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.3, rx: 2 }, grp);
          el('line', { x1: x, y1: y, x2: x + w, y2: y + h, stroke: '#bae6fd', 'stroke-width': 1 }, grp);
          el('line', { x1: x + w, y1: y, x2: x, y2: y + h, stroke: '#bae6fd', 'stroke-width': 1 }, grp);
          el('circle', { cx: 0, cy: 0, r: 5, fill: '#0284c7' }, grp);
          break;

        case 'vanity':
          el('rect', { x, y, width: w, height: h, fill: '#f8fafc', stroke, 'stroke-width': sw, rx: 2 }, grp);
          el('ellipse', { cx: 2, cy: 0, rx: w * 0.32, ry: h * 0.28, fill: '#e0f2fe', stroke: '#64748b', 'stroke-width': 1.1 }, grp);
          break;

        case 'toilet':
          el('rect', { x: x + 2, y: y + 2, width: w - 4, height: 15, fill: '#fff', stroke, 'stroke-width': 1.2, rx: 2 }, grp);
          el('ellipse', { cx: 0, cy: 10, rx: w * 0.42, ry: h * 0.34, fill: '#fff', stroke, 'stroke-width': 1.3 }, grp);
          el('ellipse', { cx: 0, cy: 11, rx: w * 0.26, ry: h * 0.22, fill: '#e2e8f0' }, grp);
          break;

        case 'kitchen_sink':
          el('rect', { x, y, width: w, height: h, fill: '#e2e8f0', stroke, 'stroke-width': sw, rx: 2 }, grp);
          el('rect', { x: x + 8, y: y + 14, width: w - 16, height: 42, fill: '#cbd5e1', stroke: '#64748b', 'stroke-width': 1.1, rx: 3 }, grp);
          el('circle', { cx: 0, cy: y + 35, r: 3.5, fill: '#475569' }, grp);
          break;

        case 'kitchen_island':
          // Ilha Central Gourmet: tampo em granito + cuba pia (metade superior) + cooktop 4 bocas + projeção coifa (inferior)
          el('rect', { x, y, width: w, height: h, fill: '#cbd5e1', stroke, 'stroke-width': sw, rx: 3 }, grp);
          // Cuba inox + torneira
          el('rect', { x: x + 5, y: y + 8, width: w - 10, height: h * 0.30, fill: '#e2e8f0', stroke: '#475569', 'stroke-width': 1.1, rx: 3 }, grp);
          el('circle', { cx: 0, cy: y + 8 + h * 0.15, r: 3, fill: '#334155' }, grp);
          // Cooktop 4 bocas
          el('rect', { x: x + 4, y: y + h * 0.56, width: w - 8, height: h * 0.32, fill: '#1e293b', stroke: '#0f172a', 'stroke-width': 1.1, rx: 2 }, grp);
          for (const [bx, by] of [[-w * 0.18, y + h * 0.65], [w * 0.18, y + h * 0.65], [-w * 0.18, y + h * 0.79], [w * 0.18, y + h * 0.79]]) {
            el('circle', { cx: bx, cy: by, r: 4.5, fill: 'none', stroke: '#94a3b8', 'stroke-width': 1.2 }, grp);
          }
          // Projeção pontilhada da coifa de ilha suspensa
          el('rect', { x: x - 2, y: y + h * 0.52, width: w + 4, height: h * 0.40, fill: 'none', stroke: '#0284c7', 'stroke-width': 1, 'stroke-dasharray': '4 3', rx: 3 }, grp);
          break;

        case 'oven_tower':
          el('rect', { x, y, width: w, height: h, fill: '#334155', stroke: '#0f172a', 'stroke-width': sw, rx: 2 }, grp);
          el('rect', { x: x + 3, y: y + 4, width: w - 6, height: 6, fill: '#94a3b8', rx: 1 }, grp);
          el('circle', { cx: 0, cy: 0, r: 4, fill: '#f59e0b', opacity: 0.75 }, grp);
          break;

        case 'console_table':
          el('rect', { x, y, width: w, height: h, fill: '#b47c48', stroke: '#451a03', 'stroke-width': sw, rx: 2 }, grp);
          el('circle', { cx: -w * 0.25, cy: 0, r: 5, fill: '#e2e8f0', stroke: '#64748b', 'stroke-width': 1 }, grp);
          el('rect', { x: x + w * 0.56, y: y + 3, width: w * 0.24, height: h - 6, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 0.9, rx: 1.5 }, grp);
          break;

        case 'stove': {
          el('rect', { x, y, width: w, height: h, fill: '#1e293b', stroke: '#0f172a', 'stroke-width': sw, rx: 2 }, grp);
          const bx = w * 0.22;
          const by = h * 0.22;
          const br = Math.max(4, Math.min(w, h) * 0.14);
          for (const [cx0, cy0] of [[-bx, -by], [bx, -by], [-bx, by], [bx, by]]) {
            el('circle', { cx: cx0, cy: cy0, r: br, fill: 'none', stroke: '#94a3b8', 'stroke-width': 1.4 }, grp);
          }
          break;
        }

        case 'fridge':
          el('rect', { x, y, width: w, height: h, fill: '#cbd5e1', stroke, 'stroke-width': sw, rx: 3 }, grp);
          el('line', { x1: x + 4, y1: y + 4, x2: x + w - 4, y2: y + 4, stroke: '#64748b', 'stroke-width': 2 }, grp);
          break;

        default:
          el('rect', { x, y, width: w, height: h, fill: '#cbd5e1', stroke, 'stroke-width': sw, rx: 3 }, grp);
      }

      if (this.editFurnMode && item.id === this.selectedFurnId) {
        el('rect', {
          x: x - 4,
          y: y - 4,
          width: w + 8,
          height: h + 8,
          fill: 'none',
          stroke: '#0284c7',
          'stroke-width': 2.2,
          'stroke-dasharray': '5 3',
          rx: 4,
        }, grp);
      }

      return grp;
    }

    _renderStructure(g, b) {
      const gWalls = el('g', { id: 'layerStructure', 'pointer-events': 'none' }, g);

      // Paredes dos Containers (casco metálico 10 cm)
      const shellRects = [
        // Container Esquerdo
        { x: 0, y: 0, w: 0.10, h: 12.19 },
        { x: 2.34, y: 0, w: 0.10, h: 12.19 },
        { x: 0, y: 0, w: 2.44, h: 0.10 },
        { x: 0, y: 12.09, w: 2.44, h: 0.10 },
        // Container Direito
        { x: 5.94, y: 0, w: 0.10, h: 12.19 },
        { x: 8.28, y: 0, w: 0.10, h: 12.19 },
        { x: 5.94, y: 0, w: 2.44, h: 0.10 },
        { x: 5.94, y: 12.09, w: 2.44, h: 0.10 },
      ];
      for (const r of shellRects) {
        el('rect', {
          x: r.x * U,
          y: r.y * U,
          width: r.w * U,
          height: r.h * U,
          fill: 'url(#patCorr)',
          stroke: '#111827',
          'stroke-width': 1.2,
        }, gWalls);
      }

      // Paredes do Steel Frame central (esquadria traseira p/ pátio + Recepção Frontal com entradas laterais)
      el('rect', { x: b.midX0 * U, y: (b.steelY0 - 0.04) * U, width: (b.midX1 - b.midX0) * U, height: 8, fill: '#475569' }, gWalls);

      // Recepção: Parede central fechada em drywall (3,39..4,99 em y=12,19) deixando 0,95 m abertos nas duas laterais
      const rwX0 = b.recepWallX0 || (b.midX0 + 0.95);
      const rwX1 = b.recepWallX1 || (b.midX1 - 0.95);
      el('rect', {
        x: rwX0 * U,
        y: (b.steelY1 - 0.05) * U,
        width: (rwX1 - rwX0) * U,
        height: 10,
        fill: '#1e293b',
        stroke: '#0f172a',
        'stroke-width': 1,
      }, gWalls);

      // Paredes externas fechadas em Steel Frame da Recepção (y = 13,19 + laterais 1,00 m), só com vão da porta central
      const rdX0 = b.recepDoorX0 || (b.midX0 + 1.20);
      const rdX1 = b.recepDoorX1 || (b.midX1 - 1.20);
      const recY = b.recepY1 || (b.steelY1 + 1.00);
      el('rect', { x: b.midX0 * U, y: (recY - 0.05) * U, width: (rdX0 - b.midX0) * U, height: 10, fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.2 }, gWalls);
      el('rect', { x: rdX1 * U, y: (recY - 0.05) * U, width: (b.midX1 - rdX1) * U, height: 10, fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.2 }, gWalls);
      for (const sx of [b.midX0, b.midX1]) {
        el('rect', { x: (sx - 0.05) * U, y: b.steelY1 * U, width: 10, height: (recY - b.steelY1) * U, fill: '#475569', stroke: '#0f172a', 'stroke-width': 1.2 }, gWalls);
        el('rect', { x: (sx - 0.05) * U, y: (recY - 0.05) * U, width: 10, height: 10, fill: '#1e293b' }, gWalls);
      }
      el('rect', { x: (rdX0 - 0.04) * U, y: (recY - 0.05) * U, width: 6, height: 10, fill: '#1e293b' }, gWalls);
      el('rect', { x: (rdX1 - 0.02) * U, y: (recY - 0.05) * U, width: 6, height: 10, fill: '#1e293b' }, gWalls);

      // Projeção da cobertura da Varanda Frontal Coberta + 4 pilares metálicos
      el('rect', {
        x: 0,
        y: b.deckY0 * U,
        width: this.layout.constants.TOTAL_W * U,
        height: (b.deckY1 - b.deckY0) * U,
        fill: 'none',
        stroke: '#475569',
        'stroke-width': 1.8,
        'stroke-dasharray': '10 6',
      }, gWalls);
      for (const px of [0.25, 3.35, 5.03, 8.13]) {
        el('rect', {
          x: (px - 0.07) * U,
          y: (b.deckY1 - 0.24) * U,
          width: 14,
          height: 14,
          fill: '#1e293b',
          stroke: '#94a3b8',
          'stroke-width': 1,
        }, gWalls);
      }

      // Paredes internas (divisórias)
      for (const w of this.layout.interiorWalls) {
        if (w.role === 'partition_glass_half') {
          // Divisória do Escritório: base drywall + vidro acima (representado em planta por faixa dupla)
          el('rect', {
            x: w.x0 * U,
            y: w.y0 * U,
            width: (w.x1 - w.x0) * U,
            height: (w.y1 - w.y0) * U,
            fill: '#1e293b',
          }, gWalls);
          el('rect', {
            x: w.x0 * U,
            y: (w.y0 - 0.05) * U,
            width: (w.x1 - w.x0) * U,
            height: 4,
            fill: '#bae6fd',
            stroke: '#0284c7',
            'stroke-width': 0.8,
          }, gWalls);
          continue;
        }
        el('rect', {
          x: w.x0 * U,
          y: w.y0 * U,
          width: (w.x1 - w.x0) * U,
          height: (w.y1 - w.y0) * U,
          fill: w.role === 'wet_partition' ? '#475569' : '#1e293b',
        }, gWalls);
      }

      // Janelas
      for (const win of this.layout.windows) {
        if (win.orientation === 'horizontal') {
          el('rect', {
            x: win.x0 * U,
            y: (win.y - 0.04) * U,
            width: (win.x1 - win.x0) * U,
            height: 8,
            fill: '#bae6fd',
            stroke: '#0284c7',
            'stroke-width': 1.2,
          }, gWalls);
        } else {
          el('rect', {
            x: (win.x - 0.04) * U,
            y: win.y0 * U,
            width: 8,
            height: (win.y1 - win.y0) * U,
            fill: '#bae6fd',
            stroke: '#0284c7',
            'stroke-width': 1.2,
          }, gWalls);
        }
      }

      // Portas e Aberturas
      for (const d of this.layout.doors) {
        this._renderDoor(gWalls, d);
      }
    }

    _renderDoor(gWalls, d) {
      if (d.type === 'open_pass') {
        if (d.orientation === 'horizontal') {
          el('rect', {
            x: d.x0 * U,
            y: (d.y - 0.06) * U,
            width: (d.x1 - d.x0) * U,
            height: 12,
            fill: '#f4efe6',
          }, gWalls);
          el('line', {
            x1: d.x0 * U,
            y1: d.y * U,
            x2: d.x1 * U,
            y2: d.y * U,
            stroke: '#94a3b8',
            'stroke-width': 1.2,
            'stroke-dasharray': '4 3',
          }, gWalls);
        } else {
          el('rect', {
            x: (d.x - 0.02) * U,
            y: d.y0 * U,
            width: 14,
            height: (d.y1 - d.y0) * U,
            fill: '#f4efe6',
          }, gWalls);
        }
        return;
      }

      if (d.type === 'slatted_wood_sliding') {
        const w = (d.x1 - d.x0) * U;
        const dy = d.y * U;
        // Trilho superior contínuo metálico
        el('line', { x1: d.x0 * U, y1: dy, x2: d.x1 * U, y2: dy, stroke: '#1e293b', 'stroke-width': 4 }, gWalls);
        // 2 folhas deslizantes grandes em madeira ripada com frestas e vão central livre
        const leafW = w * 0.38;
        for (const [lx0, lyOff] of [[d.x0 * U + 2, -3.5], [d.x1 * U - leafW - 2, 3.5]]) {
          el('rect', { x: lx0, y: dy + lyOff - 3, width: leafW, height: 6, fill: '#b45309', stroke: '#451a03', 'stroke-width': 1, rx: 1 }, gWalls);
          for (let sx = lx0 + 4; sx < lx0 + leafW - 2; sx += 5) {
            el('line', { x1: sx, y1: dy + lyOff - 3, x2: sx, y2: dy + lyOff + 3, stroke: '#fef3c7', 'stroke-width': 1.1 }, gWalls);
          }
        }
        return;
      }

      if (d.type === 'glass_partition') {
        const w = (d.x1 - d.x0) * U;
        const dw = (d.doorX1 - d.doorX0) * U;
        el('rect', { x: d.x0 * U, y: (d.y - 0.04) * U, width: w, height: 8, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.2 }, gWalls);
        el('rect', { x: d.doorX0 * U, y: (d.y - 0.06) * U, width: dw, height: 12, fill: '#bae6fd', stroke: '#0369a1', 'stroke-width': 1.4 }, gWalls);
        el('line', { x1: d.doorX0 * U + 2, y1: d.y * U - 1.5, x2: d.doorX0 * U + dw * 0.56, y2: d.y * U - 1.5, stroke: '#0c4a6e', 'stroke-width': 2.2 }, gWalls);
        el('line', { x1: d.doorX0 * U + dw * 0.44, y1: d.y * U + 2.5, x2: d.doorX1 * U - 2, y2: d.y * U + 2.5, stroke: '#0c4a6e', 'stroke-width': 2.2 }, gWalls);
        return;
      }

      if (d.type === 'wood_panel') {
        // Porta de madeira maciça opaca (Sala de TI): folha + batente + 2 painéis rebaixados + maçaneta
        const h2 = (d.y1 - d.y0) * U;
        // batentes laterais e verga
        el('rect', { x: (d.x - 0.07) * U, y: (d.y0 - 0.035) * U, width: 14, height: 5, fill: '#a46c3b', stroke: '#451a03', 'stroke-width': 1 }, gWalls);
        el('rect', { x: (d.x - 0.07) * U, y: (d.y1 + 0.035) * U, width: 14, height: 5, fill: '#a46c3b', stroke: '#451a03', 'stroke-width': 1 }, gWalls);
        // folha
        el('rect', { x: (d.x - 0.06) * U, y: d.y0 * U, width: 12, height: h2, fill: '#d1b184', stroke: '#451a03', 'stroke-width': 1.4 }, gWalls);
        // painéis rebaixados
        for (const pf of [0.22, 0.62]) {
          const py = d.y0 * U + h2 * pf;
          const ph = h2 * 0.30;
          el('rect', { x: (d.x - 0.05) * U, y: py, width: 10, height: ph, fill: '#c99b66', stroke: '#7c4a1d', 'stroke-width': 0.9 }, gWalls);
          el('rect', { x: (d.x - 0.045) * U, y: py + 1.5, width: 8, height: ph - 3, fill: '#d9b183', stroke: '#a46c3b', 'stroke-width': 0.6 }, gWalls);
        }
        // maçaneta
        el('circle', { cx: (d.x + 0.02) * U, cy: d.y0 * U + h2 * 0.5, r: 2.4, fill: '#e2e8f0', stroke: '#64748b', 'stroke-width': 0.8 }, gWalls);
        return;
      }

      if (d.type === 'sliding_glass') {
        if (d.orientation === 'horizontal') {
          const w = (d.x1 - d.x0) * U;
          el('rect', { x: d.x0 * U, y: (d.y - 0.05) * U, width: w, height: 10, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.3 }, gWalls);
          el('line', { x1: d.x0 * U, y1: d.y * U, x2: d.x0 * U + w * 0.55, y2: d.y * U, stroke: '#0369a1', 'stroke-width': 2.2 }, gWalls);
          el('line', { x1: d.x0 * U + w * 0.45, y1: d.y * U + 3, x2: d.x1 * U, y2: d.y * U + 3, stroke: '#0369a1', 'stroke-width': 2.2 }, gWalls);
        } else {
          const h = (d.y1 - d.y0) * U;
          el('rect', { x: (d.x - 0.05) * U, y: d.y0 * U, width: 10, height: h, fill: '#e0f2fe', stroke: '#0284c7', 'stroke-width': 1.3 }, gWalls);
          el('line', { x1: d.x * U, y1: d.y0 * U, x2: d.x * U, y2: d.y0 * U + h * 0.55, stroke: '#0369a1', 'stroke-width': 2.2 }, gWalls);
        }
        return;
      }

      if (d.type === 'pocket') {
        // Porta de correr embutida
        el('rect', { x: d.x0 * U, y: (d.y - 0.05) * U, width: (d.x1 - d.x0) * U, height: 10, fill: '#f8fafc' }, gWalls);
        el('line', { x1: d.x0 * U, y1: d.y * U, x2: (d.x0 + (d.x1 - d.x0) * 0.65) * U, y2: d.y * U, stroke: '#92400e', 'stroke-width': 3.5 }, gWalls);
        return;
      }

      // Porta de abrir (swing)
      if (d.orientation === 'horizontal') {
        const len = (d.x1 - d.x0) * U;
        el('rect', { x: d.x0 * U, y: (d.y - 0.06) * U, width: len, height: 12, fill: '#f8fafc' }, gWalls);
        const hy = d.y * U;
        let hx = d.x1 * U;
        let leafX = hx;
        let leafY = hy - len;
        let arcD = '';
        if (d.swingDir === 'up-right') {
          hx = d.x0 * U;
          leafX = hx;
          leafY = hy - len;
          arcD = `M ${d.x1 * U} ${hy} A ${len} ${len} 0 0 0 ${leafX} ${leafY}`;
        } else if (d.swingDir === 'down-right') {
          // Dobradiça à esquerda (x0), abre PARA FORA (+Y / varanda)
          hx = d.x0 * U;
          leafX = hx;
          leafY = hy + len;
          arcD = `M ${d.x1 * U} ${hy} A ${len} ${len} 0 0 1 ${leafX} ${leafY}`;
        } else {
          // up-left: dobradiça à direita, abre para cima no escritório
          hx = d.x1 * U;
          leafX = hx;
          leafY = hy - len;
          arcD = `M ${d.x0 * U} ${hy} A ${len} ${len} 0 0 1 ${leafX} ${leafY}`;
        }
        el('path', { d: arcD, fill: 'none', stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '4 3' }, gWalls);
        el('line', { x1: hx, y1: hy, x2: leafX, y2: leafY, stroke: '#78350f', 'stroke-width': 3.2 }, gWalls);
        return;
      }

      const len = (d.y1 - d.y0) * U;
      el('rect', { x: (d.x - 0.06) * U, y: d.y0 * U, width: 12, height: len, fill: '#f8fafc' }, gWalls);
      const hx = d.x * U;
      let hy = d.y0 * U;
      let leafX = hx;
      let leafY = hy;
      let arcD = '';

      if (d.swingDir === 'left-down') {
        hy = d.y0 * U;
        leafX = hx - len;
        leafY = hy;
        arcD = `M ${leafX} ${leafY} A ${len} ${len} 0 0 0 ${hx} ${hy + len}`;
      } else if (d.swingDir === 'right-down') {
        hy = d.y0 * U;
        leafX = hx + len;
        leafY = hy;
        arcD = `M ${leafX} ${leafY} A ${len} ${len} 0 0 1 ${hx} ${hy + len}`;
      } else if (d.swingDir === 'right-up') {
        hy = d.y1 * U;
        leafX = hx + len;
        leafY = hy;
        arcD = `M ${leafX} ${leafY} A ${len} ${len} 0 0 0 ${hx} ${hy - len}`;
      }

      el('path', { d: arcD, fill: 'none', stroke: '#64748b', 'stroke-width': 1, 'stroke-dasharray': '4 3' }, gWalls);
      el('line', { x1: hx, y1: hy, x2: leafX, y2: leafY, stroke: '#78350f', 'stroke-width': 3.2 }, gWalls);
    }

    _renderCirculation(g, b) {
      const gCirc = el('g', { id: 'layerCirculation', 'pointer-events': 'none' }, g);
      const paths = [
        // Entrada central (porta p/ fora) -> Recepção -> divide para laterais -> Sala TV -> Estar -> Pátio
        `M ${4.19 * U} ${14.5 * U} L ${4.19 * U} ${12.75 * U}`,
        `M ${4.19 * U} ${12.75 * U} L ${2.92 * U} ${12.75 * U} L ${2.92 * U} ${11.75 * U} L ${3.65 * U} ${11.40 * U}`,
        `M ${4.19 * U} ${12.75 * U} L ${5.46 * U} ${12.75 * U} L ${5.46 * U} ${11.75 * U} L ${4.65 * U} ${11.40 * U}`,
        `M ${4.19 * U} ${11.2 * U} L ${4.19 * U} ${7.4 * U}`,
        `M ${4.19 * U} ${7.4 * U} L ${2.85 * U} ${6.8 * U} L ${2.85 * U} ${2.9 * U} L ${2.2 * U} ${2.9 * U}`,
        `M ${4.19 * U} ${7.4 * U} L ${5.55 * U} ${6.8 * U} L ${5.55 * U} ${2.9 * U} L ${6.2 * U} ${2.9 * U}`,
        // Sala -> Suíte -> Closet -> Banheiro -> Escritório Duplo
        `M ${3.6 * U} ${9.2 * U} L ${1.82 * U} ${9.2 * U} L ${1.82 * U} ${2.9 * U}`,
        // Sala -> Cozinha & Banho Social
        `M ${4.8 * U} ${9.5 * U} L ${7.0 * U} ${9.5 * U}`,
        `M ${4.8 * U} ${7.7 * U} L ${6.7 * U} ${7.6 * U}`,
      ];
      for (const d of paths) {
        el('path', {
          d,
          fill: 'none',
          stroke: '#0ea5e9',
          'stroke-width': 2.5,
          'stroke-dasharray': '7 5',
          'marker-end': 'url(#arrowFlow)',
          opacity: 0.85,
        }, gCirc);
      }
    }

    _renderPlumbing(g) {
      const gP = el('g', { id: 'layerPlumbing', 'pointer-events': 'none' }, g);
      const pl = this.layout.plumbing;

      // 1. Alimentação da Rua (Hidrômetro -> Torre nos fundos)
      for (const l of pl.streetSupply || []) {
        el('line', {
          x1: l.x1 * U,
          y1: l.y1 * U,
          x2: l.x2 * U,
          y2: l.y2 * U,
          stroke: '#0f766e',
          'stroke-width': 2.6,
          'stroke-dasharray': '8 4',
          'marker-end': 'url(#arrowSupply)',
        }, gP);
      }

      // 2. Barrilete Ø32mm & Distribuição Água Fria vinda dos fundos (Ø25 / Ø20mm)
      for (const l of pl.barrilete || []) {
        el('line', {
          x1: l.x1 * U,
          y1: l.y1 * U,
          x2: l.x2 * U,
          y2: l.y2 * U,
          stroke: '#0369a1',
          'stroke-width': l.diam === 'Ø32' ? 4.2 : 3.2,
          'marker-end': 'url(#arrowWater)',
        }, gP);
      }

      // 2b. Espera Água Fria para Lavanderia no Fundão (Ø25mm)
      for (const l of pl.laundryCold || []) {
        el('line', {
          x1: l.x1 * U,
          y1: l.y1 * U,
          x2: l.x2 * U,
          y2: l.y2 * U,
          stroke: '#0284c7',
          'stroke-width': 2.8,
          'stroke-dasharray': '5 3',
          'marker-end': 'url(#arrowWater)',
        }, gP);
      }
      if (pl.laundryCold && pl.laundryCold.length) {
        const last = pl.laundryCold[pl.laundryCold.length - 1];
        const tl = el('text', { x: last.x2 * U + 6, y: last.y2 * U + 4, 'font-size': 8.2, 'font-weight': 800, fill: '#0369a1' }, gP);
        tl.textContent = '↑ Espera Lavanderia (Fundão · Ø25 + Esgoto Ø100)';
      }

      for (const l of pl.coldLines || []) {
        el('line', {
          x1: l.x1 * U,
          y1: l.y1 * U,
          x2: l.x2 * U,
          y2: l.y2 * U,
          stroke: '#0284c7',
          'stroke-width': l.diam === 'Ø25' ? 3.2 : 2.1,
          'marker-end': l.diam === 'Ø25' ? 'url(#arrowWater)' : '',
        }, gP);
      }

      // 3. Esgoto Sanitário (retorno p/ CG, CIs e Fossa nos fundos)
      for (const l of pl.drainLines || []) {
        el('line', {
          x1: l.x1 * U,
          y1: l.y1 * U,
          x2: l.x2 * U,
          y2: l.y2 * U,
          stroke: '#92400e',
          'stroke-width': 3.2,
          'stroke-dasharray': '6 3',
          'marker-end': 'url(#arrowSewage)',
        }, gP);
      }

      // 4. Torre Caixa d'Água 2.000 L nos fundos
      if (pl.waterTower) {
        const wt = pl.waterTower;
        const cx = wt.x * U;
        const cy = wt.y * U;
        el('rect', { x: cx - 42, y: cy - 42, width: 84, height: 84, fill: 'rgba(14, 165, 233, 0.14)', stroke: '#0369a1', 'stroke-width': 1.5, 'stroke-dasharray': '4 2', rx: 6 }, gP);
        el('circle', { cx, cy, r: 34, fill: '#0284c7', stroke: '#0c4a6e', 'stroke-width': 2.2 }, gP);
        el('circle', { cx, cy, r: 22, fill: '#38bdf8', stroke: '#e0f2fe', 'stroke-width': 1.2 }, gP);
        const tw1 = el('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: '#082f49' }, gP);
        tw1.textContent = 'CX. ÁGUA';
        const tw2 = el('text', { x: cx, y: cy + 9, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: '#082f49' }, gP);
        tw2.textContent = '2.000 L';
        const tw3 = el('text', { x: cx + 48, y: cy - 6, 'font-size': 9.5, 'font-weight': 800, fill: '#0369a1' }, gP);
        tw3.textContent = 'Torre Fundos (H=4,5m)';
        const tw4 = el('text', { x: cx + 48, y: cy + 8, 'font-size': 8.5, 'font-weight': 700, fill: '#0f766e' }, gP);
        tw4.textContent = '← Alimentação Ø25mm (Rua)';
      }

      // 5. Registros de Gaveta (RG, R1, R2, R3)
      for (const v of pl.valves || []) {
        const vx = v.x * U;
        const vy = v.y * U;
        el('circle', { cx: vx, cy: vy, r: 10, fill: '#ef4444', stroke: '#fff', 'stroke-width': 1.4 }, gP);
        const tv = el('text', { x: vx, y: vy + 3, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 800, fill: '#fff' }, gP);
        tv.textContent = v.label;
      }

      // 6. Caixa de Gordura (CG), Caixas de Inspeção (CI-1..3) e Ventilação (V1/V2)
      const cg = pl.greaseTrap;
      if (cg) {
        el('circle', { cx: cg.x * U, cy: cg.y * U, r: 12, fill: '#fef3c7', stroke: '#b45309', 'stroke-width': 1.8 }, gP);
        const t = el('text', { x: cg.x * U, y: cg.y * U + 3, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: '#78350f' }, gP);
        t.textContent = cg.label;
      }
      for (const ci of pl.inspectionBoxes || []) {
        el('rect', { x: ci.x * U - 12, y: ci.y * U - 12, width: 24, height: 24, fill: '#e2e8f0', stroke: '#475569', 'stroke-width': 1.6 }, gP);
        const t = el('text', { x: ci.x * U, y: ci.y * U + 3, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: '#0f172a' }, gP);
        t.textContent = ci.label;
      }
      const ci3 = (pl.inspectionBoxes || []).find((c) => c.label === 'CI-3');
      if (ci3) {
        const tf = el('text', { x: ci3.x * U + 16, y: ci3.y * U + 4, 'text-anchor': 'start', 'font-size': 9, 'font-weight': 800, fill: '#92400e' }, gP);
        tf.textContent = '↓ Fossa 1.500L + Sumidouro (Frente 44,8m)';
      }
      for (const vt of pl.vents || []) {
        el('circle', { cx: vt.x * U, cy: vt.y * U, r: 8, fill: '#fde68a', stroke: '#a16207', 'stroke-width': 1.2 }, gP);
        const tvt = el('text', { x: vt.x * U, y: vt.y * U + 2.5, 'text-anchor': 'middle', 'font-size': 6.5, 'font-weight': 800, fill: '#713f12' }, gP);
        tvt.textContent = vt.label;
      }
    }

    _renderElectrical(g) {
      const gE = el('g', { id: 'layerElectrical', 'pointer-events': 'none' }, g);
      const elSpec = this.layout.electrical;

      // 1. Eletrodutos partindo do QDC para todos os cômodos
      for (const rt of elSpec.conduitRoutes || []) {
        const pts = rt.points.map(([px, py]) => `${px * U},${py * U}`).join(' ');
        el('polyline', {
          points: pts,
          fill: 'none',
          stroke: '#d97706',
          'stroke-width': 2.0,
          'stroke-dasharray': '6 3',
          opacity: 0.85,
        }, gE);
        const mid = rt.points[Math.min(1, rt.points.length - 1)];
        const tc = el('text', {
          x: mid[0] * U + 4,
          y: mid[1] * U - 4,
          'font-size': 7.5,
          'font-weight': 800,
          fill: '#b45309',
        }, gE);
        tc.textContent = rt.circuit;
      }

      // 2. QDC + BEP (Equipotencialização do chassi metálico dos 2 containers)
      const qdc = elSpec.panel;
      el('rect', { x: qdc.x * U - 12, y: qdc.y * U - 7, width: 24, height: 14, fill: '#facc15', stroke: '#854d0e', 'stroke-width': 1.4, rx: 2 }, gE);
      const t = el('text', { x: qdc.x * U, y: qdc.y * U + 3, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 800, fill: '#422006' }, gE);
      t.textContent = 'QDC';

      if (elSpec.bepGrounding) {
        const bep = elSpec.bepGrounding;
        el('rect', { x: bep.x * U - 10, y: bep.y * U - 6, width: 20, height: 12, fill: '#22c55e', stroke: '#14532d', 'stroke-width': 1.2, rx: 2 }, gE);
        const tb = el('text', { x: bep.x * U, y: bep.y * U + 2.5, 'text-anchor': 'middle', 'font-size': 7, 'font-weight': 800, fill: '#fff' }, gE);
        tb.textContent = 'BEP';
      }

      // 3. Pontos de Iluminação
      for (const pt of elSpec.lights) {
        el('circle', { cx: pt.x * U, cy: pt.y * U, r: 8, fill: '#fef08a', stroke: '#ca8a04', 'stroke-width': 1.4 }, gE);
        el('line', { x1: pt.x * U - 5, y1: pt.y * U - 5, x2: pt.x * U + 5, y2: pt.y * U + 5, stroke: '#ca8a04', 'stroke-width': 1.2 }, gE);
        el('line', { x1: pt.x * U + 5, y1: pt.y * U - 5, x2: pt.x * U - 5, y2: pt.y * U + 5, stroke: '#ca8a04', 'stroke-width': 1.2 }, gE);
      }

      // 4. Tomadas ABNT NBR 5410 (Baixa = contornada, Média = meio preenchida, Alta = cheia)
      for (const o of elSpec.outlets) {
        const ox = o.x * U;
        const oy = o.y * U;
        const fillCol = o.height === 'alta' ? '#dc2626' : o.height === 'media' ? '#f59e0b' : '#ffffff';
        el('polygon', {
          points: `${ox - 5.5},${oy + 4.5} ${ox + 5.5},${oy + 4.5} ${ox},${oy - 5.5}`,
          fill: fillCol,
          stroke: '#b91c1c',
          'stroke-width': 1.3,
        }, gE);
        if (o.type === 'TUE' || o.powerVA >= 600) {
          const to = el('text', {
            x: ox + 7,
            y: oy + 3,
            'font-size': 6.5,
            'font-weight': 800,
            fill: '#991b1b',
          }, gE);
          to.textContent = o.circuit;
        }
      }
    }

    _renderNightOverlay(g, b) {
      const gN = el('g', { id: 'layerNight', 'pointer-events': 'none' }, g);
      el('rect', {
        x: -20,
        y: -20,
        width: (this.layout.constants.TOTAL_W + 0.4) * U,
        height: (b.gardenY1 + 0.3) * U,
        fill: '#020617',
        opacity: 0.42,
      }, gN);

      for (const pt of this.layout.electrical.lights) {
        const isOn = this.roomLights[pt.roomId] !== false;
        if (!isOn) continue;
        el('circle', {
          cx: pt.x * U,
          cy: pt.y * U,
          r: pt.r * U,
          fill: 'url(#gradWarmLight)',
        }, gN);
        el('circle', {
          cx: pt.x * U,
          cy: pt.y * U,
          r: 4,
          fill: '#fef3c7',
        }, gN);
      }
    }

    _renderLabels(g, b) {
      const gL = el('g', { id: 'layerLabels', 'pointer-events': 'none' }, g);

      for (const room of this.layout.rooms) {
        const cx = ((room.x0 + room.x1) / 2) * U;
        let cy = ((room.y0 + room.y1) / 2) * U;

        if (room.id === 'banheiro_suite') {
          // Desenhar rótulo no corredor reto entre as cabines e a bancada direita
          const corrX = ((b.wetSplitX + (b.lavX0 || room.inX1 - 0.48)) / 2) * U;
          this._drawBadge(gL, corrX, cy, room.shortName, fmtArea(room.grossArea), 9.5);
          // Sub-rótulos das 3 áreas (Box / Pia / WC)
          for (const sz of room.subZones) {
            const scx = ((sz.x0 + sz.x1) / 2) * U;
            const scy = ((sz.y0 + sz.y1) / 2) * U;
            const st = el('text', {
              x: scx,
              y: scy + 3,
              'text-anchor': 'middle',
              'font-size': 9.0,
              'font-weight': 700,
              fill: this.nightMode ? '#f8fafc' : '#0f172a',
              stroke: this.nightMode ? '#0f172a' : '#fff',
              'stroke-width': 2.5,
              'paint-order': 'stroke',
            }, gL);
            st.textContent = sz.id === 'wc_cabine' ? 'VASO (WC)' : sz.id === 'banho_box' ? 'BOX AMPL.' : 'PIA';
          }
          continue;
        }

        if (room.id === 'sala') {
          this._drawBadge(gL, cx, (b.steelY0 + 0.36) * U, 'Sala Estar / Jantar', 'Porta madeira ripada p/ TV', 10.5);
          this._drawBadge(gL, cx, (b.salaSplitY + 0.36) * U, 'Sala de TV', `5,00 × 3,50 m · ${fmtArea(room.grossArea)}`, 10.5);
          continue;
        }

        if (room.id === 'patio') {
          this._drawBadge(gL, cx, (b.patioY0 + 1.15) * U, 'Pátio Interno', `Aberto · ${fmtArea(this.layout.summary.patioTotalArea)}`, 11.5);
          continue;
        }

        if (room.id === 'pergola') {
          this._drawBadge(gL, cx, cy, 'Pérgola', 'entre containers', 11);
          continue;
        }

        if (room.id === 'recepcao') {
          this._drawBadge(gL, cx, ((b.recepY0 || b.steelY1) + 0.66) * U, 'Recepção', '3,50 × 1,00 m · 3,50 m²', 9.5);
          continue;
        }

        if (room.id === 'deck') {
          this._drawBadge(gL, 7.16 * U, ((b.recepY0 || b.steelY1) + 1.25) * U, 'Varanda Coberta', fmtArea(room.grossArea), 10.5);
          continue;
        }

        this._drawBadge(gL, cx, cy, room.shortName, `${fmtM(room.length)} · ${fmtArea(room.grossArea)}`, 11);
      }

      // Entrada Principal
      const entT = el('text', {
        x: 4.19 * U,
        y: (b.gardenY1 + 0.34) * U,
        'text-anchor': 'middle',
        'font-size': 15,
        'font-weight': 800,
        fill: this.nightMode ? '#f8fafc' : '#0f172a',
      }, gL);
      entT.textContent = 'ENTRADA PRINCIPAL';
      el('line', {
        x1: 4.19 * U,
        y1: (b.gardenY1 + 0.14) * U,
        x2: 4.19 * U,
        y2: (b.gardenY0 + 0.90) * U,
        stroke: '#ef4444',
        'stroke-width': 3.5,
        'marker-end': 'url(#arrowBlue)',
      }, gL);
    }

    _drawBadge(parent, x, y, title, sub, fontSize) {
      const boxW = Math.max(title.length * (fontSize * 0.62), sub.length * 6.2) + 18;
      const boxH = 31;
      el('rect', {
        x: x - boxW / 2,
        y: y - boxH / 2,
        width: boxW,
        height: boxH,
        rx: 5,
        fill: this.nightMode ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.86)',
        stroke: this.nightMode ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.18)',
        'stroke-width': 1,
      }, parent);

      const t1 = el('text', {
        x,
        y: y - 2,
        'text-anchor': 'middle',
        'font-size': fontSize,
        'font-weight': 700,
        fill: this.nightMode ? '#f8fafc' : '#0f172a',
      }, parent);
      t1.textContent = title;

      const t2 = el('text', {
        x,
        y: y + 10.5,
        'text-anchor': 'middle',
        'font-size': 9.5,
        'font-weight': 600,
        fill: this.nightMode ? '#94a3b8' : '#475569',
      }, parent);
      t2.textContent = sub;
    }

    _renderDimensions(g, b, C) {
      const gD = el('g', { id: 'layerDimensions', 'pointer-events': 'none' }, g);

      // Cotas horizontais no topo
      this._dimH(gD, 0, C.TOTAL_W, -0.95, '8,38 m (Total)', true);
      this._dimH(gD, 0, b.leftX1, -0.45, '2,44 m');
      this._dimH(gD, b.midX0, b.midX1, -0.45, '3,50 m');
      this._dimH(gD, b.rightX0, b.rightX1, -0.45, '2,44 m');

      // Cotas por cômodo à esquerda
      const leftRooms = this.layout.rooms.filter((r) => r.side === 'left');
      for (const r of leftRooms) {
        this._dimV(gD, r.y0, r.y1, -0.45, fmtM(r.length));
      }
      this._dimV(gD, 0, C.CONTAINER_LEN, -1.05, '12,19 m', true);

      // Cotas por cômodo à direita
      const rightRooms = this.layout.rooms.filter((r) => r.side === 'right');
      for (const r of rightRooms) {
        this._dimV(gD, r.y0, r.y1, C.TOTAL_W + 0.45, fmtM(r.length));
      }
      this._dimV(gD, b.patioY0 - C.PERGOLA_LEN, b.patioY1, C.TOTAL_W + 1.05, '7,19 m (Pátio)');
      this._dimV(gD, b.steelY0, b.steelY1, C.TOTAL_W + 1.05, '5,00 m (Sala)');
      this._dimV(gD, b.deckY0, b.deckY1, C.TOTAL_W + 0.45, '2,50 m (Varanda)');
    }

    _renderFootings(g) {
      const gF = el('g', { id: 'layerFootings', 'pointer-events': 'none' }, g);
      for (const f of this.footings.houseFootings) {
        const bw = f.b * U;
        const bl = f.l * U;
        const pw = f.pier * U;
        const fx = f.x * U;
        const fy = f.y * U;
        el('rect', {
          x: fx - bw / 2,
          y: fy - bl / 2,
          width: bw,
          height: bl,
          fill: 'rgba(14, 165, 233, 0.14)',
          stroke: '#0284c7',
          'stroke-width': 1.8,
          'stroke-dasharray': '5 3',
        }, gF);
        el('rect', {
          x: fx - pw / 2,
          y: fy - pw / 2,
          width: pw,
          height: pw,
          fill: '#64748b',
          stroke: '#0f172a',
          'stroke-width': 1.2,
        }, gF);
        const t = el('text', {
          x: fx,
          y: fy - bl / 2 - 4,
          'text-anchor': 'middle',
          'font-size': 9.5,
          'font-weight': 800,
          fill: '#0369a1',
        }, gF);
        t.textContent = `${f.id} (${Math.round(f.b * 100)}×${Math.round(f.l * 100)})`;
      }
    }

    _dimH(parent, x0, x1, y, text, bold) {
      const col = this.nightMode ? '#60a5fa' : '#1d4ed8';
      el('line', { x1: x0 * U, y1: y * U, x2: x1 * U, y2: y * U, stroke: col, 'stroke-width': bold ? 2 : 1.3 }, parent);
      el('line', { x1: x0 * U, y1: (y - 0.12) * U, x2: x0 * U, y2: (y + 0.12) * U, stroke: col, 'stroke-width': 1.5 }, parent);
      el('line', { x1: x1 * U, y1: (y - 0.12) * U, x2: x1 * U, y2: (y + 0.12) * U, stroke: col, 'stroke-width': 1.5 }, parent);
      const t = el('text', {
        x: ((x0 + x1) / 2) * U,
        y: (y - 0.10) * U,
        'text-anchor': 'middle',
        'font-size': bold ? 13 : 11,
        'font-weight': bold ? 800 : 700,
        fill: col,
      }, parent);
      t.textContent = text;
    }

    _dimV(parent, y0, y1, x, text, bold) {
      const col = this.nightMode ? '#60a5fa' : '#1d4ed8';
      el('line', { x1: x * U, y1: y0 * U, x2: x * U, y2: y1 * U, stroke: col, 'stroke-width': bold ? 2 : 1.3 }, parent);
      el('line', { x1: (x - 0.12) * U, y1: y0 * U, x2: (x + 0.12) * U, y2: y0 * U, stroke: col, 'stroke-width': 1.5 }, parent);
      el('line', { x1: (x - 0.12) * U, y1: y1 * U, x2: (x + 0.12) * U, y2: y1 * U, stroke: col, 'stroke-width': 1.5 }, parent);
      const mx = x * U;
      const my = ((y0 + y1) / 2) * U;
      const t = el('text', {
        x: mx,
        y: my - 6,
        'text-anchor': 'middle',
        'font-size': bold ? 13 : 10.5,
        'font-weight': bold ? 800 : 700,
        fill: col,
        transform: `rotate(-90 ${mx} ${my})`,
      }, parent);
      t.textContent = text;
    }

    _drawOrientedWallDim(parent, x1, y1, x2, y2, text, opts) {
      const o = opts || {};
      const P2D = root.CasaPlan2DGeometry;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const parentRot = Number(o.parentRotDeg) || 0;
      // Garante que o ângulo resultante na tela nunca fique de cabeça para baixo (-90°..+90°)
      const screenUpright = P2D
        ? P2D.normalizeUprightAngle(rawDeg + parentRot)
        : ((((rawDeg + parentRot) % 180) + 180) % 180 > 90 ? (((rawDeg + parentRot) % 180) + 180) % 180 - 180 : (((rawDeg + parentRot) % 180) + 180) % 180);
      const localAngleDeg = screenUpright - parentRot;
      const rad = (localAngleDeg * Math.PI) / 180;
      const nx = Math.sin(rad);
      const ny = -Math.cos(rad);
      const offset = Number.isFinite(o.offset) ? o.offset : 14;
      const lx = mx + nx * offset;
      const ly = my + ny * offset;
      const t = el('text', {
        x: lx.toFixed(1),
        y: ly.toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': o.fontSize || 10,
        'font-weight': o.fontWeight || 600,
        fill: o.fill || (this.nightMode ? '#94a3b8' : '#334155'),
        stroke: o.halo || (this.nightMode ? '#0b111a' : '#f8fafc'),
        'stroke-width': 2.8,
        'paint-order': 'stroke',
        transform: `rotate(${localAngleDeg.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`,
      }, parent);
      t.textContent = text;
      return t;
    }

    _renderMeasureOverlay() {
      if (!this.gMeasure) return;
      this.gMeasure.innerHTML = '';
      if (!this._isMeasureActive()) return;

      const isFree = this._isFreeCad();

      if (this.measurePts.length === 0) {
        if (isFree && this.measureSnap) {
          el('circle', {
            cx: this.measureSnap.x * U,
            cy: this.measureSnap.y * U,
            r: 5,
            fill: '#f59e0b',
            stroke: '#fff',
            'stroke-width': 1.5,
          }, this.gMeasure);
        }
        return;
      }

      const p1 = this.measurePts[0];
      const p2 = this.measurePts[1] || this.measureHover || p1;

      el('line', {
        x1: p1.x * U,
        y1: p1.y * U,
        x2: p2.x * U,
        y2: p2.y * U,
        stroke: '#f43f5e',
        'stroke-width': 2.6,
        'stroke-dasharray': '6 4',
      }, this.gMeasure);

      for (const p of [p1, p2]) {
        el('circle', { cx: p.x * U, cy: p.y * U, r: 5, fill: '#f43f5e', stroke: '#fff', 'stroke-width': 1.5 }, this.gMeasure);
      }

      if (isFree && this.measureSnap && this.measurePts.length < 2) {
        el('circle', {
          cx: this.measureSnap.x * U,
          cy: this.measureSnap.y * U,
          r: 5,
          fill: '#f59e0b',
          stroke: '#fff',
          'stroke-width': 1.5,
        }, this.gMeasure);
      }

      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mx = ((p1.x + p2.x) / 2) * U;
      const my = ((p1.y + p2.y) / 2) * U;
      const label = isFree ? this.formatCadLength(dist) : fmtM(dist);
      const boxW = Math.max(68, label.length * 7.5 + 16);
      const plRot = isFree && this.archModel && this.archModel.site && this.archModel.site.placement
        ? (Number(this.archModel.site.placement.rotationDeg) || 0)
        : 0;
      const badgeG = plRot
        ? el('g', { transform: `rotate(${-plRot} ${mx} ${my})` }, this.gMeasure)
        : this.gMeasure;
      el('rect', { x: mx - boxW / 2, y: my - 13, width: boxW, height: 22, rx: 5, fill: '#be123c' }, badgeG);
      const t = el('text', { x: mx, y: my + 2, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#fff' }, badgeG);
      t.textContent = label;
    }

    _renderGenericSite(g, site, showDims) {
      const lot = site && site.lot;
      if (!lot) return;
      const gSite = el('g', { id: 'archSiteGroup' }, g);
      const W = lot.width * U;
      const L = lot.length * U;
      const wallPx = Math.max(3, (lot.wallThickness || 0.18) * U);

      // Superfície do lote
      el('rect', {
        x: 0,
        y: 0,
        width: W,
        height: L,
        fill: this.nightMode ? 'rgba(34, 84, 61, 0.25)' : 'rgba(124, 181, 83, 0.18)',
        stroke: this.nightMode ? '#64748b' : '#475569',
        'stroke-width': wallPx,
      }, gSite);

      // Indicação da Rua conforme streetOrientation
      const orient = lot.streetOrientation || 'south';
      const streetLabel = 'RUA (Frente)';
      const streetFill = this.nightMode ? 'rgba(51, 65, 85, 0.6)' : 'rgba(100, 116, 139, 0.25)';
      const streetTxtFill = this.nightMode ? '#cbd5e1' : '#334155';
      if (orient === 'south') {
        el('rect', { x: 0, y: L + 8, width: W, height: 1.4 * U, fill: streetFill }, gSite);
        const t = el('text', { x: W / 2, y: L + 8 + 0.85 * U, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: streetTxtFill }, gSite);
        t.textContent = streetLabel;
      } else if (orient === 'north') {
        el('rect', { x: 0, y: -1.4 * U - 8, width: W, height: 1.4 * U, fill: streetFill }, gSite);
        const t = el('text', { x: W / 2, y: -0.55 * U - 8, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: streetTxtFill }, gSite);
        t.textContent = streetLabel;
      } else if (orient === 'east') {
        el('rect', { x: W + 8, y: 0, width: 1.4 * U, height: L, fill: streetFill }, gSite);
        const t = el('text', { x: W + 8 + 0.7 * U, y: L / 2, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: streetTxtFill, transform: `rotate(-90 ${W + 8 + 0.7 * U} ${L / 2})` }, gSite);
        t.textContent = streetLabel;
      } else if (orient === 'west') {
        el('rect', { x: -1.4 * U - 8, y: 0, width: 1.4 * U, height: L, fill: streetFill }, gSite);
        const t = el('text', { x: -0.7 * U - 8, y: L / 2, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: streetTxtFill, transform: `rotate(-90 ${-0.7 * U - 8} ${L / 2})` }, gSite);
        t.textContent = streetLabel;
      }

      // Elementos externos no Espaço do Lote (clicáveis e selecionáveis)
      const typeColors = {
        garage: { fill: 'rgba(148, 163, 184, 0.4)', stroke: '#475569' },
        sidewalk: { fill: 'rgba(203, 213, 225, 0.55)', stroke: '#64748b' },
        wall_fence: { fill: 'rgba(100, 116, 139, 0.7)', stroke: '#334155' },
        garden: { fill: 'rgba(74, 222, 128, 0.28)', stroke: '#16a34a' },
        pool_deck: { fill: 'rgba(56, 189, 248, 0.3)', stroke: '#0284c7' },
        pergola_ext: { fill: 'rgba(217, 119, 6, 0.25)', stroke: '#b45309' },
        water_tower: { fill: 'rgba(14, 165, 233, 0.35)', stroke: '#0369a1' },
        septic: { fill: 'rgba(180, 83, 9, 0.25)', stroke: '#92400e' },
      };
      const isSel = (id) => Boolean(this.selectionManager && this.selectionManager.isSelected(id));
      for (const ext of site.elements || []) {
        const style = typeColors[ext.type] || typeColors.sidewalk;
        const ew = ext.width * U;
        const elen = ext.length * U;
        const ex = ext.x * U;
        const ey = ext.y * U;
        const selected = isSel(ext.id);
        const grp = el('g', {
          'data-site-element-id': ext.id,
          'data-entity-type': 'site_element',
          'data-entity-id': ext.id,
          style: 'cursor:pointer',
          transform: ext.rotationDeg ? `translate(${ex + ew / 2}, ${ey + elen / 2}) rotate(${ext.rotationDeg}) translate(${-ew / 2}, ${-elen / 2})` : `translate(${ex}, ${ey})`,
        }, gSite);
        el('rect', {
          x: 0,
          y: 0,
          width: ew,
          height: elen,
          fill: selected ? 'rgba(56, 189, 248, 0.28)' : style.fill,
          stroke: selected ? '#38bdf8' : style.stroke,
          'stroke-width': selected ? 2.6 : 1.5,
          rx: 2,
        }, grp);
        if (selected) {
          el('rect', {
            x: -3,
            y: -3,
            width: ew + 6,
            height: elen + 6,
            fill: 'none',
            stroke: '#38bdf8',
            'stroke-width': 1.6,
            'stroke-dasharray': '5 3',
            rx: 4,
            'pointer-events': 'none',
          }, grp);
        }
        const P2D = root.CasaPlan2DGeometry;
        const rotDeg = Number(ext.rotationDeg) || 0;
        const isTallNarrow = elen > ew * 1.8 && ew < 2.2 * U;
        // Rótulo fora da inversão da rotação; em faixas estreitas verticais alinha em -90° ao eixo longo
        const targetLabelAngle = isTallNarrow
          ? (P2D ? P2D.normalizeUprightAngle(rotDeg - 90) : -90)
          : 0;
        const localTextRot = targetLabelAngle - rotDeg;
        const dimSuffix = (ew >= 1.8 * U && elen >= 1.8 * U)
          ? ` (${this.formatCadLength(ext.width)}×${this.formatCadLength(ext.length)})`
          : '';
        const tl = el('text', {
          x: (ew / 2).toFixed(1),
          y: (elen / 2).toFixed(1),
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': isTallNarrow ? 9.5 : 10,
          'font-weight': 600,
          fill: this.nightMode ? '#e2e8f0' : '#0f172a',
          stroke: this.nightMode ? '#0b111a' : '#f8fafc',
          'stroke-width': 2.6,
          'paint-order': 'stroke',
          'pointer-events': 'none',
          transform: localTextRot ? `rotate(${localTextRot.toFixed(1)} ${(ew / 2).toFixed(1)} ${(elen / 2).toFixed(1)})` : '',
        }, grp);
        tl.textContent = `${ext.label || ext.type}${dimSuffix}`;
        grp.addEventListener('click', (ev) => {
          if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
          ev.stopPropagation();
          if (this.selectionManager) {
            this.selectionManager.select({ entityType: 'site_element', entityId: ext.id, levelId: 'site' }, ev.shiftKey);
          }
          if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
            this.callbacks.onSelectEntity('site_element', ext.id);
          }
          this.render();
        });
      }

      if (showDims === false) return;

      // Cotas principais do lote
      const dimCol = this.nightMode ? '#94a3b8' : '#334155';
      const wLabelY = orient === 'north' ? -1.8 * U - 18 : -16;
      el('line', { x1: 0, y1: wLabelY + 4, x2: W, y2: wLabelY + 4, stroke: dimCol, 'stroke-width': 1, 'pointer-events': 'none' }, gSite);
      const tLotW = el('text', { x: W / 2, y: wLabelY, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: dimCol, 'pointer-events': 'none' }, gSite);
      tLotW.textContent = `Lote: ${this.formatCadLength(lot.width)}`;

      const lLabelX = orient === 'west' ? -1.8 * U - 18 : -18;
      el('line', { x1: lLabelX + 4, y1: 0, x2: lLabelX + 4, y2: L, stroke: dimCol, 'stroke-width': 1, 'pointer-events': 'none' }, gSite);
      const tLotL = el('text', {
        x: lLabelX,
        y: L / 2,
        'text-anchor': 'middle',
        'font-size': 11,
        'font-weight': 700,
        fill: dimCol,
        'pointer-events': 'none',
        transform: `rotate(-90 ${lLabelX} ${L / 2})`,
      }, gSite);
      tLotL.textContent = this.formatCadLength(lot.length);

      // Cotas de recuo reais (se houver CasaArchModel e geometria)
      const Arch = root.CasaArchModel;
      if (Arch && typeof Arch.computeSetbacks === 'function') {
        const sb = Arch.computeSetbacks(this.archModel);
        if (sb && sb.hasGeometry && sb.bounds) {
          const b = sb.bounds;
          const midX = ((b.minX + b.maxX) / 2) * U;
          const midY = ((b.minY + b.maxY) / 2) * U;
          const sbCol = sb.withinLot ? '#0284c7' : '#ef4444';
          const drawSetbackLine = (x1, y1, x2, y2, val) => {
            if (Math.hypot(x2 - x1, y2 - y1) < 8) return;
            el('line', { x1, y1, x2, y2, stroke: sbCol, 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'pointer-events': 'none' }, gSite);
            const t = el('text', {
              x: (x1 + x2) / 2,
              y: (y1 + y2) / 2 - 4,
              'text-anchor': 'middle',
              'font-size': 9.5,
              'font-weight': 700,
              fill: sbCol,
              'pointer-events': 'none',
            }, gSite);
            t.textContent = this.formatCadLength(val);
          };
          drawSetbackLine(midX, 0, midX, b.minY * U, sb.north);
          drawSetbackLine(midX, b.maxY * U, midX, L, sb.south);
          drawSetbackLine(0, midY, b.minX * U, midY, sb.west);
          drawSetbackLine(b.maxX * U, midY, W, midY, sb.east);
        }
      }
    }

    _renderGenericArchModel() {
      this._rendering = true;
      try {
      const g = this.gScene;
      g.innerHTML = '';
      this.gMeasure = null;

      const P2D = root.CasaPlan2DGeometry;
      const pxPerMeter = this._getPxPerMeter();
      const lod = P2D
        ? P2D.computeZoomLod(pxPerMeter)
        : { tier: 'building', showFurnSymbols: true, showFurnLabels: false, showRoomAreas: true, showInternalWallDims: false, showOverallDims: true, roomFontPx: 10.5, dimFontPx: 9.5 };
      this._lastLodTier = lod.tier;

      const cadLayers = (this.state && this.state.cadLayers) || {};
      const showGrid = cadLayers.grid !== false;
      const showDims = cadLayers.dims !== false;
      const showFurniture = cadLayers.furniture !== false;
      const showSite = cadLayers.site !== false;
      const showFoundations = cadLayers.foundations !== false;

      const bgFill = this.nightMode ? '#0b111a' : '#f8fafc';
      el('rect', { x: -5000, y: -5000, width: 15000, height: 15000, fill: bgFill }, g);

      const site = this.archModel && this.archModel.site;
      const lot = site && site.lot;
      const gridMin = -10;
      const gridMaxX = lot ? Math.max(20, Math.ceil(lot.width + 5)) : 20;
      const gridMaxY = lot ? Math.max(20, Math.ceil(lot.length + 5)) : 20;

      // 0. Grade de referência, origem (0,0), eixos e escala (não persistidos como geometria)
      if (showGrid) {
        const gGrid = el('g', { id: 'archGridGuide', 'pointer-events': 'none' }, g);
        const gridColorMinor = this.nightMode ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)';
        const gridColorMajor = this.nightMode ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.14)';
        for (let m = gridMin; m <= gridMaxX; m += 0.5) {
          const isMajor = Math.abs(m - Math.round(m)) < 1e-6;
          const px = m * U;
          el('line', { x1: px, y1: gridMin * U, x2: px, y2: gridMaxY * U, stroke: isMajor ? gridColorMajor : gridColorMinor, 'stroke-width': isMajor ? 1 : 0.6 }, gGrid);
        }
        for (let m = gridMin; m <= gridMaxY; m += 0.5) {
          const isMajor = Math.abs(m - Math.round(m)) < 1e-6;
          const py = m * U;
          el('line', { x1: gridMin * U, y1: py, x2: gridMaxX * U, y2: py, stroke: isMajor ? gridColorMajor : gridColorMinor, 'stroke-width': isMajor ? 1 : 0.6 }, gGrid);
        }
        el('line', { x1: 0, y1: 0, x2: 2.0 * U, y2: 0, stroke: '#ef4444', 'stroke-width': 2 }, gGrid);
        el('line', { x1: 0, y1: 0, x2: 0, y2: 2.0 * U, stroke: '#22c55e', 'stroke-width': 2 }, gGrid);
        el('circle', { cx: 0, cy: 0, r: 4, fill: '#38bdf8', stroke: '#fff', 'stroke-width': 1.2 }, gGrid);
        const tOrig = el('text', { x: 6, y: -6, 'font-size': 10, fill: '#64748b' }, gGrid);
        tOrig.textContent = '0,0';
        el('line', { x1: 0, y1: -0.6 * U, x2: 1.0 * U, y2: -0.6 * U, stroke: this.nightMode ? '#cbd5e1' : '#334155', 'stroke-width': 2 }, gGrid);
        const tScale = el('text', { x: 0.5 * U, y: -0.75 * U, 'text-anchor': 'middle', 'font-size': 10, fill: this.nightMode ? '#cbd5e1' : '#334155' }, gGrid);
        tScale.textContent = this.formatCadLength(1);
      }

      // 1. Terreno e implantação
      if (lot && showSite) {
        this._renderGenericSite(g, site, showDims);
      }

      const lvl = this.archModel && this.archModel.levels && this.archModel.levels[0];
      if (!lvl || !lvl.entities) return;

      const pl = (site && site.placement) || { x: 0, y: 0, rotationDeg: 0 };
      const plRot = Number(pl.rotationDeg) || 0;
      const uprightTextRot = P2D ? P2D.computeCounterRotation(plRot) : -plRot;
      const gB = el('g', {
        id: 'archBuildingGroup',
        transform: `translate(${(Number(pl.x) || 0) * U}, ${(Number(pl.y) || 0) * U}) rotate(${plRot})`,
      }, g);

      const isSel = (id) => Boolean(this.selectionManager && this.selectionManager.isSelected(id));

      // 1.5. Fundações (sapatas, blocos, baldrames e pedestais) — abaixo das paredes
      if (showFoundations) {
        const FG = root.CasaFoundationGeometry;
        const gFound = el('g', { id: 'archFoundations' }, gB);
        const founds = lvl.entities.foundations || [];
        for (const f of founds) {
          if (!FG || typeof FG.computeFootprintPolygon !== 'function') break;
          const poly = FG.computeFootprintPolygon(f);
          if (!poly || poly.length < 3) continue;
          const selected = isSel(f.id);
          const type = String(f.type || 'sapata');
          const fill = type === 'baldrame'
            ? (this.nightMode ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.35)')
            : type === 'bloco'
              ? (this.nightMode ? 'rgba(100,116,139,0.42)' : 'rgba(71,85,105,0.35)')
              : type === 'pedestal'
                ? (this.nightMode ? 'rgba(56,189,248,0.35)' : 'rgba(56,189,248,0.28)')
                : (this.nightMode ? 'rgba(148,163,184,0.30)' : 'rgba(51,65,85,0.28)');
          const ptsAttr = poly.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' ');
          const gEl = el('polygon', {
            points: ptsAttr,
            fill: selected ? 'rgba(56, 189, 248, 0.45)' : fill,
            stroke: selected ? '#38bdf8' : (this.nightMode ? '#94a3b8' : '#334155'),
            'stroke-width': selected ? 2.2 : 1,
            'stroke-dasharray': type === 'sapata' ? '3 2' : null,
            'data-entity-type': 'foundation',
            'data-entity-id': f.id,
            style: 'cursor:pointer',
          }, gFound);
          gEl.addEventListener('click', (ev) => {
            if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
            ev.stopPropagation();
            if (this.selectionManager) {
              this.selectionManager.select({ entityType: 'foundation', entityId: f.id, levelId: lvl.id }, ev.shiftKey);
            }
            if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
              this.callbacks.onSelectEntity('foundation', f.id);
            }
            this.render();
          });
        }
      }

      // 2. Pisos dos cômodos (apenas polígonos — rótulos ficam na camada 6 acima de móveis/paredes)
      const gRooms = el('g', { id: 'archRooms' }, gB);
      const roomFloorFill = (matId) => {
        const key = String(matId || '').toLowerCase();
        if (key.includes('grama') || key.includes('grass')) return this.nightMode ? '#14532d' : '#dcfce7';
        if (key.includes('madeira') || key.includes('wood') || key.includes('deck')) return this.nightMode ? '#451a03' : '#fef3c7';
        if (key.includes('concreto') || key.includes('cimento') || key.includes('steel')) return this.nightMode ? '#1e293b' : '#f1f5f9';
        if (key.includes('ceram') || key.includes('azulej') || key.includes('porcel')) return this.nightMode ? '#172554' : '#f8fafc';
        return this.nightMode ? '#1e293b' : '#f1f5f9';
      };
      for (const r of lvl.entities.rooms || []) {
        if (!Array.isArray(r.boundary) || r.boundary.length < 3) continue;
        const pts = r.boundary.map((p) => `${p.x * U},${p.y * U}`).join(' ');
        const poly = el('polygon', {
          points: pts,
          fill: roomFloorFill(r.floorMaterialId),
          stroke: isSel(r.id) ? '#38bdf8' : 'rgba(148,163,184,0.45)',
          'stroke-width': isSel(r.id) ? 2.5 : 0.9,
          'data-entity-type': 'room',
          'data-entity-id': r.id,
          style: 'cursor:pointer',
        }, gRooms);
        poly.addEventListener('click', (ev) => {
          if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
          ev.stopPropagation();
          if (this.selectionManager) {
            this.selectionManager.select({ entityType: 'room', entityId: r.id, levelId: lvl.id }, ev.shiftKey);
          }
          if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
            this.callbacks.onSelectEntity('room', r.id);
          }
          this.render();
        });
      }

      // 3. Mobiliário (biblioteca arquitetônica 2D unificada + rótulos independentes da rotação)
      const gFurn = el('g', { id: 'archFurniture' }, gB);
      const gFurnLabels = el('g', { id: 'archFurnitureLabels', 'pointer-events': 'none' }, gB);
      if (showFurniture) {
        for (const f of lvl.entities.furniture || []) {
          const fwM = Number(f.dimensions && f.dimensions.w) || 0.8;
          const fhM = Number(f.dimensions && f.dimensions.h) || 0.8;
          const fx = Number(f.position && f.position.x) || 0;
          const fy = Number(f.position && f.position.y) || 0;
          const selected = isSel(f.id);
          const kind = String(f.type || f.modelId || 'custom');

          const grp = this._renderFurnitureItem(gFurn, {
            id: f.id,
            kind,
            label: f.label || kind,
            x: fx - fwM / 2,
            y: fy - fhM / 2,
            w: fwM,
            h: fhM,
            rot: f.rotation || 0,
          });

          if (grp) {
            grp.setAttribute('data-entity-type', 'furniture');
            grp.setAttribute('data-entity-id', f.id);
            grp.style.cursor = 'pointer';
            if (selected) {
              const fw = fwM * U;
              const fh = fhM * U;
              el('rect', {
                x: -fw / 2 - 4,
                y: -fh / 2 - 4,
                width: fw + 8,
                height: fh + 8,
                rx: 5,
                fill: 'rgba(56, 189, 248, 0.14)',
                stroke: '#38bdf8',
                'stroke-width': 2.2,
                'stroke-dasharray': '4 3',
                'pointer-events': 'none',
              }, grp);
            }
            grp.addEventListener('click', (ev) => {
              if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
              ev.stopPropagation();
              if (this.selectionManager) {
                this.selectionManager.select({ entityType: 'furniture', entityId: f.id, levelId: lvl.id }, ev.shiftKey);
              }
              if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
                this.callbacks.onSelectEntity('furniture', f.id);
              }
              this.render();
            });
          }

          // Rótulo fora do <g> rotacionado do móvel -> NUNCA gira ou fica invertido!
          const maxSpanPx = Math.max(fwM, fhM) * pxPerMeter;
          if ((lod.showFurnLabels || selected) && maxSpanPx >= 36 && kind !== 'rug' && kind !== 'plant') {
            const rawLbl = String(f.label || f.type || '');
            const maxChars = Math.max(8, Math.floor(Math.max(fwM, fhM) * 14));
            const shortLbl = rawLbl.length > maxChars ? rawLbl.slice(0, maxChars - 1) + '…' : rawLbl;
            const lx = (fx * U).toFixed(1);
            const ly = (fy * U).toFixed(1);
            const tf = el('text', {
              x: lx,
              y: ly,
              'text-anchor': 'middle',
              'dominant-baseline': 'central',
              'font-size': 8.5,
              'font-weight': 600,
              fill: this.nightMode ? '#f8fafc' : '#0f172a',
              stroke: this.nightMode ? '#0b111a' : '#ffffff',
              'stroke-width': 2.4,
              'paint-order': 'stroke',
              transform: uprightTextRot ? `rotate(${uprightTextRot.toFixed(1)} ${lx} ${ly})` : '',
            }, gFurnLabels);
            tf.textContent = shortLbl;
          }
        }
      }

      // 4. Paredes com faces geométricas calculadas e encontros em L / T
      const gWalls = el('g', { id: 'archWalls' }, gB);
      const wallMap = new Map();
      const walls = lvl.entities.walls || [];
      const wallPolys = P2D ? P2D.computeWallPolygons(walls) : null;

      for (let wi = 0; wi < walls.length; wi++) {
        const w = walls[wi];
        wallMap.set(w.id, w);
        const wp = wallPolys ? wallPolys[wi] : null;
        const sys = String(w.constructionSystemId || 'alvenaria').toLowerCase();
        const isGlassMat = sys === 'vidro' || String(w.materialId || '').toLowerCase().includes('vidro');
        const wallColor = isSel(w.id)
          ? '#38bdf8'
          : isGlassMat
            ? '#7dd3fc'
            : sys === 'container'
              ? (this.nightMode ? '#3b82f6' : '#1e3a5f')
              : sys === 'steel_frame'
                ? (this.nightMode ? '#64748b' : '#334155')
                : sys === 'drywall'
                  ? (this.nightMode ? '#475569' : '#64748b')
                  : sys === 'concreto'
                    ? (this.nightMode ? '#71717a' : '#52525b')
                    : sys === 'madeira'
                      ? '#92400e'
                      : sys === 'personalizado'
                        ? (this.nightMode ? '#a855f7' : '#6b21a8')
                        : (this.nightMode ? '#b45309' : '#573023');
        const strokeBorder = isSel(w.id) ? '#0284c7' : (this.nightMode ? '#0f172a' : '#0f172a');
        const cStart = (wp && wp.centerStart) ? wp.centerStart : w.start;
        const cEnd = (wp && wp.centerEnd) ? wp.centerEnd : w.end;

        let wEl;
        if (wp && wp.polygon && wp.polygon.length >= 4) {
          const ptsAttr = wp.polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' ');
          wEl = el('polygon', {
            points: ptsAttr,
            fill: isGlassMat ? 'rgba(56, 189, 248, 0.45)' : wallColor,
            stroke: isGlassMat && !isSel(w.id) ? '#0284c7' : strokeBorder,
            'stroke-width': isSel(w.id) ? 1.8 : 0.9,
            'stroke-linejoin': 'miter',
            'data-wall-id': w.id,
            'data-entity-type': 'wall',
            'data-entity-id': w.id,
            style: 'cursor:pointer',
          }, gWalls);
          // Linha de referência visível quando alinhamento for interior/exterior ou parede selecionada
          if ((w.alignment && w.alignment !== 'center') || isSel(w.id)) {
            el('line', {
              x1: w.start.x * U, y1: w.start.y * U, x2: w.end.x * U, y2: w.end.y * U,
              stroke: '#f59e0b',
              'stroke-width': 1.2,
              'stroke-dasharray': '4 3',
              'pointer-events': 'none',
            }, gWalls);
          }
        } else {
          wEl = el('line', {
            x1: w.start.x * U, y1: w.start.y * U, x2: w.end.x * U, y2: w.end.y * U,
            stroke: wallColor,
            'stroke-width': Math.max(4, (w.thickness || 0.15) * U),
            'stroke-linecap': 'butt',
            'data-wall-id': w.id,
            'data-entity-type': 'wall',
            'data-entity-id': w.id,
            style: 'cursor:pointer',
          }, gWalls);
        }

        // Detalhe construtivo interno por sistema (alinhado ao centro real da parede)
        if (w.assemblyId !== 'wall-drywall-standard' && sys === 'container') {
          el('line', {
            x1: cStart.x * U,
            y1: cStart.y * U,
            x2: cEnd.x * U,
            y2: cEnd.y * U,
            stroke: this.nightMode ? '#93c5fd' : '#bae6fd',
            'stroke-width': Math.max(1.5, ((w.thickness || 0.10) * U) * 0.36),
            'stroke-dasharray': '6 3',
            'pointer-events': 'none',
          }, gWalls);
        } else if (w.assemblyId !== 'wall-drywall-standard' && sys === 'steel_frame') {
          el('line', {
            x1: cStart.x * U,
            y1: cStart.y * U,
            x2: cEnd.x * U,
            y2: cEnd.y * U,
            stroke: '#cbd5e1',
            'stroke-width': Math.max(1.2, ((w.thickness || 0.10) * U) * 0.28),
            'pointer-events': 'none',
          }, gWalls);
        } else if (w.assemblyId !== 'wall-drywall-standard' && sys === 'concreto') {
          el('line', {
            x1: cStart.x * U,
            y1: cStart.y * U,
            x2: cEnd.x * U,
            y2: cEnd.y * U,
            stroke: '#d4d4d8',
            'stroke-width': 1.0,
            'stroke-dasharray': '2 3',
            'pointer-events': 'none',
          }, gWalls);
        }

        if (w.assemblyId === 'wall-drywall-standard') {
          const dx = cEnd.x - cStart.x;
          const dy = cEnd.y - cStart.y;
          const lenM = Math.hypot(dx, dy);
          if (lenM > 0.05) {
            const ap = w.assemblyParams || {};
            const spacingM = Number(ap.studSpacingM) > 0 ? Number(ap.studSpacingM) : 0.60;
            const layersPerSide = Number(ap.layersPerSide) === 2 ? 2 : 1;
            const boardThickMm = Number(ap.boardThicknessMm) > 0 ? Number(ap.boardThicknessMm) : 12.5;
            const boardOffPx = Math.max(2, ((w.thickness || 0.095) * U) / 2 - Math.max(0.8, (boardThickMm * layersPerSide * U) / 1000));
            const halfThickPx = Math.max(2, ((w.thickness || 0.095) * U) / 2);
            const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
            const lenPx = lenM * U;
            const gDw = el('g', {
              transform: `translate(${cStart.x * U}, ${cStart.y * U}) rotate(${angleDeg})`,
              'pointer-events': 'none',
              'data-drywall-detail': w.id,
            }, gWalls);
            if (ap.includeInsulation !== false) {
              el('rect', {
                x: 0,
                y: -boardOffPx + 1,
                width: lenPx,
                height: Math.max(1.5, (boardOffPx - 1) * 2),
                fill: this.nightMode ? 'rgba(250, 204, 21, 0.24)' : 'rgba(245, 158, 11, 0.25)',
              }, gDw);
            }
            el('line', { x1: 0, y1: -halfThickPx + 0.8, x2: lenPx, y2: -halfThickPx + 0.8, stroke: '#38bdf8', 'stroke-width': 1.2 }, gDw);
            el('line', { x1: 0, y1: halfThickPx - 0.8, x2: lenPx, y2: halfThickPx - 0.8, stroke: '#38bdf8', 'stroke-width': 1.2 }, gDw);
            const studCount = Math.floor(lenM / spacingM) + 1;
            const studPositions = [];
            for (let i = 0; i < studCount; i++) studPositions.push(Math.min(lenM, i * spacingM));
            if (lenM - studPositions[studPositions.length - 1] > 0.08) studPositions.push(lenM);
            for (const op of (lvl.entities.openings || []).filter((o) => o.hostWallId === w.id)) {
              const halfOp = (op.width || 0.8) / 2;
              studPositions.push(Math.max(0.02, op.position - halfOp));
              studPositions.push(Math.min(lenM - 0.02, op.position + halfOp));
            }
            for (const sx of studPositions) {
              const sxPx = sx * U;
              el('line', {
                x1: sxPx, y1: -boardOffPx, x2: sxPx, y2: boardOffPx,
                stroke: isSel(w.id) ? '#0ea5e9' : '#e2e8f0',
                'stroke-width': 1.8,
              }, gDw);
            }
          }
        } else if (w.assemblyId) {
          el('line', {
            x1: w.start.x * U, y1: w.start.y * U, x2: w.end.x * U, y2: w.end.y * U,
            stroke: '#38bdf8', 'stroke-width': 1.4, 'stroke-dasharray': '4 3', 'pointer-events': 'none',
          }, gWalls);
        }

        wEl.addEventListener('click', (ev) => {
          if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
          ev.stopPropagation();
          if (this.selectionManager) {
            this.selectionManager.select({ entityType: 'wall', entityId: w.id, levelId: lvl.id }, ev.shiftKey);
          }
          if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
            this.callbacks.onSelectEntity('wall', w.id);
          }
          this.render();
        });
      }

      // 5. Aberturas paramétricas vinculadas (abrir 90° com sentido correto, correr, embutir, vão livre, janela)
      const gOpenings = el('g', { id: 'archOpenings' }, gB);
      for (const op of lvl.entities.openings || []) {
        const host = wallMap.get(op.hostWallId);
        if (!host) continue;
        const og = P2D ? P2D.computeOpeningGeometry(op, host) : null;
        if (!og) continue;

        const x1Px = og.p1.x * U;
        const y1Px = og.p1.y * U;
        const x2Px = og.p2.x * U;
        const y2Px = og.p2.y * U;
        const ux = og.u.x, uy = og.u.y;
        const nx = og.n.x, ny = og.n.y;
        const wallStrokePx = Math.max(5, og.wallThickness * U + 2.4);
        const halfWallPx = (og.wallThickness * U) / 2;
        const selOp = isSel(op.id);

        const opGrp = el('g', {
          'data-entity-type': 'opening',
          'data-entity-id': op.id,
          'data-opening-style': og.style,
          style: 'cursor:pointer',
        }, gOpenings);

        // Recorte limpo na parede hospedeira
        el('line', {
          x1: x1Px, y1: y1Px, x2: x2Px, y2: y2Px,
          stroke: this.nightMode ? '#0f172a' : '#f8fafc',
          'stroke-width': wallStrokePx,
        }, opGrp);

        if (og.style === 'swing' && og.swing) {
          const hx = og.swing.hinge.x * U;
          const hy = og.swing.hinge.y * U;
          const lx = og.swing.latch.x * U;
          const ly = og.swing.latch.y * U;
          const tx = og.swing.tip.x * U;
          const ty = og.swing.tip.y * U;
          const rPx = og.width * U;

          // Batentes
          for (const [bx, by] of [[x1Px, y1Px], [x2Px, y2Px]]) {
            el('line', {
              x1: bx - nx * halfWallPx, y1: by - ny * halfWallPx,
              x2: bx + nx * halfWallPx, y2: by + ny * halfWallPx,
              stroke: selOp ? '#34d399' : '#78350f',
              'stroke-width': 2.0,
            }, opGrp);
          }
          // Folha e arco 90° no quadrante correto
          el('line', {
            x1: hx, y1: hy, x2: tx, y2: ty,
            stroke: selOp ? '#34d399' : '#b45309',
            'stroke-width': 2.2,
          }, opGrp);
          el('path', {
            d: `M ${tx.toFixed(2)} ${ty.toFixed(2)} A ${rPx.toFixed(2)} ${rPx.toFixed(2)} 0 0 ${og.swing.sweepFlag} ${lx.toFixed(2)} ${ly.toFixed(2)}`,
            fill: 'none',
            stroke: selOp ? '#34d399' : '#d97706',
            'stroke-width': 1.0,
            'stroke-dasharray': '3 2',
            opacity: 0.85,
          }, opGrp);
        } else if (og.style === 'sliding') {
          const mxPx = (x1Px + x2Px) / 2;
          const myPx = (y1Px + y2Px) / 2;
          const off = Math.max(1.8, halfWallPx * 0.42);
          // Trilho + 2 folhas paralelas deslocadas
          el('line', { x1: x1Px, y1: y1Px, x2: x2Px, y2: y2Px, stroke: '#94a3b8', 'stroke-width': 1 }, opGrp);
          el('line', {
            x1: x1Px + nx * off, y1: y1Px + ny * off,
            x2: mxPx + ux * 6 + nx * off, y2: myPx + uy * 6 + ny * off,
            stroke: selOp ? '#34d399' : '#0284c7',
            'stroke-width': 2.2,
          }, opGrp);
          el('line', {
            x1: mxPx - ux * 6 - nx * off, y1: myPx - uy * 6 - nx * off,
            x2: x2Px - nx * off, y2: y2Px - ny * off,
            stroke: selOp ? '#34d399' : '#0284c7',
            'stroke-width': 2.2,
          }, opGrp);
        } else if (og.style === 'pocket') {
          const mxPx = (x1Px + x2Px) / 2;
          const myPx = (y1Px + y2Px) / 2;
          el('line', { x1: x1Px, y1: y1Px, x2: x2Px, y2: y2Px, stroke: '#94a3b8', 'stroke-width': 1, 'stroke-dasharray': '3 2' }, opGrp);
          el('line', { x1: x1Px, y1: y1Px, x2: mxPx, y2: myPx, stroke: selOp ? '#34d399' : '#b45309', 'stroke-width': 2.4 }, opGrp);
        } else if (og.style === 'open_pass') {
          el('line', {
            x1: x1Px + nx * halfWallPx, y1: y1Px + ny * halfWallPx,
            x2: x2Px + nx * halfWallPx, y2: y2Px + ny * halfWallPx,
            stroke: selOp ? '#34d399' : '#94a3b8', 'stroke-width': 1, 'stroke-dasharray': '3 3',
          }, opGrp);
          el('line', {
            x1: x1Px - nx * halfWallPx, y1: y1Px - ny * halfWallPx,
            x2: x2Px - nx * halfWallPx, y2: y2Px - ny * halfWallPx,
            stroke: selOp ? '#34d399' : '#94a3b8', 'stroke-width': 1, 'stroke-dasharray': '3 3',
          }, opGrp);
        } else {
          // Janela técnica (duplo vidro)
          el('line', {
            x1: x1Px + nx * halfWallPx * 0.7, y1: y1Px + ny * halfWallPx * 0.7,
            x2: x2Px + nx * halfWallPx * 0.7, y2: y2Px + ny * halfWallPx * 0.7,
            stroke: selOp ? '#34d399' : '#0284c7', 'stroke-width': 1.4,
          }, opGrp);
          el('line', {
            x1: x1Px - nx * halfWallPx * 0.7, y1: y1Px - ny * halfWallPx * 0.7,
            x2: x2Px - nx * halfWallPx * 0.7, y2: y2Px - ny * halfWallPx * 0.7,
            stroke: selOp ? '#34d399' : '#0284c7', 'stroke-width': 1.4,
          }, opGrp);
          el('line', {
            x1: x1Px, y1: y1Px, x2: x2Px, y2: y2Px,
            stroke: selOp ? '#34d399' : '#7dd3fc', 'stroke-width': 2.0,
          }, opGrp);
        }

        opGrp.addEventListener('click', (ev) => {
          if (this._lastDragMoved || this._isMeasureActive() || (this.activeTool && this.activeTool !== 'select')) return;
          ev.stopPropagation();
          if (this.selectionManager) {
            this.selectionManager.select({ entityType: 'opening', entityId: op.id, levelId: lvl.id }, ev.shiftKey);
          }
          if (this.callbacks && typeof this.callbacks.onSelectEntity === 'function') {
            this.callbacks.onSelectEntity('opening', op.id);
          }
          this.render();
        });
      }

      // 6. Rótulos dos cômodos ACIMA de móveis e paredes (sempre horizontais e com badge legível)
      const gRoomLabels = el('g', { id: 'archRoomLabels', 'pointer-events': 'none' }, gB);
      for (const r of lvl.entities.rooms || []) {
        if (!Array.isArray(r.boundary) || r.boundary.length < 3) continue;
        let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
        for (const p of r.boundary) {
          if (p.x < rMinX) rMinX = p.x;
          if (p.x > rMaxX) rMaxX = p.x;
          if (p.y < rMinY) rMinY = p.y;
          if (p.y > rMaxY) rMaxY = p.y;
        }
        const rwM = rMaxX - rMinX;
        const rhM = rMaxY - rMinY;
        const cx = ((rMinX + rMaxX) / 2) * U;
        const cy = ((rMinY + rMaxY) / 2) * U;
        const labelGrp = el('g', {
          transform: uprightTextRot ? `rotate(${uprightTextRot.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})` : '',
        }, gRoomLabels);

        const shortRoom = String(r.name || 'Ambiente').replace(/\s*\([^)]*\)/g, '').trim();
        const fontSize = lod.tier === 'lot' ? 12 : (rwM < 2.2 ? 9.5 : 10.5);
        const areaTxt = `${Number(r.floorArea || 0).toFixed(2).replace('.', ',')} m²`;
        const showArea = lod.showRoomAreas && (rwM * pxPerMeter >= 55);
        const badgeW = Math.min(Math.max(rwM * U * 0.88, 62), Math.max(shortRoom.length * fontSize * 0.58, showArea ? areaTxt.length * 6.0 : 0) + 14);
        const badgeH = showArea ? 26 : 16;

        if (lod.tier !== 'lot' || rwM >= 2.0) {
          el('rect', {
            x: (cx - badgeW / 2).toFixed(1),
            y: (cy - badgeH / 2).toFixed(1),
            width: badgeW.toFixed(1),
            height: badgeH,
            rx: 4,
            fill: this.nightMode ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.84)',
            stroke: this.nightMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.12)',
            'stroke-width': 0.8,
          }, labelGrp);
        }

        const tName = el('text', {
          x: cx.toFixed(1),
          y: (showArea ? cy - 4 : cy).toFixed(1),
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': fontSize,
          'font-weight': 700,
          fill: this.nightMode ? '#f1f5f9' : '#0f172a',
        }, labelGrp);
        tName.textContent = shortRoom;

        if (showArea) {
          const tArea = el('text', {
            x: cx.toFixed(1),
            y: (cy + 7.5).toFixed(1),
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            'font-size': 9.0,
            'font-weight': 600,
            fill: this.nightMode ? '#94a3b8' : '#475569',
          }, labelGrp);
          tArea.textContent = areaTxt;
        }
      }

      // 7. Hierarquia de cotas (externas gerais sempre + cotas por parede em zoom detalhado)
      if (showDims) {
        const gDims = el('g', { id: 'archWallDims', 'pointer-events': 'none' }, gB);
        if (lod.showOverallDims && (walls.length > 0 || (lvl.entities.rooms && lvl.entities.rooms.length > 0))) {
          let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
          for (let wi = 0; wi < walls.length; wi++) {
            const w = walls[wi];
            const wp = wallPolys ? wallPolys[wi] : null;
            if (wp && wp.polygon && wp.polygon.length >= 4) {
              for (const pt of wp.polygon) {
                if (pt.x < bMinX) bMinX = pt.x;
                if (pt.y < bMinY) bMinY = pt.y;
                if (pt.x > bMaxX) bMaxX = pt.x;
                if (pt.y > bMaxY) bMaxY = pt.y;
              }
            } else {
              const ht = (w.thickness || 0.15) / 2;
              bMinX = Math.min(bMinX, w.start.x - ht, w.end.x - ht);
              bMinY = Math.min(bMinY, w.start.y - ht, w.end.y - ht);
              bMaxX = Math.max(bMaxX, w.start.x + ht, w.end.x + ht);
              bMaxY = Math.max(bMaxY, w.start.y + ht, w.end.y + ht);
            }
          }
          if (Number.isFinite(bMinX) && Number.isFinite(bMaxX) && bMaxX - bMinX > 0.2) {
            const dimCol = this.nightMode ? '#60a5fa' : '#1d4ed8';
            const topY = (bMinY - 0.55) * U;
            el('line', { x1: bMinX * U, y1: topY, x2: bMaxX * U, y2: topY, stroke: dimCol, 'stroke-width': 1.5 }, gDims);
            el('line', { x1: bMinX * U, y1: topY - 6, x2: bMinX * U, y2: bMinY * U - 4, stroke: dimCol, 'stroke-width': 0.9, opacity: 0.6 }, gDims);
            el('line', { x1: bMaxX * U, y1: topY - 6, x2: bMaxX * U, y2: bMinY * U - 4, stroke: dimCol, 'stroke-width': 0.9, opacity: 0.6 }, gDims);
            this._drawOrientedWallDim(
              gDims, bMinX * U, topY, bMaxX * U, topY,
              this.formatCadLength(bMaxX - bMinX),
              { offset: 11, fontSize: lod.dimFontPx + 1, fontWeight: 700, fill: dimCol, parentRotDeg: plRot }
            );

            const leftX = (bMinX - 0.55) * U;
            el('line', { x1: leftX, y1: bMinY * U, x2: leftX, y2: bMaxY * U, stroke: dimCol, 'stroke-width': 1.5 }, gDims);
            el('line', { x1: leftX - 6, y1: bMinY * U, x2: bMinX * U - 4, y2: bMinY * U, stroke: dimCol, 'stroke-width': 0.9, opacity: 0.6 }, gDims);
            el('line', { x1: leftX - 6, y1: bMaxY * U, x2: bMinX * U - 4, y2: bMaxY * U, stroke: dimCol, 'stroke-width': 0.9, opacity: 0.6 }, gDims);
            this._drawOrientedWallDim(
              gDims, leftX, bMaxY * U, leftX, bMinY * U,
              this.formatCadLength(bMaxY - bMinY),
              { offset: 11, fontSize: lod.dimFontPx + 1, fontWeight: 700, fill: dimCol, parentRotDeg: plRot }
            );
          }
        }

        if (lod.showInternalWallDims) {
          for (let wi = 0; wi < walls.length; wi++) {
            const w = walls[wi];
            const wp = wallPolys ? wallPolys[wi] : null;
            const cs = (wp && wp.centerStart) ? wp.centerStart : w.start;
            const ce = (wp && wp.centerEnd) ? wp.centerEnd : w.end;
            const len = Math.hypot(ce.x - cs.x, ce.y - cs.y);
            if (len < 0.8) continue;
            const halfThick = Math.max(4, (w.thickness || 0.15) * U) / 2;
            this._drawOrientedWallDim(
              gDims,
              cs.x * U,
              cs.y * U,
              ce.x * U,
              ce.y * U,
              this.formatCadLength(len),
              { offset: halfThick + 11, fontSize: lod.dimFontPx, parentRotDeg: plRot }
            );
          }
        }
      }

      // 8. Preview de desenho CAD, split, trim/extend, move + glifos de Snap
      if (this.cadDraft || this.cadHoverSplit || this.cadHoverSnap || this.cadHoverTarget) {
        const gDraft = el('g', { id: 'archCadDraft', 'pointer-events': 'none' }, gB);
        const WG = this._getWallGeometryApi();
        const draftProps = this._getWallDraftProps();

        if (!this.cadDraft && this.cadHoverTarget && WG) {
          const ht = this.cadHoverTarget;
          if ((ht.kind === 'parallel_source' || ht.kind === 'boundary_pick') && ht.wall) {
            const hPolys = WG.computeWallPolygons([ht.wall]);
            if (hPolys[0] && hPolys[0].polygon) {
              el('polygon', {
                points: hPolys[0].polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                fill: 'rgba(245, 158, 11, 0.22)', stroke: '#f59e0b', 'stroke-width': 2, 'stroke-dasharray': '4 3',
              }, gDraft);
            }
          } else if (ht.kind === 'continue_anchor' && ht.point) {
            el('circle', {
              cx: ht.point.x * U, cy: ht.point.y * U, r: 7,
              fill: 'rgba(6, 182, 212, 0.25)', stroke: '#06b6d4', 'stroke-width': 2,
            }, gDraft);
          }
        }

        if (this.cadHoverSplit && this.cadHoverSplit.wall) {
          const hw = this.cadHoverSplit.wall;
          const basis = WG ? WG.computeWallBasis(hw) : null;
          const sp = this.cadHoverSplit.point;
          const totalLen = basis ? basis.len : Math.hypot(hw.end.x - hw.start.x, hw.end.y - hw.start.y);
          const distA = Number.isFinite(this.cadHoverSplit.pos) ? this.cadHoverSplit.pos : (this.cadHoverSplit.dist || 0);
          const distB = Math.max(0, totalLen - distA);
          if (basis) {
            const halfT = basis.thickness / 2 + 0.08;
            el('line', {
              x1: (sp.x - basis.nx * halfT) * U, y1: (sp.y - basis.ny * halfT) * U,
              x2: (sp.x + basis.nx * halfT) * U, y2: (sp.y + basis.ny * halfT) * U,
              stroke: '#ef4444', 'stroke-width': 2.4,
            }, gDraft);
          }
          el('circle', {
            cx: sp.x * U, cy: sp.y * U, r: 5,
            fill: '#ef4444', stroke: '#ffffff', 'stroke-width': 1.5,
          }, gDraft);
          const lblSplit = el('text', {
            x: sp.x * U, y: sp.y * U + 22,
            'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
            fill: '#dc2626', stroke: this.nightMode ? '#0b111a' : '#ffffff', 'stroke-width': 2.8, 'paint-order': 'stroke',
          }, gDraft);
          lblSplit.textContent = `Dividir: ${this.formatCadLength(distA)} | ${this.formatCadLength(distB)}`;
        }

        if (this.cadDraft) {
          const s = this.cadDraft.start;
          const h = this.cadDraft.hover || s;
          if (this.cadDraft.tool === 'wall') {
            const mode = this.cadDraft.mode || draftProps.wallCreateMode || 'two_points';
            let previewWalls = [];
            if (mode === 'parallel_offset' && this.cadDraft.sourceWall && WG) {
              const sw = this.cadDraft.sourceWall;
              const sb = WG.computeWallBasis(sw);
              const cross = sb ? (sb.ux * (h.y - sb.sy) - sb.uy * (h.x - sb.sx)) : 1;
              const side = cross >= 0 ? 1 : -1;
              const pw = WG.buildParallelWall(sw, draftProps.offsetM, side, {
                thickness: draftProps.thickness,
                height: draftProps.height,
                elevation: draftProps.elevation,
                alignment: draftProps.alignment,
                constructionSystemId: draftProps.constructionSystemId,
                materialId: draftProps.materialId,
              });
              if (pw) previewWalls = [pw];
              // Destacar parede origem
              const srcPolys = WG.computeWallPolygons([sw]);
              if (srcPolys[0] && srcPolys[0].polygon) {
                el('polygon', {
                  points: srcPolys[0].polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                  fill: 'rgba(245, 158, 11, 0.25)', stroke: '#f59e0b', 'stroke-width': 2,
                }, gDraft);
              }
            } else if (mode === 'rectangle' && WG && Math.abs(h.x - s.x) >= 0.10 && Math.abs(h.y - s.y) >= 0.10) {
              previewWalls = WG.buildRectangleWalls(s, h, {
                thickness: draftProps.thickness,
                height: draftProps.height,
                elevation: draftProps.elevation,
                alignment: draftProps.alignment,
                constructionSystemId: draftProps.constructionSystemId,
                materialId: draftProps.materialId,
              });
            } else {
              let endPt = h;
              if (mode === 'length_angle' && WG && draftProps.lengthM >= 0.05) {
                const ang = draftProps.angleDeg !== null
                  ? draftProps.angleDeg
                  : ((Math.atan2(h.y - s.y, h.x - s.x) * 180) / Math.PI);
                endPt = WG.buildWallFromLengthAngle(s, draftProps.lengthM, Number.isFinite(ang) ? ang : 0).end;
              }
              if (Math.hypot(endPt.x - s.x, endPt.y - s.y) >= 0.02) {
                previewWalls = [{
                  id: '__preview__',
                  start: s,
                  end: endPt,
                  thickness: draftProps.thickness,
                  height: draftProps.height,
                  elevation: draftProps.elevation,
                  alignment: draftProps.alignment,
                }];
              }
            }

            if (previewWalls.length > 0 && WG) {
              const prevPolys = WG.computeWallPolygons(previewWalls);
              for (let pi = 0; pi < prevPolys.length; pi++) {
                const pw = previewWalls[pi];
                const pp = prevPolys[pi];
                if (pp && pp.polygon && pp.polygon.length >= 4) {
                  el('polygon', {
                    points: pp.polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                    fill: 'rgba(56, 189, 248, 0.35)', stroke: '#0284c7', 'stroke-width': 1.8, 'stroke-dasharray': '5 3',
                  }, gDraft);
                }
                el('line', {
                  x1: pw.start.x * U, y1: pw.start.y * U, x2: pw.end.x * U, y2: pw.end.y * U,
                  stroke: '#f59e0b', 'stroke-width': 1.2, 'stroke-dasharray': '4 3',
                }, gDraft);
              }
            }

            if (s) {
              el('circle', {
                cx: s.x * U, cy: s.y * U, r: 4,
                fill: '#38bdf8', stroke: '#fff', 'stroke-width': 1.2,
              }, gDraft);
            }

            if (mode === 'rectangle') {
              const rw = Math.abs(h.x - s.x), rh = Math.abs(h.y - s.y);
              const lblR = el('text', {
                x: ((s.x + h.x) / 2) * U, y: ((s.y + h.y) / 2) * U,
                'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
                fill: '#0284c7', stroke: this.nightMode ? '#0b111a' : '#ffffff', 'stroke-width': 2.8, 'paint-order': 'stroke',
              }, gDraft);
              lblR.textContent = `Retângulo ${this.formatCadLength(rw)} × ${this.formatCadLength(rh)}`;
            } else if (mode === 'parallel_offset') {
              const lblP = el('text', {
                x: h.x * U, y: h.y * U - 12,
                'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
                fill: '#0284c7', stroke: this.nightMode ? '#0b111a' : '#ffffff', 'stroke-width': 2.8, 'paint-order': 'stroke',
              }, gDraft);
              lblP.textContent = `Offset ${this.formatCadLength(draftProps.offsetM)} · e=${(draftProps.thickness * 100).toFixed(0)}cm`;
            } else if (previewWalls[0]) {
              const pw = previewWalls[0];
              const len = Math.hypot(pw.end.x - pw.start.x, pw.end.y - pw.start.y);
              const ang = (Math.atan2(pw.end.y - pw.start.y, pw.end.x - pw.start.x) * 180) / Math.PI;
              this._drawOrientedWallDim(
                gDraft,
                pw.start.x * U, pw.start.y * U, pw.end.x * U, pw.end.y * U,
                `${this.formatCadLength(len)} · ${ang.toFixed(1)}° · e=${Math.round(draftProps.thickness * 100)}cm`,
                { offset: (draftProps.thickness * U) / 2 + 13, fontSize: 11, fontWeight: 700, fill: '#0284c7', parentRotDeg: plRot }
              );
            }
          } else if (this.cadDraft.tool === 'room') {
            const x0 = Math.min(s.x, h.x), y0 = Math.min(s.y, h.y);
            const w = Math.abs(h.x - s.x), ht = Math.abs(h.y - s.y);
            el('rect', {
              x: x0 * U, y: y0 * U, width: w * U, height: ht * U,
              fill: 'rgba(56, 189, 248, 0.15)', stroke: '#38bdf8', 'stroke-width': 2, 'stroke-dasharray': '5 3',
            }, gDraft);
            const lbl = el('text', { x: (x0 + w / 2) * U, y: (y0 + ht / 2) * U, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#0284c7' }, gDraft);
            lbl.textContent = `${this.formatCadLength(w)} × ${this.formatCadLength(ht)}`;
          } else if (this.cadDraft.tool === 'move') {
            const dx = h.x - s.x, dy = h.y - s.y;
            el('line', {
              x1: s.x * U, y1: s.y * U, x2: h.x * U, y2: h.y * U,
              stroke: '#10b981', 'stroke-width': 1.8, 'stroke-dasharray': '4 3',
            }, gDraft);
            el('circle', { cx: s.x * U, cy: s.y * U, r: 4, fill: '#10b981', stroke: '#fff', 'stroke-width': 1.2 }, gDraft);
            el('circle', { cx: h.x * U, cy: h.y * U, r: 4, fill: '#10b981', stroke: '#fff', 'stroke-width': 1.2 }, gDraft);
            const selIds = this.selectionManager ? this.selectionManager.getSelected().map((sel) => sel.entityId) : [];
            for (const sw of walls) {
              if (!selIds.includes(sw.id)) continue;
              const gw = { ...sw, start: { x: sw.start.x + dx, y: sw.start.y + dy }, end: { x: sw.end.x + dx, y: sw.end.y + dy } };
              const gPolys = WG ? WG.computeWallPolygons([gw]) : null;
              if (gPolys && gPolys[0] && gPolys[0].polygon) {
                el('polygon', {
                  points: gPolys[0].polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                  fill: 'rgba(16, 185, 129, 0.28)', stroke: '#10b981', 'stroke-width': 1.5, 'stroke-dasharray': '4 3',
                }, gDraft);
              }
            }
            const lblMv = el('text', {
              x: ((s.x + h.x) / 2) * U, y: ((s.y + h.y) / 2) * U - 10,
              'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
              fill: '#059669', stroke: this.nightMode ? '#0b111a' : '#ffffff', 'stroke-width': 2.6, 'paint-order': 'stroke',
            }, gDraft);
            lblMv.textContent = `Mover Δ (${dx.toFixed(2)}, ${dy.toFixed(2)}) m · d=${this.formatCadLength(Math.hypot(dx, dy))}`;
          } else if ((this.cadDraft.tool === 'trim' || this.cadDraft.tool === 'extend') && this.cadDraft.boundaryWallId) {
            const bw = walls.find((w) => w.id === this.cadDraft.boundaryWallId);
            if (bw && WG) {
              const bPolys = WG.computeWallPolygons([bw]);
              if (bPolys[0] && bPolys[0].polygon) {
                el('polygon', {
                  points: bPolys[0].polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                  fill: 'rgba(245, 158, 11, 0.35)', stroke: '#f59e0b', 'stroke-width': 2.2,
                }, gDraft);
              }
              if (this.cadHoverTarget && this.cadHoverTarget.wall) {
                const tw = this.cadHoverTarget.wall;
                try {
                  const resTe = WG.computeTrimExtendGeometry(
                    tw,
                    bw,
                    this.cadHoverTarget.point || h,
                    this.cadDraft.tool,
                    lvl.entities.openings || []
                  );
                  if (resTe) {
                    const nextWall = Object.assign({}, tw, { start: resTe.start, end: resTe.end });
                    const nPolys = WG.computeWallPolygons([nextWall]);
                    if (nPolys[0] && nPolys[0].polygon) {
                      el('polygon', {
                        points: nPolys[0].polygon.map((p) => `${(p.x * U).toFixed(2)},${(p.y * U).toFixed(2)}`).join(' '),
                        fill: this.cadDraft.tool === 'trim' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(6, 182, 212, 0.30)',
                        stroke: this.cadDraft.tool === 'trim' ? '#ef4444' : '#06b6d4',
                        'stroke-width': 2,
                        'stroke-dasharray': '5 3',
                      }, gDraft);
                    }
                  }
                } catch (_) {
                  /* hover em parede sem interseção válida ignora preview */
                }
              }
            }
          }
          if (this.cadDraft.snap) {
            this._drawSnapGlyph(gDraft, this.cadDraft.snap, plRot);
          }
        }
        if (!this.cadDraft && this.cadHoverSnap) {
          this._drawSnapGlyph(gDraft, this.cadHoverSnap, plRot);
        }
      }

      // 9. Camada Trena (no espaço do edifício #archBuildingGroup)
      this.gMeasure = el('g', { id: 'layerMeasure', 'pointer-events': 'none' }, gB);
      this._renderMeasureOverlay();
      } finally {
        this._rendering = false;
      }
    }

    _drawSnapGlyph(gParent, snap, parentRotDeg) {
      if (!snap || !Number.isFinite(snap.x) || !Number.isFinite(snap.y)) return;
      const sx = snap.x * U;
      const sy = snap.y * U;
      const t = snap.type || 'grid';
      if (t === 'endpoint') {
        el('rect', {
          x: sx - 4.5, y: sy - 4.5, width: 9, height: 9,
          fill: 'rgba(245, 158, 11, 0.25)', stroke: '#f59e0b', 'stroke-width': 2,
        }, gParent);
      } else if (t === 'midpoint') {
        el('polygon', {
          points: `${sx},${sy - 5.5} ${sx + 5},${sy + 4} ${sx - 5},${sy + 4}`,
          fill: 'rgba(16, 185, 129, 0.25)', stroke: '#10b981', 'stroke-width': 2,
        }, gParent);
      } else if (t === 'intersection') {
        el('line', { x1: sx - 5, y1: sy - 5, x2: sx + 5, y2: sy + 5, stroke: '#ec4899', 'stroke-width': 2.2 }, gParent);
        el('line', { x1: sx - 5, y1: sy + 5, x2: sx + 5, y2: sy - 5, stroke: '#ec4899', 'stroke-width': 2.2 }, gParent);
      } else if (t === 'alignment' || t === 'ortho') {
        el('polygon', {
          points: `${sx},${sy - 5.5} ${sx + 5.5},${sy} ${sx},${sy + 5.5} ${sx - 5.5},${sy}`,
          fill: 'rgba(6, 182, 212, 0.22)', stroke: '#06b6d4', 'stroke-width': 1.8,
        }, gParent);
      } else {
        el('circle', {
          cx: sx, cy: sy, r: 3.5,
          fill: '#f59e0b', stroke: '#ffffff', 'stroke-width': 1.2,
        }, gParent);
      }
      if (t !== 'grid' && snap.label) {
        const upright = parentRotDeg ? -parentRotDeg : 0;
        const lbl = el('text', {
          x: sx + 10, y: sy + 16,
          'font-size': 10, 'font-weight': 700,
          fill: t === 'midpoint' ? '#059669' : t === 'intersection' ? '#db2777' : (t === 'alignment' || t === 'ortho') ? '#0891b2' : '#d97706',
          stroke: this.nightMode ? '#0b111a' : '#ffffff',
          'stroke-width': 2.6,
          'paint-order': 'stroke',
          transform: upright ? `rotate(${upright} ${sx + 10} ${sy + 16})` : '',
        }, gParent);
        lbl.textContent = snap.label;
      }
    }

    cancelDraft() {
      if (this.cadDraft || this.cadHoverSplit || this.cadHoverSnap || this.cadHoverTarget) {
        this.cadDraft = null;
        this.cadHoverSplit = null;
        this.cadHoverSnap = null;
        this.cadHoverTarget = null;
        this.render();
      }
    }

    finishDraft() {
      if (this.cadDraft) {
        this.cadDraft = null;
        this.render();
        return true;
      }
      return false;
    }

    commitWallWithLength(lengthM, angleDeg = null) {
      const len = Number(lengthM);
      if (!this.cadDraft || this.cadDraft.tool !== 'wall' || !Number.isFinite(len) || len < 0.05) return false;
      const draftProps = this._getWallDraftProps();
      const s = this.cadDraft.start;
      const h = this.cadDraft.hover || { x: s.x + 1, y: s.y };
      const WG = this._getWallGeometryApi();
      let ang = Number(angleDeg);
      if (!Number.isFinite(ang)) {
        const dx = h.x - s.x, dy = h.y - s.y;
        ang = Math.hypot(dx, dy) > 1e-4 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
      }
      const res = WG
        ? WG.buildWallFromLengthAngle(s, len, ang)
        : {
            start: s,
            end: {
              x: Math.round((s.x + Math.cos((ang * Math.PI) / 180) * len) * 1000) / 1000,
              y: Math.round((s.y + Math.sin((ang * Math.PI) / 180) * len) * 1000) / 1000,
            },
          };
      const mode = this.cadDraft.mode || draftProps.wallCreateMode || 'two_points';
      if (mode === 'continuous' || mode === 'continue_wall') {
        this.cadDraft = { tool: 'wall', mode: 'continuous', start: res.end, hover: res.end, snap: null };
      } else {
        this.cadDraft = null;
      }
      if (this.cb.onCadAction) {
        this.cb.onCadAction({
          type: 'add_wall',
          start: res.start,
          end: res.end,
          ...draftProps,
        });
      }
      this.render();
      return true;
    }

    exportSvgString() {
      const clone = this.svg.cloneNode(true);
      clone.setAttribute('xmlns', SVG_NS);
      return new XMLSerializer().serializeToString(clone);
    }
  }

  root.Renderer2D = Renderer2D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
