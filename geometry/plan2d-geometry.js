/**
 * Geometria Pura e Regras de Anotação da Planta 2D (GarCAD Pré-Fase 2)
 * - Polígonos reais de faces de parede e encontros em L / T
 * - Geometria paramétrica de aberturas (dobradiça, lado de giro, correr, embutir, vão livre)
 * - Orientação legível de textos e LOD por nível de zoom (pxPerMeter)
 * Puro em JS (sem DOM, compatível com Browser e Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaPlan2DGeometry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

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
    };
  }

  function clampMiter(pt, fallbackPt, maxDist) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return fallbackPt;
    const dist = Math.hypot(pt.x - fallbackPt.x, pt.y - fallbackPt.y);
    if (dist > maxDist) return fallbackPt;
    return pt;
  }

  function computeWallBasis(w) {
    const dx = Number(w.end.x) - Number(w.start.x);
    const dy = Number(w.end.y) - Number(w.start.y);
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const halfT = (Number(w.thickness) > 0 ? Number(w.thickness) : 0.15) / 2;
    return {
      wall: w,
      len,
      ux,
      uy,
      nx,
      ny,
      halfT,
      sx: Number(w.start.x),
      sy: Number(w.start.y),
      ex: Number(w.end.x),
      ey: Number(w.end.y),
    };
  }

  function resolveEndJoint(target, endPt, outwardDir, allBases) {
    const EPS_END = 0.035;
    const EPS_T = 0.035;
    const fallbackL = { x: endPt.x + target.nx * target.halfT, y: endPt.y + target.ny * target.halfT };
    const fallbackR = { x: endPt.x - target.nx * target.halfT, y: endPt.y - target.ny * target.halfT };
    const uTarget = { x: target.ux, y: target.uy };

    // 1. Verificar encontro em L (outra parede com extremidade coincidente)
    for (const other of allBases) {
      if (other.wall.id === target.wall.id) continue;
      const cross = Math.abs(target.ux * other.uy - target.uy * other.ux);
      if (cross < 0.05) continue; // colineares não precisam de miter angular

      let otherOut = null;
      if (Math.hypot(other.sx - endPt.x, other.sy - endPt.y) <= EPS_END) {
        otherOut = { x: other.ux, y: other.uy };
      } else if (Math.hypot(other.ex - endPt.x, other.ey - endPt.y) <= EPS_END) {
        otherOut = { x: -other.ux, y: -other.uy };
      }
      if (!otherOut) continue;

      const uOther = { x: other.ux, y: other.uy };
      const maxMiter = 2.6 * Math.max(target.halfT, other.halfT);

      // Escolhe para cada face de target a face de other que intersecta mais próximo do canto real
      const oL = { x: other.sx + other.nx * other.halfT, y: other.sy + other.ny * other.halfT };
      const oR = { x: other.sx - other.nx * other.halfT, y: other.sy - other.ny * other.halfT };

      const pickSide = (targetFacePt) => {
        const i1 = intersectLines(targetFacePt, uTarget, oL, uOther);
        const i2 = intersectLines(targetFacePt, uTarget, oR, uOther);
        // A interseção correta em L fica do lado positivo ou negativo conforme orientação relativa;
        // verificamos qual delas se alinha melhor com o vértice deslocado pela meia espessura de other
        const d1 = i1 ? Math.hypot(i1.x - (targetFacePt.x + outwardDir.x * other.halfT), i1.y - (targetFacePt.y + outwardDir.y * other.halfT)) : Infinity;
        const d2 = i2 ? Math.hypot(i2.x - (targetFacePt.x + outwardDir.x * other.halfT), i2.y - (targetFacePt.y + outwardDir.y * other.halfT)) : Infinity;
        const chosen = d1 <= d2 ? i1 : i2;
        return clampMiter(chosen, targetFacePt, maxMiter);
      };

      return {
        left: pickSide(fallbackL),
        right: pickSide(fallbackR),
        jointType: 'L',
      };
    }

    // 2. Verificar encontro em T (extremidade encosta no interior de outra parede host)
    for (const host of allBases) {
      if (host.wall.id === target.wall.id) continue;
      const cross = Math.abs(target.ux * host.uy - target.uy * host.ux);
      if (cross < 0.05) continue;

      const hx = host.ex - host.sx;
      const hy = host.ey - host.sy;
      const tProj = ((endPt.x - host.sx) * hx + (endPt.y - host.sy) * hy) / (host.len * host.len);
      if (tProj <= 0.005 || tProj >= 0.995) continue;

      const projX = host.sx + tProj * hx;
      const projY = host.sy + tProj * hy;
      const dist = Math.hypot(endPt.x - projX, endPt.y - projY);
      if (dist > host.halfT + EPS_T) continue;

      // Cortar ambas as faces exatamente na reta da face mais próxima de host (ou eixo se já passa dele)
      const sideSign = ((endPt.x - outwardDir.x * Math.min(0.2, target.len * 0.25) - host.sx) * host.nx +
        (endPt.y - outwardDir.y * Math.min(0.2, target.len * 0.25) - host.sy) * host.ny) >= 0 ? 1 : -1;
      const hostFacePt = {
        x: host.sx + sideSign * host.nx * host.halfT,
        y: host.sy + sideSign * host.ny * host.halfT,
      };
      const uHost = { x: host.ux, y: host.uy };
      const maxTrim = host.halfT * 2 + target.halfT * 2;
      const cutL = clampMiter(intersectLines(fallbackL, uTarget, hostFacePt, uHost), fallbackL, maxTrim);
      const cutR = clampMiter(intersectLines(fallbackR, uTarget, hostFacePt, uHost), fallbackR, maxTrim);
      return {
        left: cutL,
        right: cutR,
        jointType: 'T',
      };
    }

    return {
      left: fallbackL,
      right: fallbackR,
      jointType: 'free',
    };
  }

  /**
   * Calcula polígonos reais das paredes (faces esquerda e direita + encontros L/T).
   * Delega para CasaWallGeometry (fonte geométrica única) quando disponível.
   */
  function computeWallPolygons(walls, tol) {
    const gObj = typeof globalThis !== 'undefined' ? globalThis : null;
    const WG = (gObj && gObj.CasaWallGeometry) || (typeof require === 'function' ? (() => { try { return require('./wall-geometry.js'); } catch (_) { return null; } })() : null);
    if (WG && typeof WG.computeWallPolygons === 'function') {
      return WG.computeWallPolygons(walls, tol);
    }
    const bases = [];
    for (const w of walls || []) {
      const b = computeWallBasis(w);
      if (b) bases.push(b);
    }

    return bases.map((b) => {
      const startPt = { x: b.sx, y: b.sy };
      const endPt = { x: b.ex, y: b.ey };
      const startJoint = resolveEndJoint(b, startPt, { x: -b.ux, y: -b.uy }, bases);
      const endJoint = resolveEndJoint(b, endPt, { x: b.ux, y: b.uy }, bases);

      const sL = { x: round3(startJoint.left.x), y: round3(startJoint.left.y) };
      const eL = { x: round3(endJoint.left.x), y: round3(endJoint.left.y) };
      const eR = { x: round3(endJoint.right.x), y: round3(endJoint.right.y) };
      const sR = { x: round3(startJoint.right.x), y: round3(startJoint.right.y) };

      return {
        wall: b.wall,
        len: b.len,
        ux: b.ux,
        uy: b.uy,
        nx: b.nx,
        ny: b.ny,
        halfT: b.halfT,
        startJointType: startJoint.jointType,
        endJointType: endJoint.jointType,
        leftFace: [sL, eL],
        rightFace: [sR, eR],
        polygon: [sL, eL, eR, sR],
      };
    });
  }

  function normalizeOpeningStyle(opening) {
    if (!opening) return 'swing';
    if (opening.type === 'window') return 'window';
    const raw = String(opening.openingStyle || opening.style || 'swing').toLowerCase();
    if (raw.includes('sliding')) return 'sliding';
    if (raw.includes('pocket')) return 'pocket';
    if (raw.includes('open_pass') || raw === 'pass' || raw === 'none') return 'open_pass';
    return 'swing';
  }

  /**
   * Calcula geometria 2D exata de uma abertura vinculada à parede hospedeira.
   */
  function computeOpeningGeometry(opening, hostWall) {
    if (!opening || !hostWall) return null;
    const gObj = typeof globalThis !== 'undefined' ? globalThis : null;
    const WG = (gObj && gObj.CasaWallGeometry) || (typeof require === 'function' ? (() => { try { return require('./wall-geometry.js'); } catch (_) { return null; } })() : null);
    const basis = WG && typeof WG.computeWallBasis === 'function' ? WG.computeWallBasis(hostWall) : null;
    const sPt = basis ? basis.centerStart : hostWall.start;
    const ePt = basis ? basis.centerEnd : hostWall.end;
    const dx = Number(ePt.x) - Number(sPt.x);
    const dy = Number(ePt.y) - Number(sPt.y);
    const wallLen = Math.hypot(dx, dy);
    if (wallLen < 1e-6) return null;

    const ux = dx / wallLen;
    const uy = dy / wallLen;
    const nx = -uy;
    const ny = ux;
    const width = Number(opening.width) > 0 ? Number(opening.width) : (opening.type === 'window' ? 1.2 : 0.8);
    const pos = Math.max(width / 2, Math.min(wallLen - width / 2, Number(opening.position) || wallLen / 2));
    const half = width / 2;
    const cx = Number(sPt.x) + ux * pos;
    const cy = Number(sPt.y) + uy * pos;
    const p1 = { x: round3(cx - ux * half), y: round3(cy - uy * half) };
    const p2 = { x: round3(cx + ux * half), y: round3(cy + uy * half) };
    const style = normalizeOpeningStyle(opening);

    const res = {
      id: opening.id,
      type: opening.type,
      style,
      width,
      position: pos,
      wallThickness: Number(hostWall.thickness) > 0 ? Number(hostWall.thickness) : 0.15,
      p1,
      p2,
      center: { x: round3(cx), y: round3(cy) },
      u: { x: ux, y: uy },
      n: { x: nx, y: ny },
    };

    if (style === 'swing') {
      const sd = String(opening.swingDir || '').toLowerCase();
      // Vetores desejados ao longo da parede (hinge->latch) e perpendicular (abertura)
      let desiredOpenVec = { x: nx, y: ny };
      let hingeEnd = 'p1';

      if (sd) {
        const isHorizWall = Math.abs(ux) >= Math.abs(uy);
        const dirVec = {
          left: { x: -1, y: 0 },
          right: { x: 1, y: 0 },
          up: { x: 0, y: -1 },
          down: { x: 0, y: 1 },
        };
        const tokens = sd.split(/[-_\s]+/);
        for (const tk of tokens) {
          const v = dirVec[tk];
          if (!v) continue;
          const alongDot = v.x * ux + v.y * uy;
          const perpDot = v.x * nx + v.y * ny;
          if (isHorizWall && (tk === 'up' || tk === 'down')) {
            desiredOpenVec = v;
          } else if (!isHorizWall && (tk === 'left' || tk === 'right')) {
            desiredOpenVec = v;
          } else if (Math.abs(alongDot) > Math.abs(perpDot)) {
            // Token paralelo à parede indica direção da dobradiça -> latch ou lado da folha
            hingeEnd = alongDot >= 0 ? 'p1' : 'p2';
          } else {
            desiredOpenVec = v;
          }
        }
      }

      const openSign = (desiredOpenVec.x * nx + desiredOpenVec.y * ny) >= 0 ? 1 : -1;
      const openNormal = { x: nx * openSign, y: ny * openSign };
      const hinge = hingeEnd === 'p1' ? p1 : p2;
      const latch = hingeEnd === 'p1' ? p2 : p1;
      const tip = {
        x: round3(hinge.x + openNormal.x * width),
        y: round3(hinge.y + openNormal.y * width),
      };
      const hlx = (latch.x - hinge.x) / width;
      const hly = (latch.y - hinge.y) / width;
      const cross = hlx * openNormal.y - hly * openNormal.x;
      const sweepFlag = cross >= 0 ? 0 : 1;

      res.swing = {
        hinge,
        latch,
        tip,
        openNormal,
        sweepFlag,
      };
    }

    return res;
  }

  /**
   * Normaliza qualquer ângulo de linha/cota para (-90°, +90°], evitando texto invertido.
   */
  function normalizeUprightAngle(angleDeg) {
    let a = Number(angleDeg) || 0;
    a = ((a % 360) + 360) % 360;
    if (a > 180) a -= 360;
    if (a > 90) a -= 180;
    else if (a <= -90) a += 180;
    return a;
  }

  /**
   * Calcula contra-rotação necessária para manter um rótulo 100% horizontal (0°) na tela,
   * descontando rotações acumuladas do objeto e de site.placement.
   */
  function computeCounterRotation(totalParentRotDeg) {
    const a = -Number(totalParentRotDeg || 0);
    let norm = ((a % 360) + 360) % 360;
    if (norm > 180) norm -= 360;
    return Object.is(norm, -0) ? 0 : norm;
  }

  /**
   * Define hierarquia visual (LOD) conforme nível de zoom atual em pixels por metro.
   */
  function computeZoomLod(pxPerMeter) {
    const ppm = Number(pxPerMeter) || 0;
    if (ppm < 22) {
      return {
        tier: 'lot',
        showFurnSymbols: true,
        showFurnLabels: false,
        showRoomAreas: false,
        showInternalWallDims: false,
        showOverallDims: true,
        roomFontPx: 14,
        dimFontPx: 11,
      };
    }
    if (ppm < 65) {
      return {
        tier: 'building',
        showFurnSymbols: true,
        showFurnLabels: false,
        showRoomAreas: true,
        showInternalWallDims: false,
        showOverallDims: true,
        roomFontPx: 10.5,
        dimFontPx: 9.5,
      };
    }
    return {
      tier: 'detail',
      showFurnSymbols: true,
      showFurnLabels: true,
      showRoomAreas: true,
      showInternalWallDims: true,
      showOverallDims: true,
      roomFontPx: 10,
      dimFontPx: 9,
    };
  }

  return {
    computeWallPolygons,
    computeOpeningGeometry,
    normalizeOpeningStyle,
    normalizeUprightAngle,
    computeCounterRotation,
    computeZoomLod,
  };
});
