/**
 * CommandManager Unificado (Fase P0 GarCAD)
 * Gerencia transações atômicas reversíveis (usuário e futura IA) sobre um único stack de Undo/Redo.
 * Puro em JS (compatível com Browser e Node.js).
 */
(function (root) {
  'use strict';

  function makeTxId() {
    return `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function createCommandManager(opts) {
    const o = opts || {};
    const maxHistory = Number(o.maxHistory) > 0 ? Number(o.maxHistory) : 50;
    const onStateChanged = typeof o.onStateChanged === 'function' ? o.onStateChanged : null;

    const undoStack = [];
    const redoStack = [];
    let projectVersion = 1;

    function notify() {
      if (onStateChanged) {
        try {
          onStateChanged({
            canUndo: undoStack.length > 0,
            canRedo: redoStack.length > 0,
            version: projectVersion,
          });
        } catch (_) {}
      }
    }

    function execute(cmd) {
      if (!cmd || typeof cmd.execute !== 'function' || typeof cmd.undo !== 'function') {
        throw new Error('Comando inválido: execute() e undo() são obrigatórios.');
      }
      const prevVersion = projectVersion;
      try {
        cmd.execute();
      } catch (err) {
        throw err;
      }
      projectVersion += 1;
      const entry = {
        id: cmd.id || makeTxId(),
        type: cmd.type || 'command',
        origin: cmd.origin === 'ai' ? 'ai' : 'user',
        timestamp: cmd.timestamp || new Date().toISOString(),
        description: cmd.description || '',
        prevVersion,
        nextVersion: projectVersion,
        execute: cmd.execute,
        undo: cmd.undo,
      };
      undoStack.push(entry);
      if (undoStack.length > maxHistory) undoStack.shift();
      redoStack.length = 0;
      notify();
      return entry;
    }

    function runTransaction(commands, meta) {
      if (!Array.isArray(commands) || commands.length === 0) {
        throw new Error('Transação exige ao menos um comando.');
      }
      const executed = [];
      try {
        for (const c of commands) {
          c.execute();
          executed.push(c);
        }
      } catch (err) {
        // Rollback atômico em ordem reversa
        for (let i = executed.length - 1; i >= 0; i--) {
          try { executed[i].undo(); } catch (_) {}
        }
        throw err;
      }

      const prevVersion = projectVersion;
      projectVersion += 1;
      const m = meta || {};
      const txEntry = {
        id: m.id || makeTxId(),
        type: m.type || 'transaction',
        origin: m.origin === 'ai' ? 'ai' : 'user',
        timestamp: new Date().toISOString(),
        description: m.description || `Transação (${commands.length} operações)`,
        prevVersion,
        nextVersion: projectVersion,
        execute() {
          for (const c of commands) c.execute();
        },
        undo() {
          for (let i = commands.length - 1; i >= 0; i--) cUndo(commands[i]);
        },
      };
      undoStack.push(txEntry);
      if (undoStack.length > maxHistory) undoStack.shift();
      redoStack.length = 0;
      notify();
      return txEntry;
    }

    function cUndo(cmd) {
      cmd.undo();
    }

    function undo() {
      if (!undoStack.length) return null;
      const entry = undoStack.pop();
      entry.undo();
      projectVersion += 1;
      redoStack.push(entry);
      notify();
      return entry;
    }

    function redo() {
      if (!redoStack.length) return null;
      const entry = redoStack.pop();
      entry.execute();
      projectVersion += 1;
      undoStack.push(entry);
      notify();
      return entry;
    }

    function clear() {
      undoStack.length = 0;
      redoStack.length = 0;
      notify();
    }

    function getHistory() {
      return undoStack.map((e) => ({
        id: e.id,
        type: e.type,
        origin: e.origin,
        timestamp: e.timestamp,
        description: e.description,
        prevVersion: e.prevVersion,
        nextVersion: e.nextVersion,
      }));
    }

    return {
      execute,
      runTransaction,
      undo,
      redo,
      clear,
      canUndo: () => undoStack.length > 0,
      canRedo: () => redoStack.length > 0,
      getVersion: () => projectVersion,
      getHistory,
    };
  }

  // ==================== FÁBRICA DE COMANDOS ARCH MODEL ====================
  function resolveLevel(project, levelId) {
    if (!project || !Array.isArray(project.levels)) throw new Error('Projeto inválido.');
    const lvl = levelId ? project.levels.find((l) => l.id === levelId) : project.levels[0];
    if (!lvl) throw new Error('Pavimento não encontrado.');
    return lvl;
  }

  function createAddWallCommand(project, levelId, wallInput, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const wall = Arch.createWall(wallInput);
    const lvl = resolveLevel(project, levelId);
    return {
      type: 'create_wall',
      description: 'Criar parede',
      execute() {
        if (!lvl.entities.walls.some((w) => w.id === wall.id)) {
          lvl.entities.walls.push(wall);
        }
      },
      undo() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wall.id);
        lvl.entities.openings = lvl.entities.openings.filter((o) => o.hostWallId !== wall.id);
      },
      wall,
    };
  }

  function createAddRoomCommand(project, levelId, roomInput, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const room = Arch.createRoom(roomInput);
    const lvl = resolveLevel(project, levelId);
    return {
      type: 'create_room',
      description: `Criar cômodo "${room.name}"`,
      execute() {
        if (!lvl.entities.rooms.some((r) => r.id === room.id)) {
          lvl.entities.rooms.push(room);
        }
      },
      undo() {
        lvl.entities.rooms = lvl.entities.rooms.filter((r) => r.id !== room.id);
      },
      room,
    };
  }

  function createAddOpeningCommand(project, levelId, openingInput, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const lvl = resolveLevel(project, levelId);
    const opening = Arch.createOpening(openingInput, lvl);
    return {
      type: 'create_opening',
      description: `Inserir ${opening.type === 'door' ? 'porta' : 'janela'}`,
      execute() {
        if (!lvl.entities.openings.some((o) => o.id === opening.id)) {
          lvl.entities.openings.push(opening);
        }
      },
      undo() {
        lvl.entities.openings = lvl.entities.openings.filter((o) => o.id !== opening.id);
      },
      opening,
    };
  }

  function createDeleteSelectedCommand(project, selectionManager) {
    const refs = selectionManager ? selectionManager.getSelected() : [];
    const removedWalls = [];
    const removedRooms = [];
    const removedOpenings = [];
    const removedFurniture = [];
    const removedFoundations = [];

    return {
      type: 'delete_entity',
      description: `Excluir ${refs.length} entidade(s)`,
      execute() {
        removedWalls.length = 0;
        removedRooms.length = 0;
        removedOpenings.length = 0;
        removedFurniture.length = 0;
        removedFoundations.length = 0;
        const lvl = project.levels[0];
        if (!lvl) return;

        const wallIdsToRemove = new Set(refs.filter((r) => r.entityType === 'wall').map((r) => r.entityId));
        const roomIdsToRemove = new Set(refs.filter((r) => r.entityType === 'room').map((r) => r.entityId));
        const opIdsToRemove = new Set(refs.filter((r) => r.entityType === 'opening').map((r) => r.entityId));
        const furnIdsToRemove = new Set(refs.filter((r) => r.entityType === 'furniture').map((r) => r.entityId));
        const foundIdsToRemove = new Set(refs.filter((r) => r.entityType === 'foundation').map((r) => r.entityId));

        lvl.entities.walls = lvl.entities.walls.filter((w) => {
          if (wallIdsToRemove.has(w.id)) { removedWalls.push(w); return false; }
          return true;
        });
        lvl.entities.rooms = lvl.entities.rooms.filter((r) => {
          if (roomIdsToRemove.has(r.id)) { removedRooms.push(r); return false; }
          return true;
        });
        lvl.entities.openings = lvl.entities.openings.filter((o) => {
          if (opIdsToRemove.has(o.id) || wallIdsToRemove.has(o.hostWallId)) {
            removedOpenings.push(o);
            return false;
          }
          return true;
        });
        lvl.entities.furniture = lvl.entities.furniture.filter((f) => {
          if (furnIdsToRemove.has(f.id)) { removedFurniture.push(f); return false; }
          return true;
        });
        if (lvl.entities.foundations) {
          lvl.entities.foundations = lvl.entities.foundations.filter((f) => {
            if (foundIdsToRemove.has(f.id)) { removedFoundations.push(f); return false; }
            return true;
          });
        }
        if (selectionManager) selectionManager.clear();
      },
      undo() {
        const lvl = project.levels[0];
        if (!lvl) return;
        for (const w of removedWalls) lvl.entities.walls.push(w);
        for (const r of removedRooms) lvl.entities.rooms.push(r);
        for (const o of removedOpenings) lvl.entities.openings.push(o);
        for (const f of removedFurniture) lvl.entities.furniture.push(f);
        if (lvl.entities.foundations) {
          for (const f of removedFoundations) lvl.entities.foundations.push(f);
        }
      },
    };
  }

  function findEntityRecord(project, ref) {
    const lvl = resolveLevel(project, ref.levelId);
    const map = {
      wall: lvl.entities.walls,
      room: lvl.entities.rooms,
      opening: lvl.entities.openings,
      furniture: lvl.entities.furniture,
      foundation: lvl.entities.foundations,
    };
    const arr = map[ref.entityType];
    if (!arr) throw new Error(`Tipo de entidade inválido: ${ref.entityType}`);
    const entity = arr.find((e) => e.id === ref.entityId);
    if (!entity) throw new Error(`Entidade não encontrada: ${ref.entityId}`);
    return { lvl, arr, entity };
  }

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function resolveWallGeometry(ref) {
    return ref || root.CasaWallGeometry || (typeof require === 'function' ? (() => { try { return require('./geometry/wall-geometry.js'); } catch (_) { return null; } })() : null);
  }

  function createMoveEntityCommand(project, selectionManager, delta) {
    const refs = selectionManager ? selectionManager.getSelected() : [];
    const dx = Number(delta && delta.dx) || 0;
    const dy = Number(delta && delta.dy) || 0;
    return {
      type: 'move_entity',
      description: `Mover ${refs.length} entidade(s)`,
      execute() {
        for (const r of refs) {
          const { entity } = findEntityRecord(project, r);
          if (r.entityType === 'wall') {
            entity.start.x = round3(entity.start.x + dx);
            entity.start.y = round3(entity.start.y + dy);
            entity.end.x = round3(entity.end.x + dx);
            entity.end.y = round3(entity.end.y + dy);
          } else if (r.entityType === 'room') {
            for (const p of entity.boundary) {
              p.x = round3(p.x + dx);
              p.y = round3(p.y + dy);
            }
          } else if (r.entityType === 'furniture') {
            entity.position.x = round3(entity.position.x + dx);
            entity.position.y = round3(entity.position.y + dy);
          } else if (r.entityType === 'opening') {
            entity.position = Math.round(Math.max(0.1, entity.position + dx) * 100) / 100;
          } else if (r.entityType === 'foundation') {
            if (entity.position) {
              entity.position.x = round3(entity.position.x + dx);
              entity.position.y = round3(entity.position.y + dy);
            }
            if (entity.start) {
              entity.start.x = round3(entity.start.x + dx);
              entity.start.y = round3(entity.start.y + dy);
              entity.end.x = round3(entity.end.x + dx);
              entity.end.y = round3(entity.end.y + dy);
            }
          }
        }
      },
      undo() {
        for (const r of refs) {
          const { entity } = findEntityRecord(project, r);
          if (r.entityType === 'wall') {
            entity.start.x = round3(entity.start.x - dx);
            entity.start.y = round3(entity.start.y - dy);
            entity.end.x = round3(entity.end.x - dx);
            entity.end.y = round3(entity.end.y - dy);
          } else if (r.entityType === 'room') {
            for (const p of entity.boundary) {
              p.x = round3(p.x - dx);
              p.y = round3(p.y - dy);
            }
          } else if (r.entityType === 'furniture') {
            entity.position.x = round3(entity.position.x - dx);
            entity.position.y = round3(entity.position.y - dy);
          } else if (r.entityType === 'opening') {
            entity.position = Math.round(Math.max(0.1, entity.position - dx) * 100) / 100;
          } else if (r.entityType === 'foundation') {
            if (entity.position) {
              entity.position.x = round3(entity.position.x - dx);
              entity.position.y = round3(entity.position.y - dy);
            }
            if (entity.start) {
              entity.start.x = round3(entity.start.x - dx);
              entity.start.y = round3(entity.start.y - dy);
              entity.end.x = round3(entity.end.x - dx);
              entity.end.y = round3(entity.end.y - dy);
            }
          }
        }
      },
    };
  }

  function createResizeEntityCommand(project, ref, newDims, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const { lvl, entity } = findEntityRecord(project, ref);
    const prevSnapshot = JSON.parse(JSON.stringify(entity));

    return {
      type: 'resize_entity',
      description: `Redimensionar ${ref.entityType}`,
      execute() {
        if (ref.entityType === 'wall') {
          if (newDims.length !== undefined) {
            const targetLen = Math.max(0.05, Number(newDims.length));
            const dx = entity.end.x - entity.start.x;
            const dy = entity.end.y - entity.start.y;
            const curLen = Math.hypot(dx, dy) || 1;
            const nextEnd = {
              x: round3(entity.start.x + (dx / curLen) * targetLen),
              y: round3(entity.start.y + (dy / curLen) * targetLen),
            };
            const prevEnd = { x: entity.end.x, y: entity.end.y };
            entity.end.x = nextEnd.x;
            entity.end.y = nextEnd.y;
            if (Arch && typeof Arch.validateOpeningPlacement === 'function') {
              for (const op of (lvl.entities.openings || []).filter((o) => o.hostWallId === entity.id)) {
                const chk = Arch.validateOpeningPlacement(lvl, op, op.id);
                if (!chk.ok) {
                  entity.end.x = prevEnd.x;
                  entity.end.y = prevEnd.y;
                  throw new Error(`Comprimento incompatível com abertura "${op.label || op.id}": ${chk.error}`);
                }
              }
            }
          }
          if (newDims.thickness !== undefined) entity.thickness = round3(Math.max(0.05, Number(newDims.thickness)));
          if (newDims.height !== undefined) entity.height = round3(Math.max(0.5, Number(newDims.height)));
          if (newDims.elevation !== undefined && Number.isFinite(Number(newDims.elevation))) {
            entity.elevation = round3(Number(newDims.elevation));
          }
          if (newDims.alignment !== undefined) {
            const a = String(newDims.alignment).toLowerCase();
            if (a === 'center' || a === 'interior' || a === 'exterior') entity.alignment = a;
          }
        } else if (ref.entityType === 'opening') {
          const candidate = Object.assign({}, entity, newDims);
          if (Arch && typeof Arch.validateOpeningPlacement === 'function') {
            const check = Arch.validateOpeningPlacement(lvl, candidate, entity.id);
            if (!check.ok) throw new Error(check.error);
          }
          Object.assign(entity, candidate);
        } else if (ref.entityType === 'furniture') {
          if (newDims.w !== undefined) entity.dimensions.w = Math.max(0.1, Number(newDims.w));
          if (newDims.h !== undefined) entity.dimensions.h = Math.max(0.1, Number(newDims.h));
        } else if (ref.entityType === 'foundation') {
          if (newDims.w !== undefined) entity.dimensions.w = round3(Math.max(0.05, Number(newDims.w)));
          if (newDims.l !== undefined) entity.dimensions.l = round3(Math.max(0.05, Number(newDims.l)));
          if (newDims.h !== undefined) entity.dimensions.h = round3(Math.max(0.05, Number(newDims.h)));
          if (newDims.excavationDepth !== undefined) {
            entity.excavationDepth = round3(Math.max(0.05, Number(newDims.excavationDepth)));
          }
        }
      },
      undo() {
        Object.assign(entity, JSON.parse(JSON.stringify(prevSnapshot)));
      },
    };
  }

  function createUpdateEntityCommand(project, ref, patch) {
    const { lvl, entity } = findEntityRecord(project, ref);
    const prevSnapshot = JSON.parse(JSON.stringify(entity));
    const ALLOWED_NEW_WALL_KEYS = new Set(['elevation', 'alignment', 'finishInteriorId', 'finishExteriorId', 'structural']);
    return {
      type: 'update_entity',
      description: `Atualizar ${ref.entityType}`,
      execute() {
        for (const k of Object.keys(patch || {})) {
          if (k === 'id') continue;
          if (k in entity || (ref.entityType === 'wall' && ALLOWED_NEW_WALL_KEYS.has(k))) {
            entity[k] = patch[k] && typeof patch[k] === 'object' ? JSON.parse(JSON.stringify(patch[k])) : patch[k];
          }
        }
        if (ref.entityType === 'room' && root.CasaArchModel) {
          root.CasaArchModel.recalculateRoomsMetrics(lvl);
        }
      },
      undo() {
        Object.assign(entity, JSON.parse(JSON.stringify(prevSnapshot)));
      },
    };
  }

  function createDuplicateEntityCommand(project, selectionManager, offset, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const refs = selectionManager ? selectionManager.getSelected() : [];
    const off = offset || { dx: 0.5, dy: 0.5 };
    const created = [];

    return {
      type: 'duplicate_entity',
      description: `Duplicar ${refs.length} entidade(s)`,
      execute() {
        created.length = 0;
        for (const r of refs) {
          const { lvl, entity } = findEntityRecord(project, r);
          const copy = JSON.parse(JSON.stringify(entity));
          delete copy.id;
          if (r.entityType === 'wall') {
            copy.start.x += off.dx; copy.start.y += off.dy;
            copy.end.x += off.dx; copy.end.y += off.dy;
            const w = Arch.createWall(copy);
            lvl.entities.walls.push(w);
            created.push({ lvl, type: 'wall', item: w });
          } else if (r.entityType === 'room') {
            copy.name = `${copy.name} (Cópia)`;
            copy.boundary = copy.boundary.map((p) => ({ x: p.x + off.dx, y: p.y + off.dy }));
            const rm = Arch.createRoom(copy);
            lvl.entities.rooms.push(rm);
            created.push({ lvl, type: 'room', item: rm });
          } else if (r.entityType === 'furniture') {
            copy.position.x += off.dx; copy.position.y += off.dy;
            const f = Arch.createFurniture(copy);
            lvl.entities.furniture.push(f);
            created.push({ lvl, type: 'furniture', item: f });
          } else if (r.entityType === 'foundation') {
            if (copy.position) { copy.position.x += off.dx; copy.position.y += off.dy; }
            if (copy.start) {
              copy.start.x += off.dx; copy.start.y += off.dy;
              copy.end.x += off.dx; copy.end.y += off.dy;
            }
            copy.label = `${copy.label || 'Fundação'} (Cópia)`;
            delete copy.id;
            const f = Arch.createFoundation(copy);
            if (!lvl.entities.foundations) lvl.entities.foundations = [];
            lvl.entities.foundations.push(f);
            created.push({ lvl, type: 'foundation', item: f });
          }
        }
      },
      undo() {
        for (const c of created) {
          if (c.type === 'wall') c.lvl.entities.walls = c.lvl.entities.walls.filter((x) => x.id !== c.item.id);
          if (c.type === 'room') c.lvl.entities.rooms = c.lvl.entities.rooms.filter((x) => x.id !== c.item.id);
          if (c.type === 'furniture') c.lvl.entities.furniture = c.lvl.entities.furniture.filter((x) => x.id !== c.item.id);
          if (c.type === 'foundation' && c.lvl.entities.foundations) {
            c.lvl.entities.foundations = c.lvl.entities.foundations.filter((x) => x.id !== c.item.id);
          }
        }
      },
    };
  }

  function createSplitWallCommand(project, levelId, wallId, splitPoint, CasaArchModelRef, CasaWallGeometryRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const WG = resolveWallGeometry(CasaWallGeometryRef);
    const lvl = resolveLevel(project, levelId);
    const origWall = lvl.entities.walls.find((w) => w.id === wallId);
    if (!origWall) throw new Error(`Parede não encontrada: ${wallId}`);
    const origSnapshot = JSON.parse(JSON.stringify(origWall));
    const origOpenings = lvl.entities.openings.filter((o) => o.hostWallId === wallId).map((o) => JSON.parse(JSON.stringify(o)));

    let segA = { start: origWall.start, end: splitPoint };
    let segB = { start: splitPoint, end: origWall.end };
    let openingUpdates = null;
    if (WG && typeof WG.computeSplitGeometry === 'function') {
      const sp = WG.computeSplitGeometry(origWall, splitPoint, origOpenings);
      segA = sp.segA;
      segB = sp.segB;
      openingUpdates = sp.openingUpdates;
    }

    const baseProps = {
      thickness: origWall.thickness,
      height: origWall.height,
      elevation: origWall.elevation || 0,
      alignment: origWall.alignment || 'center',
      constructionSystemId: origWall.constructionSystemId,
      materialId: origWall.materialId,
      finishInteriorId: origWall.finishInteriorId || null,
      finishExteriorId: origWall.finishExteriorId || null,
      structural: origWall.structural || null,
      assemblyId: origWall.assemblyId || null,
      assemblyParams: origWall.assemblyParams || null,
    };
    const wA = Arch.createWall(Object.assign({}, baseProps, segA));
    const wB = Arch.createWall(Object.assign({}, baseProps, segB));
    const lenA = Math.hypot(wA.end.x - wA.start.x, wA.end.y - wA.start.y);

    return {
      type: 'split_wall',
      description: 'Dividir parede',
      execute() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wallId);
        lvl.entities.walls.push(wA, wB);
        for (const op of lvl.entities.openings) {
          if (op.hostWallId !== wallId) continue;
          if (openingUpdates) {
            const upd = openingUpdates.find((u) => u.id === op.id);
            if (upd) {
              op.hostWallId = upd.target === 'A' ? wA.id : wB.id;
              op.position = upd.newPosition;
            }
          } else if (op.position <= lenA) {
            op.hostWallId = wA.id;
          } else {
            op.hostWallId = wB.id;
            op.position = Math.round((op.position - lenA) * 100) / 100;
          }
        }
      },
      undo() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wA.id && w.id !== wB.id);
        lvl.entities.walls.push(JSON.parse(JSON.stringify(origSnapshot)));
        lvl.entities.openings = lvl.entities.openings.filter((o) => o.hostWallId !== wA.id && o.hostWallId !== wB.id);
        for (const op of origOpenings) lvl.entities.openings.push(JSON.parse(JSON.stringify(op)));
      },
      walls: [wA, wB],
    };
  }

  function createMergeWallsCommand(project, levelId, wallIdA, wallIdB, CasaArchModelRef, CasaWallGeometryRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const WG = resolveWallGeometry(CasaWallGeometryRef);
    const lvl = resolveLevel(project, levelId);
    const wA = lvl.entities.walls.find((w) => w.id === wallIdA);
    const wB = lvl.entities.walls.find((w) => w.id === wallIdB);
    if (!wA || !wB) throw new Error('Paredes para união não encontradas.');
    const snapA = JSON.parse(JSON.stringify(wA));
    const snapB = JSON.parse(JSON.stringify(wB));
    const origOpenings = lvl.entities.openings
      .filter((o) => o.hostWallId === wallIdA || o.hostWallId === wallIdB)
      .map((o) => JSON.parse(JSON.stringify(o)));

    let start = wA.start;
    let end = wB.end;
    let openingUpdates = null;
    if (WG && typeof WG.computeMergeGeometry === 'function') {
      const mg = WG.computeMergeGeometry(wA, wB, origOpenings);
      start = mg.start;
      end = mg.end;
      openingUpdates = mg.openingUpdates;
    }

    const lenA = Math.hypot(wA.end.x - wA.start.x, wA.end.y - wA.start.y);
    const merged = Arch.createWall({
      start,
      end,
      thickness: wA.thickness,
      height: wA.height,
      elevation: wA.elevation || 0,
      alignment: wA.alignment || 'center',
      constructionSystemId: wA.constructionSystemId,
      materialId: wA.materialId,
      finishInteriorId: wA.finishInteriorId || null,
      finishExteriorId: wA.finishExteriorId || null,
      structural: wA.structural || null,
      assemblyId: wA.assemblyId || null,
      assemblyParams: wA.assemblyParams || null,
    });

    return {
      type: 'merge_walls',
      description: 'Unir paredes',
      execute() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wallIdA && w.id !== wallIdB);
        lvl.entities.walls.push(merged);
        for (const op of lvl.entities.openings) {
          if (op.hostWallId !== wallIdA && op.hostWallId !== wallIdB) continue;
          if (openingUpdates) {
            const upd = openingUpdates.find((u) => u.id === op.id);
            op.hostWallId = merged.id;
            if (upd) op.position = upd.newPosition;
          } else if (op.hostWallId === wallIdA) {
            op.hostWallId = merged.id;
          } else if (op.hostWallId === wallIdB) {
            op.hostWallId = merged.id;
            op.position = Math.round((op.position + lenA) * 100) / 100;
          }
        }
      },
      undo() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== merged.id);
        lvl.entities.walls.push(JSON.parse(JSON.stringify(snapA)), JSON.parse(JSON.stringify(snapB)));
        lvl.entities.openings = lvl.entities.openings.filter((o) => o.hostWallId !== merged.id);
        for (const op of origOpenings) lvl.entities.openings.push(JSON.parse(JSON.stringify(op)));
      },
      mergedWall: merged,
    };
  }

  function createRotateWallCommand(project, levelId, wallId, angleDeg, pivot, CasaWallGeometryRef) {
    const WG = resolveWallGeometry(CasaWallGeometryRef);
    const lvl = resolveLevel(project, levelId);
    const wall = (lvl.entities.walls || []).find((w) => w.id === wallId);
    if (!wall) throw new Error(`Parede não encontrada: ${wallId}`);
    if (!WG || typeof WG.computeRotateWallGeometry !== 'function') {
      throw new Error('CasaWallGeometry indisponível para rotação.');
    }
    const prevStart = { x: wall.start.x, y: wall.start.y };
    const prevEnd = { x: wall.end.x, y: wall.end.y };
    const rot = WG.computeRotateWallGeometry(wall, angleDeg, pivot);
    return {
      type: 'rotate_wall',
      description: `Rotacionar parede (${Number(angleDeg).toFixed(1)}°)`,
      execute() {
        wall.start.x = rot.start.x;
        wall.start.y = rot.start.y;
        wall.end.x = rot.end.x;
        wall.end.y = rot.end.y;
      },
      undo() {
        wall.start.x = prevStart.x;
        wall.start.y = prevStart.y;
        wall.end.x = prevEnd.x;
        wall.end.y = prevEnd.y;
      },
      rotatedGeometry: rot,
    };
  }

  function createTrimExtendWallCommand(project, levelId, targetWallId, boundaryWallId, clickPoint, mode, CasaArchModelRef, CasaWallGeometryRef) {
    const WG = resolveWallGeometry(CasaWallGeometryRef);
    const lvl = resolveLevel(project, levelId);
    const target = (lvl.entities.walls || []).find((w) => w.id === targetWallId);
    const boundary = (lvl.entities.walls || []).find((w) => w.id === boundaryWallId);
    if (!target || !boundary) throw new Error('Parede alvo ou parede limite não encontrada.');
    if (!WG || typeof WG.computeTrimExtendGeometry !== 'function') {
      throw new Error('CasaWallGeometry indisponível para aparar/estender.');
    }
    const hostOpenings = (lvl.entities.openings || []).filter((o) => o.hostWallId === targetWallId);
    const prevStart = { x: target.start.x, y: target.start.y };
    const prevEnd = { x: target.end.x, y: target.end.y };
    const prevOpPos = new Map(hostOpenings.map((o) => [o.id, o.position]));

    const te = WG.computeTrimExtendGeometry(target, boundary, clickPoint, mode, hostOpenings);
    return {
      type: te.mode === 'trim' ? 'trim_wall' : 'extend_wall',
      description: te.mode === 'trim' ? 'Aparar parede' : 'Estender parede',
      execute() {
        target.start.x = te.start.x;
        target.start.y = te.start.y;
        target.end.x = te.end.x;
        target.end.y = te.end.y;
        for (const upd of te.openingUpdates) {
          const op = (lvl.entities.openings || []).find((o) => o.id === upd.id);
          if (op) op.position = upd.newPosition;
        }
      },
      undo() {
        target.start.x = prevStart.x;
        target.start.y = prevStart.y;
        target.end.x = prevEnd.x;
        target.end.y = prevEnd.y;
        for (const [opId, pos] of prevOpPos.entries()) {
          const op = (lvl.entities.openings || []).find((o) => o.id === opId);
          if (op) op.position = pos;
        }
      },
      trimExtendResult: te,
    };
  }

  function createSetMaterialCommand(project, ref, materialId) {
    const { entity } = findEntityRecord(project, ref);
    const field = ref.entityType === 'room' ? 'floorMaterialId' : 'materialId';
    const prevMat = entity[field];
    return {
      type: 'set_material',
      description: `Aplicar material ${materialId}`,
      execute() {
        entity[field] = String(materialId);
      },
      undo() {
        entity[field] = prevMat;
      },
    };
  }

  function cloneSite(site) {
    return site ? JSON.parse(JSON.stringify(site)) : null;
  }

  function resolveArchModel(ref) {
    return ref || root.CasaArchModel || (typeof require === 'function' ? require('./arch-model.js') : null);
  }

  function createSetSiteCommand(project, nextSiteInput, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const prevSite = cloneSite(project.site);
    const builtNext = nextSiteInput ? Arch.createSite(nextSiteInput) : null;
    return {
      type: 'set_site',
      description: builtNext ? 'Configurar terreno do projeto' : 'Remover terreno do projeto',
      execute() {
        project.site = cloneSite(builtNext);
      },
      undo() {
        project.site = cloneSite(prevSite);
      },
    };
  }

  function createUpdateSiteLotCommand(project, patch, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    if (!project.site || !project.site.lot) {
      throw new Error('Terreno não configurado no projeto.');
    }
    const prevLot = JSON.parse(JSON.stringify(project.site.lot));
    const nextLot = Arch.createSiteLot(Object.assign({}, prevLot, patch || {}));
    return {
      type: 'update_site_lot',
      description: 'Atualizar dimensões/orientação do terreno',
      execute() {
        project.site.lot = JSON.parse(JSON.stringify(nextLot));
      },
      undo() {
        project.site.lot = JSON.parse(JSON.stringify(prevLot));
      },
    };
  }

  function createSetPlacementCommand(project, placementPatch, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const prevSite = cloneSite(project.site);
    return {
      type: 'set_placement',
      description: 'Posicionar edificação no terreno',
      execute() {
        Arch.setBuildingPlacement(project, placementPatch);
      },
      undo() {
        project.site = cloneSite(prevSite);
      },
    };
  }

  function createAddFoundationCommand(project, levelId, foundationInput, CasaArchModelRef, CasaFoundationGeometryRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const lvl = resolveLevel(project, levelId);
    if (!lvl.entities.foundations) lvl.entities.foundations = [];
    const foundation = Arch.createFoundation(foundationInput, CasaFoundationGeometryRef);
    return {
      type: 'create_foundation',
      description: `Criar fundação (${foundation.label})`,
      execute() {
        if (!lvl.entities.foundations.some((f) => f.id === foundation.id)) {
          lvl.entities.foundations.push(foundation);
        }
      },
      undo() {
        lvl.entities.foundations = lvl.entities.foundations.filter((f) => f.id !== foundation.id);
      },
      foundation,
    };
  }

  function createAddFoundationsCommand(project, levelId, foundationInputs, CasaArchModelRef, CasaFoundationGeometryRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const lvl = resolveLevel(project, levelId);
    if (!lvl.entities.foundations) lvl.entities.foundations = [];
    const foundations = (foundationInputs || []).map((input) => Arch.createFoundation(input, CasaFoundationGeometryRef));
    return {
      type: 'create_foundations',
      description: `Criar ${foundations.length} fundação(ões)`,
      execute() {
        for (const f of foundations) {
          if (!lvl.entities.foundations.some((x) => x.id === f.id)) {
            lvl.entities.foundations.push(f);
          }
        }
      },
      undo() {
        const ids = new Set(foundations.map((f) => f.id));
        lvl.entities.foundations = lvl.entities.foundations.filter((f) => !ids.has(f.id));
      },
      foundations,
    };
  }

  function createRemoveFoundationCommand(project, levelId, foundationId, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    const lvl = resolveLevel(project, levelId);
    const idx = (lvl.entities.foundations || []).findIndex((f) => f.id === foundationId);
    if (idx < 0) throw new Error(`Fundação não encontrada: ${foundationId}`);
    const removed = JSON.parse(JSON.stringify(lvl.entities.foundations[idx]));
    return {
      type: 'remove_foundation',
      description: `Remover fundação (${removed.label})`,
      execute() {
        lvl.entities.foundations = lvl.entities.foundations.filter((f) => f.id !== foundationId);
      },
      undo() {
        if (!lvl.entities.foundations.some((f) => f.id === foundationId)) {
          lvl.entities.foundations.splice(
            Math.min(idx, lvl.entities.foundations.length), 0,
            JSON.parse(JSON.stringify(removed))
          );
        }
      },
      removed,
    };
  }

  function createAddSiteElementCommand(project, elementInput, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    if (!project.site) {
      throw new Error('Defina o terreno antes de adicionar elementos externos.');
    }
    const element = Arch.createSiteElement(elementInput);
    return {
      type: 'add_site_element',
      description: `Adicionar elemento externo (${element.label})`,
      execute() {
        if (!project.site.elements.some((e) => e.id === element.id)) {
          project.site.elements.push(JSON.parse(JSON.stringify(element)));
        }
      },
      undo() {
        project.site.elements = project.site.elements.filter((e) => e.id !== element.id);
      },
      element,
    };
  }

  function createUpdateSiteElementCommand(project, elementId, patch, CasaArchModelRef) {
    const Arch = resolveArchModel(CasaArchModelRef);
    if (!project.site) throw new Error('Terreno não configurado.');
    const idx = project.site.elements.findIndex((e) => e.id === elementId);
    if (idx < 0) throw new Error(`Elemento externo não encontrado: ${elementId}`);
    const prev = JSON.parse(JSON.stringify(project.site.elements[idx]));
    const next = Arch.createSiteElement(Object.assign({}, prev, patch || {}, { id: elementId }));
    return {
      type: 'update_site_element',
      description: `Editar elemento externo (${next.label})`,
      execute() {
        const curIdx = project.site.elements.findIndex((e) => e.id === elementId);
        if (curIdx >= 0) project.site.elements[curIdx] = JSON.parse(JSON.stringify(next));
      },
      undo() {
        const curIdx = project.site.elements.findIndex((e) => e.id === elementId);
        if (curIdx >= 0) project.site.elements[curIdx] = JSON.parse(JSON.stringify(prev));
      },
    };
  }

  function createRemoveSiteElementCommand(project, elementId) {
    if (!project.site) throw new Error('Terreno não configurado.');
    const idx = project.site.elements.findIndex((e) => e.id === elementId);
    if (idx < 0) throw new Error(`Elemento externo não encontrado: ${elementId}`);
    const removed = JSON.parse(JSON.stringify(project.site.elements[idx]));
    return {
      type: 'remove_site_element',
      description: `Remover elemento externo (${removed.label})`,
      execute() {
        project.site.elements = project.site.elements.filter((e) => e.id !== elementId);
      },
      undo() {
        if (!project.site.elements.some((e) => e.id === elementId)) {
          project.site.elements.splice(Math.min(idx, project.site.elements.length), 0, JSON.parse(JSON.stringify(removed)));
        }
      },
    };
  }

  function createSetWallAssemblyCommand(project, wallId, assemblyId, assemblyParams, resolvedThickness, meta) {
    const lvl = resolveLevel(project);
    const wall = (lvl.entities.walls || []).find((w) => w.id === wallId);
    if (!wall) throw new Error(`Parede não encontrada: ${wallId}`);
    const m = meta && typeof meta === 'object' ? meta : {};
    const prev = {
      assemblyId: wall.assemblyId || null,
      assemblyParams: wall.assemblyParams ? JSON.parse(JSON.stringify(wall.assemblyParams)) : null,
      thickness: wall.thickness,
      constructionSystemId: wall.constructionSystemId,
      materialId: wall.materialId,
    };
    const nextParams = assemblyParams ? JSON.parse(JSON.stringify(assemblyParams)) : null;
    return {
      type: 'set_wall_assembly',
      description: assemblyId ? `Vincular composição ${assemblyId}` : 'Remover composição da parede',
      execute() {
        wall.assemblyId = assemblyId || null;
        wall.assemblyParams = nextParams ? JSON.parse(JSON.stringify(nextParams)) : null;
        if (m.constructionSystemId) {
          wall.constructionSystemId = m.constructionSystemId;
        } else if (assemblyId === 'wall-drywall-standard') {
          wall.constructionSystemId = 'drywall';
        } else if (assemblyId === 'wall-masonry-ceramic') {
          wall.constructionSystemId = 'alvenaria';
        } else if (assemblyId === 'wall-steel-frame') {
          wall.constructionSystemId = 'steel_frame';
        } else if (assemblyId === 'wall-container-40hc') {
          wall.constructionSystemId = 'container';
        } else if (assemblyId === 'wall-wood-frame') {
          wall.constructionSystemId = 'madeira';
        } else if (assemblyId === 'wall-concrete-cast') {
          wall.constructionSystemId = 'concreto';
        } else if (assemblyId === 'wall-glass-partition') {
          wall.constructionSystemId = 'vidro';
        } else if (assemblyId === 'wall-custom-parametric') {
          wall.constructionSystemId = 'personalizado';
        }
        if (m.materialId) {
          wall.materialId = m.materialId;
        } else if (assemblyId === 'wall-drywall-standard') {
          wall.materialId = 'drywall';
        }
        if (Number(resolvedThickness) > 0) {
          wall.thickness = Math.round(Number(resolvedThickness) * 1000) / 1000;
        }
      },
      undo() {
        wall.assemblyId = prev.assemblyId;
        wall.assemblyParams = prev.assemblyParams ? JSON.parse(JSON.stringify(prev.assemblyParams)) : null;
        wall.thickness = prev.thickness;
        wall.constructionSystemId = prev.constructionSystemId;
        wall.materialId = prev.materialId;
      },
    };
  }

  const api = {
    createCommandManager,
    createAddWallCommand,
    createAddRoomCommand,
    createAddOpeningCommand,
    createDeleteSelectedCommand,
    createMoveEntityCommand,
    createResizeEntityCommand,
    createUpdateEntityCommand,
    createDuplicateEntityCommand,
    createSplitWallCommand,
    createMergeWallsCommand,
    createRotateWallCommand,
    createTrimExtendWallCommand,
    createSetMaterialCommand,
    createSetWallAssemblyCommand,
    createSetSiteCommand,
    createUpdateSiteLotCommand,
    createSetPlacementCommand,
    createAddSiteElementCommand,
    createAddFoundationCommand,
    createAddFoundationsCommand,
    createRemoveFoundationCommand,
    createUpdateSiteElementCommand,
    createRemoveSiteElementCommand,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaCommandManager = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
