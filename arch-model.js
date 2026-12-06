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
      entities: {
        walls: Array.isArray(o.walls) ? o.walls : [],
        rooms: Array.isArray(o.rooms) ? o.rooms : [],
        openings: Array.isArray(o.openings) ? o.openings : [],
        furniture: Array.isArray(o.furniture) ? o.furniture : [],
      },
    };
  }

  function createGenericProject(opts) {
    const o = opts || {};
    const levels = Array.isArray(o.levels) && o.levels.length > 0
      ? o.levels
      : [createLevel({ id: 'lvl_terreo', name: 'Térreo', elevation: 0, height: 2.9 })];

    return {
      id: o.id || makeId('arch'),
      name: String(o.name || 'Edificação Genérica'),
      schemaVersion: '2.0.0',
      units: 'm',
      levels,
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

    return {
      id: i.id || makeId('wall'),
      start: { x: round2(sx), y: round2(sy) },
      end: { x: round2(ex), y: round2(ey) },
      thickness: round2(thickness),
      height: round2(height),
      constructionSystemId: String(i.constructionSystemId || 'alvenaria'),
      materialId: String(i.materialId || 'reboco_branco'),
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

  function getProjectSummary(project) {
    let totalFloorArea = 0;
    let totalPerimeter = 0;
    let wallsCount = 0;
    let roomsCount = 0;
    let openingsCount = 0;
    let furnitureCount = 0;

    for (const lvl of project.levels || []) {
      const e = lvl.entities;
      wallsCount += e.walls.length;
      roomsCount += e.rooms.length;
      openingsCount += e.openings.length;
      furnitureCount += e.furniture.length;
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

    // 1. Paredes externas dos dois containers e módulo Steel Frame
    const outerWalls = [
      { id: 'w_left_out', start: { x: b.leftX0, y: 0 }, end: { x: b.leftX0, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_in', start: { x: b.leftX1, y: 0 }, end: { x: b.leftX1, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_back', start: { x: b.leftX0, y: 0 }, end: { x: b.leftX1, y: 0 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_left_front', start: { x: b.leftX0, y: 12.19 }, end: { x: b.leftX1, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },

      { id: 'w_right_in', start: { x: b.rightX0, y: 0 }, end: { x: b.rightX0, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_out', start: { x: b.rightX1, y: 0 }, end: { x: b.rightX1, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_back', start: { x: b.rightX0, y: 0 }, end: { x: b.rightX1, y: 0 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },
      { id: 'w_right_front', start: { x: b.rightX0, y: 12.19 }, end: { x: b.rightX1, y: 12.19 }, thickness: C.OUTER_WALL, constructionSystemId: 'container', materialId: pal.container || 'container_aco' },

      { id: 'w_sf_back', start: { x: b.midX0, y: b.steelY0 }, end: { x: b.midX1, y: b.steelY0 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
      { id: 'w_sf_front', start: { x: b.midX0, y: b.recepY1 }, end: { x: b.midX1, y: b.recepY1 }, thickness: C.OUTER_WALL, constructionSystemId: 'steel_frame', materialId: pal.paredeSF || 'steel_frame_glass' },
    ];
    for (const w of outerWalls) addWall(project, lvl.id, w);

    // 2. Divisórias internas
    for (let idx = 0; idx < (layout.interiorWalls || []).length; idx++) {
      const iw = layout.interiorWalls[idx];
      addWall(project, lvl.id, {
        id: iw.id || `w_int_${idx + 1}`,
        start: { x: iw.x0, y: iw.y0 },
        end: { x: iw.x1, y: iw.y1 },
        thickness: iw.thickness || C.INNER_WALL,
        height: C.CONTAINER_H || 2.90,
        constructionSystemId: 'drywall',
        materialId: pal.gesso || 'drywall_branco',
      });
    }

    // 3. Cômodos (todos os 14 ambientes preservando áreas exatas)
    for (const r of layout.rooms || []) {
      addRoom(project, lvl.id, {
        id: r.id,
        name: r.name,
        boundary: [
          { x: r.x0, y: r.y0 },
          { x: r.x1, y: r.y0 },
          { x: r.x1, y: r.y1 },
          { x: r.x0, y: r.y1 },
        ],
        floorArea: r.grossArea,
        floorMaterialId: r.floor || 'piso_v14',
      });
    }

    // 4. Portas e janelas vinculadas às paredes hospedeiras
    for (const d of layout.doors || []) {
      const cx = d.x !== undefined ? d.x : (d.x0 + d.x1) / 2;
      const cy = d.y !== undefined ? d.y : (d.y0 + d.y1) / 2;
      const hit = findNearestWall(cx, cy, lvl.entities.walls);
      if (hit) {
        addOpening(project, lvl.id, {
          id: d.id,
          type: 'door',
          hostWallId: hit.wall.id,
          position: hit.pos,
          width: d.w || Math.max(Math.abs((d.x1 || 0) - (d.x0 || 0)), Math.abs((d.y1 || 0) - (d.y0 || 0)), 0.8),
          height: 2.10,
          sillHeight: 0,
          label: d.label || 'Porta',
        });
      }
    }

    for (const win of layout.windows || []) {
      const cx = win.x !== undefined ? win.x : (win.x0 + win.x1) / 2;
      const cy = win.y !== undefined ? win.y : (win.y0 + win.y1) / 2;
      const hit = findNearestWall(cx, cy, lvl.entities.walls);
      if (hit) {
        addOpening(project, lvl.id, {
          id: win.id,
          type: 'window',
          hostWallId: hit.wall.id,
          position: hit.pos,
          width: win.w || Math.max(Math.abs((win.x1 || 0) - (win.x0 || 0)), Math.abs((win.y1 || 0) - (win.y0 || 0)), 1.0),
          height: win.h || 1.10,
          sillHeight: win.sill !== undefined ? win.sill : 1.00,
          label: win.label || 'Janela',
        });
      }
    }

    // 5. Móveis
    const furnList = Array.isArray(opts.furniture) && opts.furniture.length > 0 ? opts.furniture : (layout.defaultFurniture || []);
    for (const f of furnList) {
      addFurniture(project, lvl.id, {
        id: f.id,
        type: f.type,
        label: f.label,
        position: { x: f.x, y: f.y },
        rotation: f.rot || 0,
        dimensions: { w: f.w, h: f.h },
        modelId: f.type,
      });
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
