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

    return {
      type: 'delete_entity',
      description: `Excluir ${refs.length} entidade(s)`,
      execute() {
        removedWalls.length = 0;
        removedRooms.length = 0;
        removedOpenings.length = 0;
        removedFurniture.length = 0;
        const lvl = project.levels[0];
        if (!lvl) return;

        const wallIdsToRemove = new Set(refs.filter((r) => r.entityType === 'wall').map((r) => r.entityId));
        const roomIdsToRemove = new Set(refs.filter((r) => r.entityType === 'room').map((r) => r.entityId));
        const opIdsToRemove = new Set(refs.filter((r) => r.entityType === 'opening').map((r) => r.entityId));
        const furnIdsToRemove = new Set(refs.filter((r) => r.entityType === 'furniture').map((r) => r.entityId));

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
        if (selectionManager) selectionManager.clear();
      },
      undo() {
        const lvl = project.levels[0];
        if (!lvl) return;
        for (const w of removedWalls) lvl.entities.walls.push(w);
        for (const r of removedRooms) lvl.entities.rooms.push(r);
        for (const o of removedOpenings) lvl.entities.openings.push(o);
        for (const f of removedFurniture) lvl.entities.furniture.push(f);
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
    };
    const arr = map[ref.entityType];
    if (!arr) throw new Error(`Tipo de entidade inválido: ${ref.entityType}`);
    const entity = arr.find((e) => e.id === ref.entityId);
    if (!entity) throw new Error(`Entidade não encontrada: ${ref.entityId}`);
    return { lvl, arr, entity };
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
            entity.start.x = Math.round((entity.start.x + dx) * 100) / 100;
            entity.start.y = Math.round((entity.start.y + dy) * 100) / 100;
            entity.end.x = Math.round((entity.end.x + dx) * 100) / 100;
            entity.end.y = Math.round((entity.end.y + dy) * 100) / 100;
          } else if (r.entityType === 'room') {
            for (const p of entity.boundary) {
              p.x = Math.round((p.x + dx) * 100) / 100;
              p.y = Math.round((p.y + dy) * 100) / 100;
            }
          } else if (r.entityType === 'furniture') {
            entity.position.x = Math.round((entity.position.x + dx) * 100) / 100;
            entity.position.y = Math.round((entity.position.y + dy) * 100) / 100;
          } else if (r.entityType === 'opening') {
            entity.position = Math.round(Math.max(0.1, entity.position + dx) * 100) / 100;
          }
        }
      },
      undo() {
        for (const r of refs) {
          const { entity } = findEntityRecord(project, r);
          if (r.entityType === 'wall') {
            entity.start.x = Math.round((entity.start.x - dx) * 100) / 100;
            entity.start.y = Math.round((entity.start.y - dy) * 100) / 100;
            entity.end.x = Math.round((entity.end.x - dx) * 100) / 100;
            entity.end.y = Math.round((entity.end.y - dy) * 100) / 100;
          } else if (r.entityType === 'room') {
            for (const p of entity.boundary) {
              p.x = Math.round((p.x - dx) * 100) / 100;
              p.y = Math.round((p.y - dy) * 100) / 100;
            }
          } else if (r.entityType === 'furniture') {
            entity.position.x = Math.round((entity.position.x - dx) * 100) / 100;
            entity.position.y = Math.round((entity.position.y - dy) * 100) / 100;
          } else if (r.entityType === 'opening') {
            entity.position = Math.round(Math.max(0.1, entity.position - dx) * 100) / 100;
          }
        }
      },
    };
  }

  function createResizeEntityCommand(project, ref, newDims, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const { lvl, entity } = findEntityRecord(project, ref);
    const prevSnapshot = JSON.parse(JSON.stringify(entity));

    return {
      type: 'resize_entity',
      description: `Redimensionar ${ref.entityType}`,
      execute() {
        if (ref.entityType === 'wall') {
          if (newDims.length !== undefined) {
            const targetLen = Math.max(0.1, Number(newDims.length));
            const dx = entity.end.x - entity.start.x;
            const dy = entity.end.y - entity.start.y;
            const curLen = Math.hypot(dx, dy) || 1;
            entity.end.x = Math.round((entity.start.x + (dx / curLen) * targetLen) * 100) / 100;
            entity.end.y = Math.round((entity.start.y + (dy / curLen) * targetLen) * 100) / 100;
          }
          if (newDims.thickness !== undefined) entity.thickness = Math.max(0.05, Number(newDims.thickness));
          if (newDims.height !== undefined) entity.height = Math.max(0.5, Number(newDims.height));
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
    return {
      type: 'update_entity',
      description: `Atualizar ${ref.entityType}`,
      execute() {
        for (const k of Object.keys(patch || {})) {
          if (k !== 'id' && k in entity) entity[k] = patch[k];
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
    const Arch = CasaArchModelRef || root.CasaArchModel;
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
          }
        }
      },
      undo() {
        for (const c of created) {
          if (c.type === 'wall') c.lvl.entities.walls = c.lvl.entities.walls.filter((x) => x.id !== c.item.id);
          if (c.type === 'room') c.lvl.entities.rooms = c.lvl.entities.rooms.filter((x) => x.id !== c.item.id);
          if (c.type === 'furniture') c.lvl.entities.furniture = c.lvl.entities.furniture.filter((x) => x.id !== c.item.id);
        }
      },
    };
  }

  function createSplitWallCommand(project, levelId, wallId, splitPoint, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const lvl = resolveLevel(project, levelId);
    const origWall = lvl.entities.walls.find((w) => w.id === wallId);
    if (!origWall) throw new Error(`Parede não encontrada: ${wallId}`);
    const origSnapshot = JSON.parse(JSON.stringify(origWall));
    const origOpenings = lvl.entities.openings.filter((o) => o.hostWallId === wallId).map((o) => JSON.parse(JSON.stringify(o)));

    const wA = Arch.createWall({
      start: origWall.start,
      end: splitPoint,
      thickness: origWall.thickness,
      height: origWall.height,
      constructionSystemId: origWall.constructionSystemId,
      materialId: origWall.materialId,
    });
    const wB = Arch.createWall({
      start: splitPoint,
      end: origWall.end,
      thickness: origWall.thickness,
      height: origWall.height,
      constructionSystemId: origWall.constructionSystemId,
      materialId: origWall.materialId,
    });
    const lenA = Math.hypot(wA.end.x - wA.start.x, wA.end.y - wA.start.y);

    return {
      type: 'split_wall',
      description: 'Dividir parede',
      execute() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wallId);
        lvl.entities.walls.push(wA, wB);
        for (const op of lvl.entities.openings) {
          if (op.hostWallId === wallId) {
            if (op.position <= lenA) {
              op.hostWallId = wA.id;
            } else {
              op.hostWallId = wB.id;
              op.position = Math.round((op.position - lenA) * 100) / 100;
            }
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

  function createMergeWallsCommand(project, levelId, wallIdA, wallIdB, CasaArchModelRef) {
    const Arch = CasaArchModelRef || root.CasaArchModel;
    const lvl = resolveLevel(project, levelId);
    const wA = lvl.entities.walls.find((w) => w.id === wallIdA);
    const wB = lvl.entities.walls.find((w) => w.id === wallIdB);
    if (!wA || !wB) throw new Error('Paredes para união não encontradas.');
    const snapA = JSON.parse(JSON.stringify(wA));
    const snapB = JSON.parse(JSON.stringify(wB));
    const origOpenings = lvl.entities.openings
      .filter((o) => o.hostWallId === wallIdA || o.hostWallId === wallIdB)
      .map((o) => JSON.parse(JSON.stringify(o)));

    const lenA = Math.hypot(wA.end.x - wA.start.x, wA.end.y - wA.start.y);
    const merged = Arch.createWall({
      start: wA.start,
      end: wB.end,
      thickness: wA.thickness,
      height: wA.height,
      constructionSystemId: wA.constructionSystemId,
      materialId: wA.materialId,
    });

    return {
      type: 'merge_walls',
      description: 'Unir paredes',
      execute() {
        lvl.entities.walls = lvl.entities.walls.filter((w) => w.id !== wallIdA && w.id !== wallIdB);
        lvl.entities.walls.push(merged);
        for (const op of lvl.entities.openings) {
          if (op.hostWallId === wallIdA) {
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
    createSetMaterialCommand,
    createSetWallAssemblyCommand,
    createSetSiteCommand,
    createUpdateSiteLotCommand,
    createSetPlacementCommand,
    createAddSiteElementCommand,
    createUpdateSiteElementCommand,
    createRemoveSiteElementCommand,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaCommandManager = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
