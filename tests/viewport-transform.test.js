const test = require('node:test');
const assert = require('node:assert/strict');

const VT = require('../geometry/viewport-transform.js');
const SnapEngine = require('../snap-engine.js');
const ArchModel = require('../arch-model.js');

const TOLERANCE_M = 1e-6;

test('screenToWorld e worldToScreen: round-trip exato em letterbox, pillarbox, quadrado e com placement rotacionado', () => {
  const cases = [
    {
      name: 'pillarbox (viewport larga, viewBox estreito)',
      vb: { x: -100, y: -100, w: 600, h: 1200 },
      rect: { left: 72, top: 48, width: 1000, height: 680 },
      placement: null,
    },
    {
      name: 'letterbox (viewport estreita, viewBox largo)',
      vb: { x: 0, y: 0, w: 2400, h: 600 },
      rect: { left: 0, top: 48, width: 390, height: 740 },
      placement: null,
    },
    {
      name: 'com placement transladado e rotacionado (edificio no lote)',
      vb: { x: -200, y: -100, w: 1800, h: 1100 },
      rect: { left: 72, top: 52, width: 966, height: 710.8 },
      placement: { x: 0.32, y: 12.0, rotationDeg: 27.5 },
    },
  ];

  const screenFractions = [0.02, 0.15, 0.5, 0.85, 0.98];

  for (const c of cases) {
    for (const fx of screenFractions) {
      for (const fy of screenFractions) {
        const cx = c.rect.left + c.rect.width * fx;
        const cy = c.rect.top + c.rect.height * fy;
        const world = VT.screenToWorld(cx, cy, c.vb, c.rect, { placement: c.placement });
        const back = VT.worldToScreen(world.x, world.y, c.vb, c.rect, { placement: c.placement });
        assert.ok(Math.abs(back.clientX - cx) < 1e-9, `${c.name}: clientX round-trip`);
        assert.ok(Math.abs(back.clientY - cy) < 1e-9, `${c.name}: clientY round-trip`);

        // Também valida round-trip inverso a partir do mundo
        const world2 = VT.screenToWorld(back.clientX, back.clientY, c.vb, c.rect, { placement: c.placement });
        assert.ok(Math.hypot(world2.x - world.x, world2.y - world.y) < TOLERANCE_M, `${c.name}: world round-trip < 1e-6 m`);
      }
    }
  }
});

test('zoomViewBox: preserva aspect ratio exato no zoom mínimo, intermediário e máximo e ancora o ponteiro', () => {
  const rect = { left: 72, top: 48, width: 966, height: 710.8125 };
  const rectAspect = rect.width / rect.height;

  // Inicia propositalmente com viewBox antigo distorcido (como no bug anterior de zoomBy)
  let vb = { x: 191.9, y: 1400.6, w: 616.3, h: 2233.6 };

  // Normaliza e faz zoom in até mínimo
  for (let i = 0; i < 40; i++) {
    vb = VT.zoomViewBox(vb, rect, 0.82, rect.left + rect.width * 0.25, rect.top + rect.height * 0.3);
    assert.ok(Math.abs(vb.w / vb.h - rectAspect) < 1e-9, `aspect ratio mantido no zoom in passo ${i}`);
  }
  const minSpan = Math.min(vb.w / 100, vb.h / 100);
  assert.ok(minSpan >= 0.4999, 'zoom mínimo respeitado sem achatar aspect ratio');

  // Testa preservação exata do ponto âncora em zoom intermediário
  const anchorX = rect.left + rect.width * 0.78;
  const anchorY = rect.top + rect.height * 0.22;
  const before = VT.screenToWorld(anchorX, anchorY, vb, rect);
  const zoomed = VT.zoomViewBox(vb, rect, 1.35, anchorX, anchorY);
  const after = VT.screenToWorld(anchorX, anchorY, zoomed, rect);
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < TOLERANCE_M, 'ponto sob ponteiro imóvel no zoom');

  // Zoom out até máximo
  vb = zoomed;
  for (let i = 0; i < 50; i++) {
    vb = VT.zoomViewBox(vb, rect, 1.22, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
    assert.ok(Math.abs(vb.w / vb.h - rectAspect) < 1e-9, `aspect ratio mantido no zoom out passo ${i}`);
  }
  const maxSpan = Math.max(vb.w / 100, vb.h / 100);
  assert.ok(maxSpan <= 180.0001, 'zoom máximo respeitado sem achatar aspect ratio');
});

