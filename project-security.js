/**
 * Camada de Segurança e Validação de Dados de Projeto (XSS, Schema, Limites, Prototype Pollution)
 * Compatível com Browser (window.CasaSecurity) e Node.js (module.exports).
 */
(function (root) {
  'use strict';

  const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
  const MAX_JSON_DEPTH = 12;
  const MAX_FURNITURE_ITEMS = 300;
  const MAX_KEYS_PER_MAP = 200;
  const MAX_NAME_LEN = 120;

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_SOIL_TYPES = new Set(['fraco', 'medio', 'firme']);
  const VALID_FLOOR_SYSTEMS = new Set(['painel_wall', 'steel_deck', 'radier']);
  const VALID_FINISH_LEVELS = new Set(['economico', 'medio', 'alto']);
  const VALID_PALETTE_KEYS = new Set(['container', 'telhado', 'estrutura', 'gesso', 'paredeSF', 'piso']);
  const VALID_CONSTRUCTION_SYSTEMS = new Set(['container_steel_frame', 'alvenaria', 'steel_frame', 'container']);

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
    for (let i = 0; i < Math.min(keys.length, 30); i++) {
      const k = sanitizeText(keys[i], 16);
      if (!k || FORBIDDEN_KEYS.has(k)) continue;
      const v = raw[keys[i]];
      if (typeof v === 'boolean' || v === 'done' || v === 'doing' || v === 'todo') {
        out[k] = v;
      }
    }
    return out;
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
      isPlainObject(body.config) ||
      isPlainObject(body.archModel) ||
      Array.isArray(body.furniture);

    if (!looksLikeProject) {
      return { ok: false, error: 'Arquivo JSON não corresponde a um projeto válido do Arquiteto Virtual AI.' };
    }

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

    const bo = isPlainObject(body.budgetOptions) ? body.budgetOptions : {};
    const safeBudgetOptions = {
      includeWalls: bo.includeWalls !== undefined ? Boolean(bo.includeWalls) : true,
      includeGarage: bo.includeGarage !== undefined ? Boolean(bo.includeGarage) : true,
      includeLabor: bo.includeLabor !== undefined ? Boolean(bo.includeLabor) : true,
      includeFurniture: bo.includeFurniture !== undefined ? Boolean(bo.includeFurniture) : true,
      includeAutomation: bo.includeAutomation !== undefined ? Boolean(bo.includeAutomation) : true,
    };

    const rawName = isV2 ? parsed.name : (parsed.name || 'Projeto Importado');
    const safeName = sanitizeText(rawName, MAX_NAME_LEN) || 'Projeto Importado';

    const rawSystem = isV2 ? parsed.constructionSystem : (body.constructionSystem || 'container_steel_frame');
    const constructionSystem = VALID_CONSTRUCTION_SYSTEMS.has(rawSystem) ? rawSystem : 'container_steel_frame';

    const projectData = {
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
      projectMode: body.projectMode === 'free_cad' ? 'free_cad' : 'parametric_v14',
      archModel: body.projectMode === 'free_cad' && isPlainObject(body.archModel) ? body.archModel : null,
    };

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
    MAX_NAME_LEN,
    escapeHtml,
    sanitizeText,
    isPlainObject,
    inspectStructure,
    validateProjectPayload,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaSecurity = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
