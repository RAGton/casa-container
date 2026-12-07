/**
 * Motor Geométrico de Transformação de Viewport 2D (GarCAD Fase 1)
 * Centraliza screenToWorld(), worldToScreen(), escala uniforme com preserveAspectRatio,
 * zoom proporcional ancorado, pan 1:1, sync de redimensionamento e enquadramento por bounds.
 * Módulo puro em JS (sem dependência de DOM, compatível com Browser e Node.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaViewportTransform = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_UNITS_PER_METER = 100;
  const DEFAULT_PRESERVE_ASPECT_RATIO = 'xMidYMid meet';

  function isValidRect(rect) {
    return Boolean(
      rect &&
      Number.isFinite(rect.width) && rect.width > 0 &&
      Number.isFinite(rect.height) && rect.height > 0
    );
  }

  function isValidViewBox(vb) {
    return Boolean(
      vb &&
      Number.isFinite(vb.x) &&
      Number.isFinite(vb.y) &&
      Number.isFinite(vb.w) && vb.w > 0 &&
      Number.isFinite(vb.h) && vb.h > 0
    );
  }

  function parsePreserveAspectRatio(spec) {
    const raw = String(spec || DEFAULT_PRESERVE_ASPECT_RATIO).trim();
    if (raw === 'none') return { align: 'none', meetOrSlice: 'none' };
    const parts = raw.split(/\s+/);
    const align = parts[0] || 'xMidYMid';
    const meetOrSlice = parts[1] === 'slice' ? 'slice' : 'meet';
    return { align, meetOrSlice };
  }

  function getAlignFactorX(align) {
    if (align.startsWith('xMin')) return 0;
    if (align.startsWith('xMax')) return 1;
    return 0.5;
  }

  function getAlignFactorY(align) {
    if (align.endsWith('YMin')) return 0;
    if (align.endsWith('YMax')) return 1;
    return 0.5;
  }

  /**
   * Calcula escala e offsets exatos do SVG viewBox dentro do retângulo da tela (CSS px),
   * respeitando integralmente o atributo preserveAspectRatio.
   */
  function computeViewportMetrics(vb, rect, preserveAspectRatio, unitsPerMeter) {
    const U = Number(unitsPerMeter) > 0 ? Number(unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    if (!isValidViewBox(vb) || !isValidRect(rect)) {
      return {
        scale: 1,
        scaleX: 1,
        scaleY: 1,
        pxPerMeter: U,
        renderedW: 0,
        renderedH: 0,
        offsetX: 0,
        offsetY: 0,
      };
    }

    const { align, meetOrSlice } = parsePreserveAspectRatio(preserveAspectRatio);
    const rawScaleX = rect.width / vb.w;
    const rawScaleY = rect.height / vb.h;

    if (align === 'none') {
      return {
        scale: Math.min(rawScaleX, rawScaleY),
        scaleX: rawScaleX,
        scaleY: rawScaleY,
        pxPerMeter: Math.min(rawScaleX, rawScaleY) * U,
        renderedW: rect.width,
        renderedH: rect.height,
        offsetX: 0,
        offsetY: 0,
      };
    }

    const scale = meetOrSlice === 'slice'
      ? Math.max(rawScaleX, rawScaleY)
      : Math.min(rawScaleX, rawScaleY);

    const renderedW = vb.w * scale;
    const renderedH = vb.h * scale;
    const offsetX = (rect.width - renderedW) * getAlignFactorX(align);
    const offsetY = (rect.height - renderedH) * getAlignFactorY(align);

    return {
      scale,
      scaleX: scale,
      scaleY: scale,
      pxPerMeter: scale * U,
      renderedW,
      renderedH,
      offsetX,
      offsetY,
    };
  }

  /**
   * Converte coordenadas de tela (clientX, clientY em CSS px) para coordenadas do mundo (metros)
   * e, se houver placement, para o sistema local do edifício.
   */
  function screenToWorld(clientX, clientY, vb, rect, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const par = o.preserveAspectRatio || DEFAULT_PRESERVE_ASPECT_RATIO;
    const m = computeViewportMetrics(vb, rect, par, U);
    const rectLeft = rect && Number.isFinite(rect.left) ? rect.left : 0;
    const rectTop = rect && Number.isFinite(rect.top) ? rect.top : 0;

    const svgX = vb.x + (clientX - rectLeft - m.offsetX) / m.scaleX;
    const svgY = vb.y + (clientY - rectTop - m.offsetY) / m.scaleY;
    const worldX = svgX / U;
    const worldY = svgY / U;

    let x = worldX;
    let y = worldY;
    const pl = o.placement;
    if (pl) {
      const dx = worldX - (Number(pl.x) || 0);
      const dy = worldY - (Number(pl.y) || 0);
      const rad = -((Number(pl.rotationDeg) || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      x = dx * cos - dy * sin;
      y = dx * sin + dy * cos;
    }

    return { x, y, worldX, worldY, svgX, svgY };
  }

  /**
   * Converte coordenadas do mundo (ou locais do edifício quando opts.placement é passado)
   * de volta para coordenadas de tela (clientX, clientY em CSS px). Inversa exata de screenToWorld.
   */
  function worldToScreen(x, y, vb, rect, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const par = o.preserveAspectRatio || DEFAULT_PRESERVE_ASPECT_RATIO;
    const m = computeViewportMetrics(vb, rect, par, U);
    const rectLeft = rect && Number.isFinite(rect.left) ? rect.left : 0;
    const rectTop = rect && Number.isFinite(rect.top) ? rect.top : 0;

    let worldX = Number(x) || 0;
    let worldY = Number(y) || 0;
    const pl = o.placement;
    if (pl) {
      const rad = ((Number(pl.rotationDeg) || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = worldX * cos - worldY * sin;
      const ry = worldX * sin + worldY * cos;
      worldX = rx + (Number(pl.x) || 0);
      worldY = ry + (Number(pl.y) || 0);
    }

    const svgX = worldX * U;
    const svgY = worldY * U;
    const clientX = rectLeft + m.offsetX + (svgX - vb.x) * m.scaleX;
    const clientY = rectTop + m.offsetY + (svgY - vb.y) * m.scaleY;

    return { clientX, clientY, svgX, svgY, worldX, worldY };
  }

  /**
   * Ajusta um viewBox mínimo (minWSvg × minHSvg) centrado em (cxSvg, cySvg)
   * para igualar exatamente a proporção (aspect ratio) do retângulo da viewport.
   */
  function fitViewBoxToAspect(cxSvg, cySvg, minWSvg, minHSvg, rect) {
    let vbW = Math.max(1e-3, Number(minWSvg) || 1200);
    let vbH = Math.max(1e-3, Number(minHSvg) || 800);

    if (isValidRect(rect)) {
      const aspect = rect.width / rect.height;
      if (vbW / vbH < aspect) {
        vbW = vbH * aspect;
      } else {
        vbH = vbW / aspect;
      }
    }

    return {
      x: cxSvg - vbW / 2,
      y: cySvg - vbH / 2,
      w: vbW,
      h: vbH,
    };
  }

  /**
   * Enquadra um bounding box em metros dentro da viewport, aplicando margem proporcional
   * e garantindo proporção exata com o retângulo do SVG.
   */
  function fitBoundsToViewport(boundsM, rect, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const paddingRatio = Number.isFinite(o.paddingRatio) ? Math.max(0, o.paddingRatio) : 0.14;
    const minMarginM = Number.isFinite(o.minMarginM) ? Math.max(0, o.minMarginM) : 0.8;
    const minSpanM = Number.isFinite(o.minSpanM) ? Math.max(0.5, o.minSpanM) : 2.0;

    if (
      !boundsM ||
      !Number.isFinite(boundsM.minX) ||
      !Number.isFinite(boundsM.maxX) ||
      !Number.isFinite(boundsM.minY) ||
      !Number.isFinite(boundsM.maxY)
    ) {
      return fitViewBoxToAspect(0, 0, 12 * U, 8 * U, rect);
    }

    const rawSpanX = Math.max(0, boundsM.maxX - boundsM.minX);
    const rawSpanY = Math.max(0, boundsM.maxY - boundsM.minY);
    const spanX = Math.max(minSpanM, rawSpanX);
    const spanY = Math.max(minSpanM, rawSpanY);
    const margin = Math.max(minMarginM, Math.max(spanX, spanY) * paddingRatio);

    const cx = ((boundsM.minX + boundsM.maxX) / 2) * U;
    const cy = ((boundsM.minY + boundsM.maxY) / 2) * U;

    return fitViewBoxToAspect(
      cx,
      cy,
      (spanX + margin * 2) * U,
      (spanY + margin * 2) * U,
      rect
    );
  }

  /**
   * Aplica zoom proporcional em torno de um ponto âncora na tela (anchorClientX, anchorClientY),
   * preservando rigorosamente o aspect ratio da viewport sem jamais achatar W/H independentemente.
   */
  function zoomViewBox(vb, rect, factor, anchorClientX, anchorClientY, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const par = o.preserveAspectRatio || DEFAULT_PRESERVE_ASPECT_RATIO;
    const minSpanM = Number(o.minSpanM) > 0 ? Number(o.minSpanM) : 0.5;
    const maxSpanM = Number(o.maxSpanM) > 0 ? Number(o.maxSpanM) : 180;
    const f = Number(factor);

    if (!isValidViewBox(vb) || !Number.isFinite(f) || f <= 0) {
      return Object.assign({}, vb);
    }

    // Normaliza o viewBox atual para o aspect ratio exato do rect antes do zoom,
    // mantendo a mesma escala efetiva (evita qualquer herança de letterbox/pillarbox).
    let baseVb = { x: vb.x, y: vb.y, w: vb.w, h: vb.h };
    if (isValidRect(rect)) {
      const m = computeViewportMetrics(baseVb, rect, par, U);
      const cx = baseVb.x + baseVb.w / 2;
      const cy = baseVb.y + baseVb.h / 2;
      const normW = rect.width / m.scale;
      const normH = rect.height / m.scale;
      baseVb = {
        x: cx - normW / 2,
        y: cy - normH / 2,
        w: normW,
        h: normH,
      };
    }

    // Determina ponto âncora em SVG e fração relativa dentro de baseVb
    let anchorSvgX = baseVb.x + baseVb.w / 2;
    let anchorSvgY = baseVb.y + baseVb.h / 2;
    if (
      isValidRect(rect) &&
      Number.isFinite(anchorClientX) &&
      Number.isFinite(anchorClientY)
    ) {
      const pt = screenToWorld(anchorClientX, anchorClientY, baseVb, rect, {
        unitsPerMeter: U,
        preserveAspectRatio: par,
      });
      anchorSvgX = pt.svgX;
      anchorSvgY = pt.svgY;
    }

    const rx = (anchorSvgX - baseVb.x) / baseVb.w;
    const ry = (anchorSvgY - baseVb.y) / baseVb.h;

    // Clamping uniforme: aplica o MESMO fator a W e H para preservar 100% do aspect ratio
    const minSpanSvg = minSpanM * U;
    const maxSpanSvg = maxSpanM * U;
    const minFactor = Math.max(minSpanSvg / baseVb.w, minSpanSvg / baseVb.h);
    const maxFactor = Math.min(maxSpanSvg / baseVb.w, maxSpanSvg / baseVb.h);

    let clampedFactor = f;
    if (minFactor <= maxFactor) {
      clampedFactor = Math.max(minFactor, Math.min(maxFactor, f));
    }

    const newW = baseVb.w * clampedFactor;
    const newH = baseVb.h * clampedFactor;

    return {
      x: anchorSvgX - rx * newW,
      y: anchorSvgY - ry * newH,
      w: newW,
      h: newH,
    };
  }

  /**
   * Aplica pan em unidades SVG proporcional à escala real de tela (1:1 com o ponteiro).
   */
  function panViewBox(vb, rect, dxPx, dyPx, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const par = o.preserveAspectRatio || DEFAULT_PRESERVE_ASPECT_RATIO;
    if (!isValidViewBox(vb) || !isValidRect(rect)) {
      return Object.assign({}, vb);
    }
    const m = computeViewportMetrics(vb, rect, par, U);
    return {
      x: vb.x - (Number(dxPx) || 0) / m.scaleX,
      y: vb.y - (Number(dyPx) || 0) / m.scaleY,
      w: vb.w,
      h: vb.h,
    };
  }

  /**
   * Sincroniza o viewBox após redimensionamento da janela ou abertura/recolhimento da sidebar,
   * preservando o centro do mundo e a escala em pixels por metro.
   */
  function syncViewBoxToResize(vb, prevRect, nextRect, opts) {
    const o = opts || {};
    const U = Number(o.unitsPerMeter) > 0 ? Number(o.unitsPerMeter) : DEFAULT_UNITS_PER_METER;
    const par = o.preserveAspectRatio || DEFAULT_PRESERVE_ASPECT_RATIO;
    if (!isValidViewBox(vb) || !isValidRect(nextRect)) {
      return Object.assign({}, vb);
    }

    const cx = vb.x + vb.w / 2;
    const cy = vb.y + vb.h / 2;

    if (isValidRect(prevRect)) {
      const prevMetrics = computeViewportMetrics(vb, prevRect, par, U);
      if (prevMetrics.scale > 0) {
        const newW = nextRect.width / prevMetrics.scale;
        const newH = nextRect.height / prevMetrics.scale;
        return {
          x: cx - newW / 2,
          y: cy - newH / 2,
          w: newW,
          h: newH,
        };
      }
    }

    return fitViewBoxToAspect(cx, cy, vb.w, vb.h, nextRect);
  }

  return {
    DEFAULT_UNITS_PER_METER,
    DEFAULT_PRESERVE_ASPECT_RATIO,
    computeViewportMetrics,
    screenToWorld,
    worldToScreen,
    fitViewBoxToAspect,
    fitBoundsToViewport,
    zoomViewBox,
    panViewBox,
    syncViewBoxToResize,
  };
});
