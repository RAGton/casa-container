/**
 * Motor Geométrico Paramétrico de Fundações (GarCAD Fase 2 — Foundations)
 * Fonte única de verdade para:
 * - Sapatas isoladas (sapata), blocos de fundação (bloco), vigas baldrame (baldrame)
 *   e pedestais/arranques (pedestal) como entidades persistentes do ArchModel
 * - Respeito ao Vertical Datum (referências foundation_base / foundation_top / plinth_top)
 * - Quantitativos determinísticos: concreto, escavação, forma e armadura
 * - Geração paramétrica de fundações a partir das paredes de um nível
 * Módulo puro em JS (sem DOM, compatível com Browser e Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaFoundationGeometry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FOUNDATION_TYPES = Object.freeze({
    SAPATA: 'sapata',
    BLOCO: 'bloco',
    BALDRAME: 'baldrame',
    PEDESTAL: 'pedestal',
  });

  const VALID_TYPES = new Set(Object.values(FOUNDATION_TYPES));
  const SEGMENT_TYPES = new Set([FOUNDATION_TYPES.BLOCO, FOUNDATION_TYPES.BALDRAME]);
  const POINT_TYPES = new Set([FOUNDATION_TYPES.SAPATA, FOUNDATION_TYPES.PEDESTAL]);

  const DEFAULT_DIMENSIONS = Object.freeze({
    sapata: { w: 0.60, l: 0.60, h: 0.40 },
    bloco: { w: 0.50, l: 0.50, h: 0.45 },
    baldrame: { w: 0.20, h: 0.30 },
    pedestal: { w: 0.25, l: 0.25, h: 0.60 },
  });

  const DEFAULTS = Object.freeze({
    excavationDepth: 0.80,
    excavationMargin: 0.20,
    fck: 25,
    rebarKg: 0,
    rebarSpec: '',
  });

  const MIN = Object.freeze({
    dimension: 0.05,
    maxDimension: 10,
    maxExcavation: 6,
  });

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function isSegment(type) {
    return SEGMENT_TYPES.has(type);
  }

  function isPoint(type) {
    return POINT_TYPES.has(type);
  }

  function normalizeType(raw) {
    const t = String(raw || '').toLowerCase();
    if (VALID_TYPES.has(t)) return t;
    if (t === 'sapata_isolada' || t === 'isolated_footing') return FOUNDATION_TYPES.SAPATA;
    if (t === 'bloco_fundacao' || t === 'strip_footing' || t === 'fundacao_bloco') return FOUNDATION_TYPES.BLOCO;
    if (t === 'viga_baldrame' || t === 'grade_beam') return FOUNDATION_TYPES.BALDRAME;
    if (t === 'arranque' || t === 'starter' || t === 'starter_column') return FOUNDATION_TYPES.PEDESTAL;
    return null;
  }

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * Valida uma fundação antes da criação (dimensões, geometria e tipo).
   */
  function validateFoundation(input) {
    const type = normalizeType(input && input.type);
    if (!type) {
      return { ok: false, error: `Tipo de fundação inválido: ${input && input.type}` };
    }
    const d = input && input.dimensions ? input.dimensions : {};

    const w = num(d.w, DEFAULT_DIMENSIONS[type].w);
    const h = num(d.h, DEFAULT_DIMENSIONS[type].h);
    if (!(w >= MIN.dimension) || w > MIN.maxDimension) {
      return { ok: false, error: `Largura inválida na fundação (${w} m).` };
    }
    if (!(h >= MIN.dimension) || h > MIN.maxDimension) {
      return { ok: false, error: `Altura inválida na fundação (${h} m).` };
    }

    if (isSegment(type)) {
      const s = input.start;
      const e = input.end;
      if (!s || !e || !Number.isFinite(Number(s.x)) || !Number.isFinite(Number(s.y))
        || !Number.isFinite(Number(e.x)) || !Number.isFinite(Number(e.y))) {
        return { ok: false, error: 'Fundação linear exige start e end válidos.' };
      }
      const len = Math.hypot(Number(e.x) - Number(s.x), Number(e.y) - Number(s.y));
      if (len < MIN.dimension) {
        return { ok: false, error: 'Fundação linear degenerada: comprimento mínimo é 0,05 m.' };
      }
    } else {
      const p = input.position;
      if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) {
        return { ok: false, error: 'Fundação exige posição válida (position).' };
      }
      const l = num(d.l, DEFAULT_DIMENSIONS[type].l);
      if (!(l >= MIN.dimension) || l > MIN.maxDimension) {
        return { ok: false, error: `Comprimento inválido na fundação (${l} m).` };
      }
    }

    const excavation = num(input.excavationDepth, DEFAULTS.excavationDepth);
    if (!(excavation > 0) || excavation > MIN.maxExcavation) {
      return { ok: false, error: `Profundidade de escavação inválida (${excavation} m).` };
    }

    return { ok: true, type };
  }

  /**
   * Cria (normaliza) uma entidade de fundação persistível.
   */
  function createFoundation(input) {
    const i = input || {};
    const check = validateFoundation(i);
    if (!check.ok) throw new Error(check.error);
    const type = check.type;
    const def = DEFAULT_DIMENSIONS[type];
    const d = i.dimensions || {};

    const base = {
      id: i.id || makeId(type === FOUNDATION_TYPES.BALDRAME ? 'bal' : type === FOUNDATION_TYPES.BLOCO ? 'blk' : type === FOUNDATION_TYPES.PEDESTAL ? 'ped' : 'sap'),
      type,
      label: String(i.label || defaultLabel(type)),
      dimensions: {
        w: round3(num(d.w, def.w)),
        h: round3(num(d.h, def.h)),
      },
      reference: i.reference ? String(i.reference) : defaultReference(type),
      elevation: Number.isFinite(Number(i.elevation)) ? round3(Number(i.elevation)) : 0,
      excavationDepth: round3(num(i.excavationDepth, DEFAULTS.excavationDepth)),
      concreteFck: num(i.concreteFck, DEFAULTS.fck),
      rebarKg: Math.max(0, num(i.rebarKg, DEFAULTS.rebarKg)),
      rebarSpec: String(i.rebarSpec || DEFAULTS.rebarSpec),
      materialId: String(i.materialId || 'concreto-aparente'),
      systemId: String(i.systemId || 'fundacao'),
    };

    if (isSegment(type)) {
      base.start = { x: round3(Number(i.start.x)), y: round3(Number(i.start.y)) };
      base.end = { x: round3(Number(i.end.x)), y: round3(Number(i.end.y)) };
    } else {
      base.position = { x: round3(Number(i.position.x)), y: round3(Number(i.position.y)) };
      base.dimensions.l = round3(num(d.l, def.l));
    }
    return base;
  }

  function defaultLabel(type) {
    switch (type) {
      case FOUNDATION_TYPES.BLOCO: return 'Bloco de fundação';
      case FOUNDATION_TYPES.BALDRAME: return 'Viga baldrame';
      case FOUNDATION_TYPES.PEDESTAL: return 'Pedestal';
      default: return 'Sapata';
    }
  }

  function defaultReference(type) {
    // Blocos e sapatas partem da base da fundação; baldrames e pedestais apoiam sobre o topo.
    if (type === FOUNDATION_TYPES.BALDRAME || type === FOUNDATION_TYPES.PEDESTAL) return 'foundation_top';
    return 'foundation_base';
  }

  /**
   * Comprimento de uma fundação linear (0 para Entities pontuais).
   */
  function foundationLength(f) {
    if (!f) return 0;
    if (!isSegment(f.type)) return 0;
    if (!f.start || !f.end) return 0;
    return Math.hypot(Number(f.end.x) - Number(f.start.x), Number(f.end.y) - Number(f.start.y));
  }

  /**
   * Polígono de planta (sentido anti-horário) da fundação em coordenadas locais.
   * Para entidades lineares: retângulo ao longo do eixo start->end.
   */
  function computeFootprintPolygon(f) {
    if (!f) return [];
    const w = num(f.dimensions && f.dimensions.w, 0.3);
    if (isSegment(f.type)) {
      const sx = Number(f.start.x), sy = Number(f.start.y);
      const ex = Number(f.end.x), ey = Number(f.end.y);
      const len = Math.hypot(ex - sx, ey - sy);
      if (len < 1e-6) return [];
      const ux = (ex - sx) / len;
      const uy = (ey - sy) / len;
      const nx = -uy * (w / 2);
      const ny = ux * (w / 2);
      return [
        { x: round3(sx + nx), y: round3(sy + ny) },
        { x: round3(ex + nx), y: round3(ey + ny) },
        { x: round3(ex - nx), y: round3(ey - ny) },
        { x: round3(sx - nx), y: round3(sy - ny) },
      ];
    }
    const cx = Number(f.position.x);
    const cy = Number(f.position.y);
    const l = num(f.dimensions && f.dimensions.l, w);
    const hw = w / 2;
    const hl = l / 2;
    return [
      { x: round3(cx - hw), y: round3(cy - hl) },
      { x: round3(cx + hw), y: round3(cy - hl) },
      { x: round3(cx + hw), y: round3(cy + hl) },
      { x: round3(cx - hw), y: round3(cy + hl) },
    ];
  }

  /**
   * Área de planta da fundação (m²).
   */
  function computeFootprintArea(f) {
    if (!f) return 0;
    const w = num(f.dimensions && f.dimensions.w, 0.3);
    if (isSegment(f.type)) {
      return round2(foundationLength(f) * w);
    }
    return round2(w * num(f.dimensions && f.dimensions.l, w));
  }

  /**
   * Quantitativos determinísticos de uma fundação.
   */
  function computeFoundationQuantities(f) {
    if (!f) {
      return { concreteM3: 0, excavationM3: 0, formworkM2: 0, rebarKg: 0 };
    }
    const area = computeFootprintArea(f);
    const h = num(f.dimensions && f.dimensions.h, 0);
    const depth = num(f.excavationDepth, DEFAULTS.excavationDepth);
    const margin = DEFAULTS.excavationMargin;

    let excavationM3 = 0;
    if (isSegment(f.type)) {
      excavationM3 = round2(foundationLength(f) * (w(f) + margin) * depth);
    } else {
      const l = num(f.dimensions && f.dimensions.l, w(f));
      excavationM3 = round2((w(f) + margin) * (l + margin) * depth);
    }

    return {
      concreteM3: round3(area * h),
      excavationM3,
      formworkM2: round3(area * 2 + (isSegment(f.type) ? 0 : (num(f.dimensions && f.dimensions.l, 0) + num(f.dimensions && f.dimensions.w, 0)) * 2) * h),
      rebarKg: Math.max(0, num(f.rebarKg, 0)),
    };
  }

  function w(f) {
    return num(f && f.dimensions && f.dimensions.w, 0.3);
  }

  /**
   * Resolve o span vertical [yBot, yTop] no mundo usando o Vertical Datum.
   * Compatível com CasaVerticalDatum.resolveComponentWorldY; fallback local quando
   * o módulo de datum não está disponível (Node puro).
   */
  function resolveFoundationWorldY(f, level, datum) {
    if (!f) return { yBot: 0, yTop: 0 };
    const vd = typeof globalThis !== 'undefined' ? globalThis.CasaVerticalDatum : null;
    if (vd && typeof vd.resolveComponentWorldY === 'function') {
      return vd.resolveComponentWorldY(
        { reference: f.reference, elevation: f.elevation, height: num(f.dimensions && f.dimensions.h, 0) },
        level,
        datum
      );
    }
    const base = datum && datum.references && datum.references[f.reference]
      ? Number(datum.references[f.reference].elevation)
      : 0;
    const yBot = round3(base + num(f.elevation, 0));
    return { yBot, yTop: round3(yBot + num(f.dimensions && f.dimensions.h, 0)) };
  }

  /**
   * Sumariza uma lista de fundações em quantitativos agregados.
   */
  function summarizeFoundations(list) {
    const items = Array.isArray(list) ? list : [];
    const totals = { count: items.length, concreteM3: 0, excavationM3: 0, formworkM2: 0, rebarKg: 0 };
    const byType = {};
    for (const f of items) {
      const q = computeFoundationQuantities(f);
      totals.concreteM3 += q.concreteM3;
      totals.excavationM3 += q.excavationM3;
      totals.formworkM2 += q.formworkM2;
      totals.rebarKg += q.rebarKg;
      const t = f.type;
      if (!byType[t]) byType[t] = { count: 0, concreteM3: 0, excavationM3: 0 };
      byType[t].count += 1;
      byType[t].concreteM3 += q.concreteM3;
      byType[t].excavationM3 += q.excavationM3;
    }
    totals.concreteM3 = round3(totals.concreteM3);
    totals.excavationM3 = round3(totals.excavationM3);
    totals.formworkM2 = round3(totals.formworkM2);
    totals.rebarKg = Math.ceil(totals.rebarKg);
    for (const k of Object.keys(byType)) {
      byType[k].concreteM3 = round3(byType[k].concreteM3);
      byType[k].excavationM3 = round3(byType[k].excavationM3);
    }
    return { totals, byType };
  }

  /**
   * Geração paramétrica: cria sapatas nos extremos das paredes e vigas baldrame
   * ligando sapatas consecutivas do mesmo eixo. Determinístico e idempotente.
   *
   * @param {object} level  Nível do ArchModel (usa level.entities.walls)
   * @param {object} opts   { sapataType, baldrameType, footingWidth, footingLength,
   *                          footingHeight, beamWidth, beamHeight, maxSpan, addGradeBeams }
   */
  function generateFoundationsFromWalls(level, opts) {
    const o = opts || {};
    const walls = (level && level.entities && Array.isArray(level.entities.walls)) ? level.entities.walls : [];
    if (walls.length === 0) return [];

    const footingW = num(o.footingWidth, 0.60);
    const footingL = num(o.footingLength, 0.60);
    const footingH = num(o.footingHeight, 0.40);
    const beamW = num(o.beamWidth, 0.20);
    const beamH = num(o.beamHeight, 0.30);
    const maxSpan = num(o.maxSpan, 4.0);
    const addBeams = o.addGradeBeams !== false;

    const key = (p) => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;
    const seen = new Map();
    const footings = [];

    const addFooting = (pt, wallId) => {
      const k = key(pt);
      if (seen.has(k)) return seen.get(k);
      const f = {
        type: FOUNDATION_TYPES.SAPATA,
        label: `Sapata ${footings.length + 1}`,
        position: { x: round3(pt.x), y: round3(pt.y) },
        dimensions: { w: round3(footingW), l: round3(footingL), h: round3(footingH) },
        reference: 'foundation_base',
        supportWallIds: wallId ? [wallId] : [],
      };
      seen.set(k, f);
      footings.push(f);
      return f;
    };

    const beams = [];
    for (const w of walls) {
      if (!w.start || !w.end) continue;
      const sx = Number(w.start.x), sy = Number(w.start.y);
      const ex = Number(w.end.x), ey = Number(w.end.y);
      const len = Math.hypot(ex - sx, ey - sy);
      if (len < 0.05) continue;

      const divisions = Math.max(1, Math.ceil(len / maxSpan));
      const pts = [];
      for (let i = 0; i <= divisions; i++) {
        const t = i / divisions;
        const pt = { x: round3(sx + (ex - sx) * t), y: round3(sy + (ey - sy) * t) };
        pts.push(pt);
        addFooting(pt, w.id);
      }
      if (addBeams) {
        for (let i = 0; i < pts.length - 1; i++) {
          beams.push({
            type: FOUNDATION_TYPES.BALDRAME,
            label: `Baldrame ${beams.length + 1}`,
            start: pts[i],
            end: pts[i + 1],
            dimensions: { w: round3(beamW), h: round3(beamH) },
            reference: 'foundation_top',
            supportWallIds: [w.id],
          });
        }
      }
    }

    return footings.concat(beams);
  }

  return {
    FOUNDATION_TYPES,
    VALID_TYPES,
    DEFAULT_DIMENSIONS,
    DEFAULTS,
    MIN,
    normalizeType,
    validateFoundation,
    createFoundation,
    foundationLength,
    computeFootprintPolygon,
    computeFootprintArea,
    computeFoundationQuantities,
    resolveFoundationWorldY,
    summarizeFoundations,
    generateFoundationsFromWalls,
  };
});
