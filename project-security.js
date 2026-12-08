/**
 * Camada de Segurança e Validação de Dados de Projeto (XSS, Schema, Limites, Prototype Pollution)
 * Compatível com Browser (window.CasaSecurity) e Node.js (module.exports).
 */
(function (root) {
  'use strict';

  const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
  const MAX_JSON_DEPTH = 12;
  const MAX_FURNITURE_ITEMS = 300;
  const MAX_KEYS_PER_MAP = 500;
  const MAX_NAME_LEN = 120;
  const MAX_WALLS_PER_LEVEL = 500;
  const MAX_ROOMS_PER_LEVEL = 200;
  const MAX_OPENINGS_PER_LEVEL = 500;
  const MAX_FURNITURE_PER_LEVEL = 500;
  const MAX_FOUNDATIONS_PER_LEVEL = 500;
  const MAX_LEVELS = 20;

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_SOIL_TYPES = new Set(['fraco', 'medio', 'firme']);
  const VALID_FLOOR_SYSTEMS = new Set(['painel_wall', 'steel_deck', 'radier']);
  const VALID_FINISH_LEVELS = new Set(['economico', 'medio', 'alto']);
  const VALID_PALETTE_KEYS = new Set(['container', 'telhado', 'estrutura', 'gesso', 'paredeSF', 'piso']);
  const VALID_CONSTRUCTION_SYSTEMS = new Set(['container_steel_frame', 'alvenaria', 'steel_frame', 'container']);
  const VALID_FOUNDATION_TYPES = new Set(['sapata', 'bloco', 'baldrame', 'pedestal']);
  const VALID_STAGE_STATUSES = new Set(['pending', 'in_progress', 'done', 'doing', 'todo']);
  const VALID_COMPRAS_STATUSES = new Set(['pendente', 'parcial', 'comprado']);

  const DANGEROUS_PATTERN = /<\s*script\b|javascript\s*:|on\w+\s*=|<\s*iframe\b|<\s*object\b|<\s*embed\b/i;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeText(value, maxLen) {
    const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 120;
    const cleaned = String(value == null ? '' : value)
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[<>]/g, '')
      .trim();
    return cleaned.slice(0, limit);
  }

  function isPlainObject(val) {
    if (val === null || typeof val !== 'object' || Array.isArray(val)) return false;
    const proto = Object.getPrototypeOf(val);
    return proto === Object.prototype || proto === null;
  }

  function inspectStructure(node, depth) {
    if (depth > MAX_JSON_DEPTH) {
      return { ok: false, error: `Profundidade máxima do JSON excedida (máx. ${MAX_JSON_DEPTH} níveis).` };
    }
    if (node === null || typeof node !== 'object') {
      if (typeof node === 'string' && DANGEROUS_PATTERN.test(node)) {
        return { ok: false, error: 'Conteúdo potencialmente malicioso detectado no arquivo JSON.' };
      }
      if (typeof node === 'number' && !Number.isFinite(node)) {
        return { ok: false, error: 'Valor numérico inválido (NaN/Infinity).' };
      }
      return { ok: true };
    }
    if (Array.isArray(node)) {
      if (node.length > 2000) {
        return { ok: false, error: 'Lista excessivamente grande no arquivo JSON.' };
      }
      for (let i = 0; i < node.length; i++) {
        const res = inspectStructure(node[i], depth + 1);
        if (!res.ok) return res;
      }
      return { ok: true };
    }
    const keys = Object.keys(node);
    if (keys.length > 500) {
      return { ok: false, error: 'Objeto com excesso de propriedades no arquivo JSON.' };
    }
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (FORBIDDEN_KEYS.has(k)) {
        return { ok: false, error: `Chave proibida detectada no JSON: "${k}".` };
      }
      if (DANGEROUS_PATTERN.test(k)) {
        return { ok: false, error: 'Nome de propriedade potencialmente malicioso no JSON.' };
      }
      const res = inspectStructure(node[k], depth + 1);
      if (!res.ok) return res;
    }
    return { ok: true };
  }

  function byteLength(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    return Buffer.byteLength(str, 'utf8');
  }

  function clampFinite(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function validateNumericMap(rawMap, minVal, maxVal) {
    const out = {};
    if (!isPlainObject(rawMap)) return out;
    const keys = Object.keys(rawMap);
    for (let i = 0; i < Math.min(keys.length, MAX_KEYS_PER_MAP); i++) {
      const k = sanitizeText(keys[i], 64);
      if (!k || FORBIDDEN_KEYS.has(k)) continue;
      const v = Number(rawMap[keys[i]]);
      if (Number.isFinite(v) && v >= minVal && v <= maxVal) {
        out[k] = v;
      }
    }
    return out;
  }

  function validateStageStatus(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    const keys = Object.keys(raw);
    for (let i = 0; i < Math.min(keys.length, 50); i++) {
      const k = sanitizeText(keys[i], 32);
      if (!k || FORBIDDEN_KEYS.has(k)) continue;
      const v = raw[keys[i]];
      if (typeof v === 'boolean' || VALID_STAGE_STATUSES.has(v)) {
        out[k] = v;
      }
    }
    return out;
  }

  function isFiniteNum(v) {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean' || typeof v === 'object') return false;
    return Number.isFinite(Number(v));
  }

  function isFiniteCoord(v) {
    if (!isFiniteNum(v)) return false;
    const n = Number(v);
    return n >= -10000 && n <= 10000;
  }

  function validateCompras(rawCompras) {
    if (rawCompras === undefined || rawCompras === null) {
      return { ok: true, compras: { items: {} } };
    }
    if (!isPlainObject(rawCompras)) {
      return { ok: false, error: 'Campo "compras" deve ser um objeto válido.' };
    }
    if (rawCompras.items !== undefined && rawCompras.items !== null && !isPlainObject(rawCompras.items)) {
      return { ok: false, error: 'Campo "compras.items" deve ser um objeto válido.' };
    }
    const rawItems = isPlainObject(rawCompras.items) ? rawCompras.items : {};
    const keys = Object.keys(rawItems);
    if (keys.length > MAX_KEYS_PER_MAP) {
      return { ok: false, error: `Quantidade máxima de itens de compras excedida (máx. ${MAX_KEYS_PER_MAP}).` };
    }
    const items = {};
    for (let i = 0; i < keys.length; i++) {
      const k = sanitizeText(keys[i], 64);
      if (!k || FORBIDDEN_KEYS.has(k)) continue;
      const rec = rawItems[keys[i]];
      if (!isPlainObject(rec)) {
        return { ok: false, error: `Item de compras inválido em "${k}".` };
      }
      const clean = {};
      if (rec.status !== undefined && rec.status !== null && rec.status !== '') {
        if (VALID_COMPRAS_STATUSES.has(rec.status)) {
          clean.status = rec.status;
        }
      }
      if (rec.qtd !== undefined) {
        if (rec.qtd === null || rec.qtd === '') {
          clean.qtd = null;
        } else if (isFiniteNum(rec.qtd)) {
          const n = Number(rec.qtd);
          if (n >= 0 && n <= 1000000) clean.qtd = n;
        }
      }
      if (rec.preco !== undefined) {
        if (rec.preco === null || rec.preco === '') {
          clean.preco = null;
        } else if (isFiniteNum(rec.preco)) {
          const n = Number(rec.preco);
          if (n >= 0 && n <= 10000000) clean.preco = n;
        }
      }
      if (rec.pago !== undefined) {
        if (rec.pago === null || rec.pago === '') {
          clean.pago = null;
        } else if (isFiniteNum(rec.pago)) {
          const n = Number(rec.pago);
          if (n >= 0 && n <= 100000000) clean.pago = n;
        }
      }
      if (rec.nota !== undefined) {
        clean.nota = sanitizeText(rec.nota, 240);
      }
      if (rec.doneAt !== undefined) {
        clean.doneAt = sanitizeText(rec.doneAt, 32);
      }
      items[k] = clean;
    }
    return { ok: true, compras: { items } };
  }

  function validateArchModel(rawArchModel) {
    if (rawArchModel === undefined || rawArchModel === null) {
      return { ok: true, archModel: null };
    }
    if (!isPlainObject(rawArchModel)) {
      return { ok: false, error: 'Campo "archModel" deve ser um objeto ou null.' };
    }

    const model = JSON.parse(JSON.stringify(rawArchModel));

    if (model.name !== undefined) {
      model.name = sanitizeText(model.name, MAX_NAME_LEN) || 'Edificação Genérica';
    }

    if (model.site !== undefined && model.site !== null) {
      if (!isPlainObject(model.site)) {
        return { ok: false, error: 'Campo "archModel.site" deve ser um objeto ou null.' };
      }
      if (model.site.lot !== undefined && model.site.lot !== null) {
        const lot = model.site.lot;
        if (
          !isPlainObject(lot) ||
          !isFiniteNum(lot.width) || Number(lot.width) <= 0 || Number(lot.width) > 500 ||
          !isFiniteNum(lot.length) || Number(lot.length) <= 0 || Number(lot.length) > 500
        ) {
          return { ok: false, error: 'Dimensões inválidas em "archModel.site.lot".' };
        }
      }
      if (model.site.placement !== undefined && model.site.placement !== null) {
        const pl = model.site.placement;
        if (
          !isPlainObject(pl) ||
          !isFiniteCoord(pl.x) ||
          !isFiniteCoord(pl.y) ||
          (pl.rotationDeg !== undefined && !isFiniteNum(pl.rotationDeg))
        ) {
          return { ok: false, error: 'Coordenadas inválidas em "archModel.site.placement".' };
        }
      }
      if (model.site.elements !== undefined) {
        if (!Array.isArray(model.site.elements) || model.site.elements.length > 200) {
          return { ok: false, error: 'Lista "archModel.site.elements" inválida ou excede 200 elementos.' };
        }
        for (let i = 0; i < model.site.elements.length; i++) {
          const el = model.site.elements[i];
          if (!isPlainObject(el)) {
            return { ok: false, error: `Elemento de terreno inválido no índice ${i}.` };
          }
          if (el.x !== undefined && !isFiniteCoord(el.x)) {
            return { ok: false, error: `Coordenada x inválida em archModel.site.elements[${i}].` };
          }
          if (el.y !== undefined && !isFiniteCoord(el.y)) {
            return { ok: false, error: `Coordenada y inválida em archModel.site.elements[${i}].` };
          }
          if (el.width !== undefined && (!isFiniteNum(el.width) || Number(el.width) <= 0 || Number(el.width) > 500)) {
            return { ok: false, error: `Largura inválida em archModel.site.elements[${i}].` };
          }
          if (el.length !== undefined && (!isFiniteNum(el.length) || Number(el.length) <= 0 || Number(el.length) > 500)) {
            return { ok: false, error: `Comprimento inválido em archModel.site.elements[${i}].` };
          }
          if (typeof el.label === 'string') el.label = sanitizeText(el.label, 80);
          if (typeof el.name === 'string') el.name = sanitizeText(el.name, 80);
        }
      }
    }

    if (model.levels !== undefined) {
      if (!Array.isArray(model.levels) || model.levels.length > MAX_LEVELS) {
        return { ok: false, error: `Campo "archModel.levels" inválido ou excede ${MAX_LEVELS} pavimentos.` };
      }
      for (let li = 0; li < model.levels.length; li++) {
        const lvl = model.levels[li];
        if (!isPlainObject(lvl)) {
          return { ok: false, error: `Pavimento inválido em archModel.levels[${li}].` };
        }
        if (typeof lvl.name === 'string') {
          lvl.name = sanitizeText(lvl.name, 80) || `Pavimento ${li + 1}`;
        }
        if (lvl.elevation !== undefined && !isFiniteCoord(lvl.elevation)) {
          return { ok: false, error: `Elevação inválida em archModel.levels[${li}].` };
        }
        if (lvl.height !== undefined && (!isFiniteNum(lvl.height) || Number(lvl.height) <= 0 || Number(lvl.height) > 50)) {
          return { ok: false, error: `Altura inválida em archModel.levels[${li}].` };
        }
        if (!isPlainObject(lvl.entities)) {
          return { ok: false, error: `Campo "entities" inválido em archModel.levels[${li}].` };
        }
        const ents = lvl.entities;

        // Walls
        if (ents.walls !== undefined) {
          if (!Array.isArray(ents.walls) || ents.walls.length > MAX_WALLS_PER_LEVEL) {
            return { ok: false, error: `Lista "walls" inválida ou excede ${MAX_WALLS_PER_LEVEL} itens em archModel.levels[${li}].` };
          }
          for (let wi = 0; wi < ents.walls.length; wi++) {
            const w = ents.walls[wi];
            if (
              !isPlainObject(w) ||
              !isPlainObject(w.start) || !isFiniteCoord(w.start.x) || !isFiniteCoord(w.start.y) ||
              !isPlainObject(w.end) || !isFiniteCoord(w.end.x) || !isFiniteCoord(w.end.y)
            ) {
              return { ok: false, error: `Parede com coordenadas inválidas em archModel.levels[${li}].entities.walls[${wi}].` };
            }
            if (w.thickness !== undefined && (!isFiniteNum(w.thickness) || Number(w.thickness) <= 0 || Number(w.thickness) > 5)) {
              return { ok: false, error: `Espessura inválida em archModel.levels[${li}].entities.walls[${wi}].` };
            }
            if (w.height !== undefined && (!isFiniteNum(w.height) || Number(w.height) <= 0 || Number(w.height) > 50)) {
              return { ok: false, error: `Altura inválida em archModel.levels[${li}].entities.walls[${wi}].` };
            }
            if (typeof w.name === 'string') w.name = sanitizeText(w.name, 80);
            if (typeof w.label === 'string') w.label = sanitizeText(w.label, 80);
          }
        } else {
          ents.walls = [];
        }

        // Rooms
        if (ents.rooms !== undefined) {
          if (!Array.isArray(ents.rooms) || ents.rooms.length > MAX_ROOMS_PER_LEVEL) {
            return { ok: false, error: `Lista "rooms" inválida ou excede ${MAX_ROOMS_PER_LEVEL} itens em archModel.levels[${li}].` };
          }
          for (let ri = 0; ri < ents.rooms.length; ri++) {
            const r = ents.rooms[ri];
            if (!isPlainObject(r)) {
              return { ok: false, error: `Cômodo inválido em archModel.levels[${li}].entities.rooms[${ri}].` };
            }
            if (!Array.isArray(r.boundary) || r.boundary.length < 3 || r.boundary.length > 200) {
              return { ok: false, error: `Polígono "boundary" inválido em archModel.levels[${li}].entities.rooms[${ri}].` };
            }
            for (let pi = 0; pi < r.boundary.length; pi++) {
              const pt = r.boundary[pi];
              if (!isPlainObject(pt) || !isFiniteCoord(pt.x) || !isFiniteCoord(pt.y)) {
                return { ok: false, error: `Vértice inválido em archModel.levels[${li}].entities.rooms[${ri}].boundary[${pi}].` };
              }
            }
            if (r.floorArea !== undefined && (!isFiniteNum(r.floorArea) || Number(r.floorArea) < 0)) {
              return { ok: false, error: `Área inválida em archModel.levels[${li}].entities.rooms[${ri}].` };
            }
            if (r.perimeter !== undefined && (!isFiniteNum(r.perimeter) || Number(r.perimeter) < 0)) {
              return { ok: false, error: `Perímetro inválido em archModel.levels[${li}].entities.rooms[${ri}].` };
            }
            if (typeof r.name === 'string') r.name = sanitizeText(r.name, 80) || 'Ambiente';
            if (typeof r.label === 'string') r.label = sanitizeText(r.label, 80);
          }
        } else {
          ents.rooms = [];
        }

        // Openings
        if (ents.openings !== undefined) {
          if (!Array.isArray(ents.openings) || ents.openings.length > MAX_OPENINGS_PER_LEVEL) {
            return { ok: false, error: `Lista "openings" inválida ou excede ${MAX_OPENINGS_PER_LEVEL} itens em archModel.levels[${li}].` };
          }
          for (let oi = 0; oi < ents.openings.length; oi++) {
            const op = ents.openings[oi];
            if (!isPlainObject(op)) {
              return { ok: false, error: `Abertura inválida em archModel.levels[${li}].entities.openings[${oi}].` };
            }
            if (op.position !== undefined && !isFiniteCoord(op.position)) {
              return { ok: false, error: `Posição inválida em archModel.levels[${li}].entities.openings[${oi}].` };
            }
            if (op.width !== undefined && (!isFiniteNum(op.width) || Number(op.width) <= 0 || Number(op.width) > 50)) {
              return { ok: false, error: `Largura inválida em archModel.levels[${li}].entities.openings[${oi}].` };
            }
            if (op.height !== undefined && (!isFiniteNum(op.height) || Number(op.height) <= 0 || Number(op.height) > 20)) {
              return { ok: false, error: `Altura inválida em archModel.levels[${li}].entities.openings[${oi}].` };
            }
            if (op.sillHeight !== undefined && (!isFiniteNum(op.sillHeight) || Number(op.sillHeight) < 0 || Number(op.sillHeight) > 20)) {
              return { ok: false, error: `Peitoril inválido em archModel.levels[${li}].entities.openings[${oi}].` };
            }
            if (typeof op.label === 'string') op.label = sanitizeText(op.label, 80);
            if (typeof op.name === 'string') op.name = sanitizeText(op.name, 80);
          }
        } else {
          ents.openings = [];
        }

        // Furniture
        if (ents.furniture !== undefined) {
          if (!Array.isArray(ents.furniture) || ents.furniture.length > MAX_FURNITURE_PER_LEVEL) {
            return { ok: false, error: `Lista "furniture" inválida ou excede ${MAX_FURNITURE_PER_LEVEL} itens em archModel.levels[${li}].` };
          }
          for (let fi = 0; fi < ents.furniture.length; fi++) {
            const f = ents.furniture[fi];
            if (!isPlainObject(f)) {
              return { ok: false, error: `Mobiliário inválido em archModel.levels[${li}].entities.furniture[${fi}].` };
            }
            if (f.position !== undefined) {
              if (!isPlainObject(f.position) || !isFiniteCoord(f.position.x) || !isFiniteCoord(f.position.y)) {
                return { ok: false, error: `Posição inválida em archModel.levels[${li}].entities.furniture[${fi}].` };
              }
            } else if (f.x !== undefined || f.y !== undefined) {
              if (!isFiniteCoord(f.x) || !isFiniteCoord(f.y)) {
                return { ok: false, error: `Coordenadas inválidas em archModel.levels[${li}].entities.furniture[${fi}].` };
              }
            }
            if (f.dimensions !== undefined) {
              if (
                !isPlainObject(f.dimensions) ||
                !isFiniteNum(f.dimensions.w) || Number(f.dimensions.w) <= 0 || Number(f.dimensions.w) > 50 ||
                !isFiniteNum(f.dimensions.h) || Number(f.dimensions.h) <= 0 || Number(f.dimensions.h) > 50
              ) {
                return { ok: false, error: `Dimensões inválidas em archModel.levels[${li}].entities.furniture[${fi}].` };
              }
            } else if (f.w !== undefined || f.h !== undefined) {
              if (
                !isFiniteNum(f.w) || Number(f.w) <= 0 || Number(f.w) > 50 ||
                !isFiniteNum(f.h) || Number(f.h) <= 0 || Number(f.h) > 50
              ) {
                return { ok: false, error: `Dimensões inválidas em archModel.levels[${li}].entities.furniture[${fi}].` };
              }
            }
            if (f.rotation !== undefined && !isFiniteNum(f.rotation)) {
              return { ok: false, error: `Rotação inválida em archModel.levels[${li}].entities.furniture[${fi}].` };
            }
            if (f.rot !== undefined && !isFiniteNum(f.rot)) {
              return { ok: false, error: `Rotação inválida em archModel.levels[${li}].entities.furniture[${fi}].` };
            }
            if (typeof f.label === 'string') f.label = sanitizeText(f.label, 80);
            if (typeof f.name === 'string') f.name = sanitizeText(f.name, 80);
          }
        } else {
          ents.furniture = [];
        }

        // Foundations
        if (ents.foundations !== undefined) {
          if (!Array.isArray(ents.foundations) || ents.foundations.length > MAX_FOUNDATIONS_PER_LEVEL) {
            return { ok: false, error: `Lista "foundations" inválida ou excede ${MAX_FOUNDATIONS_PER_LEVEL} itens em archModel.levels[${li}].` };
          }
          for (let fi = 0; fi < ents.foundations.length; fi++) {
            const f = ents.foundations[fi];
            if (!isPlainObject(f)) {
              return { ok: false, error: `Fundação inválida em archModel.levels[${li}].entities.foundations[${fi}].` };
            }
            if (f.type !== undefined && !VALID_FOUNDATION_TYPES.has(String(f.type))) {
              return { ok: false, error: `Tipo de fundação inválido em archModel.levels[${li}].entities.foundations[${fi}].` };
            }
            const isSegment = f.type === 'bloco' || f.type === 'baldrame';
            if (isSegment) {
              if (
                !isPlainObject(f.start) || !isFiniteCoord(f.start.x) || !isFiniteCoord(f.start.y) ||
                !isPlainObject(f.end) || !isFiniteCoord(f.end.x) || !isFiniteCoord(f.end.y)
              ) {
                return { ok: false, error: `Fundação linear com coordenadas inválidas em archModel.levels[${li}].entities.foundations[${fi}].` };
              }
            } else if (f.position !== undefined) {
              if (!isPlainObject(f.position) || !isFiniteCoord(f.position.x) || !isFiniteCoord(f.position.y)) {
                return { ok: false, error: `Posição inválida na fundação archModel.levels[${li}].entities.foundations[${fi}].` };
              }
            }
            if (f.dimensions !== undefined) {
              if (
                !isPlainObject(f.dimensions) ||
                !isFiniteNum(f.dimensions.w) || Number(f.dimensions.w) <= 0 || Number(f.dimensions.w) > 10 ||
                !isFiniteNum(f.dimensions.h) || Number(f.dimensions.h) <= 0 || Number(f.dimensions.h) > 10
              ) {
                return { ok: false, error: `Dimensões inválidas na fundação archModel.levels[${li}].entities.foundations[${fi}].` };
              }
              if (f.dimensions.l !== undefined && (!isFiniteNum(f.dimensions.l) || Number(f.dimensions.l) <= 0 || Number(f.dimensions.l) > 10)) {
                return { ok: false, error: `Comprimento inválido na fundação archModel.levels[${li}].entities.foundations[${fi}].` };
              }
            }
            if (f.excavationDepth !== undefined && (!isFiniteNum(f.excavationDepth) || Number(f.excavationDepth) <= 0 || Number(f.excavationDepth) > 6)) {
              return { ok: false, error: `Profundidade de escavação inválida na fundação archModel.levels[${li}].entities.foundations[${fi}].` };
            }
            if (f.elevation !== undefined && !isFiniteCoord(f.elevation)) {
              return { ok: false, error: `Elevação inválida na fundação archModel.levels[${li}].entities.foundations[${fi}].` };
            }
            if (typeof f.label === 'string') f.label = sanitizeText(f.label, 80);
            if (typeof f.name === 'string') f.name = sanitizeText(f.name, 80);
          }
        } else {
          ents.foundations = [];
        }
      }
    }

    return { ok: true, archModel: model };
  }

  function validateFurniture(rawList) {
    if (!Array.isArray(rawList)) return { ok: true, items: null };
    if (rawList.length > MAX_FURNITURE_ITEMS) {
      return { ok: false, error: `Quantidade máxima de móveis excedida (máx. ${MAX_FURNITURE_ITEMS}).` };
    }
    const items = [];
    for (let i = 0; i < rawList.length; i++) {
      const it = rawList[i];
      if (!isPlainObject(it)) {
        return { ok: false, error: `Item de mobiliário inválido no índice ${i}.` };
      }
      const x = Number(it.x);
      const y = Number(it.y);
      const w = Number(it.w);
      const h = Number(it.h);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
        return { ok: false, error: `Dimensões/posição inválidas no móvel ${i}.` };
      }
      if (w <= 0 || w > 20 || h <= 0 || h > 20 || x < -50 || x > 100 || y < -50 || y > 100) {
        return { ok: false, error: `Coordenadas fora dos limites permitidos no móvel ${i}.` };
      }
      const rotRaw = Number(it.rot || 0);
      const rot = Number.isFinite(rotRaw) ? ((Math.round(rotRaw) % 360) + 360) % 360 : 0;
      items.push({
        id: sanitizeText(it.id || `furn_${i + 1}`, 64) || `furn_${i + 1}`,
        type: sanitizeText(it.type || 'custom', 48) || 'custom',
        label: sanitizeText(it.label || 'Móvel', 80) || 'Móvel',
        room: sanitizeText(it.room || '', 48),
        x,
        y,
        w,
        h,
        rot,
      });
    }
    return { ok: true, items };
  }

  function validatePalette(rawPalette) {
    const out = {};
    if (!isPlainObject(rawPalette)) return out;
    for (const k of VALID_PALETTE_KEYS) {
      const val = rawPalette[k];
      if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        out[k] = val.trim().toLowerCase();
      }
    }
    return out;
  }

  function validateProjectPayload(rawInput, options) {
    const opts = options || {};
    const maxBytes = typeof opts.maxBytes === 'number' ? opts.maxBytes : MAX_IMPORT_BYTES;

    let parsed;
    if (typeof rawInput === 'string') {
      if (opts.fileSizeBytes && opts.fileSizeBytes > maxBytes) {
        return { ok: false, error: `Arquivo excede o limite máximo de ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.` };
      }
      const bytes = byteLength(rawInput);
      if (bytes === 0) {
        return { ok: false, error: 'Arquivo JSON vazio.' };
      }
      if (bytes > maxBytes) {
        return { ok: false, error: `Conteúdo excede o limite máximo de ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.` };
      }
      try {
        parsed = JSON.parse(rawInput);
      } catch (err) {
        return { ok: false, error: 'JSON malformado: ' + (err && err.message ? err.message : 'erro de sintaxe') };
      }
    } else if (isPlainObject(rawInput)) {
      parsed = rawInput;
    } else {
      return { ok: false, error: 'Formato de projeto inválido (esperado objeto JSON).' };
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, error: 'Raiz do projeto deve ser um objeto JSON.' };
    }

    const structCheck = inspectStructure(parsed, 0);
    if (!structCheck.ok) {
      return structCheck;
    }

    // Suporta formato v2 (envelope com data) ou formato v14 / template direto
    const isV2 = parsed.schemaVersion === '2.0.0' && isPlainObject(parsed.data);
    const body = isV2 ? parsed.data : parsed;

    const versionStr = String(parsed.schemaVersion || parsed.version || '');
    const looksLikeProject =
      isV2 ||
      versionStr.startsWith('casa-container') ||
      body.projectMode === 'free_cad' ||
      isPlainObject(body.config) ||
      isPlainObject(body.archModel) ||
      Array.isArray(body.furniture);

    if (!looksLikeProject) {
      return { ok: false, error: 'Arquivo JSON não corresponde a um projeto válido do Arquiteto Virtual AI.' };
    }

    const isFreeCad = body.projectMode === 'free_cad';

    const comprasCheck = validateCompras(body.compras);
    if (!comprasCheck.ok) return comprasCheck;

    const rawName = isV2 ? parsed.name : (parsed.name || 'Projeto Importado');
    const safeName = sanitizeText(rawName, MAX_NAME_LEN) || 'Projeto Importado';

    const rawSystem = isV2 ? parsed.constructionSystem : (body.constructionSystem || 'container_steel_frame');
    const constructionSystem = VALID_CONSTRUCTION_SYSTEMS.has(rawSystem) ? rawSystem : 'container_steel_frame';

    const bo = isPlainObject(body.budgetOptions) ? body.budgetOptions : {};

    let projectData;
    if (isFreeCad) {
      const archCheck = validateArchModel(body.archModel);
      if (!archCheck.ok) return archCheck;

      projectData = {
        projectMode: 'free_cad',
        archModel: archCheck.archModel,
        nightMode: Boolean(body.nightMode),
        solarHour: clampFinite(body.solarHour, 6, 18, 10.5),
        northDeg: clampFinite(body.northDeg, 0, 345, 25),
        palette: validatePalette(body.palette),
        finishLevel: VALID_FINISH_LEVELS.has(body.finishLevel) ? body.finishLevel : 'medio',
        budgetOptions: {
          includeSite: bo.includeSite !== undefined ? Boolean(bo.includeSite) : true,
          includeFurniture: bo.includeFurniture !== undefined ? Boolean(bo.includeFurniture) : true,
          includeLabor: bo.includeLabor !== undefined ? Boolean(bo.includeLabor) : true,
        },
        customPrices: validateNumericMap(body.customPrices, 0, 10000000),
        actualSpent: validateNumericMap(body.actualSpent, 0, 100000000),
        stageStatus: validateStageStatus(body.stageStatus),
        monthlyBudget: clampFinite(body.monthlyBudget, 1000, 10000000, 15000),
        compras: comprasCheck.compras,
      };
    } else {
      if (body.config !== undefined && !isPlainObject(body.config)) {
        return { ok: false, error: 'Campo "config" deve ser um objeto válido.' };
      }

      const CasaDataRef = opts.CasaData || root.CasaData;
      const defaultCfg = CasaDataRef && CasaDataRef.DEFAULT_CONFIG ? CasaDataRef.DEFAULT_CONFIG : {};
      const rawCfg = isPlainObject(body.config) ? body.config : {};
      const candidateCfg = Object.assign({}, defaultCfg);
      for (const k of Object.keys(defaultCfg)) {
        if (rawCfg[k] !== undefined) {
          const n = Number(rawCfg[k]);
          if (!Number.isFinite(n) || n <= 0 || n > 20) {
            return { ok: false, error: `Parâmetro geométrico inválido em config.${k}.` };
          }
          candidateCfg[k] = n;
        }
      }
      const safeConfig = CasaDataRef && typeof CasaDataRef.clampConfig === 'function'
        ? CasaDataRef.clampConfig(candidateCfg)
        : candidateCfg;

      const furnCheck = validateFurniture(body.furniture);
      if (!furnCheck.ok) return furnCheck;

      const safeBudgetOptions = {
        includeWalls: bo.includeWalls !== undefined ? Boolean(bo.includeWalls) : true,
        includeGarage: bo.includeGarage !== undefined ? Boolean(bo.includeGarage) : true,
        includeLabor: bo.includeLabor !== undefined ? Boolean(bo.includeLabor) : true,
        includeFurniture: bo.includeFurniture !== undefined ? Boolean(bo.includeFurniture) : true,
        includeAutomation: bo.includeAutomation !== undefined ? Boolean(bo.includeAutomation) : true,
      };

      projectData = {
        config: safeConfig,
        soilType: VALID_SOIL_TYPES.has(body.soilType) ? body.soilType : 'medio',
        floorSystem: VALID_FLOOR_SYSTEMS.has(body.floorSystem) ? body.floorSystem : 'painel_wall',
        finishLevel: VALID_FINISH_LEVELS.has(body.finishLevel) ? body.finishLevel : 'medio',
        budgetOptions: safeBudgetOptions,
        customPrices: validateNumericMap(body.customPrices, 0, 10000000),
        priceBaseVersion: sanitizeText(body.priceBaseVersion || 'mt-2026-09c', 32) || 'mt-2026-09c',
        customFurniture: Boolean(body.customFurniture && furnCheck.items),
        furniture: furnCheck.items,
        stageStatus: validateStageStatus(body.stageStatus),
        actualSpent: validateNumericMap(body.actualSpent, 0, 100000000),
        monthlyBudget: clampFinite(body.monthlyBudget, 1000, 10000000, 15000),
        solarHour: clampFinite(body.solarHour, 6, 18, 10.5),
        northDeg: clampFinite(body.northDeg, 0, 345, 0),
        constructionStage: Math.round(clampFinite(body.constructionStage, 1, 10, 10)),
        nightMode: Boolean(body.nightMode),
        palette: validatePalette(body.palette),
        projectMode: 'parametric_v14',
        archModel: null,
        compras: comprasCheck.compras,
      };
    }

    return {
      ok: true,
      project: {
        schemaVersion: '2.0.0',
        name: safeName,
        constructionSystem,
        data: projectData,
      },
    };
  }

  const api = {
    MAX_IMPORT_BYTES,
    MAX_JSON_DEPTH,
    MAX_FURNITURE_ITEMS,
    MAX_KEYS_PER_MAP,
    MAX_NAME_LEN,
    MAX_WALLS_PER_LEVEL,
    MAX_ROOMS_PER_LEVEL,
    MAX_OPENINGS_PER_LEVEL,
    MAX_FURNITURE_PER_LEVEL,
    escapeHtml,
    sanitizeText,
    isPlainObject,
    inspectStructure,
    validateStageStatus,
    validateCompras,
    validateArchModel,
    validateProjectPayload,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaSecurity = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
