/**
 * SelectionManager Unificado para Entidades Arquitetônicas (Wall, Room, Opening, Furniture)
 * Compartilhável entre Editor 2D e Visualização 3D.
 */
(function (root) {
  'use strict';

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function createSelectionManager() {
    let selected = [];
    const listeners = new Set();

    function notify() {
      const snapshot = selected.map((s) => Object.assign({}, s));
      for (const fn of listeners) {
        try { fn(snapshot); } catch (_) {}
      }
    }

    function normalizeRef(ref) {
      if (!ref || !ref.entityId || !ref.entityType) return null;
      return {
        entityType: String(ref.entityType),
        entityId: String(ref.entityId),
        levelId: ref.levelId ? String(ref.levelId) : 'lvl_terreo',
      };
    }

    function isSelected(entityId) {
      return selected.some((s) => s.entityId === entityId);
    }

    function select(ref, additive) {
      const norm = normalizeRef(ref);
      if (!norm) return getSelected();
      if (!additive) {
        selected = [norm];
      } else if (!isSelected(norm.entityId)) {
        selected.push(norm);
      }
      notify();
      return getSelected();
    }

    function deselect(entityId) {
      const prevLen = selected.length;
      selected = selected.filter((s) => s.entityId !== entityId);
      if (selected.length !== prevLen) notify();
      return getSelected();
    }

    function toggle(ref) {
      const norm = normalizeRef(ref);
      if (!norm) return getSelected();
      if (isSelected(norm.entityId)) return deselect(norm.entityId);
      return select(norm, true);
    }

    function selectMultiple(refs) {
      selected = [];
      const seen = new Set();
      for (const r of refs || []) {
        const norm = normalizeRef(r);
        if (norm && !seen.has(norm.entityId)) {
          seen.add(norm.entityId);
          selected.push(norm);
        }
      }
      notify();
      return getSelected();
    }

    function clear() {
      if (selected.length === 0) return;
      selected = [];
      notify();
    }

    function getSelected() {
      return selected.map((s) => Object.assign({}, s));
    }

    function getPrimary() {
      return selected.length > 0 ? Object.assign({}, selected[0]) : null;
    }

    function findEntity(project, ref) {
      if (!project || !Array.isArray(project.levels)) return null;
      const lvl = project.levels.find((l) => l.id === ref.levelId) || project.levels[0];
      if (!lvl || !lvl.entities) return null;
      const collectionMap = {
        wall: lvl.entities.walls,
        room: lvl.entities.rooms,
        opening: lvl.entities.openings,
        furniture: lvl.entities.furniture,
        foundation: lvl.entities.foundations,
      };
      const arr = collectionMap[ref.entityType];
      if (!Array.isArray(arr)) return null;
      const idx = arr.findIndex((item) => item.id === ref.entityId);
      if (idx === -1) return null;
      return { lvl, arr, idx, entity: arr[idx] };
    }

    function moveSelected(project, delta) {
      if (!project || !delta) return 0;
      const dx = Number(delta.dx) || 0;
      const dy = Number(delta.dy) || 0;
      if (dx === 0 && dy === 0) return 0;
      let moved = 0;

      for (const ref of selected) {
        const found = findEntity(project, ref);
        if (!found) continue;
        const ent = found.entity;
        if (ref.entityType === 'wall') {
          ent.start.x = round2(ent.start.x + dx);
          ent.start.y = round2(ent.start.y + dy);
          ent.end.x = round2(ent.end.x + dx);
          ent.end.y = round2(ent.end.y + dy);
          moved++;
        } else if (ref.entityType === 'room' && Array.isArray(ent.boundary)) {
          for (const pt of ent.boundary) {
            pt.x = round2(pt.x + dx);
            pt.y = round2(pt.y + dy);
          }
          moved++;
        } else if (ref.entityType === 'furniture') {
          ent.position.x = round2(ent.position.x + dx);
          ent.position.y = round2(ent.position.y + dy);
          moved++;
        } else if (ref.entityType === 'opening') {
          ent.position = round2(Math.max(0.1, ent.position + dx));
          moved++;
        } else if (ref.entityType === 'foundation') {
          if (ent.position) {
            ent.position.x = round2(ent.position.x + dx);
            ent.position.y = round2(ent.position.y + dy);
            moved++;
          } else if (ent.start) {
            ent.start.x = round2(ent.start.x + dx);
            ent.start.y = round2(ent.start.y + dy);
            ent.end.x = round2(ent.end.x + dx);
            ent.end.y = round2(ent.end.y + dy);
            moved++;
          }
        }
      }
      return moved;
    }

    function deleteSelected(project) {
      if (!project) return 0;
      let deleted = 0;
      for (const ref of selected) {
        const found = findEntity(project, ref);
        if (!found) continue;
        found.arr.splice(found.idx, 1);
        deleted++;
        // Cascata: remover aberturas hospedadas na parede excluída
        if (ref.entityType === 'wall') {
          found.lvl.entities.openings = found.lvl.entities.openings.filter((op) => op.hostWallId !== ref.entityId);
        }
      }
      if (deleted > 0) clear();
      return deleted;
    }

    function updateSelectedProperties(project, patch) {
      if (!project || !patch || typeof patch !== 'object') return 0;
      let updated = 0;
      const allowedScalar = ['name', 'label', 'thickness', 'height', 'sillHeight', 'width', 'rotation', 'constructionSystemId', 'materialId', 'floorMaterialId', 'reference', 'elevation', 'excavationDepth', 'concreteFck', 'rebarKg', 'rebarSpec'];
      for (const ref of selected) {
        const found = findEntity(project, ref);
        if (!found) continue;
        const ent = found.entity;
        for (const k of allowedScalar) {
          if (patch[k] !== undefined && k in ent) {
            ent[k] = patch[k];
          }
        }
        updated++;
      }
      if (updated > 0) notify();
      return updated;
    }

    function subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    }

    return {
      select,
      deselect,
      toggle,
      selectMultiple,
      clear,
      isSelected,
      getSelected,
      getPrimary,
      moveSelected,
      deleteSelected,
      updateSelectedProperties,
      subscribe,
    };
  }

  const api = { createSelectionManager };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaSelectionManager = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
