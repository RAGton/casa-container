/**
 * Resolução da Altura de Apoio dos Móveis (GarCAD)
 * Móveis devem assentar sobre a superfície que os sustenta:
 * - Ambiente interno: topo da laje do nível (NPA do Vertical Datum)
 * - Deck/varanda: topo do deck ripado
 * - Pátio/pérgola/jardim (externos): nível do terreno natural
 * Módulo puro em JS (sem DOM, compatível com Browser e Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaFurnitureSupport = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EXTERNAL_FLOOR_MATERIALS = new Set(['grama', 'grass', 'deck', 'pergola', 'deck_ripado']);
  const EXTERNAL_FLOOR_KINDS = new Set(['deck', 'pergola', 'grass']);

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  /**
   * Teste ponto-em-polígono (ray casting) para polígonos simples.
   */
  function pointInPolygon(x, y, boundary) {
    if (!Array.isArray(boundary) || boundary.length < 3) return false;
    const px = Number(x);
    const py = Number(y);
    if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
    let inside = false;
    for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
      const xi = Number(boundary[i].x);
      const yi = Number(boundary[i].y);
      const xj = Number(boundary[j].x);
      const yj = Number(boundary[j].y);
      if (![xi, yi, xj, yj].every(Number.isFinite)) continue;
      const intersects = (yi > py) !== (yj > py)
        && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function furnitureCenter(f) {
    const pos = (f && f.position) || f;
    const dims = (f && f.dimensions) || {};
    const x = Number(pos && pos.x);
    const y = Number(pos && pos.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const w = Number(dims.w) || 0;
    const h = Number(dims.h) || 0;
    return { x: round3(x + w / 2), y: round3(y + h / 2) };
  }

  function isExternalRoom(room) {
    if (!room) return false;
    if (room.isExternal === true) return true;
    const mat = String(room.floorMaterialId || '').toLowerCase();
    if (EXTERNAL_FLOOR_MATERIALS.has(mat)) return true;
    const floor = String(room.floor || '').toLowerCase();
    if (EXTERNAL_FLOOR_KINDS.has(floor)) return true;
    return false;
  }

  function isDeckRoom(room) {
    if (!room) return false;
    const mat = String(room.floorMaterialId || '').toLowerCase();
    if (mat === 'deck' || mat === 'deck_ripado') return true;
    const floor = String(room.floor || '').toLowerCase();
    return floor === 'deck';
  }

  /**
   * Localiza o ambiente que contém o móvel (por roomId explícito ou por geometria).
   */
  function findSupportingRoom(furniture, rooms) {
    const list = Array.isArray(rooms) ? rooms : [];
    if (!list.length) return null;
    const roomId = furniture && furniture.roomId ? String(furniture.roomId) : null;
    if (roomId) {
      const byId = list.find((r) => r && String(r.id) === roomId);
      if (byId) return byId;
    }
    const c = furnitureCenter(furniture);
    if (!c) return null;
    const hit = list.find((r) => r && Array.isArray(r.boundary) && pointInPolygon(c.x, c.y, r.boundary));
    return hit || null;
  }

  /**
   * Resolve a altura de apoio do móvel e a origem dessa altura.
   *
   * @param {object} furniture  Entidade de móvel ({position, dimensions} ou {x,y,w,h})
   * @param {Array}  rooms      Ambientes do nível
   * @param {object} ctx        { roomBaseY, defaultBaseY, interiorFloorY, slabThickness,
   *                              deckTopY, terrainY }
   * @returns {object}          { baseY, roomId, support, external }
   */
  function resolveFurnitureSupport(furniture, rooms, ctx) {
    const c = ctx || {};
    const interiorFloorY = Number.isFinite(Number(c.interiorFloorY)) ? Number(c.interiorFloorY) : 0;
    const slabThickness = Number.isFinite(Number(c.slabThickness)) ? Number(c.slabThickness) : 0.08;
    const deckTopY = Number.isFinite(Number(c.deckTopY)) ? Number(c.deckTopY) : interiorFloorY + 0.09;
    const terrainY = Number.isFinite(Number(c.terrainY)) ? Number(c.terrainY) : 0;
    const defaultBaseY = Number.isFinite(Number(c.defaultBaseY)) ? Number(c.defaultBaseY) : interiorFloorY + slabThickness;

    const room = findSupportingRoom(furniture, rooms);
    if (!room) {
      return { baseY: round3(defaultBaseY), roomId: null, support: 'default', external: false };
    }

    // Mapa explícito de altura por ambiente (usado pelo renderer 3D genérico)
    if (c.roomBaseY) {
      const mapped = c.roomBaseY[room.id];
      if (Number.isFinite(Number(mapped))) {
        return { baseY: round3(Number(mapped)), roomId: room.id || null, support: 'room_map', external: isExternalRoom(room) };
      }
    }

    if (isExternalRoom(room)) {
      if (isDeckRoom(room)) {
        return { baseY: round3(deckTopY), roomId: room.id || null, support: 'deck', external: true };
      }
      return { baseY: round3(terrainY), roomId: room.id || null, support: 'terrain', external: true };
    }
    return { baseY: round3(interiorFloorY + slabThickness), roomId: room.id || null, support: 'interior', external: false };
  }

  return {
    EXTERNAL_FLOOR_MATERIALS,
    EXTERNAL_FLOOR_KINDS,
    pointInPolygon,
    furnitureCenter,
    isExternalRoom,
    isDeckRoom,
    findSupportingRoom,
    resolveFurnitureSupport,
  };
});
