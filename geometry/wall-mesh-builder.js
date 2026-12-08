(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CasaWallMeshBuilder = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerpPoint(a, b, t) {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  }

  /**
   * Interpolates a point along a 2-point face [p0, p1] at longitudinal parameter s in [0, len].
   */
  function sampleFaceAt(face, len, s) {
    if (!Array.isArray(face) || face.length < 2 || len <= 1e-6) {
      return face && face[0] ? { x: face[0].x, y: face[0].y } : { x: 0, y: 0 };
    }
    const t = clamp(s / len, 0, 1);
    return lerpPoint(face[0], face[face.length - 1], t);
  }

  /**
   * Computes outward 2D normal for a directed edge from p0 to p1 (assuming CCW or CW;
   * we orient quads explicitly).
   */
  function pushQuad(positions, normals, uvs, indices, p0, p1, p2, p3, nx, ny, nz, u0, v0, u1, v1) {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    for (let i = 0; i < 4; i++) {
      normals.push(nx, ny, nz);
    }
    uvs.push(
      u0, v0,
      u1, v0,
      u1, v1,
      u0, v1
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /**
   * Builds a 3D prism mesh buffer from a 2D quad [l0, l1, r1, r0] in plan space (x, y -> 3D x, z)
   * extruded from yBot to yTop.
   * Material groups:
   *   0 = caps (top, bottom, end/opening jamb faces)
   *   1 = leftFace (exterior)
   *   2 = rightFace (interior)
   */
  function buildPrismBuffers(l0, l1, r1, r0, yBot, yTop, s0, s1) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const groups = [];

    const h = yTop - yBot;
    if (h <= 1e-5) {
      return {
        positions: new Float32Array(0),
        normals: new Float32Array(0),
        uvs: new Float32Array(0),
        indices: new Uint32Array(0),
        groups: [],
      };
    }

    const uLen = Math.max(0.01, s1 - s0);

    // Group 1: Left face (l0 -> l1)
    const g1Start = indices.length;
    {
      const dx = l1.x - l0.x;
      const dy = l1.y - l0.y;
      const d = Math.hypot(dx, dy) || 1;
      // In Three.js (x, y_up, z=plan_y), left of (dx, dz) is (dz, 0, -dx) or (-dz, 0, dx)
      // Outward normal for leftFace:
      const nx = dy / d;
      const nz = -dx / d;
      pushQuad(
        positions, normals, uvs, indices,
        [l0.x, yBot, l0.y],
        [l1.x, yBot, l1.y],
        [l1.x, yTop, l1.y],
        [l0.x, yTop, l0.y],
        nx, 0, nz,
        s0, yBot, s1, yTop
      );
    }
    const g1Count = indices.length - g1Start;
    groups.push({ start: g1Start, count: g1Count, materialIndex: 1 });

    // Group 2: Right face (r1 -> r0)
    const g2Start = indices.length;
    {
      const dx = r0.x - r1.x;
      const dy = r0.y - r1.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dy / d;
      const nz = -dx / d;
      pushQuad(
        positions, normals, uvs, indices,
        [r1.x, yBot, r1.y],
        [r0.x, yBot, r0.y],
        [r0.x, yTop, r0.y],
        [r1.x, yTop, r1.y],
        nx, 0, nz,
        s0, yBot, s1, yTop
      );
    }
    const g2Count = indices.length - g2Start;
    groups.push({ start: g2Start, count: g2Count, materialIndex: 2 });

    // Group 0: Caps (top, bottom, start cap r0->l0, end cap l1->r1)
    const g0Start = indices.length;
    // Top cap
    pushQuad(
      positions, normals, uvs, indices,
      [l0.x, yTop, l0.y],
      [l1.x, yTop, l1.y],
      [r1.x, yTop, r1.y],
      [r0.x, yTop, r0.y],
      0, 1, 0,
      0, 0, uLen, Math.hypot(r0.x - l0.x, r0.y - l0.y)
    );
    // Bottom cap
    pushQuad(
      positions, normals, uvs, indices,
      [r0.x, yBot, r0.y],
      [r1.x, yBot, r1.y],
      [l1.x, yBot, l1.y],
      [l0.x, yBot, l0.y],
      0, -1, 0,
      0, 0, uLen, Math.hypot(r0.x - l0.x, r0.y - l0.y)
    );
    // Start cap (r0 -> l0)
    {
      const dx = l0.x - r0.x;
      const dy = l0.y - r0.y;
      const d = Math.hypot(dx, dy) || 1;
      pushQuad(
        positions, normals, uvs, indices,
        [r0.x, yBot, r0.y],
        [l0.x, yBot, l0.y],
        [l0.x, yTop, l0.y],
        [r0.x, yTop, r0.y],
        dy / d, 0, -dx / d,
        0, yBot, d, yTop
      );
    }
    // End cap (l1 -> r1)
    {
      const dx = r1.x - l1.x;
      const dy = r1.y - l1.y;
      const d = Math.hypot(dx, dy) || 1;
      pushQuad(
        positions, normals, uvs, indices,
        [l1.x, yBot, l1.y],
        [r1.x, yBot, r1.y],
        [r1.x, yTop, r1.y],
        [l1.x, yTop, l1.y],
        dy / d, 0, -dx / d,
        0, yBot, d, yTop
      );
    }
    const g0Count = indices.length - g0Start;
    groups.push({ start: g0Start, count: g0Count, materialIndex: 0 });

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices),
      groups,
    };
  }

  /**
   * Computes longitudinal wall segments (solid piers, sills, headers) around openings
   * using the real leftFace / rightFace from CasaWallGeometry.
   */
  function buildWallSegmentsData(wallPoly, openings, options = {}) {
    const len = wallPoly.len || wallPoly.length || 0;
    if (len < 0.02) return [];
    const wallH = Number.isFinite(Number(options.height)) ? Number(options.height) : ((wallPoly.wall && wallPoly.wall.height) || wallPoly.height || 2.9);
    const baseY = Number.isFinite(Number(options.baseY)) ? Number(options.baseY) : 0;
    const rawElev = wallPoly.wall && wallPoly.wall.elevation !== undefined ? wallPoly.wall.elevation : wallPoly.elevation;
    const elev = Number.isFinite(Number(rawElev)) ? Number(rawElev) : 0;
    const yOrigin = baseY + elev;

    const sortedOps = (openings || [])
      .map((op) => {
        const w = Number(op.width) || 0.8;
        const pos = Number(op.position) || 0;
        const s0 = clamp(pos - w / 2, 0.01, len - 0.01);
        const s1 = clamp(pos + w / 2, 0.01, len - 0.01);
        const sill = op.type === 'window' ? clamp(Number(op.sillHeight) || 0.9, 0, wallH - 0.1) : 0;
        const opH = Number(op.height) || (op.type === 'window' ? 1.2 : 2.1);
        const head = clamp(sill + opH, sill + 0.05, wallH);
        return { op, s0, s1, sill, head };
      })
      .filter((item) => item.s1 - item.s0 > 0.02)
      .sort((a, b) => a.s0 - b.s0);

    const segments = [];
    const addSeg = (s0, s1, zBot, zTop) => {
      if (s1 - s0 <= 0.01 || zTop - zBot <= 0.01) return;
      const l0 = sampleFaceAt(wallPoly.leftFace, len, s0);
      const l1 = sampleFaceAt(wallPoly.leftFace, len, s1);
      const r1 = sampleFaceAt(wallPoly.rightFace, len, s1);
      const r0 = sampleFaceAt(wallPoly.rightFace, len, s0);
      segments.push({
        s0,
        s1,
        yBot: yOrigin + zBot,
        yTop: yOrigin + zTop,
        meshData: buildPrismBuffers(l0, l1, r1, r0, yOrigin + zBot, yOrigin + zTop, s0, s1),
      });
    };

    let cursor = 0;
    for (const item of sortedOps) {
      if (item.s0 > cursor + 0.01) {
        addSeg(cursor, item.s0, 0, wallH);
      }
      if (item.sill > 0.01) {
        addSeg(item.s0, item.s1, 0, item.sill);
      }
      if (item.head < wallH - 0.01) {
        addSeg(item.s0, item.s1, item.head, wallH);
      }
      cursor = Math.max(cursor, item.s1);
    }
    if (cursor < len - 0.01) {
      addSeg(cursor, len, 0, wallH);
    }

    return segments;
  }

  /**
   * Ear-clipping triangulation for simple 2D polygons (supports L-shaped, oblique, irregular rooms).
   */
  function signedArea2D(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a * 0.5;
  }

  function pointInTriangle2D(p, a, b, c) {
    const cross = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    const d1 = cross(p, a, b);
    const d2 = cross(p, b, c);
    const d3 = cross(p, c, a);
    const hasNeg = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
    const hasPos = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
    return !(hasNeg && hasPos);
  }

  function triangulatePolygon2D(boundary) {
    if (!Array.isArray(boundary) || boundary.length < 3) return [];
    const pts = boundary.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));
    // Ensure CCW
    if (signedArea2D(pts) < 0) pts.reverse();

    const idx = pts.map((_, i) => i);
    const tris = [];
    let guard = 0;
    while (idx.length > 3 && guard < 2000) {
      guard++;
      let earFound = false;
      for (let i = 0; i < idx.length; i++) {
        const i0 = idx[(i - 1 + idx.length) % idx.length];
        const i1 = idx[i];
        const i2 = idx[(i + 1) % idx.length];
        const a = pts[i0];
        const b = pts[i1];
        const c = pts[i2];
        const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        if (cross <= 1e-9) continue;
        let hasInside = false;
        for (let j = 0; j < idx.length; j++) {
          const ij = idx[j];
          if (ij === i0 || ij === i1 || ij === i2) continue;
          if (pointInTriangle2D(pts[ij], a, b, c)) {
            hasInside = true;
            break;
          }
        }
        if (!hasInside) {
          tris.push([a, b, c]);
          idx.splice(i, 1);
          earFound = true;
          break;
        }
      }
      if (!earFound) break;
    }
    if (idx.length === 3) {
      tris.push([pts[idx[0]], pts[idx[1]], pts[idx[2]]]);
    }
    return tris;
  }

  /**
   * Builds a 3D slab BufferGeometry-compatible data object from a 2D room boundary polygon.
   */
  function buildFloorPolygonData(boundary, thickness = 0.08, elevation = 0) {
    const tris = triangulatePolygon2D(boundary);
    if (tris.length === 0) return null;

    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const yBot = elevation;
    const yTop = elevation + thickness;

    // Top face (+Y)
    for (const [a, b, c] of tris) {
      const base = positions.length / 3;
      positions.push(a.x, yTop, a.y, c.x, yTop, c.y, b.x, yTop, b.y);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(a.x, a.y, c.x, c.y, b.x, b.y);
      indices.push(base, base + 1, base + 2);
    }

    // Bottom face (-Y)
    for (const [a, b, c] of tris) {
      const base = positions.length / 3;
      positions.push(a.x, yBot, a.y, b.x, yBot, b.y, c.x, yBot, c.y);
      normals.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
      uvs.push(a.x, a.y, b.x, b.y, c.x, c.y);
      indices.push(base, base + 1, base + 2);
    }

    // Side perimeter walls
    const pts = boundary.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));
    if (signedArea2D(pts) < 0) pts.reverse();
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const d = Math.hypot(dx, dy);
      if (d <= 1e-6) continue;
      const nx = dy / d;
      const nz = -dx / d;
      pushQuad(
        positions, normals, uvs, indices,
        [p0.x, yBot, p0.y],
        [p1.x, yBot, p1.y],
        [p1.x, yTop, p1.y],
        [p0.x, yTop, p0.y],
        nx, 0, nz,
        0, yBot, d, yTop
      );
    }

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint32Array(indices),
    };
  }

  function toThreeBufferGeometry(THREE, meshData) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(meshData.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(meshData.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(meshData.uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(meshData.indices, 1));
    if (Array.isArray(meshData.groups)) {
      for (const g of meshData.groups) {
        geo.addGroup(g.start, g.count, g.materialIndex);
      }
    }
    geo.computeBoundingSphere();
    return geo;
  }

  return {
    sampleFaceAt,
    buildPrismBuffers,
    buildWallSegmentsData,
    triangulatePolygon2D,
    buildFloorPolygonData,
    toThreeBufferGeometry,
  };
});
