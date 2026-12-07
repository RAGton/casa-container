/**
 * Motor Geométrico Paramétrico de Paredes (GarCAD Fase 2)
 * Fonte única de verdade para:
 * - Linha de referência, alinhamento (center / interior / exterior) e faces esquerda/direita
 * - Polígonos reais das paredes e cálculo de junções L, T e cruzamentos (X)
 * - Detecção de paralelismo, coincidência e validação de geometria degenerada
 * - Construtores (2 pontos, comprimento+ângulo, retângulo, paralela/offset, continuação)
 * - Operações com integridade de aberturas (dividir, unir, aparar, estender, rotacionar)
 * Módulo puro em JS (sem DOM, compatível com Browser e Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaWallGeometry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_TOLERANCE = {
    endpointSnapM: 0.035,
    junctionSnapM: 0.035,
    collinearAngleSin: 0.05,
    parallelSin: 0.02,
    coincidentDistM: 0.02,
    minLengthM: 0.05,
    maxMiterRatio: 2.6,
  };

  const VALID_ALIGNMENTS = new Set(['center', 'interior', 'exterior']);

  function resolveTol(tol) {
    return Object.assign({}, DEFAULT_TOLERANCE, tol || {});
  }

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function intersectLines(p1, d1, p2, d2) {
    const denom = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(denom) < 1e-6) return null;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const t = (dx * d2.y - dy * d2.x) / denom;
    return {
      x: p1.x + t * d1.x,
      y: p1.y + t * d1.y,
      t,
    };
  }

  function clampMiter(pt, fallbackPt, maxDist) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return fallbackPt;
    const dist = Math.hypot(pt.x - fallbackPt.x, pt.y - fallbackPt.y);
    if (dist > maxDist) return fallbackPt;
    return pt;
  }

  function normalizeAlignment(alignment) {
    const a = String(alignment || 'center').toLowerCase();
    return VALID_ALIGNMENTS.has(a) ? a : 'center';
  }

  /**
   * Valida parede contra geometria degenerada ou parâmetros inválidos.
   */
  function validateWallGeometry(wall, tol) {
    const t = resolveTol(tol);
    if (!wall || !wall.start || !wall.end) {
      return { ok: false, error: 'Parede exige pontos start e end.', length: 0 };
    }
    const sx = Number(wall.start.x), sy = Number(wall.start.y);
    const ex = Number(wall.end.x), ey = Number(wall.end.y);
    if (![sx, sy, ex, ey].every(Number.isFinite)) {
      return { ok: false, error: 'Coordenadas inválidas na parede.', length: 0 };
    }
    const length = Math.hypot(ex - sx, ey - sy);
    if (length < t.minLengthM) {
      return { ok: false, error: `Parede degenerada: comprimento mínimo é ${t.minLengthM} m.`, length };
    }
    const thickness = wall.thickness !== undefined ? Number(wall.thickness) : 0.15;
    if (!Number.isFinite(thickness) || thickness <= 0 || thickness > 3.0) {
      return { ok: false, error: 'Espessura da parede inválida.', length };
    }
    const height = wall.height !== undefined ? Number(wall.height) : 2.9;
    if (!Number.isFinite(height) || height <= 0 || height > 30) {
      return { ok: false, error: 'Altura da parede inválida.', length };
    }
    if (wall.alignment !== undefined && !VALID_ALIGNMENTS.has(String(wall.alignment).toLowerCase())) {
      return { ok: false, error: `Alinhamento inválido: ${wall.alignment}`, length };
    }
    return { ok: true, length };
  }

  /**
   * Calcula base geométrica completa da parede: linha de referência, eixo central
   * deslocado conforme alinhamento (center | interior | exterior) e faces esquerda/direita.
   */
  function computeWallBasis(w, tol) {
    const t = resolveTol(tol);
    if (!w || !w.start || !w.end) return null;
    const sx = Number(w.start.x), sy = Number(w.start.y);
    const ex = Number(w.end.x), ey = Number(w.end.y);
    if (![sx, sy, ex, ey].every(Number.isFinite)) return null;
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy);
    if (len < t.minLengthM * 0.2) return null;

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const thickness = Number(w.thickness) > 0 ? Number(w.thickness) : 0.15;
    const halfT = thickness / 2;
    const alignment = normalizeAlignment(w.alignment);

    // interior: face direita sobre a linha de referência (corpo deslocado +halfT para esquerda)
    // exterior: face esquerda sobre a linha de referência (corpo deslocado -halfT para direita)
    const centerOffset = alignment === 'interior' ? halfT : alignment === 'exterior' ? -halfT : 0;

    const csx = sx + nx * centerOffset;
    const csy = sy + ny * centerOffset;
    const cex = ex + nx * centerOffset;
    const cey = ey + ny * centerOffset;

    const sL = { x: round3(csx + nx * halfT), y: round3(csy + ny * halfT) };
    const eL = { x: round3(cex + nx * halfT), y: round3(cey + ny * halfT) };
    const sR = { x: round3(csx - nx * halfT), y: round3(csy - ny * halfT) };
    const eR = { x: round3(cex - nx * halfT), y: round3(cey - ny * halfT) };

    return {
      wall: w,
      len,
      angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      ux,
      uy,
      nx,
      ny,
      thickness,
      halfT,
      alignment,
      centerOffset,
      elevation: Number.isFinite(Number(w.elevation)) ? Number(w.elevation) : 0,
      refStart: { x: sx, y: sy },
      refEnd: { x: ex, y: ey },
      sx,
      sy,
      ex,
      ey,
      csx,
      csy,
      cex,
      cey,
      centerStart: { x: csx, y: csy },
      centerEnd: { x: cex, y: cey },
      leftFace: [sL, eL],
      rightFace: [sR, eR],
    };
  }

  /**
   * Verifica paralelismo e colinearidade entre duas paredes usando seu eixo central real.
   */
  function areWallsParallel(wA, wB, tol) {
    const t = resolveTol(tol);
    const a = computeWallBasis(wA, t);
    const b = computeWallBasis(wB, t);
    if (!a || !b) return { parallel: false, collinear: false, distanceM: Infinity };
    const cross = Math.abs(a.ux * b.uy - a.uy * b.ux);
    const parallel = cross <= t.parallelSin;
    if (!parallel) return { parallel: false, collinear: false, distanceM: Infinity };
    const vx = b.csx - a.csx;
    const vy = b.csy - a.csy;
    const distanceM = Math.abs(vx * a.nx + vy * a.ny);
    return {
      parallel: true,
      collinear: distanceM <= t.coincidentDistM,
      distanceM: round3(distanceM),
    };
  }

  /**
   * Detecta pares de paredes com segmentos colineares sobrepostos (coincidentes).
   */
  function detectCoincidentSegments(walls, tol) {
    const t = resolveTol(tol);
    const bases = (walls || []).map((w) => computeWallBasis(w, t)).filter(Boolean);
    const hits = [];

    for (let i = 0; i < bases.length; i++) {
      for (let j = i + 1; j < bases.length; j++) {
        const a = bases[i];
        const b = bases[j];
        const cross = Math.abs(a.ux * b.uy - a.uy * b.ux);
        if (cross > t.collinearAngleSin) continue;
        const distPerp = Math.abs((b.csx - a.csx) * a.nx + (b.csy - a.csy) * a.ny);
        if (distPerp > t.coincidentDistM) continue;

        const p0 = (b.csx - a.csx) * a.ux + (b.csy - a.csy) * a.uy;
        const p1 = (b.cex - a.csx) * a.ux + (b.cey - a.csy) * a.uy;
        const bMin = Math.min(p0, p1);
        const bMax = Math.max(p0, p1);
        const overlap = Math.min(a.len, bMax) - Math.max(0, bMin);
        if (overlap >= t.minLengthM) {
          hits.push({
            wallIdA: a.wall.id,
            wallIdB: b.wall.id,
            overlapLengthM: round3(overlap),
          });
        }
      }
    }
    return hits;
  }

  function resolveEndJoint(target, endCenterPt, endRefPt, outwardDir, allBases, tol) {
    const fallbackL = { x: endCenterPt.x + target.nx * target.halfT, y: endCenterPt.y + target.ny * target.halfT };
    const fallbackR = { x: endCenterPt.x - target.nx * target.halfT, y: endCenterPt.y - target.ny * target.halfT };
    const uTarget = { x: target.ux, y: target.uy };

    // 1. Encontro em L: verifica extremidade conectada na linha de referência OU no eixo central
    for (const other of allBases) {
      if (other.wall.id === target.wall.id) continue;
      const cross = Math.abs(target.ux * other.uy - target.uy * other.ux);
      if (cross <= tol.collinearAngleSin) continue;

      const matchRefStart = Math.hypot(other.sx - endRefPt.x, other.sy - endRefPt.y) <= tol.endpointSnapM;
      const matchRefEnd = Math.hypot(other.ex - endRefPt.x, other.ey - endRefPt.y) <= tol.endpointSnapM;
      const matchCenterStart = Math.hypot(other.csx - endCenterPt.x, other.csy - endCenterPt.y) <= tol.endpointSnapM;
      const matchCenterEnd = Math.hypot(other.cex - endCenterPt.x, other.cey - endCenterPt.y) <= tol.endpointSnapM;
      if (!matchRefStart && !matchRefEnd && !matchCenterStart && !matchCenterEnd) continue;

      const uOther = { x: other.ux, y: other.uy };
      const maxMiter = tol.maxMiterRatio * Math.max(target.halfT, other.halfT) + Math.abs(target.centerOffset) + Math.abs(other.centerOffset);

      const dRefS = Math.hypot(other.sx - endRefPt.x, other.sy - endRefPt.y);
      const dRefE = Math.hypot(other.ex - endRefPt.x, other.ey - endRefPt.y);
      const dCenS = Math.hypot(other.csx - endCenterPt.x, other.csy - endCenterPt.y);
      const dCenE = Math.hypot(other.cex - endCenterPt.x, other.cey - endCenterPt.y);
      const isOtherStart = Math.min(dRefS, dCenS) <= Math.min(dRefE, dCenE);
      const dOut = isOtherStart ? { x: other.ux, y: other.uy } : { x: -other.ux, y: -other.uy };
      const nTurnO = { x: -dOut.y, y: dOut.x };
      const oChainLeft = { x: other.csx + nTurnO.x * other.halfT, y: other.csy + nTurnO.y * other.halfT };
      const oChainRight = { x: other.csx - nTurnO.x * other.halfT, y: other.csy - nTurnO.y * other.halfT };
      const targetForward = (outwardDir.x * target.ux + outwardDir.y * target.uy) >= 0;
      const oForLeft = targetForward ? oChainLeft : oChainRight;
      const oForRight = targetForward ? oChainRight : oChainLeft;

      return {
        left: clampMiter(intersectLines(fallbackL, uTarget, oForLeft, uOther), fallbackL, maxMiter),
        right: clampMiter(intersectLines(fallbackR, uTarget, oForRight, uOther), fallbackR, maxMiter),
        jointType: 'L',
        connectedWallId: other.wall.id,
      };
    }

    // 2. Encontro em T: extremidade encosta no interior de outra parede host
    for (const host of allBases) {
      if (host.wall.id === target.wall.id) continue;
      const cross = Math.abs(target.ux * host.uy - target.uy * host.ux);
      if (cross <= tol.collinearAngleSin) continue;

      const hx = host.cex - host.csx;
      const hy = host.cey - host.csy;
      const tProj = ((endCenterPt.x - host.csx) * hx + (endCenterPt.y - host.csy) * hy) / (host.len * host.len);
      if (tProj <= 0.005 || tProj >= 0.995) continue;

      const projX = host.csx + tProj * hx;
      const projY = host.csy + tProj * hy;
      const dist = Math.hypot(endCenterPt.x - projX, endCenterPt.y - projY);
      if (dist > host.halfT + tol.junctionSnapM) continue;

      const sampleBack = {
        x: endCenterPt.x - outwardDir.x * Math.min(0.2, target.len * 0.25),
        y: endCenterPt.y - outwardDir.y * Math.min(0.2, target.len * 0.25),
      };
      const sideSign = ((sampleBack.x - host.csx) * host.nx + (sampleBack.y - host.csy) * host.ny) >= 0 ? 1 : -1;
      const hostFacePt = {
        x: host.csx + sideSign * host.nx * host.halfT,
        y: host.csy + sideSign * host.ny * host.halfT,
      };
      const uHost = { x: host.ux, y: host.uy };
      const maxTrim = host.halfT * 2 + target.halfT * 2;
      return {
        left: clampMiter(intersectLines(fallbackL, uTarget, hostFacePt, uHost), fallbackL, maxTrim),
        right: clampMiter(intersectLines(fallbackR, uTarget, hostFacePt, uHost), fallbackR, maxTrim),
        jointType: 'T',
        connectedWallId: host.wall.id,
      };
    }

    return {
      left: fallbackL,
      right: fallbackR,
      jointType: 'free',
      connectedWallId: null,
    };
  }

  /**
   * Calcula polígonos reais de todas as paredes, suas faces e cruzamentos (X).
   */
  function computeWallPolygons(walls, tol) {
    const t = resolveTol(tol);
    const bases = (walls || []).map((w) => computeWallBasis(w, t)).filter(Boolean);

    // Detectar cruzamentos internos (X) entre paredes não paralelas
    const crossingsByWall = new Map();
    for (const b of bases) crossingsByWall.set(b.wall.id, []);

    for (let i = 0; i < bases.length; i++) {
      for (let j = i + 1; j < bases.length; j++) {
        const a = bases[i];
        const b = bases[j];
        const denom = a.ux * b.uy - a.uy * b.ux;
        if (Math.abs(denom) <= t.collinearAngleSin) continue;
        const dx = b.csx - a.csx;
        const dy = b.csy - a.csy;
        const ta = (dx * b.uy - dy * b.ux) / denom;
        const tb = (dx * a.uy - dy * a.ux) / denom;
        const padA = Math.min(0.15 * a.len, a.halfT + t.junctionSnapM);
        const padB = Math.min(0.15 * b.len, b.halfT + t.junctionSnapM);
        if (ta > padA && ta < a.len - padA && tb > padB && tb < b.len - padB) {
          const pt = { x: round3(a.csx + a.ux * ta), y: round3(a.csy + a.uy * ta) };
          crossingsByWall.get(a.wall.id).push({ otherWallId: b.wall.id, point: pt, distanceAlongM: round3(ta) });
          crossingsByWall.get(b.wall.id).push({ otherWallId: a.wall.id, point: pt, distanceAlongM: round3(tb) });
        }
      }
    }

    return bases.map((b) => {
      const startJoint = resolveEndJoint(b, b.centerStart, b.refStart, { x: -b.ux, y: -b.uy }, bases, t);
      const endJoint = resolveEndJoint(b, b.centerEnd, b.refEnd, { x: b.ux, y: b.uy }, bases, t);

      const sL = { x: round3(startJoint.left.x), y: round3(startJoint.left.y) };
      const eL = { x: round3(endJoint.left.x), y: round3(endJoint.left.y) };
      const eR = { x: round3(endJoint.right.x), y: round3(endJoint.right.y) };
      const sR = { x: round3(startJoint.right.x), y: round3(startJoint.right.y) };

      return {
        wall: b.wall,
        basis: b,
        len: b.len,
        ux: b.ux,
        uy: b.uy,
        nx: b.nx,
        ny: b.ny,
        halfT: b.halfT,
        alignment: b.alignment,
        centerStart: b.centerStart,
        centerEnd: b.centerEnd,
        refStart: b.refStart,
        refEnd: b.refEnd,
        startJointType: startJoint.jointType,
        endJointType: endJoint.jointType,
        startConnectedWallId: startJoint.connectedWallId,
        endConnectedWallId: endJoint.connectedWallId,
        crossings: crossingsByWall.get(b.wall.id) || [],
        leftFace: [sL, eL],
        rightFace: [sR, eR],
        polygon: [sL, eL, eR, sR],
      };
    });
  }

  // ==================== CONSTRUTORES DE MODOS DE CRIAÇÃO ====================
  function buildWallFromLengthAngle(start, lengthM, angleDeg, props) {
    const len = Number(lengthM);
    if (!Number.isFinite(len) || len < DEFAULT_TOLERANCE.minLengthM) {
      throw new Error(`Comprimento mínimo da parede é ${DEFAULT_TOLERANCE.minLengthM} m.`);
    }
    const rad = (Number(angleDeg || 0) * Math.PI) / 180;
    const sx = Number(start.x) || 0;
    const sy = Number(start.y) || 0;
    const ex = round3(sx + Math.cos(rad) * len);
    const ey = round3(sy + Math.sin(rad) * len);
    return Object.assign({}, props || {}, {
      start: { x: round3(sx), y: round3(sy) },
      end: { x: ex, y: ey },
    });
  }

  function buildRectangleWalls(p1, p2, props) {
    const x0 = round3(Math.min(Number(p1.x), Number(p2.x)));
    const x1 = round3(Math.max(Number(p1.x), Number(p2.x)));
    const y0 = round3(Math.min(Number(p1.y), Number(p2.y)));
    const y1 = round3(Math.max(Number(p1.y), Number(p2.y)));
    if (x1 - x0 < 0.1 || y1 - y0 < 0.1) {
      throw new Error('Retângulo de paredes exige largura e comprimento mínimos de 0,10 m.');
    }
    const base = Object.assign({}, props || {});
    return [
      Object.assign({}, base, { start: { x: x0, y: y0 }, end: { x: x1, y: y0 } }),
      Object.assign({}, base, { start: { x: x1, y: y0 }, end: { x: x1, y: y1 } }),
      Object.assign({}, base, { start: { x: x1, y: y1 }, end: { x: x0, y: y1 } }),
      Object.assign({}, base, { start: { x: x0, y: y1 }, end: { x: x0, y: y0 } }),
    ];
  }

  function buildParallelWall(sourceWall, offsetM, side, props) {
    const b = computeWallBasis(sourceWall);
    if (!b) throw new Error('Parede de referência inválida.');
    const dist = Number(offsetM);
    if (!Number.isFinite(dist) || dist < 0.05) {
      throw new Error('Offset paralelo deve ser >= 0,05 m.');
    }
    const sign = Number(side) < 0 ? -1 : 1;
    const ox = b.nx * dist * sign;
    const oy = b.ny * dist * sign;
    return Object.assign({
      thickness: sourceWall.thickness,
      height: sourceWall.height,
      elevation: sourceWall.elevation || 0,
      alignment: sourceWall.alignment || 'center',
      constructionSystemId: sourceWall.constructionSystemId,
      materialId: sourceWall.materialId,
    }, props || {}, {
      start: { x: round3(b.sx + ox), y: round3(b.sy + oy) },
      end: { x: round3(b.ex + ox), y: round3(b.ey + oy) },
    });
  }

  function buildWallContinuation(sourceWall, fromEnd, endPt, props) {
    const b = computeWallBasis(sourceWall);
    if (!b) throw new Error('Parede de origem inválida.');
    const anchor = fromEnd === 'start' ? b.refStart : b.refEnd;
    if (Math.hypot(endPt.x - anchor.x, endPt.y - anchor.y) < DEFAULT_TOLERANCE.minLengthM) {
      throw new Error(`Comprimento mínimo da parede é ${DEFAULT_TOLERANCE.minLengthM} m.`);
    }
    return Object.assign({
      thickness: sourceWall.thickness,
      height: sourceWall.height,
      elevation: sourceWall.elevation || 0,
      alignment: sourceWall.alignment || 'center',
      constructionSystemId: sourceWall.constructionSystemId,
      materialId: sourceWall.materialId,
      finishInteriorId: sourceWall.finishInteriorId || null,
      finishExteriorId: sourceWall.finishExteriorId || null,
    }, props || {}, {
      start: { x: round3(anchor.x), y: round3(anchor.y) },
      end: { x: round3(endPt.x), y: round3(endPt.y) },
    });
  }

  // ==================== OPERAÇÕES DE EDIÇÃO COM INTEGRIDADE DE ABERTURAS ====================
  function computeSplitGeometry(wall, splitPoint, openings, tol) {
    const t = resolveTol(tol);
    const b = computeWallBasis(wall, t);
    if (!b) throw new Error('Parede inválida para divisão.');

    const px = Number(splitPoint.x) - b.sx;
    const py = Number(splitPoint.y) - b.sy;
    const projDist = Math.max(0, Math.min(b.len, px * b.ux + py * b.uy));
    if (projDist < t.minLengthM || b.len - projDist < t.minLengthM) {
      throw new Error('Ponto de divisão muito próximo da extremidade da parede.');
    }

    const ptOnRef = {
      x: round3(b.sx + b.ux * projDist),
      y: round3(b.sy + b.uy * projDist),
    };
    const lenA = Math.hypot(ptOnRef.x - b.sx, ptOnRef.y - b.sy);

    const hostOps = (openings || []).filter((o) => o.hostWallId === wall.id);
    const opsForA = [];
    const opsForB = [];
    for (const op of hostOps) {
      const half = (Number(op.width) || 0.8) / 2;
      const pos = Number(op.position) || 0;
      if (pos - half < lenA - 0.01 && pos + half > lenA + 0.01) {
        throw new Error(`Não é possível dividir a parede atravessando a abertura "${op.label || op.id}".`);
      }
      if (pos <= lenA) {
        opsForA.push({ id: op.id, target: 'A', newPosition: round3(pos) });
      } else {
        opsForB.push({ id: op.id, target: 'B', newPosition: round3(pos - lenA) });
      }
    }

    return {
      splitPoint: ptOnRef,
      lenA: round3(lenA),
      lenB: round3(b.len - lenA),
      segA: { start: { x: round3(b.sx), y: round3(b.sy) }, end: ptOnRef },
      segB: { start: ptOnRef, end: { x: round3(b.ex), y: round3(b.ey) } },
      openingUpdates: [...opsForA, ...opsForB],
    };
  }

  function computeMergeGeometry(wallA, wallB, openings, tol) {
    const t = resolveTol(tol);
    const a = computeWallBasis(wallA, t);
    const b = computeWallBasis(wallB, t);
    if (!a || !b) throw new Error('Paredes inválidas para união.');

    const par = areWallsParallel(wallA, wallB, t);
    if (!par.collinear) {
      throw new Error('Apenas paredes colineares podem ser unidas.');
    }

    const eps = t.endpointSnapM;
    let newStart = null;
    let newEnd = null;
    if (Math.hypot(a.ex - b.sx, a.ey - b.sy) <= eps) {
      newStart = a.refStart; newEnd = b.refEnd;
    } else if (Math.hypot(b.ex - a.sx, b.ey - a.sy) <= eps) {
      newStart = b.refStart; newEnd = a.refEnd;
    } else if (Math.hypot(a.ex - b.ex, a.ey - b.ey) <= eps) {
      newStart = a.refStart; newEnd = b.refStart;
    } else if (Math.hypot(a.sx - b.sx, a.sy - b.sy) <= eps) {
      newStart = a.refEnd; newEnd = b.refEnd;
    } else {
      throw new Error('As paredes selecionadas não estão conectadas por uma extremidade comum.');
    }

    const mdx = newEnd.x - newStart.x;
    const mdy = newEnd.y - newStart.y;
    const mLen = Math.hypot(mdx, mdy);
    if (mLen < t.minLengthM) throw new Error('Resultado da união é degenerado.');
    const mux = mdx / mLen;
    const muy = mdy / mLen;

    const openingUpdates = [];
    for (const op of openings || []) {
      const host = op.hostWallId === wallA.id ? a : (op.hostWallId === wallB.id ? b : null);
      if (!host) continue;
      const opCenterX = host.sx + host.ux * Number(op.position);
      const opCenterY = host.sy + host.uy * Number(op.position);
      const newPos = round3((opCenterX - newStart.x) * mux + (opCenterY - newStart.y) * muy);
      openingUpdates.push({ id: op.id, newPosition: newPos });
    }

    return {
      start: { x: round3(newStart.x), y: round3(newStart.y) },
      end: { x: round3(newEnd.x), y: round3(newEnd.y) },
      length: round3(mLen),
      openingUpdates,
    };
  }

  function computeTrimExtendGeometry(targetWall, boundaryWall, clickPoint, mode, openings, tol) {
    const t = resolveTol(tol);
    const tw = computeWallBasis(targetWall, t);
    const bw = computeWallBasis(boundaryWall, t);
    if (!tw || !bw) throw new Error('Parede inválida para aparar/estender.');

    const inter = intersectLines(tw.refStart, { x: tw.ux, y: tw.uy }, bw.refStart, { x: bw.ux, y: bw.uy });
    if (!inter) throw new Error('Paredes paralelas não possuem ponto de interseção para aparar/estender.');

    const ix = round3(inter.x);
    const iy = round3(inter.y);
    const tParam = (ix - tw.sx) * tw.ux + (iy - tw.sy) * tw.uy;

    const opMode = mode === 'trim' || mode === 'extend' ? mode : (tParam > 0 && tParam < tw.len ? 'trim' : 'extend');

    let newStart = { x: round3(tw.sx), y: round3(tw.sy) };
    let newEnd = { x: round3(tw.ex), y: round3(tw.ey) };
    let startShiftAlong = 0;

    if (opMode === 'trim') {
      if (tParam <= t.minLengthM || tParam >= tw.len - t.minLengthM) {
        throw new Error('A parede limite não cruza o interior da parede alvo para aparar.');
      }
      const clickT = clickPoint
        ? (Number(clickPoint.x) - tw.sx) * tw.ux + (Number(clickPoint.y) - tw.sy) * tw.uy
        : tw.len * 0.9;
      // Remove o lado clicado (mantém o lado oposto)
      if (clickT >= tParam) {
        newEnd = { x: ix, y: iy };
      } else {
        newStart = { x: ix, y: iy };
        startShiftAlong = tParam;
      }
    } else {
      // extend: estende a extremidade mais próxima da interseção
      const distStart = Math.hypot(ix - tw.sx, iy - tw.sy);
      const distEnd = Math.hypot(ix - tw.ex, iy - tw.ey);
      if (distStart < distEnd) {
        newStart = { x: ix, y: iy };
        startShiftAlong = tParam; // negativo
      } else {
        newEnd = { x: ix, y: iy };
      }
    }

    const newLen = Math.hypot(newEnd.x - newStart.x, newEnd.y - newStart.y);
    if (newLen < t.minLengthM) throw new Error('Resultado de aparar/estender é menor que o comprimento mínimo.');

    const openingUpdates = [];
    for (const op of (openings || []).filter((o) => o.hostWallId === targetWall.id)) {
      const newPos = round3(Number(op.position) - startShiftAlong);
      const half = (Number(op.width) || 0.8) / 2;
      if (newPos - half < -0.01 || newPos + half > newLen + 0.01) {
        throw new Error(`Operação inválida: abertura "${op.label || op.id}" ficaria fora dos limites da parede.`);
      }
      openingUpdates.push({ id: op.id, newPosition: newPos });
    }

    return {
      mode: opMode,
      intersection: { x: ix, y: iy },
      start: newStart,
      end: newEnd,
      length: round3(newLen),
      openingUpdates,
    };
  }

  function computeRotateWallGeometry(wall, angleDeg, pivot) {
    const b = computeWallBasis(wall);
    if (!b) throw new Error('Parede inválida para rotação.');
    const px = pivot && Number.isFinite(Number(pivot.x)) ? Number(pivot.x) : (b.sx + b.ex) / 2;
    const py = pivot && Number.isFinite(Number(pivot.y)) ? Number(pivot.y) : (b.sy + b.ey) / 2;
    const rad = (Number(angleDeg || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rot = (pt) => {
      const dx = pt.x - px;
      const dy = pt.y - py;
      return {
        x: round3(px + dx * cos - dy * sin),
        y: round3(py + dx * sin + dy * cos),
      };
    };
    return {
      start: rot(b.refStart),
      end: rot(b.refEnd),
      pivot: { x: round3(px), y: round3(py) },
    };
  }

  return {
    DEFAULT_TOLERANCE,
    VALID_ALIGNMENTS,
    normalizeAlignment,
    validateWallGeometry,
    computeWallBasis,
    areWallsParallel,
    detectCoincidentSegments,
    computeWallPolygons,
    buildWallFromLengthAngle,
    buildRectangleWalls,
    buildParallelWall,
    buildWallContinuation,
    computeSplitGeometry,
    computeMergeGeometry,
    computeTrimExtendGeometry,
    computeRotateWallGeometry,
  };
});
