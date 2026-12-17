/**
 * Modelo Arquitetônico Genérico (Fase P2) + Adaptador de Compatibilidade Casa Container v14
 * Fonte única de verdade para 2D, 3D e quantitativos futuros.
 * Puro em JS (compatível com Browser e Node.js).
 */
(function (root) {
  'use strict';

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function wallLength(wall) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    return Math.hypot(dx, dy);
  }

  function computePolygonMetrics(boundary) {
    if (!Array.isArray(boundary) || boundary.length < 3) {
      return { floorArea: 0, perimeter: 0 };
    }
    let area2 = 0;
    let perimeter = 0;
    for (let i = 0; i < boundary.length; i++) {
      const a = boundary[i];
      const b = boundary[(i + 1) % boundary.length];
      area2 += a.x * b.y - b.x * a.y;
      perimeter += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return {
      floorArea: round2(Math.abs(area2) / 2),
      perimeter: round2(perimeter),
    };
  }

  function createLevel(opts) {
    const o = opts || {};
    return {
      id: o.id || makeId('lvl'),
      name: String(o.name || 'Térreo'),
      elevation: Number.isFinite(Number(o.elevation)) ? Number(o.elevation) : 0,
      height: Number.isFinite(Number(o.height)) && Number(o.height) > 0 ? Number(o.height) : 2.9,
      type: typeof o.type === 'string' && o.type.trim() ? o.type.trim() : 'architectural',
      reference: typeof o.reference === 'string' && o.reference.trim() ? o.reference.trim() : null,
      visible: o.visible !== false,
      order: Number.isFinite(Number(o.order)) ? Number(o.order) : 0,
      entities: {
        walls: Array.isArray(o.walls) ? o.walls : [],
        rooms: Array.isArray(o.rooms) ? o.rooms : [],
        openings: Array.isArray(o.openings) ? o.openings : [],
        furniture: Array.isArray(o.furniture) ? o.furniture : [],
        foundations: Array.isArray(o.foundations) ? o.foundations : [],
      },
    };
  }

  function createGenericProject(opts) {
    const o = opts || {};
    const levels = Array.isArray(o.levels) && o.levels.length > 0
      ? o.levels
      : [createLevel({ id: 'lvl_terreo', name: 'Térreo', elevation: 0, height: 2.9 })];
    const vdApi = typeof globalThis !== 'undefined' ? globalThis.CasaVerticalDatum : null;
    const verticalDatum = vdApi && typeof vdApi.normalizeVerticalDatum === 'function'
      ? vdApi.normalizeVerticalDatum(o.verticalDatum, { npa: levels[0] ? levels[0].elevation : 0 })
      : (o.verticalDatum || null);

    return {
      id: o.id || makeId('arch'),
      name: String(o.name || 'Edificação Genérica'),
      schemaVersion: '2.0.0',
      units: o.units === 'cm' ? 'cm' : 'm',
      levels,
      verticalDatum,
      site: o.site ? createSite(o.site) : null,
      metadata: Object.assign({
        projectMode: 'free_cad',
        constructionSystem: 'alvenaria',
        createdAt: new Date().toISOString(),
      }, o.metadata || {}),
    };
  }

  function getLevel(project, levelId) {
    if (!project || !Array.isArray(project.levels)) return null;
    if (!levelId) return project.levels[0] || null;
    return project.levels.find((l) => l.id === levelId) || null;
  }

  function createWall(input) {
    const i = input || {};
    if (!i.start || !i.end) throw new Error('Parede exige pontos start e end.');
    const sx = Number(i.start.x), sy = Number(i.start.y);
    const ex = Number(i.end.x), ey = Number(i.end.y);
    if (![sx, sy, ex, ey].every(Number.isFinite)) throw new Error('Coordenadas inválidas na parede.');
    if (Math.hypot(ex - sx, ey - sy) < 0.05) throw new Error('Comprimento mínimo da parede é 0,05 m.');

    const thickness = Number(i.thickness) > 0 ? Number(i.thickness) : 0.15;
    const height = Number(i.height) > 0 ? Number(i.height) : 2.9;
    const rawAlign = String(i.alignment || 'center').toLowerCase();
    const alignment = (rawAlign === 'interior' || rawAlign === 'exterior') ? rawAlign : 'center';
    const elevation = Number.isFinite(Number(i.elevation)) ? round3(Number(i.elevation)) : 0;

    return {
      id: i.id || makeId('wall'),
      start: { x: round3(sx), y: round3(sy) },
      end: { x: round3(ex), y: round3(ey) },
      thickness: round3(thickness),
      height: round2(height),
      elevation,
      alignment,
      constructionSystemId: String(i.constructionSystemId || 'alvenaria'),
      materialId: String(i.materialId || 'reboco_branco'),
      finishInteriorId: i.finishInteriorId ? String(i.finishInteriorId) : null,
      finishExteriorId: i.finishExteriorId ? String(i.finishExteriorId) : null,
      structural: i.structural && typeof i.structural === 'object'
        ? {
            loadBearing: Boolean(i.structural.loadBearing),
            insulationType: i.structural.insulationType ? String(i.structural.insulationType) : null,
          }
        : { loadBearing: false, insulationType: null },
      assemblyId: i.assemblyId ? String(i.assemblyId) : null,
      assemblyParams: i.assemblyParams && typeof i.assemblyParams === 'object'
        ? JSON.parse(JSON.stringify(i.assemblyParams))
        : null,
    };
  }

  function addWall(project, levelId, wallInput) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    const wall = createWall(wallInput);
    lvl.entities.walls.push(wall);
    return wall;
  }

  function validateOpeningPlacement(level, opening, excludeId) {
    if (!level || !opening) return { ok: false, error: 'Dados de abertura ausentes.' };
    const hostWall = level.entities.walls.find((w) => w.id === opening.hostWallId);
    if (!hostWall) return { ok: false, error: `Parede hospedeira não encontrada: ${opening.hostWallId}` };
    const len = wallLength(hostWall);
    const half = (Number(opening.width) || 0.8) / 2;
    const pos = Number(opening.position);
    if (Number(opening.width) <= 0 || Number(opening.width) > len + 1e-6) {
      return { ok: false, error: 'Abertura excede o comprimento da parede hospedeira.' };
    }
    if (pos - half < -0.01 || pos + half > len + 0.01) {
      return { ok: false, error: 'Abertura fora dos limites da parede hospedeira.' };
    }
    if (Number(opening.sillHeight || 0) + Number(opening.height || 0) > Number(hostWall.height || 2.9) + 0.01) {
      return { ok: false, error: 'Altura + peitoril excede a altura da parede.' };
    }
    for (const other of level.entities.openings || []) {
      if (excludeId && other.id === excludeId) continue;
      if (other.hostWallId !== opening.hostWallId) continue;
      const minGap = half + (Number(other.width) || 0.8) / 2 - 0.01;
      if (Math.abs(pos - Number(other.position)) < minGap) {
        return { ok: false, error: `Colisão com abertura existente (${other.label || other.id}).` };
      }
    }
    return { ok: true };
  }

  function createOpening(input, level) {
    const i = input || {};
    const type = i.type === 'window' ? 'window' : 'door';
    const hostWallId = String(i.hostWallId || '');
    if (!hostWallId) throw new Error('Abertura exige hostWallId.');
    const hostWall = level ? level.entities.walls.find((w) => w.id === hostWallId) : null;
    if (level && !hostWall) throw new Error(`Parede hospedeira não encontrada: ${hostWallId}`);

    const width = Number(i.width) > 0 ? Number(i.width) : (type === 'door' ? 0.80 : 1.20);
    const height = Number(i.height) > 0 ? Number(i.height) : (type === 'door' ? 2.10 : 1.10);
    const sillHeight = Number.isFinite(Number(i.sillHeight)) ? Math.max(0, Number(i.sillHeight)) : (type === 'door' ? 0 : 1.00);
    let position = Number(i.position);
    if (!Number.isFinite(position)) position = hostWall ? wallLength(hostWall) / 2 : 0.5;
    if (hostWall && !i.strictBounds) {
      const len = wallLength(hostWall);
      if (width <= len) {
        position = Math.max(width / 2, Math.min(len - width / 2, position));
      }
    }

    const op = {
      id: i.id || makeId(type === 'door' ? 'door' : 'win'),
      type,
      openingStyle: i.openingStyle ? String(i.openingStyle) : (type === 'door' ? 'swing' : 'fixed'),
      swingDir: i.swingDir ? String(i.swingDir) : null,
      position: round2(position),
      width: round2(width),
      height: round2(height),
      sillHeight: round2(sillHeight),
      hostWallId,
      label: i.label ? String(i.label) : (type === 'door' ? 'Porta' : 'Janela'),
    };

    if (level && i.validatePlacement) {
      const check = validateOpeningPlacement(level, op, i.id);
      if (!check.ok) throw new Error(check.error);
    }
    return op;
  }

  function addOpening(project, levelId, openingInput) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    const opening = createOpening(openingInput, lvl);
    lvl.entities.openings.push(opening);
    return opening;
  }

  function createRoom(input) {
    const i = input || {};
    if (!Array.isArray(i.boundary) || i.boundary.length < 3) {
      throw new Error('Cômodo exige boundary com ao menos 3 vértices.');
    }
    const boundary = i.boundary.map((pt) => {
      const x = Number(pt.x), y = Number(pt.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Vértice inválido no boundary do cômodo.');
      return { x: round2(x), y: round2(y) };
    });
    const metrics = computePolygonMetrics(boundary);
    return {
      id: i.id || makeId('room'),
      name: String(i.name || 'Ambiente'),
      boundary,
      floorArea: Number.isFinite(Number(i.floorArea)) ? round2(i.floorArea) : metrics.floorArea,
      perimeter: Number.isFinite(Number(i.perimeter)) ? round2(i.perimeter) : metrics.perimeter,
      floorMaterialId: String(i.floorMaterialId || 'porcelanato_padrao'),
      wallMaterialId: i.wallMaterialId ? String(i.wallMaterialId) : null,
      ceilingMaterialId: i.ceilingMaterialId ? String(i.ceilingMaterialId) : null,
    };
  }

  function addRoom(project, levelId, roomInput) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    const room = createRoom(roomInput);
    lvl.entities.rooms.push(room);
    return room;
  }

  function createFurniture(input) {
    const i = input || {};
    const pos = i.position || { x: Number(i.x) || 0, y: Number(i.y) || 0 };
    const dims = i.dimensions || { w: Number(i.w) || 0.8, h: Number(i.h) || 0.8 };
    return {
      id: i.id || makeId('furn'),
      type: String(i.type || 'custom'),
      label: String(i.label || 'Móvel'),
      roomId: i.roomId ? String(i.roomId) : null,
      position: { x: round2(pos.x), y: round2(pos.y) },
      rotation: Number.isFinite(Number(i.rotation ?? i.rot)) ? ((Math.round(Number(i.rotation ?? i.rot)) % 360) + 360) % 360 : 0,
      dimensions: { w: round2(Math.max(0.1, dims.w)), h: round2(Math.max(0.1, dims.h)) },
      modelId: String(i.modelId || i.type || 'generic_box'),
    };
  }

  function addFurniture(project, levelId, furnInput) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    const furn = createFurniture(furnInput);
    lvl.entities.furniture.push(furn);
    return furn;
  }

  // ==================== FUNDAÇÕES (Fase 2 — Motor Paramétrico) ====================
  function resolveFoundationGeometry(ref) {
    if (ref) return ref;
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.CasaFoundationGeometry) return g.CasaFoundationGeometry;
    if (typeof require === 'function') {
      try { return require('./geometry/foundation-geometry.js'); } catch (_) { return null; }
    }
    return null;
  }

  function createFoundation(input, FoundationGeometryRef) {
    const FG = resolveFoundationGeometry(FoundationGeometryRef);
    if (!FG || typeof FG.createFoundation !== 'function') {
      throw new Error('CasaFoundationGeometry indisponível para criar fundações.');
    }
    return FG.createFoundation(input);
  }

  function addFoundation(project, levelId, foundationInput, FoundationGeometryRef) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    if (!lvl.entities.foundations) lvl.entities.foundations = [];
    const f = createFoundation(foundationInput, FoundationGeometryRef);
    lvl.entities.foundations.push(f);
    return f;
  }

  function addFoundations(project, levelId, foundationInputs, FoundationGeometryRef) {
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    if (!lvl.entities.foundations) lvl.entities.foundations = [];
    const created = [];
    for (const input of (foundationInputs || [])) {
      created.push(addFoundation(project, lvl.id, input, FoundationGeometryRef));
    }
    return created;
  }

  function removeFoundation(project, levelId, foundationId) {
    const lvl = getLevel(project, levelId);
    if (!lvl) return null;
    const arr = lvl.entities.foundations || [];
    const idx = arr.findIndex((f) => f.id === foundationId);
    if (idx < 0) return null;
    const [removed] = arr.splice(idx, 1);
    return removed;
  }

  /**
   * Gera fundações paramétricas a partir das paredes do nível (sapatas + vigas baldrame).
   */
  function generateFoundationsFromWalls(project, levelId, opts, FoundationGeometryRef) {
    const FG = resolveFoundationGeometry(FoundationGeometryRef);
    if (!FG || typeof FG.generateFoundationsFromWalls !== 'function') {
      throw new Error('CasaFoundationGeometry indisponível para gerar fundações.');
    }
    const lvl = getLevel(project, levelId);
    if (!lvl) throw new Error('Pavimento não encontrado.');
    const isContainer = project && project.metadata && project.metadata.constructionSystem === 'container';
    const resolvedOpts = Object.assign({ addBeams: !isContainer }, opts || {});
    const inputs = FG.generateFoundationsFromWalls(lvl, resolvedOpts);
    return addFoundations(project, lvl.id, inputs, FoundationGeometryRef);
  }

  /**
   * Converte a lista legada de sapatas da v14 (CasaData.computeFootings) em
   * entidades de fundação persistentes do ArchModel. Compatibilidade v14.
   */
  function foundationsFromLegacyFootings(footings, options, FoundationGeometryRef) {
    const FG = resolveFoundationGeometry(FoundationGeometryRef);
    if (!FG || typeof FG.createFoundation !== 'function') {
      throw new Error('CasaFoundationGeometry indisponível para converter fundações legadas.');
    }
    const opts = options || {};
    const list = (footings && Array.isArray(footings.list)) ? footings.list : [];
    const out = [];
    for (const f of list) {
      const x = Number.isFinite(Number(f.x)) ? Number(f.x) : Number(f.lotX);
      const y = Number.isFinite(Number(f.y)) ? Number(f.y) : Number(f.lotY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      out.push(FG.createFoundation({
        id: `fnd_${f.id}`,
        type: FG.FOUNDATION_TYPES.SAPATA,
        label: `Sapata ${f.id}`,
        position: { x, y },
        dimensions: { w: Number(f.b) || 0.85, l: Number(f.l) || 0.85, h: Number(f.h) || 0.40 },
        excavationDepth: Number(f.depth) || 1.20,
        rebarKg: Number(f.rebarKg) || 0,
        rebarSpec: String(f.rebarSpec || ''),
        reference: 'foundation_base',
        systemId: 'fundacao',
      }));
    }
    return out;
  }

  function getProjectSummary(project) {
    let totalFloorArea = 0;
    let totalPerimeter = 0;
    let wallsCount = 0;
    let roomsCount = 0;
    let openingsCount = 0;
    let furnitureCount = 0;
    let foundationsCount = 0;

    for (const lvl of project.levels || []) {
      const e = lvl.entities;
      wallsCount += e.walls.length;
      roomsCount += e.rooms.length;
      openingsCount += e.openings.length;
      furnitureCount += e.furniture.length;
      foundationsCount += (e.foundations || []).length;
      for (const r of e.rooms) {
        totalFloorArea += Number(r.floorArea) || 0;
        totalPerimeter += Number(r.perimeter) || 0;
      }
    }

    return {
      totalFloorArea: round2(totalFloorArea),
      totalPerimeter: round2(totalPerimeter),
      wallsCount,
      roomsCount,
      openingsCount,
      furnitureCount,
      foundationsCount,
    };
  }

  function validateArchitecturalProject(project) {
    const errors = [];
    if (!project || !project.id || !Array.isArray(project.levels) || project.levels.length === 0) {
      return { ok: false, errors: ['Projeto sem identificador ou sem pavimentos.'] };
    }
    for (const lvl of project.levels) {
      const wallIds = new Set(lvl.entities.walls.map((w) => w.id));
      for (const op of lvl.entities.openings) {
        if (!wallIds.has(op.hostWallId)) {
          errors.push(`Abertura ${op.id} referencia parede inexistente ${op.hostWallId}.`);
        }
      }
      for (const r of lvl.entities.rooms) {
        if (!Array.isArray(r.boundary) || r.boundary.length < 3) {
          errors.push(`Cômodo ${r.id} possui polígono inválido.`);
        }
      }
      for (const f of lvl.entities.foundations || []) {
        const FG = resolveFoundationGeometry();
        const check = FG && typeof FG.validateFoundation === 'function' ? FG.validateFoundation(f) : { ok: true };
        if (!check.ok) {
          errors.push(`Fundação ${f.id} inválida: ${check.error}`);
        }
      }
    }
    return { ok: errors.length === 0, errors };
  }

  // ==================== ADAPTADOR LEGADO V14 -> ARCH MODEL ====================
  function distPointToSegment(px, py, wall) {
    const vx = wall.end.x - wall.start.x;
    const vy = wall.end.y - wall.start.y;
    const len2 = vx * vx + vy * vy;
    if (len2 === 0) return { dist: Math.hypot(px - wall.start.x, py - wall.start.y), pos: 0 };
    const t = Math.max(0, Math.min(1, ((px - wall.start.x) * vx + (py - wall.start.y) * vy) / len2));
    const projX = wall.start.x + t * vx;
    const projY = wall.start.y + t * vy;
    return { dist: Math.hypot(px - projX, py - projY), pos: t * Math.sqrt(len2) };
  }

  function findNearestWall(px, py, walls) {
    let best = null;
    for (const w of walls) {
      const res = distPointToSegment(px, py, w);
      if (!best || res.dist < best.dist) {
        best = { wall: w, dist: res.dist, pos: res.pos };
      }
    }
    return best;
  }

  function findBestHostWall(cx, cy, orientation, openWidth, walls) {
    const targetIsH = orientation === 'horizontal';
    const targetIsV = orientation === 'vertical';
    let best = null;

    for (const w of walls) {
      const vx = w.end.x - w.start.x;
      const vy = w.end.y - w.start.y;
      const wLen = Math.hypot(vx, vy);
      if (wLen < 1e-4) continue;
      const isH = Math.abs(vx) >= Math.abs(vy);
      if (targetIsH && !isH) continue;
      if (targetIsV && isH) continue;
      if (Number(openWidth) > wLen + 0.02) continue;

      const res = distPointToSegment(cx, cy, w);
      if (res.dist > 0.25) continue;
      if (!best || res.dist < best.dist) {
        best = { wall: w, dist: res.dist, pos: res.pos };
      }
    }
    return best || findNearestWall(cx, cy, walls);
  }

  function normalizeLegacyOpeningStyle(rawType) {
    const t = String(rawType || 'swing').toLowerCase();
    if (t.includes('sliding')) return 'sliding';
    if (t === 'pocket') return 'pocket';
    if (t === 'open_pass') return 'open_pass';
    if (t === 'wood_panel') return 'swing';
    return 'swing';
  }

  function fromLegacyV14(layout, options) {
    if (!layout || !layout.bounds) throw new Error('Layout v14 inválido para conversão.');
    const opts = options || {};
    const b = layout.bounds;
    const C = layout.constants || { CONTAINER_H: 2.90, OUTER_WALL: 0.10, INNER_WALL: 0.08 };
    const pal = opts.palette || {};

    const project = createGenericProject({
      id: opts.projectId || 'arch_v14_casa_container',
      name: opts.name || 'Casa Container 40ft HC + Steel Frame (v14)',
      metadata: {
        projectMode: 'parametric_v14',
        constructionSystem: 'container_steel_frame',
        legacyConfig: layout.config,
        legacySummary: layout.summary,
        palette: pal,
      },
    });

    const lvl = project.levels[0];
    lvl.elevation = 0.50;
    lvl.height = C.CONTAINER_H || 2.90;

    // 1. Paredes externas dos dois containers (eixos reais: meia espessura 0,05 m para dentro do casco)
    //    e módulo central Steel Frame + Recepção
    const halfOuter = (C.OUTER_WALL || 0.10) / 2;
    const contLen = C.CONTAINER_LEN || 12.19;
    const lOutX = round3(b.leftX0 + halfOuter);
    const lInX = round3(b.leftX1 - halfOuter);
    const rInX = round3(b.rightX0 + halfOuter);
    const rOutX = round3(b.rightX1 - halfOuter);
    const backY = round3(halfOuter);
    const frontY = round3(contLen - halfOuter);
    const recepY0 = b.recepY0 || b.steelY1 || contLen;
    const recepY1 = b.recepY1 || round3(recepY0 + (C.RECEP_LEN || 1.0));

    const outerWalls = [
      { id: 'w_left_out', start: { x: lOutX, y: backY }, end: { x: lOutX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_in', start: { x: lInX, y: backY }, end: { x: lInX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_back', start: { x: lOutX, y: backY }, end: { x: lInX, y: backY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_front', start: { x: lOutX, y: frontY }, end: { x: lInX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },

      { id: 'w_right_in', start: { x: rInX, y: backY }, end: { x: rInX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_out', start: { x: rOutX, y: backY }, end: { x: rOutX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_back', start: { x: rInX, y: backY }, end: { x: rOutX, y: backY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_front', start: { x: rInX, y: frontY }, end: { x: rOutX, y: frontY }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },

      { id: 'w_sf_back', start: { x: b.midX0, y: b.steelY0 }, end: { x: b.midX1, y: b.steelY0 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_divisoria', start: { x: b.midX0, y: b.salaSplitY }, end: { x: b.midX1, y: b.salaSplitY }, thickness: C.INNER_WALL || 0.08, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_recep_div', start: { x: b.midX0, y: recepY0 }, end: { x: b.midX1, y: recepY0 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_recep_left', start: { x: b.midX0, y: recepY0 }, end: { x: b.midX0, y: recepY1 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_recep_right', start: { x: b.midX1, y: recepY0 }, end: { x: b.midX1, y: recepY1 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_front', start: { x: b.midX0, y: recepY1 }, end: { x: b.midX1, y: recepY1 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
    ];
    for (const w of outerWalls) addWall(project, lvl.id, w);

    // 2. Divisórias internas: converter retângulo {x0, y0, x1, y1} para eixo real (sem diagonais)
    for (let idx = 0; idx < (layout.interiorWalls || []).length; idx++) {
      const iw = layout.interiorWalls[idx];
      const isFirstDrywall = idx === 0;
      const spanX = Math.abs(iw.x1 - iw.x0);
      const spanY = Math.abs(iw.y1 - iw.y0);
      const isHorizontal = spanX >= spanY;
      const start = isHorizontal
        ? { x: round3(Math.min(iw.x0, iw.x1)), y: round3((iw.y0 + iw.y1) / 2) }
        : { x: round3((iw.x0 + iw.x1) / 2), y: round3(Math.min(iw.y0, iw.y1)) };
      const end = isHorizontal
        ? { x: round3(Math.max(iw.x0, iw.x1)), y: round3((iw.y0 + iw.y1) / 2) }
        : { x: round3((iw.x0 + iw.x1) / 2), y: round3(Math.max(iw.y0, iw.y1)) };
      const thick = iw.thickness || round3(Math.max(0.05, isHorizontal ? spanY : spanX)) || C.INNER_WALL;
      addWall(project, lvl.id, {
        id: iw.id || `w_int_${idx + 1}`,
        start,
        end,
        thickness: thick,
        height: C.CONTAINER_H || 2.90,
        constructionSystemId: 'drywall',
        materialId: iw.role === 'partition_glass_half' ? 'drywall_vidro' : (pal.gesso || 'drywall_branco'),
        assemblyId: isFirstDrywall ? 'wall-drywall-standard' : null,
        assemblyParams: isFirstDrywall
          ? { studProfileMm: 48, studSpacingM: 0.60, boardThicknessMm: 12.5, layersPerSide: 1, boardType: 'st', includeInsulation: true }
          : null,
      });
    }

    // Divisória de vidro do box no Banheiro Suíte (hospeda d_box_cabine sem mismatch)
    if (Number.isFinite(b.wetSplitX) && Number.isFinite(b.boxY0) && Number.isFinite(b.boxY1)) {
      addWall(project, lvl.id, {
        id: 'w_box_glass',
        start: { x: round3(b.wetSplitX), y: round3(b.boxY0) },
        end: { x: round3(b.wetSplitX), y: round3(b.boxY1) },
        thickness: 0.06,
        height: 2.10,
        constructionSystemId: 'drywall',
        materialId: 'vidro_box',
      });
    }

    // 3. Cômodos (todos os 14 ambientes preservando áreas exatas)
    const EXTERNAL_ROOM_IDS = new Set(['patio', 'pergola', 'varanda']);
    for (const r of layout.rooms || []) {
      const isExternal = EXTERNAL_ROOM_IDS.has(r.id) || r.floor === 'deck' || r.floor === 'pergola' || r.floor === 'grass';
      const roomObj = addRoom(project, lvl.id, {
        id: r.id,
        name: r.name,
        boundary: [
          { x: r.x0, y: r.y0 },
          { x: r.x1, y: r.y0 },
          { x: r.x1, y: r.y1 },
          { x: r.x0, y: r.y1 },
        ],
        floorArea: r.grossArea,
        floorMaterialId: r.floor || 'porcelanato',
      });
      roomObj.isExternal = isExternal;
    }

    // 4. Portas e janelas vinculadas às paredes hospedeiras compatíveis em orientação e limites
    for (const d of layout.doors || []) {
      const spanX0 = d.doorX0 !== undefined ? d.doorX0 : d.x0;
      const spanX1 = d.doorX1 !== undefined ? d.doorX1 : d.x1;
      const cx = d.x !== undefined ? d.x : (spanX0 + spanX1) / 2;
      const cy = d.y !== undefined ? d.y : (d.y0 + d.y1) / 2;
      const width = d.w || Math.max(Math.abs((spanX1 || 0) - (spanX0 || 0)), Math.abs((d.y1 || 0) - (d.y0 || 0)), 0.8);
      const orient = d.orientation || (d.y !== undefined ? 'horizontal' : 'vertical');
      const hit = findBestHostWall(cx, cy, orient, width, lvl.entities.walls);
      if (hit) {
        addOpening(project, lvl.id, {
          id: d.id,
          type: 'door',
          openingStyle: normalizeLegacyOpeningStyle(d.type),
          swingDir: d.swingDir || null,
          hostWallId: hit.wall.id,
          position: hit.pos,
          width,
          height: 2.10,
          sillHeight: 0,
          label: d.label || 'Porta',
        });
      }
    }

    for (const win of layout.windows || []) {
      const cx = win.x !== undefined ? win.x : (win.x0 + win.x1) / 2;
      const cy = win.y !== undefined ? win.y : (win.y0 + win.y1) / 2;
      const width = win.w || Math.max(Math.abs((win.x1 || 0) - (win.x0 || 0)), Math.abs((win.y1 || 0) - (win.y0 || 0)), 1.0);
      const orient = win.orientation || (win.y !== undefined ? 'horizontal' : 'vertical');
      const hit = findBestHostWall(cx, cy, orient, width, lvl.entities.walls);
      if (hit) {
        addOpening(project, lvl.id, {
          id: win.id,
          type: 'window',
          openingStyle: 'fixed',
          hostWallId: hit.wall.id,
          position: hit.pos,
          width,
          height: win.h || 1.10,
          sillHeight: win.sill !== undefined ? win.sill : 1.00,
          label: win.label || 'Janela',
        });
      }
    }

    // 5. Móveis (f.x/f.y na v14 representam o canto superior esquerdo; ArchModel usa o centro e preserva f.kind)
    const furnList = Array.isArray(opts.furniture) && opts.furniture.length > 0 ? opts.furniture : (layout.defaultFurniture || []);
    for (const f of furnList) {
      const fw = Number(f.w) || 0.8;
      const fh = Number(f.h) || 0.8;
      const kind = f.kind || f.type || 'custom';
      addFurniture(project, lvl.id, {
        id: f.id,
        type: kind,
        label: f.label,
        position: { x: round2(Number(f.x) + fw / 2), y: round2(Number(f.y) + fh / 2) },
        rotation: f.rot || 0,
        dimensions: { w: fw, h: fh },
        modelId: kind,
      });
    }

    // 6. Fundações legadas (sapatas da v14) convertidas em entidades persistentes
    if (opts.footings) {
      for (const f of foundationsFromLegacyFootings(opts.footings, opts)) {
        lvl.entities.foundations.push(f);
      }
    }

    return project;
  }

  function createSampleGenericBuilding(name) {
    const project = createGenericProject({
      name: name || 'Residência Alvenaria (Genérica)',
      metadata: {
        projectMode: 'free_cad',
        constructionSystem: 'alvenaria',
      },
    });
    const lvl = project.levels[0];
    const wN = addWall(project, lvl.id, { id: 'w_n', start: { x: 0, y: 0 }, end: { x: 8, y: 0 }, thickness: 0.15, height: 3.0 });
    const wE = addWall(project, lvl.id, { id: 'w_e', start: { x: 8, y: 0 }, end: { x: 8, y: 6 }, thickness: 0.15, height: 3.0 });
    const wS = addWall(project, lvl.id, { id: 'w_s', start: { x: 8, y: 6 }, end: { x: 0, y: 6 }, thickness: 0.15, height: 3.0 });
    const wW = addWall(project, lvl.id, { id: 'w_w', start: { x: 0, y: 6 }, end: { x: 0, y: 0 }, thickness: 0.15, height: 3.0 });
    const wMid = addWall(project, lvl.id, { id: 'w_mid', start: { x: 4.5, y: 0 }, end: { x: 4.5, y: 6 }, thickness: 0.12, height: 3.0, constructionSystemId: 'drywall' });

    addOpening(project, lvl.id, { id: 'd_entry', type: 'door', hostWallId: wS.id, position: 2.2, width: 0.90, height: 2.10, label: 'Porta Entrada' });
    addOpening(project, lvl.id, { id: 'd_int', type: 'door', hostWallId: wMid.id, position: 3.0, width: 0.80, height: 2.10, label: 'Porta Interna' });
    addOpening(project, lvl.id, { id: 'win_sala', type: 'window', hostWallId: wN.id, position: 2.2, width: 1.80, height: 1.20, sillHeight: 1.00, label: 'Janela Sala' });
    addOpening(project, lvl.id, { id: 'win_quarto', type: 'window', hostWallId: wE.id, position: 3.0, width: 1.50, height: 1.20, sillHeight: 1.00, label: 'Janela Suíte' });

    addRoom(project, lvl.id, {
      id: 'room_sala',
      name: 'Sala Integrada',
      boundary: [{ x: 0, y: 0 }, { x: 4.5, y: 0 }, { x: 4.5, y: 6 }, { x: 0, y: 6 }],
      floorMaterialId: 'porcelanato',
    });
    addRoom(project, lvl.id, {
      id: 'room_suite',
      name: 'Suíte Principal',
      boundary: [{ x: 4.5, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 6 }, { x: 4.5, y: 6 }],
      floorMaterialId: 'vinilico',
    });

    addFurniture(project, lvl.id, { id: 'f_sofa', type: 'sofa', label: 'Sofá 3L', position: { x: 1.8, y: 2.0 }, dimensions: { w: 2.1, h: 0.9 }, rotation: 0 });
    addFurniture(project, lvl.id, { id: 'f_cama', type: 'bed_queen', label: 'Cama Queen', position: { x: 6.2, y: 2.2 }, dimensions: { w: 1.6, h: 2.0 }, rotation: 0 });

    return project;
  }

  function segmentsCross(a, b, c, d) {
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  }

  function isValidPolygon(boundary) {
    if (!Array.isArray(boundary) || boundary.length < 3) {
      return { ok: false, error: 'Polígono exige ao menos 3 vértices.' };
    }
    const m = computePolygonMetrics(boundary);
    if (m.floorArea < 0.05) {
      return { ok: false, error: 'Área do cômodo é nula ou degenerada.' };
    }
    const n = boundary.length;
    for (let i = 0; i < n; i++) {
      const a1 = boundary[i], a2 = boundary[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const b1 = boundary[j], b2 = boundary[(j + 1) % n];
        if (segmentsCross(a1, a2, b1, b2)) {
          return { ok: false, error: 'Polígono inválido: arestas se cruzam.' };
        }
      }
    }
    return { ok: true, metrics: m };
  }

  function detectClosedRoomsFromWalls(level) {
    const walls = (level && level.entities && level.entities.walls) || [];
    if (walls.length < 3) return [];
    const keyOf = (p) => `${Math.round(p.x * 50) / 50},${Math.round(p.y * 50) / 50}`;
    const nodes = new Map();
    const adj = new Map();

    const addEdge = (a, b) => {
      const ka = keyOf(a), kb = keyOf(b);
      if (ka === kb) return;
      if (!nodes.has(ka)) nodes.set(ka, { x: round2(a.x), y: round2(a.y) });
      if (!nodes.has(kb)) nodes.set(kb, { x: round2(b.x), y: round2(b.y) });
      if (!adj.has(ka)) adj.set(ka, new Set());
      if (!adj.has(kb)) adj.set(kb, new Set());
      adj.get(ka).add(kb);
      adj.get(kb).add(ka);
    };
    for (const w of walls) addEdge(w.start, w.end);

    const foundSigs = new Set();
    const candidates = [];
    const existingKeys = new Set(
      (level.entities.rooms || []).map((r) => {
        const cx = r.boundary.reduce((s, p) => s + p.x, 0) / r.boundary.length;
        const cy = r.boundary.reduce((s, p) => s + p.y, 0) / r.boundary.length;
        return `${round2(cx)}:${round2(cy)}:${round2(r.floorArea)}`;
      })
    );

    const nodeKeys = Array.from(nodes.keys());
    const dfs = (start, curr, path, visited) => {
      if (path.length > 10) return;
      for (const nxt of adj.get(curr) || []) {
        if (nxt === start && path.length >= 3) {
          const sig = path.slice().sort().join('|');
          if (!foundSigs.has(sig)) {
            foundSigs.add(sig);
            const boundary = path.map((k) => nodes.get(k));
            const valid = isValidPolygon(boundary);
            if (valid.ok) {
              const cx = boundary.reduce((s, p) => s + p.x, 0) / boundary.length;
              const cy = boundary.reduce((s, p) => s + p.y, 0) / boundary.length;
              const ek = `${round2(cx)}:${round2(cy)}:${valid.metrics.floorArea}`;
              if (!existingKeys.has(ek)) {
                candidates.push({ boundary, floorArea: valid.metrics.floorArea, perimeter: valid.metrics.perimeter });
              }
            }
          }
          continue;
        }
        if (!visited.has(nxt) && nxt > start) {
          visited.add(nxt);
          path.push(nxt);
          dfs(start, nxt, path, visited);
          path.pop();
          visited.delete(nxt);
        }
      }
    };

    for (const start of nodeKeys) {
      const visited = new Set([start]);
      dfs(start, start, [start], visited);
    }
    // Ordena do menor ciclo para o maior (cômodos internos antes do perímetro externo)
    candidates.sort((a, b) => a.floorArea - b.floorArea);
    return candidates;
  }

  function recalculateRoomsMetrics(level) {
    if (!level || !level.entities) return;
    for (const r of level.entities.rooms || []) {
      const m = computePolygonMetrics(r.boundary);
      r.floorArea = m.floorArea;
      r.perimeter = m.perimeter;
    }
  }

  const VALID_STREET_ORIENTATIONS = new Set(['south', 'north', 'east', 'west']);
  const VALID_SITE_ELEMENT_TYPES = new Set([
    'sidewalk', 'garage', 'wall_fence', 'garden', 'pool_deck', 'pergola_ext', 'water_tower', 'septic',
  ]);

  function createSiteLot(input) {
    const i = input || {};
    const width = Number(i.width);
    const length = Number(i.length);
    if (!Number.isFinite(width) || width <= 0 || width > 500) {
      throw new Error('Largura do terreno inválida (deve ser > 0 e <= 500 m).');
    }
    if (!Number.isFinite(length) || length <= 0 || length > 500) {
      throw new Error('Comprimento do terreno inválido (deve ser > 0 e <= 500 m).');
    }
    const streetOrientation = VALID_STREET_ORIENTATIONS.has(i.streetOrientation) ? i.streetOrientation : 'south';
    return {
      shape: 'rect',
      width: round2(width),
      length: round2(length),
      streetOrientation,
      wallHeight: Number(i.wallHeight) > 0 ? round2(i.wallHeight) : 2.2,
      wallThickness: Number(i.wallThickness) > 0 ? round2(i.wallThickness) : 0.18,
      materialId: String(i.materialId || 'grama'),
      wallMaterialId: String(i.wallMaterialId || 'reboco'),
    };
  }

  function createPlacement(input) {
    const p = input || {};
    return {
      x: Number.isFinite(Number(p.x)) ? round2(Number(p.x)) : 0,
      y: Number.isFinite(Number(p.y)) ? round2(Number(p.y)) : 0,
      rotationDeg: Number.isFinite(Number(p.rotationDeg)) ? round2(Number(p.rotationDeg)) : 0,
    };
  }

  function createSiteElement(input) {
    const i = input || {};
    const type = VALID_SITE_ELEMENT_TYPES.has(i.type) ? i.type : 'sidewalk';
    const w = Number(i.width);
    const l = Number(i.length);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(l) || l <= 0) {
      throw new Error('Elemento externo exige largura e comprimento positivos.');
    }
    return {
      id: i.id || makeId('ext'),
      type,
      label: String(i.label || type),
      x: Number.isFinite(Number(i.x)) ? round2(Number(i.x)) : 0,
      y: Number.isFinite(Number(i.y)) ? round2(Number(i.y)) : 0,
      width: round2(w),
      length: round2(l),
      height: Number(i.height) > 0 ? round2(Number(i.height)) : 0.12,
      rotationDeg: Number.isFinite(Number(i.rotationDeg)) ? round2(Number(i.rotationDeg)) : 0,
      materialId: String(i.materialId || 'concreto-aparente'),
    };
  }

  function createSite(input) {
    if (!input) return null;
    const lot = input.lot ? createSiteLot(input.lot) : null;
    const placement = createPlacement(input.placement);
    const elements = Array.isArray(input.elements) ? input.elements.map((e) => createSiteElement(e)) : [];
    return { lot, placement, elements };
  }

  function setProjectSite(project, siteInput) {
    if (!project) throw new Error('Projeto ausente.');
    project.site = siteInput ? createSite(siteInput) : null;
    return project.site;
  }

  function updateSiteLot(project, patch) {
    if (!project || !project.site || !project.site.lot) {
      throw new Error('Terreno não configurado no projeto.');
    }
    project.site.lot = createSiteLot(Object.assign({}, project.site.lot, patch || {}));
    return project.site.lot;
  }

  function setBuildingPlacement(project, placementPatch) {
    if (!project) throw new Error('Projeto ausente.');
    if (!project.site) {
      project.site = { lot: null, placement: createPlacement(placementPatch), elements: [] };
    } else {
      project.site.placement = createPlacement(Object.assign({}, project.site.placement, placementPatch || {}));
    }
    return project.site.placement;
  }

  function addSiteElement(project, elementInput) {
    if (!project || !project.site) {
      throw new Error('Defina o terreno antes de adicionar elementos externos.');
    }
    const el = createSiteElement(elementInput);
    project.site.elements.push(el);
    return el;
  }

  function updateSiteElement(project, elementId, patch) {
    if (!project || !project.site) throw new Error('Terreno não configurado.');
    const idx = project.site.elements.findIndex((e) => e.id === elementId);
    if (idx < 0) throw new Error(`Elemento externo não encontrado: ${elementId}`);
    project.site.elements[idx] = createSiteElement(Object.assign({}, project.site.elements[idx], patch || {}, { id: elementId }));
    return project.site.elements[idx];
  }

  function removeSiteElement(project, elementId) {
    if (!project || !project.site) return null;
    const idx = project.site.elements.findIndex((e) => e.id === elementId);
    if (idx < 0) return null;
    const [removed] = project.site.elements.splice(idx, 1);
    return removed;
  }

  function buildingToSite(point, placement) {
    const pl = placement || { x: 0, y: 0, rotationDeg: 0 };
    const rad = ((Number(pl.rotationDeg) || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const px = Number(point.x) || 0;
    const py = Number(point.y) || 0;
    return {
      x: (Number(pl.x) || 0) + (px * cos - py * sin),
      y: (Number(pl.y) || 0) + (px * sin + py * cos),
    };
  }

  function collectBuildingLocalPoints(project) {
    const pts = [];
    if (!project || !Array.isArray(project.levels)) return pts;
    for (const lvl of project.levels) {
      const ents = lvl && lvl.entities;
      if (!ents) continue;
      for (const w of ents.walls || []) {
        const gObj = typeof globalThis !== 'undefined' ? globalThis : null;
        const WG = (gObj && gObj.CasaWallGeometry) || (typeof require === 'function' ? (() => { try { return require('./geometry/wall-geometry.js'); } catch (_) { return null; } })() : null);
        const basis = WG && typeof WG.computeWallBasis === 'function' ? WG.computeWallBasis(w) : null;
        if (basis) {
          pts.push(basis.leftFace[0], basis.leftFace[1], basis.rightFace[0], basis.rightFace[1]);
          continue;
        }
        const dx = w.end.x - w.start.x;
        const dy = w.end.y - w.start.y;
        const len = Math.hypot(dx, dy);
        const halfT = (Number(w.thickness) || 0.15) / 2;
        if (len > 1e-6) {
          const nx = (-dy / len) * halfT;
          const ny = (dx / len) * halfT;
          pts.push(
            { x: w.start.x + nx, y: w.start.y + ny },
            { x: w.start.x - nx, y: w.start.y - ny },
            { x: w.end.x + nx, y: w.end.y + ny },
            { x: w.end.x - nx, y: w.end.y - ny }
          );
        } else {
          pts.push({ x: w.start.x, y: w.start.y }, { x: w.end.x, y: w.end.y });
        }
      }
      for (const r of ents.rooms || []) {
        for (const p of r.boundary || []) {
          pts.push({ x: p.x, y: p.y });
        }
      }
      for (const f of ents.furniture || []) {
        const hw = (Number(f.dimensions?.w) || 0.5) / 2;
        const hh = (Number(f.dimensions?.h) || 0.5) / 2;
        const cx = Number(f.position?.x) || 0;
        const cy = Number(f.position?.y) || 0;
        pts.push(
          { x: cx - hw, y: cy - hh },
          { x: cx + hw, y: cy - hh },
          { x: cx + hw, y: cy + hh },
          { x: cx - hw, y: cy + hh }
        );
      }
    }
    return pts;
  }

  function computeBuildingBoundsInSite(project) {
    const localPts = collectBuildingLocalPoints(project);
    if (localPts.length === 0) {
      return { hasGeometry: false, minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, length: 0 };
    }
    const placement = (project && project.site && project.site.placement) || { x: 0, y: 0, rotationDeg: 0 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const lp of localPts) {
      const sp = buildingToSite(lp, placement);
      if (sp.x < minX) minX = sp.x;
      if (sp.x > maxX) maxX = sp.x;
      if (sp.y < minY) minY = sp.y;
      if (sp.y > maxY) maxY = sp.y;
    }
    return {
      hasGeometry: true,
      minX: round2(minX),
      maxX: round2(maxX),
      minY: round2(minY),
      maxY: round2(maxY),
      width: round2(maxX - minX),
      length: round2(maxY - minY),
    };
  }

  function computeSetbacks(project) {
    if (!project || !project.site || !project.site.lot) return null;
    const lot = project.site.lot;
    const bounds = computeBuildingBoundsInSite(project);
    if (!bounds.hasGeometry) {
      return {
        hasGeometry: false,
        streetOrientation: lot.streetOrientation || 'south',
        front: null,
        back: null,
        left: null,
        right: null,
        withinLot: true,
        bounds,
      };
    }

    const northDist = round2(bounds.minY);
    const southDist = round2(lot.length - bounds.maxY);
    const westDist = round2(bounds.minX);
    const eastDist = round2(lot.width - bounds.maxX);

    const orient = lot.streetOrientation || 'south';
    let front, back, left, right;
    if (orient === 'north') {
      front = northDist; back = southDist; left = eastDist; right = westDist;
    } else if (orient === 'east') {
      front = eastDist; back = westDist; left = southDist; right = northDist;
    } else if (orient === 'west') {
      front = westDist; back = eastDist; left = northDist; right = southDist;
    } else {
      // south (padrão: frente em y = lot.length)
      front = southDist; back = northDist; left = westDist; right = eastDist;
    }

    const withinLot =
      bounds.minX >= -1e-6 &&
      bounds.minY >= -1e-6 &&
      bounds.maxX <= lot.width + 1e-6 &&
      bounds.maxY <= lot.length + 1e-6;

    return {
      hasGeometry: true,
      streetOrientation: orient,
      front,
      back,
      left,
      right,
      north: northDist,
      south: southDist,
      west: westDist,
      east: eastDist,
      withinLot,
      bounds,
    };
  }

  const api = {
    round2,
    wallLength,
    computePolygonMetrics,
    isValidPolygon,
    validateOpeningPlacement,
    detectClosedRoomsFromWalls,
    recalculateRoomsMetrics,
    createLevel,
    createGenericProject,
    createWall,
    addWall,
    createOpening,
    addOpening,
    createRoom,
    addRoom,
    createFurniture,
    addFurniture,
    createFoundation,
    addFoundation,
    addFoundations,
    removeFoundation,
    generateFoundationsFromWalls,
    foundationsFromLegacyFootings,
    createSiteLot,
    createPlacement,
    createSiteElement,
    createSite,
    setProjectSite,
    updateSiteLot,
    setBuildingPlacement,
    addSiteElement,
    updateSiteElement,
    removeSiteElement,
    buildingToSite,
    computeBuildingBoundsInSite,
    computeSetbacks,
    getLevel,
    getProjectSummary,
    validateArchitecturalProject,
    fromLegacyV14,
    createSampleGenericBuilding,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaArchModel = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