test('panViewBox e syncViewBoxToResize: deslocamento 1:1 com ponteiro e preservação de centro/escala no resize', () => {
  const rect1 = { left: 72, top: 48, width: 966, height: 710 };
  const vb0 = VT.fitBoundsToViewport({ minX: 0, minY: 0, maxX: 12, maxY: 8 }, rect1);

  // Pan horizontal e vertical
  const p0 = VT.screenToWorld(rect1.left + 400, rect1.top + 300, vb0, rect1);
  const vbPanned = VT.panViewBox(vb0, rect1, 145, -83);
  const pAfter = VT.screenToWorld(rect1.left + 400 + 145, rect1.top + 300 - 83, vbPanned, rect1);
  assert.ok(Math.hypot(pAfter.x - p0.x, pAfter.y - p0.y) < TOLERANCE_M, 'pan mantém ponto agarrado sob ponteiro');

  // Resize (ex: sidebar recolhida e janela reduzida)
  const rect2 = { left: 72, top: 48, width: 1294, height: 540 };
  const vbResized = VT.syncViewBoxToResize(vbPanned, rect1, rect2);
  const m1 = VT.computeViewportMetrics(vbPanned, rect1);
  const m2 = VT.computeViewportMetrics(vbResized, rect2);
  assert.ok(Math.abs(m1.pxPerMeter - m2.pxPerMeter) < 1e-6, 'escala px/m preservada após resize');
  assert.ok(Math.abs(vbResized.w / vbResized.h - rect2.width / rect2.height) < 1e-9, 'aspect ratio alinhado ao novo rect');

  const centerBefore = VT.screenToWorld(rect1.left + rect1.width / 2, rect1.top + rect1.height / 2, vbPanned, rect1);
  const centerAfter = VT.screenToWorld(rect2.left + rect2.width / 2, rect2.top + rect2.height / 2, vbResized, rect2);
  assert.ok(Math.hypot(centerAfter.x - centerBefore.x, centerAfter.y - centerBefore.y) < TOLERANCE_M, 'centro do mundo preservado após resize');
});

test('SnapEngine desligado não aplica snap nem grade e createWall preserva precisão milimétrica', () => {
  const snap = SnapEngine.createSnapEngine();
  const lvl = {
    entities: {
      walls: [{ id: 'w1', start: { x: 1.0, y: 2.0 }, end: { x: 5.0, y: 2.0 } }],
    },
  };

  // Ligado: próximo a endpoint captura (1, 2)
  const resOn = snap.snapPoint({ x: 1.024, y: 2.018 }, lvl, { pxPerMeter: 80 });
  assert.equal(resOn.snapped, true);
  assert.equal(resOn.type, 'endpoint');
  assert.deepEqual(resOn.point, { x: 1, y: 2 });

  // Desligado: não captura endpoint e NÃO cai na grade (0.05 m)
  snap.setMasterEnabled(false);
  assert.equal(snap.isEnabled(), false);

  const raw = { x: 1.024, y: 2.018 };
  const resOff = snap.snapPoint(raw, lvl, { pxPerMeter: 80 });
  assert.equal(resOff.snapped, false);
  assert.equal(resOff.type, 'none');
  assert.equal(resOff.indicator, null);
  assert.ok(Math.abs(resOff.point.x - raw.x) < 0.001);
  assert.ok(Math.abs(resOff.point.y - raw.y) < 0.001);

  // createWall preserva 3 casas decimais (< 0.001 m)
  const w = ArchModel.createWall({ start: { x: 1.024, y: 2.018 }, end: { x: 4.379, y: 5.612 } });
  assert.deepEqual(w.start, { x: 1.024, y: 2.018 });
  assert.deepEqual(w.end, { x: 4.379, y: 5.612 });
});
