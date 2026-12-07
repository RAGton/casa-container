(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CasaPBRMaterialRegistry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_MAX_TEXTURE_SIZE = 512;

  /**
   * Biblioteca inicial de 16 materiais arquitetônicos PBR com escala física em metros.
   */
  const DEFAULT_MATERIAL_DEFINITIONS = [
    {
      id: 'concreto-aparente',
      name: 'Concreto Aparente',
      category: 'concreto',
      materialType: 'standard',
      physicalSizeM: { width: 2.0, height: 2.0 },
      proceduralKind: 'concrete_raw',
      pbr: {
        color: '#9ca3af',
        roughness: 0.82,
        metalness: 0.02,
        normalScale: 0.75,
        aoMapIntensity: 0.55,
        envMapIntensity: 0.85,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'concreto-pintado',
      name: 'Concreto Pintado',
      category: 'concreto',
      materialType: 'standard',
      physicalSizeM: { width: 1.5, height: 1.5 },
      proceduralKind: 'concrete_painted',
      pbr: {
        color: '#e2e8f0',
        roughness: 0.62,
        metalness: 0.0,
        normalScale: 0.35,
        aoMapIntensity: 0.35,
        envMapIntensity: 0.9,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true },
    },
    {
      id: 'reboco',
      name: 'Reboco Acrílico',
      category: 'pinturas',
      materialType: 'standard',
      physicalSizeM: { width: 1.5, height: 1.5 },
      proceduralKind: 'plaster',
      pbr: {
        color: '#f1f5f9',
        roughness: 0.88,
        metalness: 0.0,
        normalScale: 0.4,
        bumpScale: 0.015,
        envMapIntensity: 0.8,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, bumpMap: true },
    },
    {
      id: 'drywall',
      name: 'Drywall Gesso Acartonado',
      category: 'revestimentos',
      materialType: 'standard',
      physicalSizeM: { width: 1.2, height: 2.4 },
      proceduralKind: 'drywall',
      pbr: {
        color: '#f8fafc',
        roughness: 0.78,
        metalness: 0.0,
        normalScale: 0.18,
        envMapIntensity: 0.85,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true },
    },
    {
      id: 'madeira-natural',
      name: 'Madeira Natural',
      category: 'madeira',
      materialType: 'standard',
      physicalSizeM: { width: 0.2, height: 1.2 },
      proceduralKind: 'wood_natural',
      pbr: {
        color: '#a46d3f',
        roughness: 0.56,
        metalness: 0.0,
        normalScale: 0.6,
        aoMapIntensity: 0.4,
        envMapIntensity: 0.9,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'madeira-envernizada',
      name: 'Madeira Envernizada',
      category: 'madeira',
      materialType: 'physical',
      physicalSizeM: { width: 0.2, height: 1.2 },
      proceduralKind: 'wood_varnished',
      pbr: {
        color: '#7c4620',
        roughness: 0.28,
        metalness: 0.0,
        clearcoat: 0.78,
        clearcoatRoughness: 0.14,
        ior: 1.5,
        normalScale: 0.45,
        envMapIntensity: 1.05,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true },
    },
    {
      id: 'porcelanato',
      name: 'Porcelanato Acetinado 60×60',
      category: 'porcelanato',
      materialType: 'standard',
      physicalSizeM: { width: 0.6, height: 0.6 },
      proceduralKind: 'porcelain_tile',
      pbr: {
        color: '#d6d3cd',
        roughness: 0.34,
        metalness: 0.02,
        normalScale: 0.3,
        aoMapIntensity: 0.45,
        envMapIntensity: 1.0,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'ceramica',
      name: 'Cerâmica Fosca 45×45',
      category: 'ceramica',
      materialType: 'standard',
      physicalSizeM: { width: 0.45, height: 0.45 },
      proceduralKind: 'ceramic_tile',
      pbr: {
        color: '#c98a63',
        roughness: 0.52,
        metalness: 0.0,
        normalScale: 0.45,
        aoMapIntensity: 0.5,
        envMapIntensity: 0.9,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'granito',
      name: 'Granito Cinza Polido',
      category: 'granito',
      materialType: 'physical',
      physicalSizeM: { width: 0.8, height: 0.8 },
      proceduralKind: 'granite',
      pbr: {
        color: '#6b7280',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.45,
        clearcoatRoughness: 0.12,
        ior: 1.55,
        normalScale: 0.25,
        envMapIntensity: 1.1,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true },
    },
    {
      id: 'marmore',
      name: 'Mármore Carrara',
      category: 'marmore',
      materialType: 'physical',
      physicalSizeM: { width: 1.2, height: 1.2 },
      proceduralKind: 'marble',
      pbr: {
        color: '#f3f4f6',
        roughness: 0.18,
        metalness: 0.0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.1,
        ior: 1.52,
        normalScale: 0.2,
        envMapIntensity: 1.1,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true },
    },
    {
      id: 'vidro-transparente',
      name: 'Vidro Transparente Temperado',
      category: 'vidro',
      materialType: 'physical',
      physicalSizeM: { width: 1.0, height: 1.0 },
      proceduralKind: 'glass',
      pbr: {
        color: '#e0f2fe',
        roughness: 0.04,
        metalness: 0.0,
        transmission: 0.94,
        ior: 1.5,
        thickness: 0.02,
        attenuationColor: '#bae6fd',
        attenuationDistance: 2.5,
        envMapIntensity: 1.2,
      },
      maps: {},
      pathTracerHints: {
        interactiveOpacityFallback: 0.34,
        requiresTransmissiveBounces: 4,
      },
    },
    {
      id: 'metal-pintado',
      name: 'Metal Pintado Eletrostático',
      category: 'aco',
      materialType: 'standard',
      physicalSizeM: { width: 0.8, height: 0.8 },
      proceduralKind: 'painted_metal',
      pbr: {
        color: '#1e293b',
        roughness: 0.36,
        metalness: 0.35,
        normalScale: 0.2,
        envMapIntensity: 1.0,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, metalnessMap: true },
    },
    {
      id: 'aco-escovado',
      name: 'Aço Escovado Inox',
      category: 'aco',
      materialType: 'standard',
      physicalSizeM: { width: 0.5, height: 0.5 },
      proceduralKind: 'brushed_steel',
      pbr: {
        color: '#cbd5e1',
        roughness: 0.26,
        metalness: 0.94,
        normalScale: 0.35,
        envMapIntensity: 1.2,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, metalnessMap: true },
    },
    {
      id: 'grama',
      name: 'Grama Natural',
      category: 'externos',
      materialType: 'standard',
      physicalSizeM: { width: 1.5, height: 1.5 },
      proceduralKind: 'grass',
      pbr: {
        color: '#4d7c3f',
        roughness: 0.92,
        metalness: 0.0,
        normalScale: 0.7,
        aoMapIntensity: 0.45,
        envMapIntensity: 0.75,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'terra',
      name: 'Terra Compactada',
      category: 'externos',
      materialType: 'standard',
      physicalSizeM: { width: 1.5, height: 1.5 },
      proceduralKind: 'soil',
      pbr: {
        color: '#78553a',
        roughness: 0.94,
        metalness: 0.0,
        normalScale: 0.75,
        aoMapIntensity: 0.5,
        envMapIntensity: 0.7,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, aoMap: true },
    },
    {
      id: 'tecido',
      name: 'Tecido Linho Natural',
      category: 'revestimentos',
      materialType: 'physical',
      physicalSizeM: { width: 0.35, height: 0.35 },
      proceduralKind: 'fabric',
      pbr: {
        color: '#d6cfc2',
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.65,
        sheenRoughness: 0.72,
        sheenColor: '#f5f2eb',
        normalScale: 0.55,
        bumpScale: 0.02,
        envMapIntensity: 0.8,
      },
      maps: { baseColorMap: true, normalMap: true, roughnessMap: true, bumpMap: true },
    },
  ];

  // ---------------------------------------------------------------------------
  // Utilitários determinísticos e escala física UV
  // ---------------------------------------------------------------------------
  function hash2D(x, y, seed = 1) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#cccccc').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, 'c').slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }

  /**
   * Calcula quantas vezes a textura deve repetir em U e V para manter escala física em metros.
   */
  function computeUVRepeat(surfaceSizeM, physicalSizeM) {
    const sw = Math.max(0.01, Number(surfaceSizeM?.width) || 1);
    const sh = Math.max(0.01, Number(surfaceSizeM?.height) || 1);
    const pw = Math.max(0.01, Number(physicalSizeM?.width) || 1);
    const ph = Math.max(0.01, Number(physicalSizeM?.height) || 1);
    return {
      repeatX: Number((sw / pw).toFixed(4)),
      repeatY: Number((sh / ph).toFixed(4)),
    };
  }

  /**
   * Infere dimensões aproximadas da superfície (largura x altura em metros) a partir da geometria.
   */
  function inferSurfaceSizeFromObject(object3d) {
    const geo = object3d?.geometry;
    if (!geo) return { width: 1, height: 1 };
    if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') {
      geo.computeBoundingBox();
    }
    const bb = geo.boundingBox;
    if (!bb) return { width: 1, height: 1 };
    const sx = Math.abs(bb.max.x - bb.min.x) * (object3d.scale?.x || 1);
    const sy = Math.abs(bb.max.y - bb.min.y) * (object3d.scale?.y || 1);
    const sz = Math.abs(bb.max.z - bb.min.z) * (object3d.scale?.z || 1);
    const dims = [sx, sy, sz].sort((a, b) => b - a);
    return {
      width: Math.max(0.05, dims[0] || 1),
      height: Math.max(0.05, dims[1] || 1),
    };
  }

  // ---------------------------------------------------------------------------
  // Gerador procedural de mapas PBR em <canvas> (com fallback Node/headless)
  // ---------------------------------------------------------------------------
  function createHeightAndColorBuffers(kind, baseHex, size) {
    const rgb = hexToRgb(baseHex);
    const albedo = new Uint8ClampedArray(size * size * 4);
    const height = new Float32Array(size * size);
    const roughness = new Uint8ClampedArray(size * size * 4);
    const metalness = new Uint8ClampedArray(size * size * 4);
    const ao = new Uint8ClampedArray(size * size * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;
        const p = idx * 4;
        const n1 = hash2D(x >> 2, y >> 2, 1);
        const n2 = hash2D(x, y, 2);

        let h = 0.5;
        let lum = 1.0;
        let rough = 0.5;
        let metal = 0.0;
        let occ = 1.0;

        switch (kind) {
          case 'concrete_raw': {
            const formLine = (y % Math.max(16, size >> 2)) < 2 ? -0.18 : 0;
            const pit = n2 > 0.985 ? -0.32 : 0;
            h = 0.5 + (n1 - 0.5) * 0.25 + (n2 - 0.5) * 0.14 + formLine + pit;
            lum = 0.9 + (n1 - 0.5) * 0.16 + formLine * 0.5 + pit * 0.4;
            rough = 0.78 + (n1 - 0.5) * 0.14;
            occ = 0.92 + formLine * 0.8 + pit * 0.5;
            break;
          }
          case 'concrete_painted':
          case 'plaster': {
            h = 0.5 + (n1 - 0.5) * 0.18 + (n2 - 0.5) * 0.1;
            lum = 0.97 + (n1 - 0.5) * 0.06;
            rough = kind === 'plaster' ? 0.85 + (n2 - 0.5) * 0.08 : 0.62 + (n1 - 0.5) * 0.1;
            break;
          }
          case 'drywall': {
            const seam = x < 2 || x > size - 3 ? -0.12 : 0;
            h = 0.5 + (n2 - 0.5) * 0.05 + seam;
            lum = 0.98 + (n2 - 0.5) * 0.03 + seam * 0.4;
            rough = 0.78 + (n2 - 0.5) * 0.04;
            break;
          }
          case 'wood_natural':
          case 'wood_varnished': {
            const grain = Math.sin(u * Math.PI * 18 + Math.sin(v * Math.PI * 4) * 1.8) * 0.5 + 0.5;
            const fine = Math.sin(u * Math.PI * 64 + n1 * 0.6) * 0.5 + 0.5;
            const plankGap = x < 2 || y < 2 ? -0.35 : 0;
            h = 0.45 + grain * 0.28 + fine * 0.1 + plankGap;
            lum = 0.78 + grain * 0.28 + fine * 0.08 + plankGap * 0.5;
            rough = kind === 'wood_varnished'
              ? 0.22 + (1 - grain) * 0.14
              : 0.48 + (1 - grain) * 0.2;
            occ = plankGap < 0 ? 0.45 : 0.95;
            break;
          }
          case 'porcelain_tile':
          case 'ceramic_tile': {
            const groutW = Math.max(2, Math.floor(size * 0.015));
            const isGrout = x < groutW || y < groutW || x >= size - groutW || y >= size - groutW;
            h = isGrout ? 0.15 : 0.6 + (n1 - 0.5) * 0.08;
            lum = isGrout ? 0.62 : 0.96 + (n1 - 0.5) * 0.08;
            rough = isGrout ? 0.9 : (kind === 'porcelain_tile' ? 0.32 : 0.5) + (n2 - 0.5) * 0.06;
            occ = isGrout ? 0.45 : 0.98;
            break;
          }
          case 'granite': {
            const fleck = n2 > 0.78 ? 0.25 : (n2 < 0.22 ? -0.32 : 0);
            h = 0.5 + fleck * 0.2;
            lum = 0.92 + fleck * 0.55;
            rough = 0.18 + (n1 * 0.12);
            break;
          }
          case 'marble': {
            const vein = Math.abs(Math.sin((u * 3.5 + v * 2.2 + Math.sin(u * 8) * 0.25) * Math.PI));
            const isVein = vein < 0.12 ? (0.12 - vein) / 0.12 : 0;
            h = 0.55 - isVein * 0.08;
            lum = 0.98 - isVein * 0.36;
            rough = 0.15 + isVein * 0.14;
            break;
          }
          case 'painted_metal': {
            h = 0.5 + (n2 - 0.5) * 0.06;
            lum = 0.96 + (n2 - 0.5) * 0.05;
            rough = 0.34 + (n2 - 0.5) * 0.08;
            metal = 0.35;
            break;
          }
          case 'brushed_steel': {
            const streak = hash2D(0, y, 7);
            h = 0.5 + (streak - 0.5) * 0.22;
            lum = 0.9 + (streak - 0.5) * 0.16;
            rough = 0.2 + streak * 0.14;
            metal = 0.94;
            break;
          }
          case 'grass': {
            const blade = hash2D(x, y >> 1, 9);
            h = 0.35 + blade * 0.55;
            lum = 0.72 + blade * 0.45;
            rough = 0.88 + (n2 - 0.5) * 0.08;
            occ = 0.7 + blade * 0.3;
            break;
          }
          case 'soil': {
            const pebble = n1 > 0.86 ? 0.28 : 0;
            h = 0.4 + (n1 - 0.5) * 0.35 + (n2 - 0.5) * 0.2 + pebble;
            lum = 0.84 + (n1 - 0.5) * 0.26 + pebble * 0.2;
            rough = 0.92 + (n2 - 0.5) * 0.06;
            occ = 0.78 + n1 * 0.22;
            break;
          }
          case 'fabric': {
            const warp = Math.sin(u * Math.PI * 48) * 0.5 + 0.5;
            const weft = Math.sin(v * Math.PI * 48) * 0.5 + 0.5;
            const weave = (warp + weft) * 0.5;
            h = 0.35 + weave * 0.4;
            lum = 0.86 + weave * 0.2;
            rough = 0.85 + (1 - weave) * 0.1;
            break;
          }
          default:
            break;
        }

        height[idx] = h;
        albedo[p] = clampByte(rgb.r * lum);
        albedo[p + 1] = clampByte(rgb.g * lum);
        albedo[p + 2] = clampByte(rgb.b * lum);
        albedo[p + 3] = 255;

        const rByte = clampByte(rough * 255);
        roughness[p] = roughness[p + 1] = roughness[p + 2] = rByte;
        roughness[p + 3] = 255;

        const mByte = clampByte(metal * 255);
        metalness[p] = metalness[p + 1] = metalness[p + 2] = mByte;
        metalness[p + 3] = 255;

        const aoByte = clampByte(occ * 255);
        ao[p] = ao[p + 1] = ao[p + 2] = aoByte;
        ao[p + 3] = 255;
      }
    }

    // Normal map via Sobel sobre heightmap
    const normal = new Uint8ClampedArray(size * size * 4);
    const strength = 2.6;
    const sampleH = (sx, sy) => {
      const wx = ((sx % size) + size) % size;
      const wy = ((sy % size) + size) % size;
      return height[wy * size + wx];
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
        const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
        const nx = -dx;
        const ny = -dy;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        const p = (y * size + x) * 4;
        normal[p] = clampByte((nx * inv * 0.5 + 0.5) * 255);
        normal[p + 1] = clampByte((ny * inv * 0.5 + 0.5) * 255);
        normal[p + 2] = clampByte((nz * inv * 0.5 + 0.5) * 255);
        normal[p + 3] = 255;
      }
    }

    return { albedo, normal, roughness, metalness, ao };
  }

  function bufferToTexture(THREE, rgba, size, colorSpace) {
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = new ImageData(rgba, size, size);
        ctx.putImageData(imgData, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        if (colorSpace && THREE.SRGBColorSpace) {
          tex.colorSpace = colorSpace;
        }
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true;
        return tex;
      }
    }
    // Fallback headless/Node usando DataTexture
    if (THREE.DataTexture) {
      const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
      if (colorSpace && THREE.SRGBColorSpace) {
        tex.colorSpace = colorSpace;
      }
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Classe PBRMaterialRegistry
  // ---------------------------------------------------------------------------
  class PBRMaterialRegistry {
    constructor(options = {}) {
      this.THREE = options.THREE || (typeof globalThis !== 'undefined' ? globalThis.THREE : null);
      if (!this.THREE) {
        throw new Error('PBRMaterialRegistry requer uma referência Three.js (options.THREE).');
      }
      this.maxTextureSize = Math.max(64, Math.min(2048, Number(options.maxTextureSize) || DEFAULT_MAX_TEXTURE_SIZE));
      this.definitions = new Map();
      this.baseTextureCache = new Map(); // key -> THREE.Texture (mestre)
      this.textureVariantCache = new Map(); // key -> THREE.Texture (clone leve com repeat)
      this.materialCache = new Map(); // key -> THREE.Material
      this.loadStatus = new Map(); // id -> { state, usedFallback, error }
      this.disposedCount = 0;

      if (options.loadDefaults !== false) {
        this.registerMany(DEFAULT_MATERIAL_DEFINITIONS);
      }
    }

    register(def) {
      if (!def || typeof def.id !== 'string' || !def.id.trim()) {
        throw new Error('Definição de material inválida: "id" obrigatório.');
      }
      const normalized = {
        ...def,
        id: def.id.trim(),
        physicalSizeM: {
          width: Math.max(0.01, Number(def.physicalSizeM?.width) || 1),
          height: Math.max(0.01, Number(def.physicalSizeM?.height) || 1),
        },
        pbr: { ...(def.pbr || {}) },
        maps: { ...(def.maps || {}) },
      };
      this.definitions.set(normalized.id, normalized);
      return normalized;
    }

    registerMany(defs) {
      if (!Array.isArray(defs)) return [];
      return defs.map((d) => this.register(d));
    }

    has(id) {
      return this.definitions.has(id);
    }

    getDefinition(id) {
      return this.definitions.get(id) || null;
    }

    listDefinitions(category = null) {
      const all = Array.from(this.definitions.values());
      return category ? all.filter((d) => d.category === category) : all;
    }

    _getOrBuildProceduralBundle(def) {
      const size = Math.min(this.maxTextureSize, Number(def.textureSize) || this.maxTextureSize);
      const bundleKey = `${def.id}:${size}`;
      const existing = {
        baseColorMap: this.baseTextureCache.get(`${bundleKey}:albedo`) || null,
        normalMap: this.baseTextureCache.get(`${bundleKey}:normal`) || null,
        roughnessMap: this.baseTextureCache.get(`${bundleKey}:roughness`) || null,
        metalnessMap: this.baseTextureCache.get(`${bundleKey}:metalness`) || null,
        aoMap: this.baseTextureCache.get(`${bundleKey}:ao`) || null,
      };
      if (existing.baseColorMap || !def.proceduralKind || def.proceduralKind === 'glass') {
        return existing;
      }

      const bufs = createHeightAndColorBuffers(def.proceduralKind, def.pbr.color, size);
      const THREE = this.THREE;

      if (def.maps.baseColorMap) {
        const tex = bufferToTexture(THREE, bufs.albedo, size, THREE.SRGBColorSpace);
        if (tex) {
          this.baseTextureCache.set(`${bundleKey}:albedo`, tex);
          existing.baseColorMap = tex;
        }
      }
      if (def.maps.normalMap) {
        const tex = bufferToTexture(THREE, bufs.normal, size, THREE.NoColorSpace);
        if (tex) {
          this.baseTextureCache.set(`${bundleKey}:normal`, tex);
          existing.normalMap = tex;
        }
      }
      if (def.maps.roughnessMap) {
        const tex = bufferToTexture(THREE, bufs.roughness, size, THREE.NoColorSpace);
        if (tex) {
          this.baseTextureCache.set(`${bundleKey}:roughness`, tex);
          existing.roughnessMap = tex;
        }
      }
      if (def.maps.metalnessMap) {
        const tex = bufferToTexture(THREE, bufs.metalness, size, THREE.NoColorSpace);
        if (tex) {
          this.baseTextureCache.set(`${bundleKey}:metalness`, tex);
          existing.metalnessMap = tex;
        }
      }
      if (def.maps.aoMap) {
        const tex = bufferToTexture(THREE, bufs.ao, size, THREE.NoColorSpace);
        if (tex) {
          this.baseTextureCache.set(`${bundleKey}:ao`, tex);
          existing.aoMap = tex;
        }
      }
      return existing;
    }

    _getTextureWithRepeat(baseTex, keySuffix, repeatX, repeatY) {
      if (!baseTex) return null;
      const rx = Number(repeatX.toFixed(4));
      const ry = Number(repeatY.toFixed(4));
      if (rx === 1 && ry === 1) return baseTex;

      const varKey = `${baseTex.uuid}:${keySuffix}:${rx}x${ry}`;
      if (this.textureVariantCache.has(varKey)) {
        return this.textureVariantCache.get(varKey);
      }
      const cloned = typeof baseTex.clone === 'function' ? baseTex.clone() : baseTex;
      if (cloned && cloned.repeat && typeof cloned.repeat.set === 'function') {
        cloned.repeat.set(rx, ry);
        cloned.wrapS = this.THREE.RepeatWrapping;
        cloned.wrapT = this.THREE.RepeatWrapping;
        cloned.needsUpdate = true;
      }
      this.textureVariantCache.set(varKey, cloned);
      return cloned;
    }

    /**
     * Recupera (ou cria em cache) um Three.js Material pronto para modo 'interactive' ou 'photoreal'.
     */
    getMaterial(id, options = {}) {
      const def = this.definitions.get(id);
      if (!def) {
        throw new Error(`Material não registrado: "${id}".`);
      }
      const mode = options.mode === 'photoreal' ? 'photoreal' : 'interactive';
      const surfaceSizeM = options.surfaceSizeM || def.physicalSizeM;
      const { repeatX, repeatY } = computeUVRepeat(surfaceSizeM, def.physicalSizeM);
      const cacheKey = `${id}|${mode}|${repeatX}x${repeatY}`;

      if (this.materialCache.has(cacheKey)) {
        return this.materialCache.get(cacheKey);
      }

      const THREE = this.THREE;
      const bundle = this._getOrBuildProceduralBundle(def);
      const pbr = def.pbr;

      const map = this._getTextureWithRepeat(bundle.baseColorMap, 'map', repeatX, repeatY);
      const normalMap = this._getTextureWithRepeat(bundle.normalMap, 'normal', repeatX, repeatY);
      const roughnessMap = this._getTextureWithRepeat(bundle.roughnessMap, 'rough', repeatX, repeatY);
      const metalnessMap = this._getTextureWithRepeat(bundle.metalnessMap, 'metal', repeatX, repeatY);
      const aoMap = this._getTextureWithRepeat(bundle.aoMap, 'ao', repeatX, repeatY);

      const params = {
        name: def.id,
        color: new THREE.Color(map ? '#ffffff' : (pbr.color || '#cccccc')),
        roughness: pbr.roughness ?? 0.5,
        metalness: pbr.metalness ?? 0.0,
        envMapIntensity: pbr.envMapIntensity ?? 1.0,
      };

      if (map) params.map = map;
      if (normalMap) {
        params.normalMap = normalMap;
        params.normalScale = new THREE.Vector2(pbr.normalScale ?? 0.5, pbr.normalScale ?? 0.5);
      }
      if (roughnessMap) params.roughnessMap = roughnessMap;
      if (metalnessMap) params.metalnessMap = metalnessMap;
      if (aoMap && mode === 'interactive') {
        params.aoMap = aoMap;
        params.aoMapIntensity = pbr.aoMapIntensity ?? 0.5;
      }
      if (def.maps.bumpMap && normalMap && mode === 'interactive') {
        // Reutiliza normal/roughness ou evita shader extra no Path Tracer
        params.bumpScale = pbr.bumpScale ?? 0.015;
      }

      let mat;
      const isPhysical = def.materialType === 'physical' && THREE.MeshPhysicalMaterial;
      if (isPhysical) {
        if (pbr.ior !== undefined) params.ior = pbr.ior;
        if (pbr.clearcoat !== undefined) params.clearcoat = pbr.clearcoat;
        if (pbr.clearcoatRoughness !== undefined) params.clearcoatRoughness = pbr.clearcoatRoughness;
        if (pbr.sheen !== undefined) params.sheen = pbr.sheen;
        if (pbr.sheenRoughness !== undefined) params.sheenRoughness = pbr.sheenRoughness;
        if (pbr.sheenColor !== undefined) params.sheenColor = new THREE.Color(pbr.sheenColor);

        if (pbr.transmission !== undefined) {
          if (mode === 'photoreal' || !def.pathTracerHints?.interactiveOpacityFallback) {
            params.transmission = pbr.transmission;
            params.thickness = pbr.thickness ?? 0.02;
            params.attenuationDistance = pbr.attenuationDistance ?? 2.5;
            if (pbr.attenuationColor) {
              params.attenuationColor = new THREE.Color(pbr.attenuationColor);
            }
          } else {
            // Fallback rápido para modo rasterizado sem pass extra de refração quando desejado
            params.transmission = pbr.transmission;
            params.thickness = pbr.thickness ?? 0.02;
            params.transparent = true;
            params.opacity = 0.85;
          }
        }
        mat = new THREE.MeshPhysicalMaterial(params);
      } else {
        mat = new THREE.MeshStandardMaterial(params);
      }

      mat.userData = {
        ...(mat.userData || {}),
        pbrMaterialId: def.id,
        physicalSizeM: { ...def.physicalSizeM },
        repeat: { x: repeatX, y: repeatY },
        renderMode: mode,
      };

      this.materialCache.set(cacheKey, mat);
      return mat;
    }

    /**
     * Aplica um material registrado a um Object3D/Mesh respeitando sua escala física em metros.
     */
    applyToObject(object3d, materialId, options = {}) {
      if (!object3d) return null;
      const surfaceSizeM = options.surfaceSizeM || inferSurfaceSizeFromObject(object3d);
      const mat = this.getMaterial(materialId, {
        mode: options.mode || 'interactive',
        surfaceSizeM,
      });

      if (typeof object3d.traverse === 'function') {
        object3d.traverse((child) => {
          if (child.isMesh) {
            child.material = mat;
            // Garantir uv2 quando houver aoMap no Three.js
            if (mat.aoMap && child.geometry?.attributes?.uv && !child.geometry.attributes.uv2) {
              child.geometry.setAttribute('uv2', child.geometry.attributes.uv);
            }
          }
        });
      } else if (object3d.isMesh || 'material' in object3d) {
        object3d.material = mat;
      }
      return mat;
    }

    /**
     * Carregamento assíncrono com suporte a URL externa e fallback offline automático.
     */
    async loadMaterialAsync(id, options = {}) {
      const def = this.definitions.get(id);
      if (!def) {
        throw new Error(`Material não registrado: "${id}".`);
      }
      let usedFallback = false;
      let loadError = null;

      const hasExternalUrls = Boolean(
        def.externalMaps && Object.values(def.externalMaps).some((u) => typeof u === 'string' && u.length > 0)
      );

      if (hasExternalUrls) {
        try {
          const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
          if (isOffline) {
            throw new Error('Offline mode: fallback procedural ativado.');
          }
          if (typeof options.fetchTexture === 'function') {
            await options.fetchTexture(def.externalMaps);
          } else {
            throw new Error('Carregador externo indisponível; usando fallback procedural.');
          }
        } catch (err) {
          usedFallback = true;
          loadError = err?.message || String(err);
        }
      } else {
        usedFallback = true;
      }

      const material = this.getMaterial(id, options);
      this.loadStatus.set(id, {
        state: 'ready',
        usedFallback,
        error: loadError,
      });
      return { material, usedFallback, error: loadError };
    }

    async preloadAllAsync(options = {}) {
      const defs = this.listDefinitions();
      const total = defs.length;
      const results = [];
      for (let i = 0; i < total; i++) {
        const def = defs[i];
        const res = await this.loadMaterialAsync(def.id, options);
        results.push({ id: def.id, ...res });
        if (typeof options.onProgress === 'function') {
          options.onProgress({
            loaded: i + 1,
            total,
            currentId: def.id,
            percent: Math.round(((i + 1) / total) * 100),
          });
        }
      }
      return results;
    }

    getStats() {
      return {
        definitions: this.definitions.size,
        cachedMaterials: this.materialCache.size,
        cachedBaseTextures: this.baseTextureCache.size,
        cachedTextureVariants: this.textureVariantCache.size,
        disposedCount: this.disposedCount,
      };
    }

    dispose() {
      for (const mat of this.materialCache.values()) {
        if (mat && typeof mat.dispose === 'function') {
          mat.dispose();
          this.disposedCount++;
        }
      }
      this.materialCache.clear();

      for (const tex of this.textureVariantCache.values()) {
        if (tex && typeof tex.dispose === 'function') {
          tex.dispose();
          this.disposedCount++;
        }
      }
      this.textureVariantCache.clear();

      for (const tex of this.baseTextureCache.values()) {
        if (tex && typeof tex.dispose === 'function') {
          tex.dispose();
          this.disposedCount++;
        }
      }
      this.baseTextureCache.clear();
      this.loadStatus.clear();
    }
  }

  return {
    PBRMaterialRegistry,
    DEFAULT_MATERIAL_DEFINITIONS,
    DEFAULT_MAX_TEXTURE_SIZE,
    computeUVRepeat,
    inferSurfaceSizeFromObject,
  };
});
