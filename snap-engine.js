/**
 * SnapEngine Configurável (Grid, Endpoint, Midpoint, Intersection, Alignment)
 * Tolerância em espaço de mundo derivada do zoom (pxPerMeter) para comportamento previsível.
 */
(function (root) {
  'use strict';

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function segmentIntersection(a1, a2, b1, b2) {
    const dax = a2.x - a1.x;
    const day = a2.y - a1.y;
    const dbx = b2.x - b1.x;
    const dby = b2.y - b1.y;
    const denom = dax * dby - day * dbx;
    if (Math.abs(denom) < 1e-9) return null;
    const dx = b1.x - a1.x;
    const dy = b1.y - a1.y;
    const t = (dx * dby - dy * dbx) / denom;
    const u = (dx * day - dy * dax) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { x: round3(a1.x + t * dax), y: round3(a1.y + t * day) };
    }
    return null;
  }

  function createSnapEngine(initialConfig) {
    const cfg = Object.assign({
      enabled: true,
      grid: true,
      endpoint: true,
      midpoint: true,
      intersection: true,
      alignment: true,
      ortho: false,
      gridStep: 0.05,
      tolerancePx: 12,
      defaultToleranceM: 0.20,
    }, initialConfig || {});

    function setMasterEnabled(enabled) {
      cfg.enabled = Boolean(enabled);
    }

    function isEnabled() {
      return Boolean(cfg.enabled);
    }

    function setEnabled(type, enabled) {
      if (type in cfg && typeof cfg[type] === 'boolean') {
        cfg[type] = Boolean(enabled);
      }
    }

    function setGridStep(stepM) {
      const s = Number(stepM);
      if (Number.isFinite(s) && s > 0 && s <= 5) {
        cfg.gridStep = s;
      }
    }

    function setTolerancePx(px) {
      const v = Number(px);
      if (Number.isFinite(v) && v >= 2 && v <= 60) {
        cfg.tolerancePx = v;
      }
    }

    function computeWorldTolerance(pxPerMeter) {
      const ppm = Number(pxPerMeter);
      if (Number.isFinite(ppm) && ppm > 0) {
        return Math.max(0.03, Math.min(1.0, cfg.tolerancePx / ppm));
      }
      return cfg.defaultToleranceM;
    }

    function getConfig() {
      return Object.assign({}, cfg);
    }

    function snapPoint(rawPt, level, options) {
      const opts = options || {};
      const x = Number(rawPt && rawPt.x) || 0;
      const y = Number(rawPt && rawPt.y) || 0;

      // Quando o Snap está desligado (master ou por chamada), retornar coordenada exata sem fallback para grade
      if (!cfg.enabled || opts.enabled === false) {
        return {
          point: { x: round3(x), y: round3(y) },
          snapped: false,
          type: 'none',
          indicator: null,
        };
      }

      const tol = opts.toleranceM !== undefined
        ? Number(opts.toleranceM)
        : computeWorldTolerance(opts.pxPerMeter);

      const walls = level && level.entities && Array.isArray(level.entities.walls)
        ? level.entities.walls
        : [];

      let best = null;
      const consider = (pt, type, priority, label) => {
        const dist = Math.hypot(pt.x - x, pt.y - y);
        if (dist <= tol) {
          if (!best || priority < best.priority || (priority === best.priority && dist < best.dist)) {
            best = {
              point: { x: round3(pt.x), y: round3(pt.y) },
              snapped: true,
              type,
              priority,
              dist,
              indicator: { x: round3(pt.x), y: round3(pt.y), type, label },
            };
          }
        }
      };

      // 1. Endpoint (prioridade 1)
      if (cfg.endpoint) {
        for (const w of walls) {
          consider(w.start, 'endpoint', 1, 'Extremidade');
          consider(w.end, 'endpoint', 1, 'Extremidade');
        }
      }

      // 2. Intersection (prioridade 2)
      if (cfg.intersection && walls.length >= 2) {
        for (let i = 0; i < walls.length; i++) {
          for (let j = i + 1; j < walls.length; j++) {
            const inter = segmentIntersection(walls[i].start, walls[i].end, walls[j].start, walls[j].end);
            if (inter) consider(inter, 'intersection', 2, 'Interseção');
          }
        }
      }

      // 3. Midpoint (prioridade 3)
      if (cfg.midpoint) {
        for (const w of walls) {
          consider(
            { x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 },
            'midpoint',
            3,
            'Ponto Médio'
          );
        }
      }

      // 4. Alignment ortogonal com vértices existentes (prioridade 4)
      if (cfg.alignment && !best) {
        let alignX = null;
        let alignY = null;
        let minDx = tol;
        let minDy = tol;
        for (const w of walls) {
          for (const pt of [w.start, w.end]) {
            const dx = Math.abs(pt.x - x);
            const dy = Math.abs(pt.y - y);
            if (dx <= minDx) { minDx = dx; alignX = pt.x; }
            if (dy <= minDy) { minDy = dy; alignY = pt.y; }
          }
        }
        if (alignX !== null || alignY !== null) {
          const ax = alignX !== null ? alignX : (cfg.grid ? Math.round(x / cfg.gridStep) * cfg.gridStep : x);
          const ay = alignY !== null ? alignY : (cfg.grid ? Math.round(y / cfg.gridStep) * cfg.gridStep : y);
          return {
            point: { x: round3(ax), y: round3(ay) },
            snapped: true,
            type: 'alignment',
            indicator: { x: round3(ax), y: round3(ay), type: 'alignment', label: 'Alinhamento' },
          };
        }
      }

      if (best) {
        return {
          point: best.point,
          snapped: true,
          type: best.type,
          indicator: best.indicator,
        };
      }

      // 4.5 Ortho / ângulo guiado a partir de draftStart quando ativado
      if ((cfg.ortho || opts.ortho) && opts.draftStart) {
        const sx = Number(opts.draftStart.x) || 0;
        const sy = Number(opts.draftStart.y) || 0;
        const dx = x - sx;
        const dy = y - sy;
        const r = Math.hypot(dx, dy);
        if (r > 1e-4) {
          const stepDeg = Number(opts.angleStepDeg) > 0 ? Number(opts.angleStepDeg) : 45;
          const ang = Math.atan2(dy, dx);
          const snappedAng = Math.round(ang / ((stepDeg * Math.PI) / 180)) * ((stepDeg * Math.PI) / 180);
          const ox = round3(sx + Math.cos(snappedAng) * r);
          const oy = round3(sy + Math.sin(snappedAng) * r);
          return {
            point: { x: ox, y: oy },
            snapped: true,
            type: 'ortho',
            indicator: { x: ox, y: oy, type: 'ortho', label: `Orto (${Math.round((snappedAng * 180) / Math.PI)}°)` },
          };
        }
      }

      // 5. Grid fallback
      if (cfg.grid) {
        const gx = round3(Math.round(x / cfg.gridStep) * cfg.gridStep);
        const gy = round3(Math.round(y / cfg.gridStep) * cfg.gridStep);
        return {
          point: { x: gx, y: gy },
          snapped: true,
          type: 'grid',
          indicator: { x: gx, y: gy, type: 'grid', label: `Grade ${cfg.gridStep}m` },
        };
      }

      return {
        point: { x: round3(x), y: round3(y) },
        snapped: false,
        type: 'none',
        indicator: null,
      };
    }

    function findWallPoint(rawPt, level, maxDistM) {
      const x = Number(rawPt && rawPt.x) || 0;
      const y = Number(rawPt && rawPt.y) || 0;
      const limit = Number(maxDistM) > 0 ? Number(maxDistM) : 0.35;
      const walls = level && level.entities && Array.isArray(level.entities.walls) ? level.entities.walls : [];
      let best = null;
      for (const w of walls) {
        const vx = w.end.x - w.start.x;
        const vy = w.end.y - w.start.y;
        const len2 = vx * vx + vy * vy;
        if (len2 < 1e-6) continue;
        const len = Math.sqrt(len2);
        const t = Math.max(0, Math.min(1, ((x - w.start.x) * vx + (y - w.start.y) * vy) / len2));
        const px = round3(w.start.x + t * vx);
        const py = round3(w.start.y + t * vy);
        const dist = Math.hypot(x - px, y - py);
        if (dist <= limit && (!best || dist < best.dist)) {
          best = { wall: w, point: { x: px, y: py }, distanceAlongM: round3(t * len), dist };
        }
      }
      return best;
    }

    return {
      setMasterEnabled,
      isEnabled,
      setEnabled,
      setGridStep,
      setTolerancePx,
      computeWorldTolerance,
      getConfig,
      snapPoint,
      findWallPoint,
    };
  }

  const api = { createSnapEngine };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaSnapEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
