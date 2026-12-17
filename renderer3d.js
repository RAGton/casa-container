/**
 * Motor 3D Fotorrealista em Three.js PBR
 * - Texturas procedurais com bump/roughness maps (aço corrugado 40' HC, madeira ripada, alvenaria, paver, grama)
 * - Recortes reais de portas e janelas nos containers com esquadrias pretas e vidro reflexivo
 * - Telhado diagonal contínuo p/ frente (Sala + Varanda) + sobre-telhados ventilados + brises + garagem diagonal
 * - Móveis esculpidos multiparte (camas, sofá, poltronas, cozinha, despensa, banheiros, closet, escritório)
 * - Árvores orgânicas, carros detalhados e simulador das 8 etapas da construção
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function makeCanvasTex(size, drawFn, repX = 1, repY = 1, isColor = true) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCanvasCtx(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d') };
}

function hexToRgb(hex) {
  let h = String(hex || '#ffffff').replace('#', '').trim();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  if (isNaN(n)) return { r: 255, g: 255, b: 255 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbCss(rgb, a) {
  const r = Math.round(rgb.r), g = Math.round(rgb.g), b = Math.round(rgb.b);
  return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function mixRgb(base, target, t) {
  return {
    r: base.r + (target.r - base.r) * t,
    g: base.g + (target.g - base.g) * t,
    b: base.b + (target.b - base.b) * t,
  };
}

const RGB_WHITE = { r: 255, g: 255, b: 255 };
const RGB_BLACK = { r: 0, g: 0, b: 0 };
const RGB_RUST = { r: 122, g: 68, b: 34 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Chapa de aco pintado com ondulacao trapezoidal real de container 40 HC
function paintContainerSurface(ctx, size, rgb, options) {
  const showV14Label = !options || options.showV14Label !== false;
  const rnd = mulberry32(20260905);
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = rgbCss(rgb);
  ctx.fillRect(0, 0, size, size);

  const band = 32;
  for (let x = 0; x < size; x += band) {
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.17));
    ctx.fillRect(x, 0, 11, size);
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_WHITE, 0.20));
    ctx.fillRect(x + 11, 0, 4, size);
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_WHITE, 0.07));
    ctx.fillRect(x + 15, 0, 13, size);
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.10));
    ctx.fillRect(x + 28, 0, 4, size);
  }

  ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.12));
  ctx.fillRect(0, 0, size, 30);
  ctx.fillRect(0, size - 32, size, 32);
  ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_WHITE, 0.14));
  ctx.fillRect(0, 30, size, 2);
  ctx.fillRect(0, size - 34, size, 2);

  const seams = [0.30, 0.63];
  for (const f of seams) {
    const y = Math.round(size * f);
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.22));
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_WHITE, 0.12));
    ctx.fillRect(0, y + 3, size, 1);
    for (let i = 0; i < 26; i++) {
      const x = Math.round(rnd() * size);
      const h = 20 + Math.round(rnd() * 90);
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, rgbCss(mixRgb(rgb, RGB_RUST, 0.6), 0.34));
      g.addColorStop(1, rgbCss(mixRgb(rgb, RGB_RUST, 0.6), 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 2 + Math.round(rnd() * 3), h);
    }
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.30));
    for (let x = 12; x < size; x += 34) ctx.fillRect(x, y - 4, 3, 3);
  }

  for (let i = 0; i < 42; i++) {
    const x = Math.round(rnd() * size);
    const y = Math.round(rnd() * size);
    const r = 3 + Math.round(rnd() * 16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgbCss(RGB_RUST, 0.34));
    g.addColorStop(1, rgbCss(RGB_RUST, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const gd = ctx.createLinearGradient(0, size - 190, 0, size);
  gd.addColorStop(0, rgbCss(mixRgb(rgb, RGB_BLACK, 0.45), 0));
  gd.addColorStop(1, rgbCss(mixRgb(rgb, RGB_BLACK, 0.45), 0.40));
  ctx.fillStyle = gd;
  ctx.fillRect(0, size - 190, size, 190);

  if (showV14Label) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = rgbCss(mixRgb(rgb, RGB_BLACK, 0.4));
    ctx.font = 'bold 26px monospace';
    ctx.fillText("40' HC", 22, 74);
    ctx.globalAlpha = 0.26;
    ctx.font = '15px monospace';
    ctx.fillText('CASA CONTAINER - PONTES E LACERDA', 22, 96);
    ctx.restore();
  }

  for (let i = 0; i < 2600; i++) {
    const x = Math.round(rnd() * size);
    const y = Math.round(rnd() * size);
    ctx.fillStyle = rnd() > 0.5 ? rgbCss(RGB_WHITE, 0.05) : rgbCss(RGB_BLACK, 0.05);
    ctx.fillRect(x, y, 1, 1);
  }
}

function paintContainerBump(ctx, size) {
  ctx.fillStyle = '#6a6a6a';
  ctx.fillRect(0, 0, size, size);
  const band = 32;
  for (let x = 0; x < size; x += band) {
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(x, 0, 11, size);
    ctx.fillStyle = '#8f8f8f';
    ctx.fillRect(x + 11, 0, 4, size);
    ctx.fillStyle = '#e6e6e6';
    ctx.fillRect(x + 15, 0, 13, size);
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(x + 28, 0, 4, size);
  }
  ctx.fillStyle = '#b4b4b4';
  ctx.fillRect(0, 0, size, 30);
  ctx.fillRect(0, size - 32, size, 32);
  for (const f of [0.30, 0.63]) {
    const y = Math.round(size * f);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(0, y, size, 4);
  }
}

function paintContainerRough(ctx, size) {
  const rnd = mulberry32(77712);
  ctx.fillStyle = '#8c8c8c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const x = Math.round(rnd() * size);
    const y = Math.round(rnd() * size);
    const r = 4 + Math.round(rnd() * 26);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(225,225,225,0.55)');
    g.addColorStop(1, 'rgba(225,225,225,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const gd = ctx.createLinearGradient(0, size - 160, 0, size);
  gd.addColorStop(0, 'rgba(215,215,215,0)');
  gd.addColorStop(1, 'rgba(215,215,215,0.75)');
  ctx.fillStyle = gd;
  ctx.fillRect(0, size - 160, size, 160);
}

const DEFAULT_PALETTE = {
  container: '#cdc1a8',
  telhado: '#e9ecef',
  estrutura: '#1e242c',
  gesso: '#f4f1ea',
  paredeSF: '#e9e6df',
  piso: '#e6e1d7',
};
export class Renderer3D {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks || {};
    this.callbacks = this.cb;
    this.state = null;
    this.layout = null;
    this.footings = null;
    this.furniture = [];
    this.floorSystem = 'painel_wall';
    this.constructionStage = 10;
    this.nightMode = false;
    this.cutaway = false;
    this.structureOnly = false;
    this.plumbingOnly = false;
    this.electricalOnly = false;
    this.showOutlets3D = true;
    this.firstPerson = false;
    this.solarHour = 10.5;
    this.northDeg = 0;
    this.pickables = [];
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this._ptrDownPos = null;
    this.fpKeys = {};
    this.fpYaw = 0;
    this.fpPitch = -0.04;
    this.fpDragging = false;
    this.fpLastX = 0;
    this.fpLastY = 0;
    this._lastRayTs = 0;
    this.disposed = false;
    this.active = true;
    this._rafId = 0;
    this.navMode = 'orbit';
    this._fpBounds = null;
    this.fallback2D = false;
    this.palette = Object.assign({}, DEFAULT_PALETTE);
    this._paletteRaf = 0;

    try {
      this._initThree();
      this._initMaterials();
      this._bindInteractionEvents();
      this._animate();
    } catch (err) {
      this.fallback2D = true;
      console.warn('WebGL/Three fallback:', err);
    }

    window.addEventListener('resize', () => this._resize());
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 16 / 10, 0.20, 220);
    this.camera.position.set(-10.5, 9.2, 8.8);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 72;
    this.controls.target.set(0, 1.5, -5.8);
    this.controls.update();

    // Environment map PBR para reflexos em aço, vidro e cerâmica
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch (_) {}

    // Céu procedural
    this.skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(115, 28, 16), this.skyMat);
    this.scene.add(this.skyDome);

    // Luzes
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c6b57, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e6, 2.35);
    this.sunLight.position.set(16, 24, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 78;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(0, 0, -2);

    this.rootGroup = new THREE.Group();
    this.houseGroup = this.rootGroup;
    this.scene.add(this.rootGroup);
    this.nightLightsGroup = new THREE.Group();
    this.scene.add(this.nightLightsGroup);

    this._updateSky(false);
    this._resize();
  }

  _updateSky(night) {
    const tex = makeCanvasTex(256, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      if (night) {
        g.addColorStop(0, '#040814');
        g.addColorStop(0.55, '#0b1428');
        g.addColorStop(1, '#162238');
      } else {
        g.addColorStop(0, '#4f96d8');
        g.addColorStop(0.5, '#9ad0f5');
        g.addColorStop(1, '#e7f1f8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      if (night) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 90; i++) {
          ctx.fillRect((i * 53) % s, (i * 29) % (s * 0.52), 1.5, 1.5);
        }
      }
    }, 1, 1, true);
    if (this.skyMat.map) this.skyMat.map.dispose();
    this.skyMat.map = tex;
    this.skyMat.needsUpdate = true;
    this.scene.fog = new THREE.FogExp2(night ? 0x09111f : 0xdde9f4, 0.0055);
  }

  // Aplica paleta de cores em tempo real (container, telha, estrutura, gesso, parede SF e piso)
  setPalette(patch) {
    if (!patch || this.fallback2D) return;
    const p = this.palette;
    for (const k of Object.keys(patch)) {
      if (patch[k] !== undefined && patch[k] !== null) p[k] = patch[k];
    }
    this._applyPalette();

    // Marca materiais e texturas compartilhadas para não serem descartadas no rebuild
    for (const key of Object.keys(this.mats)) {
      const m = this.mats[key];
      if (!m) continue;
      m.userData = m.userData || {};
      m.userData.shared = true;
      for (const texKey of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'aoMap']) {
        if (m[texKey]) {
          m[texKey].userData = m[texKey].userData || {};
          m[texKey].userData.shared = true;
        }
      }
    }
  }

  _applyPalette() {
    const p = this.palette;
    const m = this.mats;
    if (!m) return;
    // Container: repinta a chapa com a nova cor mantendo soldas, ferrugem e sujeira
    if (this._contCtx && this._contTex) {
      paintContainerSurface(this._contCtx.ctx, this._contCtx.canvas.width, hexToRgb(p.container));
      this._contTex.needsUpdate = true;
    }
    if (this._contCleanCtx && this._contCleanTex) {
      paintContainerSurface(this._contCleanCtx.ctx, this._contCleanCtx.canvas.width, hexToRgb(p.container), { showV14Label: false });
      this._contCleanTex.needsUpdate = true;
    }
    if (m.container) m.container.color.set(p.container);
    if (m.containerClean) m.containerClean.color.set(p.container);
    if (m.roofMetal) m.roofMetal.color.set(p.telhado);
    if (m.roofRib) m.roofRib.color.set(p.telhado);
    if (m.steelDark) m.steelDark.color.set(p.estrutura);
    if (m.steelFrame) m.steelFrame.color.set(p.estrutura);
    if (m.drywall) m.drywall.color.set(p.gesso);
    if (m.drywallInt) m.drywallInt.color.set(p.gesso);
    if (m.steelFrameWall) m.steelFrameWall.color.set(p.paredeSF);
    if (m.tileFloor) m.tileFloor.color.set(p.piso);
    if (m.steelFloor) m.steelFloor.color.set(p.piso);
  }

  _initMaterials() {
    // 1. Aço Corrugado Realista 40' HC (cor dinâmica + bump + roughness)
    const contSize = 1024;
    this._contCtx = makeCanvasCtx(contSize);
    this._contCleanCtx = makeCanvasCtx(contSize);
    this._contBumpCtx = makeCanvasCtx(contSize);
    this._contRoughCtx = makeCanvasCtx(contSize);
    paintContainerSurface(this._contCtx.ctx, contSize, hexToRgb(this.palette.container));
    paintContainerSurface(this._contCleanCtx.ctx, contSize, hexToRgb(this.palette.container), { showV14Label: false });
    paintContainerBump(this._contBumpCtx.ctx, contSize);
    paintContainerRough(this._contRoughCtx.ctx, contSize);
    const corrColor = new THREE.CanvasTexture(this._contCtx.canvas);
    corrColor.wrapS = THREE.RepeatWrapping;
    corrColor.wrapT = THREE.RepeatWrapping;
    corrColor.colorSpace = THREE.SRGBColorSpace;
    corrColor.anisotropy = 8;
    const corrCleanColor = new THREE.CanvasTexture(this._contCleanCtx.canvas);
    corrCleanColor.wrapS = THREE.RepeatWrapping;
    corrCleanColor.wrapT = THREE.RepeatWrapping;
    corrCleanColor.colorSpace = THREE.SRGBColorSpace;
    corrCleanColor.anisotropy = 8;
    const corrBump = new THREE.CanvasTexture(this._contBumpCtx.canvas);
    corrBump.wrapS = THREE.RepeatWrapping;
    corrBump.wrapT = THREE.RepeatWrapping;
    corrBump.anisotropy = 4;
    const corrRough = new THREE.CanvasTexture(this._contRoughCtx.canvas);
    corrRough.wrapS = THREE.RepeatWrapping;
    corrRough.wrapT = THREE.RepeatWrapping;
    this._contTex = corrColor;
    this._contCleanTex = corrCleanColor;
    this._contSize = contSize;

    this.mats = {
      container: new THREE.MeshStandardMaterial({
        map: corrColor,
        bumpMap: corrBump,
        bumpScale: 0.035,
        roughnessMap: corrRough,
        metalness: 0.42,
        roughness: 1.0,
      }),
      containerClean: new THREE.MeshStandardMaterial({
        map: corrCleanColor,
        bumpMap: corrBump,
        bumpScale: 0.035,
        roughnessMap: corrRough,
        metalness: 0.42,
        roughness: 1.0,
      }),
      steelDark: new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.72, roughness: 0.34 }),
      steelFrame: new THREE.MeshStandardMaterial({ color: 0x2c3440, metalness: 0.65, roughness: 0.38 }),
      steelDoor: new THREE.MeshStandardMaterial({ color: 0x3d4a57, metalness: 0.62, roughness: 0.42 }),
      roofRib: new THREE.MeshStandardMaterial({
        color: 0xe9ecef,
        metalness: 0.34,
        roughness: 0.42,
      }),
      roofMetal: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(256, (ctx, s) => {
          ctx.fillStyle = '#f2f4f6';
          ctx.fillRect(0, 0, s, s);
          for (let x = 0; x < s; x += 32) {
            ctx.fillStyle = '#dfe3e7';
            ctx.fillRect(x, 0, 6, s);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + 6, 0, 4, s);
            ctx.fillStyle = '#e8ebee';
            ctx.fillRect(x + 24, 0, 8, s);
          }
        }, 4, 4),
        color: 0xe9ecef,
        metalness: 0.34,
        roughness: 0.42,
      }),
      woodDeck: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#b97b3f';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 32) {
            ctx.fillStyle = (y / 32) % 2 === 0 ? '#c38446' : '#ae7239';
            ctx.fillRect(0, y, s, 29);
            ctx.fillStyle = '#6c421b';
            ctx.fillRect(0, y + 29, s, 3);
          }
        }, 2, 2),
        roughness: 0.68,
        metalness: 0.04,
      }),
      woodSoffit: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#c88e52';
          ctx.fillRect(0, 0, s, s);
          for (let x = 0; x < s; x += 24) {
            ctx.fillStyle = x % 48 === 0 ? '#cf9559' : '#be8347';
            ctx.fillRect(x, 0, 20, s);
            ctx.fillStyle = '#5b3716';
            ctx.fillRect(x + 20, 0, 4, s);
          }
        }, 3, 2),
        roughness: 0.62,
      }),
      woodFloor: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#ddb784';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 32) {
            ctx.fillStyle = (y / 32) % 2 === 0 ? '#e3bf8e' : '#d5ae7a';
            ctx.fillRect(0, y, s, 30);
            ctx.fillStyle = '#b98f59';
            ctx.fillRect(0, y + 30, s, 2);
          }
        }, 2, 3),
        roughness: 0.45,
      }),
      tileFloor: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#e6e1d7';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#cfc6b6';
          ctx.lineWidth = 3;
          for (let i = 0; i <= s; i += 128) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
          }
        }, 2, 2),
        roughness: 0.25,
        metalness: 0.05,
      }),
      steelFloor: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(256, (ctx, s) => {
          ctx.fillStyle = '#eae3d6';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#d3cab9';
          ctx.lineWidth = 2;
          for (let i = 0; i <= s; i += 128) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
          }
        }, 2, 3),
        roughness: 0.35,
      }),
      masonry: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#b6bcc4';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 400; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
            ctx.fillRect((i * 47) % s, (i * 83) % s, 6, 6);
          }
        }, 6, 1),
        roughness: 0.88,
      }),
      concrete: new THREE.MeshStandardMaterial({ color: 0xa4adb8, roughness: 0.86 }),
      paver: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(256, (ctx, s) => {
          ctx.fillStyle = '#b8c0ca';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#7e8894';
          ctx.lineWidth = 2;
          for (let y = 0; y < s; y += 32) {
            for (let x = 0; x < s; x += 64) {
              const ox = (y / 32) % 2 === 0 ? x : x + 32;
              ctx.strokeRect(ox % s, y, 64, 32);
            }
          }
        }, 3, 4),
        roughness: 0.85,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(512, (ctx, s) => {
          ctx.fillStyle = '#5c943a';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 1200; i++) {
            ctx.fillStyle = i % 3 === 0 ? '#4d822f' : i % 3 === 1 ? '#6ca847' : '#589036';
            ctx.fillRect((i * 73) % s, (i * 41) % s, 3, 5);
          }
        }, 8, 22),
        roughness: 0.94,
      }),
      gate: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(256, (ctx, s) => {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 16) {
            ctx.fillStyle = '#334155';
            ctx.fillRect(0, y + 2, s, 10);
          }
        }, 2, 1),
        metalness: 0.65,
        roughness: 0.35,
      }),
      drywall: new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.78 }),
      drywallInt: new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.82 }),
      steelFrameWall: new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.78 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xbfe6f8,
        transparent: true,
        opacity: 0.36,
        roughness: 0.06,
        metalness: 0.12,
        reflectivity: 0.9,
      }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 }),
      granite: new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.15, roughness: 0.25 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xfcfcfc, roughness: 0.18 }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x7c8694, roughness: 0.9 }),
      linen: new THREE.MeshStandardMaterial({ color: 0xece8e1, roughness: 0.88 }),
      woodWarm: new THREE.MeshStandardMaterial({ color: 0xa46c3b, roughness: 0.52 }),
      woodLight: new THREE.MeshStandardMaterial({ color: 0xd1b184, roughness: 0.56 }),
      foliage1: new THREE.MeshStandardMaterial({ color: 0x3b7a24, roughness: 0.85 }),
      foliage2: new THREE.MeshStandardMaterial({ color: 0x4f9731, roughness: 0.84 }),
      bark: new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.92 }),
      ledWarm: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffc65c, emissiveIntensity: 1.6 }),
      tankBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.08 }),
      pipeBlue: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 }),
      pipeSupply: new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35 }),
      pipeCold: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32 }),
      pipeBarrilete: new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.30 }),
      pipeSewage: new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.50 }),
      pipeDrainSec: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45 }),
      pipeVent: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38 }),
      pipeStorm: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }),
      valveRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.15 }),
      ghostMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.14, depthWrite: false, roughness: 0.8 }),
      outletWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
      outletBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }),
      outletAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
      outletRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
      humanScaleMat: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 }),
      galvSteel: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.84, roughness: 0.26 }),
      slateStone: new THREE.MeshStandardMaterial({
        map: makeCanvasTex(256, (ctx, s) => {
          ctx.fillStyle = '#334155';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 24) {
            for (let x = 0; x < s; x += 64) {
              const ox = (y / 24) % 2 === 0 ? x : x + 32;
              ctx.fillStyle = ((x + y) % 48 === 0) ? '#3b4758' : '#293240';
              ctx.fillRect(ox % s, y + 1, 62, 21);
            }
          }
        }, 2, 2),
        roughness: 0.78,
        metalness: 0.12,
      }),
      waterPool: new THREE.MeshPhysicalMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.80,
        roughness: 0.08,
        metalness: 0.14,
      }),
      velvetTeal: new THREE.MeshStandardMaterial({ color: 0x2c6e7a, roughness: 0.84 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd4a853, metalness: 0.86, roughness: 0.24 }),
    };

    this.waterTex = makeCanvasTex(128, (ctx, s) => {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(14,165,233,0.45)';
        ctx.fillRect((i * 19) % s, (i * 23) % s, 4, 24);
      }
    }, 3, 2);
    this.mats.waterSheet = new THREE.MeshPhysicalMaterial({
      map: this.waterTex,
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.68,
      roughness: 0.06,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });

    this._applyPalette();

    // Marca materiais e texturas compartilhadas para não serem descartadas no rebuild
    for (const key of Object.keys(this.mats)) {
      const m = this.mats[key];
      if (!m) continue;
      m.userData = m.userData || {};
      m.userData.shared = true;
      for (const texKey of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'aoMap']) {
        if (m[texKey]) {
          m[texKey].userData = m[texKey].userData || {};
          m[texKey].userData.shared = true;
        }
      }
    }
  }

  // Geometria arredondada para almofadas, colchões, tampos e estofados (zero visual quadrado)
  _roundedBoxGeo(w, h, d, r = 0.04, bevel = 0.018) {
    const bw = Math.max(0.02, w - 2 * bevel);
    const bd = Math.max(0.02, d - 2 * bevel);
    const rr = Math.min(r, bw * 0.42, bd * 0.42);
    const bv = Math.min(bevel, w * 0.22, h * 0.28, d * 0.22);
    const x = -bw / 2;
    const y = -bd / 2;
    const sh = new THREE.Shape();
    sh.moveTo(x + rr, y);
    sh.lineTo(x + bw - rr, y);
    sh.quadraticCurveTo(x + bw, y, x + bw, y + rr);
    sh.lineTo(x + bw, y + bd - rr);
    sh.quadraticCurveTo(x + bw, y + bd, x + bw - rr, y + bd);
    sh.lineTo(x + rr, y + bd);
    sh.quadraticCurveTo(x, y + bd, x, y + bd - rr);
    sh.lineTo(x, y + rr);
    sh.quadraticCurveTo(x, y, x + rr, y);

    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.008, h - 2 * bv),
      bevelEnabled: true,
      bevelThickness: bv,
      bevelSize: bv,
      bevelSegments: 3,
      curveSegments: 6,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }

  _latheGeo(pts, segs = 20) {
    return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  }

  _curvedTube(pts, radius = 0.012, radialSegs = 8, tubSegs = 14) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    return new THREE.TubeGeometry(curve, tubSegs, radius, radialSegs, false);
  }

  _resize() {
    if (this.fallback2D) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width, rect.height, false);
  }

  _registerPick(obj, kind, title, detail) {
    if (!obj) return;
    obj.userData.meta = { kind, title, detail };
    this.pickables.push(obj);
  }

  _bindInteractionEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.firstPerson) return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Escape') {
        this.setFirstPerson(false);
        if (this.cb.onExitFirstPerson) this.cb.onExitFirstPerson();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        this.fpKeys[e.code] = true;
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.fpKeys[e.code]) delete this.fpKeys[e.code];
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.firstPerson) {
        this.fpDragging = true;
        this.fpLastX = e.clientX;
        this.fpLastY = e.clientY;
        this.canvas.style.cursor = 'grabbing';
      } else if (e.button === 0) {
        this._ptrDownPos = { x: e.clientX, y: e.clientY };
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      const down = this._ptrDownPos;
      this._ptrDownPos = null;
      if (!down || this.firstPerson || e.button !== 0) return;
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (dist > 5) return;
      const isFreeCad = (this.state && this.state.projectMode === 'free_cad')
        || (this.archModel && this.archModel.metadata && this.archModel.metadata.projectMode === 'free_cad');
      if (!isFreeCad) return;
      const cb = this.callbacks || this.cb;
      if (!cb || typeof cb.onSelectEntity !== 'function') return;
      const targetGroup = this.houseGroup || this.rootGroup;
      if (!targetGroup) return;

      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(targetGroup.children, true);
      let foundType = null;
      let foundId = null;
      for (const hit of hits) {
        if (!hit.object || hit.object.userData?.isGuide || !hit.object.isMesh) continue;
        let curr = hit.object;
        while (curr && curr !== targetGroup) {
          if (curr.userData && curr.userData.entityType && curr.userData.entityId) {
            foundType = curr.userData.entityType;
            foundId = curr.userData.entityId;
            break;
          }
          curr = curr.parent;
        }
        break;
      }
      cb.onSelectEntity(foundType, foundId);
    });

    window.addEventListener('pointerup', () => {
      this._ptrDownPos = null;
      if (this.fpDragging) {
        this.fpDragging = false;
        this.canvas.style.cursor = this.firstPerson ? 'crosshair' : 'grab';
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.firstPerson && this.fpDragging) {
        const dx = e.clientX - this.fpLastX;
        const dy = e.clientY - this.fpLastY;
        this.fpLastX = e.clientX;
        this.fpLastY = e.clientY;
        this.fpYaw -= dx * 0.0042;
        this.fpPitch = Math.max(-1.05, Math.min(1.05, this.fpPitch - dy * 0.0036));
        return;
      }

      if (!this.cb.onHoverInfo || e.buttons !== 0 || !this.pickables.length) return;
      const now = performance.now();
      if (now - this._lastRayTs < 45) return;
      this._lastRayTs = now;

      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      if (hits.length && hits[0].object.userData.meta) {
        this.cb.onHoverInfo({ clientX: e.clientX, clientY: e.clientY, meta: hits[0].object.userData.meta });
      } else {
        this.cb.onHoverInfo(null);
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      if (this.cb.onHoverInfo) this.cb.onHoverInfo(null);
    });
  }

  setSolar(hour, northDeg) {
    if (typeof hour === 'number') this.solarHour = Math.max(6, Math.min(18, hour));
    if (typeof northDeg === 'number') this.northDeg = northDeg;
    if (this.fallback2D || this.nightMode || !this.sunLight) return;

    const frac = (this.solarHour - 6) / 12; // 0 (6h) -> 0.5 (12h) -> 1 (18h)
    const elevRad = Math.max(0.10, Math.sin(frac * Math.PI) * 1.28);
    const azRad = frac * Math.PI + (this.northDeg * Math.PI) / 180;
    const dist = 34;
    const rHoriz = Math.cos(elevRad) * dist;
    const sx = Math.cos(azRad) * rHoriz;
    const sy = Math.sin(elevRad) * dist;
    const sz = Math.sin(azRad) * rHoriz - 2;
    this.sunLight.position.set(sx, sy, sz);

    // Cor e intensidade variam suavemente do amanhecer/pôr do sol (quente) ao meio-dia (branco quente)
    const sunElevNorm = Math.sin(frac * Math.PI);
    this.sunLight.intensity = 1.40 + sunElevNorm * 1.05;
    const gCol = Math.round(0xb8 + sunElevNorm * (0xf7 - 0xb8));
    const bCol = Math.round(0x70 + sunElevNorm * (0xe6 - 0x70));
    this.sunLight.color.setRGB(1.0, gCol / 255, bCol / 255);
  }

  setActive(visible) {
    this.active = Boolean(visible);
    if (this.fallback2D) return;
    if (!this.active) {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = 0;
      }
      return;
    }
    this._resize();
    if (!this._rafId) this._animate();
  }

  setNavMode(mode) {
    this.navMode = mode === 'pan' ? 'pan' : 'orbit';
    if (!this.controls) return;
    if (this.navMode === 'pan') {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      this.controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    } else {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      this.controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    }
  }

  getSceneBounds(includeGuides = false) {
    const box = new THREE.Box3();
    if (!this.rootGroup) return box.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    this.rootGroup.updateMatrixWorld(true);
    let hasArch = false;
    this.rootGroup.traverse((o) => {
      if (o.isMesh && !o.userData?.isGuide) {
        box.expandByObject(o);
        hasArch = true;
      }
    });
    if (!hasArch && includeGuides) {
      box.setFromObject(this.rootGroup);
    }
    if (box.isEmpty()) {
      box.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    }
    return box;
  }

  frameBounds(box) {
    if (this.fallback2D || !this.camera || !this.controls) return;
    const b = box && !box.isEmpty() ? box : this.getSceneBounds(true);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    b.getCenter(center);
    b.getSize(size);
    const radius = Math.max(2.0, size.length() * 0.5);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 48);
    const dist = (radius / Math.sin(fovRad / 2)) * 1.12;
    if (dist > this.controls.maxDistance) {
      this.controls.maxDistance = Math.max(72, Math.ceil(dist * 1.4));
    }
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    if (dir.lengthSq() < 1e-4) dir.set(-0.7, 0.55, 0.7);
    dir.normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.controls.update();
  }

  frameProject() {
    this.frameBounds(this.getSceneBounds(true));
  }

  frameEntity(entityId) {
    if (this.fallback2D || !this.rootGroup || !entityId) return false;
    this.rootGroup.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let found = false;
    this.rootGroup.traverse((o) => {
      if (o.userData && o.userData.entityId === entityId) {
        box.expandByObject(o);
        found = true;
      }
    });
    if (!found || box.isEmpty()) return false;
    this.frameBounds(box);
    return true;
  }

  setStandardCamera(name) {
    if (this.fallback2D || !this.camera || !this.controls) return;
    const box = this.getSceneBounds(true);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const radius = Math.max(3.0, size.length() * 0.5);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 48);
    const dist = (radius / Math.sin(fovRad / 2)) * 1.15;

    const dirs = {
      perspectiva: new THREE.Vector3(-0.72, 0.52, 0.72),
      fachada: new THREE.Vector3(0, 0.18, 1),
      fundos: new THREE.Vector3(0, 0.18, -1),
      lateral_esquerda: new THREE.Vector3(-1, 0.18, 0),
      lateral_direita: new THREE.Vector3(1, 0.18, 0),
      superior: new THREE.Vector3(0.001, 1, 0.001),
      isometrica: new THREE.Vector3(0.75, 0.65, 0.75),
    };
    const dir = (dirs[name] || dirs.perspectiva).clone().normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.controls.update();
  }

  setFirstPerson(enabled) {
    if (this.fallback2D) return;
    this.firstPerson = Boolean(enabled);
    if (this.firstPerson) {
      this.controls.enabled = false;
      const isFreeCad = Boolean(this.archModel && this.archModel.metadata && this.archModel.metadata.projectMode === 'free_cad');
      if (isFreeCad) {
        const box = this.getSceneBounds(true);
        const center = new THREE.Vector3();
        box.getCenter(center);
        this._fpBounds = {
          minX: box.min.x - 6,
          maxX: box.max.x + 6,
          minZ: box.min.z - 6,
          maxZ: box.max.z + 6,
          floorY: Math.max(0, box.min.y),
        };
        this.camera.position.set(center.x, this._fpBounds.floorY + 1.65, box.max.z + 2.5);
      } else {
        const L = this.layout ? this.layout.constants.LOT : { HOUSE_Y0: 12, HOUSE_X0: 0.32 };
        const hx = L.HOUSE_X0 || 0.32;
        const hy = L.HOUSE_Y0 || 12;
        const elev = this.layout ? this.layout.constants.ELEVATION_H : 0.50;
        this._fpBounds = { minX: -4.75, maxX: 4.75, minZ: -24.2, maxZ: 24.2, floorY: elev, legacyLot: true };
        const startPt = this._pt(hx + 4.19, hy + 14.35, elev + 1.65);
        this.camera.position.set(startPt[0], startPt[1], startPt[2]);
      }
      this.fpYaw = 0; // olhando para -Z (norte: dentro da porta da Recepção -> Sala -> Pátio)
      this.fpPitch = -0.04;
      this.camera.rotation.set(this.fpPitch, this.fpYaw, 0, 'YXZ');
      this.canvas.style.cursor = 'crosshair';
    } else {
      this.fpKeys = {};
      this.fpDragging = false;
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.fpPitch, this.fpYaw, 0, 'YXZ'));
      this.controls.target.copy(this.camera.position).addScaledVector(dir, 3.0);
      this.controls.enabled = true;
      this.controls.update();
      this.canvas.style.cursor = 'grab';
    }
  }

  capturePngDataUrl() {
    if (this.fallback2D || !this.renderer) return null;
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  _animate() {
    if (this.disposed || this.fallback2D || !this.active) {
      this._rafId = 0;
      return;
    }
    this._rafId = requestAnimationFrame(() => this._animate());
    if (this.waterTex) this.waterTex.offset.y += 0.016;

    if (this.firstPerson) {
      const fast = this.fpKeys.ShiftLeft || this.fpKeys.ShiftRight;
      const spd = fast ? 0.115 : 0.062;
      const fwd = new THREE.Vector3(-Math.sin(this.fpYaw), 0, -Math.cos(this.fpYaw));
      const right = new THREE.Vector3(Math.cos(this.fpYaw), 0, -Math.sin(this.fpYaw));
      if (this.fpKeys.KeyW || this.fpKeys.ArrowUp) this.camera.position.addScaledVector(fwd, spd);
      if (this.fpKeys.KeyS || this.fpKeys.ArrowDown) this.camera.position.addScaledVector(fwd, -spd);
      if (this.fpKeys.KeyD || this.fpKeys.ArrowRight) this.camera.position.addScaledVector(right, spd);
      if (this.fpKeys.KeyA || this.fpKeys.ArrowLeft) this.camera.position.addScaledVector(right, -spd);

      const fb = this._fpBounds || { minX: -4.75, maxX: 4.75, minZ: -24.2, maxZ: 24.2, floorY: 0.50, legacyLot: true };
      this.camera.position.x = Math.max(fb.minX, Math.min(fb.maxX, this.camera.position.x));
      this.camera.position.z = Math.max(fb.minZ, Math.min(fb.maxZ, this.camera.position.z));
      if (fb.legacyLot) {
        const elev = this.layout ? this.layout.constants.ELEVATION_H : 0.50;
        const inHouseFootprint = this.camera.position.x >= -4.8 && this.camera.position.x <= 4.0 && this.camera.position.z >= -13.1 && this.camera.position.z <= 2.2;
        this.camera.position.y = (inHouseFootprint ? elev : 0.0) + 1.65;
      } else {
        this.camera.position.y = fb.floorY + 1.65;
      }
      this.camera.rotation.set(this.fpPitch, this.fpYaw, 0, 'YXZ');
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }

  focusOnObject(obj, distanceScale = 1.6) {
    if (!obj || !this.camera || !this.controls) return false;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return false;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const radius = Math.max(1.5, Math.hypot(size.x, size.y, size.z) * 0.5);
    const dist = radius * distanceScale;
    this.controls.target.copy(center);
    this.camera.position.set(center.x + dist * 0.75, center.y + dist * 0.55, center.z + dist * 0.75);
    this.controls.update();
    return true;
  }

  focusOnBuilding() {
    if (!this.houseGroup) return false;
    let target = null;
    this.houseGroup.traverse((ch) => {
      if (!target && ch.userData && ch.userData.isBuildingGroup) target = ch;
    });
    return this.focusOnObject(target || this.houseGroup, 1.55);
  }

  focusOnEntity(entityType, entityId) {
    if (!this.houseGroup || !entityId) return false;
    let target = null;
    this.houseGroup.traverse((ch) => {
      if (!target && ch.userData && ch.userData.entityType === entityType && ch.userData.entityId === entityId) {
        target = ch;
      }
    });
    return target ? this.focusOnObject(target, 2.2) : false;
  }

  setVerticalSectionClip(opts = {}) {
    if (!this.renderer) return false;
    const enabled = Boolean(opts.enabled);
    if (!enabled) {
      this.renderer.clippingPlanes = [];
      this.sectionClip = { enabled: false, axis: opts.axis || 'z', offset: Number(opts.offset) || 0 };
      return false;
    }
    const axis = opts.axis === 'x' ? 'x' : 'z';
    const offset = Number.isFinite(Number(opts.offset)) ? Number(opts.offset) : 0;
    const normal = axis === 'x' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1);
    this.renderer.clippingPlanes = [new THREE.Plane(normal, offset)];
    this.sectionClip = { enabled: true, axis, offset };
    return true;
  }

  setPreset(name) {
    if (this.fallback2D) return;
    const standardNames = new Set(['perspectiva', 'fachada', 'fundos', 'lateral_esquerda', 'lateral_direita', 'superior', 'isometrica']);
    if (standardNames.has(name)) {
      this.setStandardCamera(name);
      return;
    }
    if (this.archModel && this.archModel.metadata && this.archModel.metadata.projectMode === 'free_cad') {
      this.setStandardCamera('perspectiva');
      return;
    }
    const L = this.layout ? this.layout.constants.LOT : { HOUSE_Y0: 12, HOUSE_X0: 0.32 };
    const hy = L.HOUSE_Y0;
    const cx = (L.HOUSE_X0 || 0.32) + 4.19 - 5.0; // centro X da casa (-0.49)
    const cz = hy + 8.5 - 25.0; // centro Z da casa+varanda (-4.5)

    const presets = {
      casa: { pos: [-11.2, 7.6, cz + 14.5], target: [cx, 1.8, cz + 1.2] },
      recepcao: { pos: [cx + 2.1, 2.2, cz + 10.6], target: [cx, 1.35, cz + 4.4] },
      interior: { pos: [cx - 0.2, 2.7, cz + 4.8], target: [cx, 1.15, cz - 0.6] },
      cozinha: { pos: [cx + 2.7, 2.6, cz + 6.0], target: [cx + 2.9, 1.15, cz + 0.5] },
      suite: { pos: [cx - 5.6, 3.3, cz + 1.5], target: [cx - 3.0, 1.30, cz - 1.2] },
      steelframe: { pos: [cx - 6.6, 5.2, cz + 8.6], target: [cx, 2.2, cz + 1.2] },
      encanamento: { pos: [cx + 8.5, 9.2, cz + 14.5], target: [cx + 1.0, 0.8, cz + 2.0] },
      eletrica: { pos: [cx - 7.8, 8.8, cz + 13.5], target: [cx, 1.3, cz + 1.5] },
      corredor: { pos: [4.25, 2.7, cz + 12.2], target: [4.25, 1.35, cz - 1.2] },
      terreno: { pos: [-22.0, 22.0, 26.0], target: [0, 1.0, 0.0] },
      garagem: { pos: [-9.5, 5.2, 26.5], target: [-0.5, 1.2, 17.5] },
      sapatas: { pos: [-10.0, 6.2, cz + 11.5], target: [cx, 0.4, cz] },
      patio: { pos: [cx + 7.8, 7.6, cz - 14.8], target: [cx, 2.0, cz - 4.8] },
      topo: { pos: [0.01, 46.0, 0.01], target: [0, 0.5, 0] },
    };
    const p = presets[name] || presets.casa;
    this.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
    this.controls.target.set(p.target[0], p.target[1], p.target[2]);
    this.controls.update();
  }

  setState(state) {
    if (this.fallback2D) return;
    this.state = state;
    this.layout = state.layout;
    this.archModel = state.archModel || null;
    this.footings = state.footings;
    this.furniture = state.furniture || [];
    this.floorSystem = state.floorSystem || 'painel_wall';
    this.constructionStage = state.constructionStage || 10;
    const prevNight = this.nightMode;
    this.nightMode = Boolean(state.nightMode);
    if (typeof state.cutaway === 'boolean') this.cutaway = state.cutaway;
    const nextStruct = Boolean(state.structureOnly);
    let needRebuild = true;
    if (nextStruct !== this.structureOnly) {
      this.structureOnly = nextStruct;
      needRebuild = true;
    }
    if (typeof state.plumbingOnly === 'boolean') this.plumbingOnly = state.plumbingOnly;
    if (typeof state.electricalOnly === 'boolean') this.electricalOnly = state.electricalOnly;
    if (typeof state.showOutlets3D === 'boolean') this.showOutlets3D = state.showOutlets3D;
    if (state.xrayAssemblyWallId !== undefined) this.xrayAssemblyWallId = state.xrayAssemblyWallId || null;

    if (prevNight !== this.nightMode) {
      this._updateSky(this.nightMode);
      this.sunLight.intensity = this.nightMode ? 0.35 : 2.35;
      this.sunLight.color.setHex(this.nightMode ? 0x6c89c4 : 0xfff7e6);
      this.hemiLight.intensity = this.nightMode ? 0.25 : 0.72;
    }
    this.setSolar(typeof state.solarHour === 'number' ? state.solarHour : this.solarHour, typeof state.northDeg === 'number' ? state.northDeg : this.northDeg);

    if (needRebuild) this._rebuildScene();
    this._resize();
  }

  setXrayAssemblyWall(wallId) {
    const next = wallId || null;
    if (this.xrayAssemblyWallId === next) return;
    this.xrayAssemblyWallId = next;
    this._rebuildScene();
  }

  // Converte coordenada do lote (x: 0..10, y: 0..50, elevação h) -> Three.js (X, Y up, Z)
  _pt(lx, ly, h) {
    return [lx - 5.0, h, ly - 25.0];
  }

  _addBox(parent, w, h, d, lx, ly, bh, mat, cast = true, receive = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const p = this._pt(lx, ly, bh + h / 2);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  // Constrói parede com recortes reais de portas e janelas (segmentos + vergas + peitoris + esquadria + vidro)
  _addWallWithOpenings(parent, axis, fixedCoord, start, end, zBase, zTop, thick, openings, wallMat, addGlass) {
    const sorted = [...openings].sort((a, b) => a.s - b.s);
    let cursor = start;
    const placeSeg = (s0, s1, zb, zt, mat) => {
      if (s1 - s0 < 0.02 || zt - zb < 0.02) return;
      const len = s1 - s0;
      const mid = (s0 + s1) / 2;
      if (axis === 'y') {
        this._addBox(parent, thick, zt - zb, len, fixedCoord, mid, zb, mat);
      } else {
        this._addBox(parent, len, zt - zb, thick, mid, fixedCoord, zb, mat);
      }
    };

    for (const op of sorted) {
      const s0 = Math.max(start, op.s);
      const s1 = Math.min(end, op.e);
      if (s1 <= s0) continue;
      if (s0 > cursor) placeSeg(cursor, s0, zBase, zTop, wallMat);

      // Peitoril abaixo da abertura e verga acima
      const opZ0 = zBase + (op.z0 || 0);
      const opZ1 = zBase + (op.z1 || 2.15);
      if (opZ0 > zBase) placeSeg(s0, s1, zBase, opZ0, wallMat);
      if (zTop > opZ1) placeSeg(s0, s1, opZ1, zTop, wallMat);

      // Esquadria preta + vidro (etapa >= 7)
      if (addGlass && op.glass !== false) {
        const len = s1 - s0;
        const mid = (s0 + s1) / 2;
        const hOp = opZ1 - opZ0;
        if (axis === 'y') {
          this._addBox(parent, 0.04, hOp, len, fixedCoord, mid, opZ0, this.mats.glass, false, false);
          this._addBox(parent, 0.06, 0.05, len, fixedCoord, mid, opZ0, this.mats.steelDark);
          this._addBox(parent, 0.06, 0.05, len, fixedCoord, mid, opZ1 - 0.05, this.mats.steelDark);
          this._addBox(parent, 0.06, hOp, 0.05, fixedCoord, mid, opZ0, this.mats.steelDark);
        } else {
          this._addBox(parent, len, hOp, 0.04, mid, fixedCoord, opZ0, this.mats.glass, false, false);
          this._addBox(parent, len, 0.05, 0.06, mid, fixedCoord, opZ0, this.mats.steelDark);
          this._addBox(parent, len, 0.05, 0.06, mid, fixedCoord, opZ1 - 0.05, this.mats.steelDark);
          this._addBox(parent, 0.05, hOp, 0.06, mid, fixedCoord, opZ0, this.mats.steelDark);
        }
      }
      cursor = Math.max(cursor, s1);
    }
    if (cursor < end) placeSeg(cursor, end, zBase, zTop, wallMat);
  }

  // Laje inclinada para os telhados diagonais modernos
  _addSlopedSlab(parent, x0, x1, y0, y1, zBack, zFront, thick, mat) {
    const w = x1 - x0;
    const len = y1 - y0;
    const dz = zFront - zBack;
    const slopeLen = Math.hypot(len, dz);
    const angle = Math.atan2(dz, len);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thick, slopeLen), mat);
    const p = this._pt((x0 + x1) / 2, (y0 + y1) / 2, (zBack + zFront) / 2 + thick / 2);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.rotation.x = -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Telha sanduíche trapezoidal REAL: base + nervuras trapezoidais extrudadas no sentido da inclinação
  _addRibbedRoof(parent, x0, x1, y0, y1, zBack, zFront, thick, mat, ribMat) {
    const w = x1 - x0;
    const len = y1 - y0;
    const dz = zFront - zBack;
    const slopeLen = Math.hypot(len, dz);
    const angle = Math.atan2(dz, len);

    const grp = new THREE.Group();
    const p = this._pt((x0 + x1) / 2, (y0 + y1) / 2, (zBack + zFront) / 2 + thick / 2);
    grp.position.set(p[0], p[1], p[2]);
    grp.rotation.x = -angle;
    parent.add(grp);

    // Plancha de base
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, thick, slopeLen), mat);
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);

    // Perfil trapezoidal da nervura (base larga, topo estreito) extrudado no eixo da inclinação
    const ribBot = 0.078;
    const ribTop = 0.046;
    const ribH = 0.020;
    const pitch = 0.118;
    const n = Math.max(1, Math.floor(w / pitch));
    const step = w / n;
    const shape = new THREE.Shape();
    shape.moveTo(-ribBot / 2, 0);
    shape.lineTo(ribBot / 2, 0);
    shape.lineTo(ribTop / 2, ribH);
    shape.lineTo(-ribTop / 2, ribH);
    shape.closePath();
    const ribGeo = new THREE.ExtrudeGeometry(shape, { depth: slopeLen, bevelEnabled: false });
    ribGeo.translate(0, 0, -slopeLen / 2);
    for (let i = 0; i < n; i++) {
      const rib = new THREE.Mesh(ribGeo, ribMat || mat);
      rib.position.set(-w / 2 + step * (i + 0.5), thick / 2, 0);
      rib.castShadow = true;
      rib.receiveShadow = true;
      grp.add(rib);
    }
    return grp;
  }

  // Parede trapezoidal ao longo do eixo Y (fechamento lateral do telhado alto inclinado)
  _addTrapezoidWallY(parent, xPos, yBack, yFront, zBot, zTopBack, zTopFront, thick, mat, cast = true) {
    const len = yFront - yBack;
    if (len <= 0.02) return null;
    const half = len / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-half, zBot);
    sh.lineTo(half, zBot);
    sh.lineTo(half, zTopFront);
    sh.lineTo(-half, zTopBack);
    sh.closePath();

    const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    geo.translate(0, 0, -thick / 2);
    geo.rotateY(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    const p = this._pt(xPos, (yBack + yFront) / 2, 0);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Fechamento lateral completo do telhado alto (esq./dir.), clerestório c/ montantes, apoios dos sobre-telhados e calhas
  _buildHighRoofEnclosure(parent, C, b, hx, hy, contTop, hasGlass) {
    const yBack = hy + b.steelY0 - 0.04;
    const yFront = hy + b.steelY1 + 0.04;
    const zBot = contTop - 0.04; // 3.36 m (encaixa no topo dos containers)
    const zTopBack = 4.46;
    const zTopFront = 3.58;

    for (const edgeX of [hx + b.midX0, hx + b.midX1]) {
      // Painel estrutural metálico escuro inferior fechando toda a lateral inclinada até z=3.58
      this._addTrapezoidWallY(parent, edgeX, yBack, yFront, zBot, zBot + 0.24, zTopFront, 0.09, this.mats.steelDark);
      // Envidraçamento clerestório lateral inclinado (entre zBot+0.22 e soffit 4.46..3.58)
      if (hasGlass) {
        this._addTrapezoidWallY(parent, edgeX, yBack + 0.06, yFront - 0.06, zBot + 0.22, zTopBack - 0.04, zTopFront, 0.03, this.mats.glass, false);
      } else {
        this._addTrapezoidWallY(parent, edgeX, yBack + 0.06, yFront - 0.06, zBot + 0.22, zTopBack - 0.04, zTopFront, 0.06, this.mats.steelFrame);
      }
      // Rufo/borda superior inclinada acompanhando o forro
      this._addSlopedSlab(parent, edgeX - 0.055, edgeX + 0.055, yBack, yFront, zTopBack - 0.04, zTopFront - 0.04, 0.06, this.mats.steelDark);
      // Montantes verticais da lateral do telhado alto (divisão arquitetônica em 4 módulos)
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const my = yBack + t * (yFront - yBack);
        const mTop = zTopBack + t * (zTopFront - zTopBack);
        this._addBox(parent, 0.08, Math.max(0.18, mTop - zBot), 0.06, edgeX, my, zBot, this.mats.steelDark);
      }
      // Fechamento da diferença de altura entre varanda central alta e abas laterais
      this._addTrapezoidWallY(parent, edgeX, hy + b.deckY0, hy + b.deckY1 + 0.32, 2.94, 3.56, 3.12, 0.07, this.mats.steelDark);
    }

    // Montantes e requadros no clerestório traseiro (parede alta de fundo y = hy + b.steelY0)
    this._addBox(parent, C.PATIO_W, 0.06, 0.08, hx + 4.19, hy + b.steelY0, contTop - 0.02, this.mats.steelDark);
    this._addBox(parent, C.PATIO_W, 0.06, 0.08, hx + 4.19, hy + b.steelY0, 4.44, this.mats.steelDark);
    for (let i = 0; i <= 4; i++) {
      const mx = hx + b.midX0 + (i * C.PATIO_W) / 4;
      this._addBox(parent, 0.06, 1.08, 0.08, mx, hy + b.steelY0, contTop, this.mats.steelDark);
    }

    // Pés metálicos apoiando os sobre-telhados ventilados nos 2 containers (nada flutuando)
    for (const sx of [hx + 0.14, hx + 2.30, hx + 6.08, hx + 8.24]) {
      for (const [sy, zRoof] of [[hy + 0.25, 3.80], [hy + 6.10, 3.70], [hy + 11.95, 3.59]]) {
        this._addBox(parent, 0.06, zRoof - contTop, 0.06, sx, sy, contTop, this.mats.steelDark);
      }
    }

    // Calha frontal na beirada da varanda + 2 condutores verticais pluviais Ø 100mm nos pilares externos
    this._addBox(parent, C.TOTAL_W + 0.30, 0.07, 0.09, hx + C.TOTAL_W / 2, hy + b.deckY1 + 0.38, 2.91, this.mats.steelDark);
    for (const dx of [hx + 0.16, hx + C.TOTAL_W - 0.16]) {
      this._addBox(parent, 0.07, 2.92, 0.07, dx, hy + b.deckY1 + 0.32, 0, this.mats.steelFrame);
    }
  }

  _getPbrMat(materialId, surfaceSizeM, fallbackMat) {
    if (!this.pbrRegistry && typeof window !== 'undefined' && window.CasaPBRMaterialRegistry) {
      this.pbrRegistry = new window.CasaPBRMaterialRegistry.PBRMaterialRegistry({ THREE, maxTextureSize: 512 });
    }
    if (!this.pbrRegistry || !this.pbrRegistry.has(materialId)) return fallbackMat;
    const mat = this.pbrRegistry.getMaterial(materialId, { mode: 'interactive', surfaceSizeM });
    mat.userData.shared = true;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
      if (mat[k]) {
        mat[k].userData = mat[k].userData || {};
        mat[k].userData.shared = true;
      }
    }
    return mat;
  }

  _addInstancedBoxes(parent, width, height, depth, matrices, mat, cast = true, receive = true) {
    if (!matrices || matrices.length === 0) return null;
    const geo = new THREE.BoxGeometry(width, height, depth);
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = cast;
    inst.receiveShadow = receive;
    parent.add(inst);
    return inst;
  }

  _buildGenericSite3D(g, site) {
    const lot = site && site.lot;
    if (!lot) return;
    const W = lot.width;
    const L = lot.length;
    const cx = W / 2;
    const cz = L / 2;
    const toSite = (sx, sy, h) => [sx - cx, h, sy - cz];

    // 1. Superfície do lote com material PBR
    const lotMat = this._getPbrMat(lot.materialId || 'grama', { width: W, height: L }, this.mats.grass || this.mats.concrete);
    const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, L), lotMat);
    groundMesh.position.set(0, -0.07, 0);
    groundMesh.receiveShadow = true;
    groundMesh.userData.sitePart = 'lot_surface';
    this._registerPick(groundMesh, 'Terreno', `Lote ${W.toFixed(2)} × ${L.toFixed(2)} m`, `${(W * L).toFixed(2)} m²`);
    g.add(groundMesh);

    // Contorno dos limites do lote
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.02, L));
    const borderMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const borderLines = new THREE.LineSegments(borderGeo, borderMat);
    borderLines.position.set(0, 0.015, 0);
    borderLines.userData.isGuide = true;
    g.add(borderLines);

    // 2. Muros de divisa (respeitando abertura para rua conforme streetOrientation)
    const wallH = this.cutaway ? Math.min(lot.wallHeight || 2.2, 1.4) : (lot.wallHeight || 2.2);
    const wallT = lot.wallThickness || 0.18;
    const wallMat = this._getPbrMat(lot.wallMaterialId === 'reboco' ? 'concreto-pintado' : (lot.wallMaterialId || 'concreto-pintado'), { width: 4, height: wallH }, this.mats.masonryWall || this.mats.masonry);
    const orient = lot.streetOrientation || 'south';

    const addSiteWall = (w, d, sx, sy) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
      const p = toSite(sx, sy, wallH / 2);
      mesh.position.set(p[0], p[1], p[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.sitePart = 'lot_wall';
      g.add(mesh);

      // Pingadeira / rufo escuro no topo do muro
      const capMat = this.mats.steelDark || this.mats.darkSteel;
      if (capMat) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04), capMat);
        cap.position.set(p[0], wallH + 0.025, p[2]);
        cap.castShadow = true;
        cap.userData.sitePart = 'lot_wall_cap';
        g.add(cap);
      }
    };

    if (orient !== 'north') addSiteWall(W, wallT, cx, wallT / 2);
    if (orient !== 'south') addSiteWall(W, wallT, cx, L - wallT / 2);
    if (orient !== 'west') addSiteWall(wallT, L, wallT / 2, cz);
    if (orient !== 'east') addSiteWall(wallT, L, W - wallT / 2, cz);

    // Mureta baixa / guia frontal na testada da rua
    const curbH = 0.25;
    const curbMat = this._getPbrMat('concreto-aparente', { width: 2, height: 1 }, this.mats.concrete);
    const addCurb = (w, d, sx, sy) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, curbH, d), curbMat);
      const p = toSite(sx, sy, curbH / 2);
      mesh.position.set(p[0], p[1], p[2]);
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    if (orient === 'south') addCurb(W * 0.35, wallT, W * 0.175, L - wallT / 2);
    if (orient === 'north') addCurb(W * 0.35, wallT, W * 0.175, wallT / 2);
    if (orient === 'east') addCurb(wallT, L * 0.35, W - wallT / 2, L * 0.175);
    if (orient === 'west') addCurb(wallT, L * 0.35, wallT / 2, L * 0.175);

    // 3. Rua conforme streetOrientation (marcada como guia visual de contexto)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.05 });
    const sidewalkMat = this._getPbrMat('concreto-pintado', { width: 2, height: 2 }, this.mats.concrete);
    const roadW = 3.2;
    const swW = 1.2;
    const addRoadStrip = (w, d, sx, sy, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mat);
      const p = toSite(sx, sy, -0.04);
      m.position.set(p[0], p[1], p[2]);
      m.receiveShadow = true;
      m.userData.isGuide = true;
      m.userData.sitePart = 'street';
      g.add(m);
    };
    if (orient === 'south') {
      addRoadStrip(W + 4, swW, cx, L + swW / 2, sidewalkMat);
      addRoadStrip(W + 4, roadW, cx, L + swW + roadW / 2, roadMat);
    } else if (orient === 'north') {
      addRoadStrip(W + 4, swW, cx, -swW / 2, sidewalkMat);
      addRoadStrip(W + 4, roadW, cx, -swW - roadW / 2, roadMat);
    } else if (orient === 'east') {
      addRoadStrip(swW, L + 4, W + swW / 2, cz, sidewalkMat);
      addRoadStrip(roadW, L + 4, W + swW + roadW / 2, cz, roadMat);
    } else if (orient === 'west') {
      addRoadStrip(swW, L + 4, -swW / 2, cz, sidewalkMat);
      addRoadStrip(roadW, L + 4, -swW - roadW / 2, cz, roadMat);
    }

    // 4. Elementos externos em Site Space (sem aplicar site.placement!)
    for (const ext of site.elements || []) {
      if (ext.type === 'garden' && this.structureOnly) continue;
      const ew = ext.width || 1;
      const elen = ext.length || 1;
      const eh = ext.height || 0.12;
      const exCenter = (ext.x || 0) + ew / 2;
      const eyCenter = (ext.y || 0) + elen / 2;
      const extGrp = new THREE.Group();
      const pos = toSite(exCenter, eyCenter, 0);
      extGrp.position.set(pos[0], 0, pos[2]);
      extGrp.rotation.y = -((ext.rotationDeg || 0) * Math.PI) / 180;
      extGrp.userData.entityType = 'site_element';
      extGrp.userData.entityId = ext.id;
      extGrp.userData.siteElementType = ext.type;

      const mat = this._getPbrMat(ext.materialId || 'concreto-aparente', { width: ew, height: elen }, this.mats.concrete);

      if (ext.type === 'garage') {
        // Piso pavimentado + 6 pilares metálicos + vigas + terças + telhado nervurado + rufo
        const floorM = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.08, elen), this.mats.paver || this._getPbrMat('concreto-aparente', { width: ew, height: elen }, this.mats.concrete));
        floorM.position.set(0, 0.04, 0);
        floorM.receiveShadow = true;
        extGrp.add(floorM);

        const roofH = Math.max(2.35, eh);
        const steelM = this.mats.steelDark || this.mats.darkSteel || this._getPbrMat('aco-escovado', { width: 0.3, height: roofH }, this.mats.concrete);
        const purlinM = this.mats.galvSteel || this.mats.steelFrame || steelM;
        const colXs = [-ew / 2 + 0.14, ew / 2 - 0.14];
        const colZs = elen >= 4.5 ? [-elen / 2 + 0.16, 0, elen / 2 - 0.16] : [-elen / 2 + 0.16, elen / 2 - 0.16];
        for (const ox of colXs) {
          for (const oz of colZs) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, roofH, 0.11), steelM);
            col.position.set(ox, roofH / 2, oz);
            col.castShadow = true;
            extGrp.add(col);
          }
        }
        // Longarinas e vigas periféricas
        for (const ox of colXs) {
          const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, elen), steelM);
          beamL.position.set(ox, roofH, 0);
          beamL.castShadow = true;
          extGrp.add(beamL);
        }
        // Terças transversais via InstancedMesh
        const pMats = [];
        const purlinCount = Math.max(3, Math.ceil(elen / 1.1));
        for (let i = 0; i <= purlinCount; i++) {
          const pz = -elen / 2 + 0.18 + (i * (elen - 0.36)) / purlinCount;
          pMats.push(new THREE.Matrix4().makeTranslation(0, roofH + 0.09, pz));
        }
        this._addInstancedBoxes(extGrp, ew + 0.1, 0.05, 0.06, pMats, purlinM, true, false);

        if (!this.structureOnly && !this.cutaway) {
          const roofM = new THREE.Mesh(new THREE.BoxGeometry(ew + 0.24, 0.05, elen + 0.24), this.mats.roofMetal || mat);
          roofM.position.set(0, roofH + 0.14, 0);
          roofM.castShadow = true;
          roofM.receiveShadow = true;
          extGrp.add(roofM);
          // Nervuras da telha via InstancedMesh
          const rMats = [];
          for (let rx = -ew / 2; rx <= ew / 2 + 0.01; rx += 0.22) {
            rMats.push(new THREE.Matrix4().makeTranslation(rx, roofH + 0.18, 0));
          }
          this._addInstancedBoxes(extGrp, 0.03, 0.03, elen + 0.24, rMats, this.mats.roofRib || steelM, true, false);
          // Rufos perimetrais escuros
          for (const fz of [-elen / 2 - 0.12, elen / 2 + 0.12]) {
            const fascia = new THREE.Mesh(new THREE.BoxGeometry(ew + 0.28, 0.14, 0.04), steelM);
            fascia.position.set(0, roofH + 0.12, fz);
            extGrp.add(fascia);
          }
        }
      } else if (ext.type === 'sidewalk') {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.04, elen), this.mats.concrete);
        bed.position.set(0, 0.02, 0);
        bed.receiveShadow = true;
        extGrp.add(bed);
        // Pisadas modulares de concreto via InstancedMesh
        const paverMat = this.mats.paver || mat;
        const step = 0.72;
        const pMats = [];
        if (elen >= ew) {
          for (let pz = -elen / 2 + 0.35; pz <= elen / 2 - 0.3; pz += step) {
            pMats.push(new THREE.Matrix4().makeTranslation(0, 0.055, pz));
          }
          this._addInstancedBoxes(extGrp, Math.max(0.4, ew - 0.18), 0.04, 0.56, pMats, paverMat, false, true);
        } else {
          for (let px = -ew / 2 + 0.35; px <= ew / 2 - 0.3; px += step) {
            pMats.push(new THREE.Matrix4().makeTranslation(px, 0.055, 0));
          }
          this._addInstancedBoxes(extGrp, 0.56, 0.04, Math.max(0.4, elen - 0.18), pMats, paverMat, false, true);
        }
      } else if (ext.type === 'pergola_ext') {
        const postH = Math.max(2.4, eh);
        const woodM = this._getPbrMat('madeira-envernizada', { width: ew, height: elen }, this.mats.woodWarm);
        for (const [ox, oz] of [[-ew / 2 + 0.1, -elen / 2 + 0.1], [ew / 2 - 0.1, -elen / 2 + 0.1], [-ew / 2 + 0.1, elen / 2 - 0.1], [ew / 2 - 0.1, elen / 2 - 0.1]]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, postH, 0.11), woodM);
          post.position.set(ox, postH / 2, oz);
          post.castShadow = true;
          extGrp.add(post);
        }
        const slatMats = [];
        for (let sz = -elen / 2 + 0.12; sz <= elen / 2 - 0.08; sz += 0.3) {
          slatMats.push(new THREE.Matrix4().makeTranslation(0, postH + 0.06, sz));
        }
        this._addInstancedBoxes(extGrp, ew + 0.12, 0.12, 0.05, slatMats, woodM, true, false);
      } else if (ext.type === 'garden') {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.1, elen), this._getPbrMat('grama', { width: ew, height: elen }, this.mats.grass));
        bed.position.set(0, 0.05, 0);
        bed.receiveShadow = true;
        extGrp.add(bed);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.4, 8), this._getPbrMat('madeira-natural', { width: 0.4, height: 1.4 }, this.mats.woodWarm));
        trunk.position.set(0, 0.75, 0);
        trunk.castShadow = true;
        extGrp.add(trunk);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(Math.min(0.95, Math.min(ew, elen) * 0.35), 14, 10), this._getPbrMat('grama', { width: 1.5, height: 1.5 }, this.mats.grass));
        crown.position.set(0, 1.7, 0);
        crown.castShadow = true;
        extGrp.add(crown);
      } else if (ext.type === 'pool_deck') {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.1, elen), this._getPbrMat('madeira-natural', { width: ew, height: elen }, this.mats.woodWarm));
        deck.position.set(0, 0.05, 0);
        deck.receiveShadow = true;
        extGrp.add(deck);
        const water = new THREE.Mesh(new THREE.BoxGeometry(ew * 0.65, 0.04, elen * 0.65), this._getPbrMat('vidro-transparente', { width: ew, height: elen }, this.mats.glass));
        water.position.set(0, 0.11, 0);
        extGrp.add(water);
      } else if (ext.type === 'water_tower') {
        const th = Math.max(3.6, eh);
        const baseH = th * 0.70;
        const steelM = this.mats.steelDark || this.mats.darkSteel || this._getPbrMat('metal-pintado', { width: ew, height: th }, this.mats.concrete);
        const offX = Math.max(0.25, ew * 0.38);
        const offZ = Math.max(0.25, elen * 0.38);
        for (const [px, pz] of [[-offX, -offZ], [offX, -offZ], [-offX, offZ], [offX, offZ]]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, baseH, 0.09), steelM);
          leg.position.set(px, baseH / 2, pz);
          leg.castShadow = true;
          extGrp.add(leg);
        }
        // Anéis de travamento horizontais
        for (const frac of [0.35, 0.70, 0.99]) {
          const braceY = baseH * frac;
          for (const pz of [-offZ, offZ]) {
            const b1 = new THREE.Mesh(new THREE.BoxGeometry(offX * 2, 0.06, 0.05), steelM);
            b1.position.set(0, braceY, pz);
            extGrp.add(b1);
          }
          for (const px of [-offX, offX]) {
            const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, offZ * 2), steelM);
            b2.position.set(px, braceY, 0);
            extGrp.add(b2);
          }
        }
        const plat = new THREE.Mesh(new THREE.BoxGeometry(ew * 0.92, 0.07, elen * 0.92), steelM);
        plat.position.set(0, baseH, 0);
        plat.castShadow = true;
        extGrp.add(plat);
        const tankR = Math.min(ew, elen) * 0.44;
        const tankH = th * 0.30;
        const tankMat = this.mats.tankBlue || mat;
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR * 0.9, tankH, 20), tankMat);
        tank.position.set(0, baseH + 0.04 + tankH / 2, 0);
        tank.castShadow = true;
        extGrp.add(tank);
      } else {
        const hBox = Math.max(0.06, eh);
        const box = new THREE.Mesh(new THREE.BoxGeometry(ew, hBox, elen), mat);
        box.position.set(0, hBox / 2, 0);
        box.castShadow = hBox > 0.3;
        box.receiveShadow = true;
        extGrp.add(box);
      }

      this._registerPick(extGrp, 'Terreno', ext.label || ext.type, `${ew.toFixed(2)} × ${elen.toFixed(2)} m`);
      g.add(extGrp);
    }
  }

  _buildGenericArchScene(g) {
    this.pickables = [];
    const lvl = this.archModel && this.archModel.levels && this.archModel.levels[0];
    if (!lvl || !lvl.entities) return;

    const site = this.archModel && this.archModel.site;
    const lot = site && site.lot;
    const hasSite = Boolean(lot);

    if (hasSite) {
      this._buildGenericSite3D(g, site);
    }

    // Grupo único da edificação aplicando site.placement UMA única vez (Building Space -> Site Space)
    const buildingGroup = new THREE.Group();
    buildingGroup.userData.isBuildingGroup = true;
    const pl = (site && site.placement) || { x: 0, y: 0, rotationDeg: 0 };
    if (hasSite) {
      buildingGroup.position.set((pl.x || 0) - lot.width / 2, 0, (pl.y || 0) - lot.length / 2);
      buildingGroup.rotation.y = -((pl.rotationDeg || 0) * Math.PI) / 180;
    } else {
      buildingGroup.position.set(0, 0, 0);
    }
    g.add(buildingGroup);

    const vdApi = typeof globalThis !== 'undefined' ? globalThis.CasaVerticalDatum : null;
    const levelWorldY = (lvl.reference && vdApi && typeof vdApi.resolveLevelWorldElevation === 'function')
      ? vdApi.resolveLevelWorldElevation(lvl, this.archModel && this.archModel.verticalDatum)
      : 0;

    // Helper local em Building Space (0,0 é a origem local da edificação; buildingGroup já aplica placement!)
    const addLocalBox = (w, h, d, lx, ly, bh, mat, cast = true, receive = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(lx, levelWorldY + bh + h / 2, ly);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      buildingGroup.add(mesh);
      return mesh;
    };

    // Helper modular para cobertura arquitetônica (tesouras + terças InstancedMesh + telha nervurada + forro + rufo)
    const addRoofSpan = (rx0, rx1, ry0, ry1, baseH, peakDelta, withSoffit) => {
      const rw = rx1 - rx0;
      const rd = ry1 - ry0;
      if (rw < 0.3 || rd < 0.3) return;
      const rCx = (rx0 + rx1) / 2;
      const rCy = (ry0 + ry1) / 2;
      const steelM = this.mats.galvSteel || this.mats.steelFrame;
      const darkM = this.mats.steelDark || this.mats.darkSteel;

      // Tesouras/vigas transversais e terças (ocultas no modo corte Telhado para visualização interna limpa)
      if (!this.cutaway) {
        const trussCount = Math.max(2, Math.floor(rd / 2.0) + 1);
        const tMats = [];
        for (let i = 0; i < trussCount; i++) {
          const ty = ry0 + 0.1 + (i * Math.max(0.1, rd - 0.2)) / Math.max(1, trussCount - 1);
          tMats.push(new THREE.Matrix4().makeTranslation(rCx, baseH + 0.06, ty));
        }
        this._addInstancedBoxes(buildingGroup, rw, 0.12, 0.06, tMats, steelM, true, false);

        const purlinCount = Math.max(2, Math.floor(rw / 1.1) + 1);
        const pMats = [];
        for (let i = 0; i < purlinCount; i++) {
          const px = rx0 + 0.1 + (i * Math.max(0.1, rw - 0.2)) / Math.max(1, purlinCount - 1);
          pMats.push(new THREE.Matrix4().makeTranslation(px, baseH + 0.14, rCy));
        }
        this._addInstancedBoxes(buildingGroup, 0.05, 0.05, rd + 0.1, pMats, steelM, true, false);
      }

      if (!this.cutaway && !this.structureOnly) {
        if (withSoffit && this.mats.woodSoffit) {
          addLocalBox(rw - 0.04, 0.03, rd - 0.04, rCx, rCy, baseH - 0.02, this.mats.woodSoffit, false, true);
        }
        // Chapa metálica + nervuras InstancedMesh assentada diretamente sobre as terças
        const slopeRad = Math.atan2(peakDelta, rd);
        const roofGrp = new THREE.Group();
        roofGrp.position.set(rCx, baseH + 0.18 + peakDelta * 0.25, rCy);
        roofGrp.rotation.x = slopeRad;
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.18, 0.045, rd + 0.22), this.mats.roofMetal || this.mats.steelFrame);
        sheet.castShadow = true;
        sheet.receiveShadow = true;
        roofGrp.add(sheet);

        const ribMats = [];
        for (let x = -rw / 2; x <= rw / 2 + 0.01; x += 0.24) {
          ribMats.push(new THREE.Matrix4().makeTranslation(x, 0.035, 0));
        }
        this._addInstancedBoxes(roofGrp, 0.03, 0.03, rd + 0.22, ribMats, this.mats.roofRib || darkM, true, false);

        // Rufos / platibanda escura nas bordas
        for (const ox of [-rw / 2 - 0.08, rw / 2 + 0.08]) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, rd + 0.24), darkM);
          fl.position.set(ox, -0.02, 0);
          roofGrp.add(fl);
        }
        for (const oz of [-rd / 2 - 0.10, rd / 2 + 0.10]) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.22, 0.16, 0.04), darkM);
          fl.position.set(0, -0.02, oz);
          roofGrp.add(fl);
        }
        buildingGroup.add(roofGrp);
      }
    };

    // Pisos dos cômodos com diferenciação visual, decks ripados, pérgolas e envelope de cobertura
    const floorMap = {
      wood: 'madeira-natural',
      deck: 'madeira-envernizada',
      tile: 'porcelanato',
      steel: 'concreto-aparente',
      grass: 'grama',
      pergola: 'grama',
    };
    const coveredBoxes = [];
    let buildingMaxX = -Infinity;
    let buildingMaxY = -Infinity;
    let buildingMinX = Infinity;
    let buildingMinY = Infinity;
    for (const w of lvl.entities.walls || []) {
      buildingMinX = Math.min(buildingMinX, w.start.x, w.end.x);
      buildingMaxX = Math.max(buildingMaxX, w.start.x, w.end.x);
      buildingMinY = Math.min(buildingMinY, w.start.y, w.end.y);
      buildingMaxY = Math.max(buildingMaxY, w.start.y, w.end.y);
    }

    // Fundações (sapatas, blocos, vigas baldrame e pedestais) — ancoradas no Vertical Datum
    const FG = typeof globalThis !== 'undefined' ? globalThis.CasaFoundationGeometry : null;
    if (FG && typeof FG.computeFootprintPolygon === 'function') {
      const foundGroup = new THREE.Group();
      foundGroup.name = 'foundations';
      const datum = this.archModel && this.archModel.verticalDatum;
      const foundMat = this.mats.concrete || this.mats.masonry;
      const beamMat = this.mats.masonry || foundMat;
      for (const f of lvl.entities.foundations || []) {
        const poly = FG.computeFootprintPolygon(f);
        if (!poly || poly.length < 3) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of poly) {
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        }
        const w = Math.max(0.05, maxX - minX);
        const d = Math.max(0.05, maxY - minY);
        const h = Number(f.dimensions && f.dimensions.h) || 0.4;
        const span = FG.resolveFoundationWorldY(f, lvl, datum);
        const yBot = Number.isFinite(span.yBot) ? span.yBot : levelWorldY;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          String(f.type) === 'baldrame' ? beamMat : foundMat
        );
        mesh.position.set((minX + maxX) / 2, yBot + h / 2, (minY + maxY) / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.entityType = 'foundation';
        mesh.userData.entityId = f.id;
        foundGroup.add(mesh);
        this._registerPick(mesh, 'Fundação', f.label || f.type, `${w.toFixed(2)} × ${d.toFixed(2)} m`);
      }
      if (foundGroup.children.length > 0) buildingGroup.add(foundGroup);
    }

    const roomBaseY = {};

    for (const r of lvl.entities.rooms || []) {
      if (!Array.isArray(r.boundary) || r.boundary.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of r.boundary) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      buildingMinX = Math.min(buildingMinX, minX);
      buildingMaxX = Math.max(buildingMaxX, maxX);
      buildingMinY = Math.min(buildingMinY, minY);
      buildingMaxY = Math.max(buildingMaxY, maxY);

      const w = Math.max(0.2, maxX - minX);
      const d = Math.max(0.2, maxY - minY);
      const rawMat = String(r.floorMaterialId || 'porcelanato');
      const mappedId = floorMap[rawMat] || rawMat;
      const isDeckRoom = rawMat === 'deck' || /\b(deck|varanda)\b/i.test(r.name || '');
      const isPergolaRoom = rawMat === 'pergola' || /\b(pergola|p[áa]rgola|p[áa]tio)\b/i.test(r.name || '');
      const isGrassRoom = rawMat === 'grama' || rawMat === 'grass';

      const floorMat = isDeckRoom && this.mats.woodDeck
        ? this.mats.woodDeck
        : this._getPbrMat(mappedId, { width: w, height: d }, this.mats.tileFloor || this.mats.concrete);

      const isUncoveredCourtyard = r.isCovered === false || /\b(p[áa]tio|descoberto|courtyard)\b/i.test(r.name || '');
      const meshBuilder = typeof globalThis !== 'undefined' ? globalThis.CasaWallMeshBuilder : null;
      // Altura de apoio do ambiente: laje interna, deck ripado ou terreno natural
      if (!isUncoveredCourtyard && !isGrassRoom && !isPergolaRoom) {
        roomBaseY[r.id] = isDeckRoom ? levelWorldY + 0.09 : levelWorldY + 0.08;
      } else {
        roomBaseY[r.id] = 0;
      }
      if (!isUncoveredCourtyard) {
        let slab;
        if (meshBuilder && typeof meshBuilder.buildFloorPolygonData === 'function') {
          const floorData = meshBuilder.buildFloorPolygonData(r.boundary, 0.08, levelWorldY);
          if (floorData) {
            const floorGeo = meshBuilder.toThreeBufferGeometry(THREE, floorData);
            slab = new THREE.Mesh(floorGeo, floorMat);
            slab.castShadow = false;
            slab.receiveShadow = true;
            buildingGroup.add(slab);
          }
        }
        if (!slab) {
          slab = addLocalBox(w, 0.08, d, (minX + maxX) / 2, (minY + maxY) / 2, 0, floorMat, false, true);
        }
        slab.userData.entityType = 'room';
        slab.userData.entityId = r.id;
        this._registerPick(slab, 'Cômodo', r.name, `${Number(r.floorArea || 0).toFixed(2)} m²`);
      }

      // Deck ripado + pilares frontais da varanda + degraus de acesso
      if (isDeckRoom && this.mats.woodDeck) {
        const plankMats = [];
        for (let px = minX + 0.14; px <= maxX - 0.1; px += 0.24) {
          plankMats.push(new THREE.Matrix4().makeTranslation(px, 0.09, (minY + maxY) / 2));
        }
        this._addInstancedBoxes(buildingGroup, 0.18, 0.025, d, plankMats, this.mats.woodDeck, true, true);
        const stepM = this.mats.woodDeck;
        addLocalBox(Math.min(2.2, w * 0.3), 0.06, 0.32, (minX + maxX) / 2, maxY + 0.16, 0.02, stepM, true, true);
        const colM = this.mats.steelDark || this.mats.darkSteel;
        if (colM) {
          for (const px of [minX + 0.18, minX + w * 0.36, maxX - w * 0.36, maxX - 0.18]) {
            addLocalBox(0.11, 2.9, 0.11, px, maxY - 0.14, 0.08, colM, true, true);
          }
        }
      }

      // Pérgola ripada em madeira com pilares e longarinas (visível em Completo e Estrutura)
      if (isPergolaRoom) {
        const beamMat = this._getPbrMat('madeira-envernizada', { width: 0.2, height: w }, this.mats.woodWarm);
        const pCx = (minX + maxX) / 2;
        const pCy = (minY + maxY) / 2;
        for (const bx of [minX + 0.08, maxX - 0.08]) {
          addLocalBox(0.10, 0.16, d, bx, pCy, 2.86, beamMat, true, true);
        }
        const slatMats = [];
        for (let py = minY + 0.2; py <= maxY - 0.08; py += 0.32) {
          slatMats.push(new THREE.Matrix4().makeTranslation(pCx, 2.98, py));
        }
        this._addInstancedBoxes(buildingGroup, w, 0.14, 0.055, slatMats, beamMat, true, true);
      }

      if (!isPergolaRoom && !isGrassRoom) {
        coveredBoxes.push({ x0: minX, x1: maxX, y0: minY, y1: maxY, isDeck: isDeckRoom });
      }
    }

    // Paredes genéricas com geometria real de faces/junções, vãos reais e acabamentos por face
    const openingsByWall = new Map();
    for (const op of lvl.entities.openings || []) {
      if (!openingsByWall.has(op.hostWallId)) openingsByWall.set(op.hostWallId, []);
      openingsByWall.get(op.hostWallId).push(op);
    }

    const wallGeoApi = typeof globalThis !== 'undefined' ? globalThis.CasaWallGeometry : null;
    const meshBuilder = typeof globalThis !== 'undefined' ? globalThis.CasaWallMeshBuilder : null;
    const wallPolysArr = wallGeoApi && typeof wallGeoApi.computeWallPolygons === 'function'
      ? wallGeoApi.computeWallPolygons(lvl.entities.walls || [])
      : [];
    const wallPolys = new Map();
    for (const p of wallPolysArr) {
      const wid = (p && p.wall && p.wall.id) || (p && p.id);
      if (wid) wallPolys.set(wid, p);
    }

    const resolveWallCoreMat = (w, len, wallH) => {
      const sysMap = {
        container: () => this.mats.containerClean || this.mats.container || this._getPbrMat('metal-pintado', { width: len, height: wallH }, this.mats.steelFrame),
        drywall: () => this.mats.drywallInt || this._getPbrMat('drywall', { width: len, height: wallH }, this.mats.masonryWall || this.mats.masonry),
        vidro: () => this._getPbrMat('vidro-transparente', { width: len, height: wallH }, this.mats.glass),
        concreto: () => this._getPbrMat('concreto-aparente', { width: len, height: wallH }, this.mats.masonryWall || this.mats.masonry),
        madeira: () => this._getPbrMat('madeira-envernizada', { width: len, height: wallH }, this.mats.woodWarm || this.mats.masonry),
      };
      if (sysMap[w.constructionSystemId]) return sysMap[w.constructionSystemId]();
      const matId = this.pbrRegistry && this.pbrRegistry.has(w.materialId) ? w.materialId : 'concreto-pintado';
      return this._getPbrMat(matId, { width: len, height: wallH }, this.mats.masonryWall || this.mats.masonry);
    };

    const resolveFaceMat = (finishId, fallbackMat, len, wallH) => {
      if (finishId && this.pbrRegistry && this.pbrRegistry.has(finishId)) {
        return this._getPbrMat(finishId, { width: len, height: wallH }, fallbackMat);
      }
      return fallbackMat;
    };

    for (const w of lvl.entities.walls || []) {
      const poly = wallPolys.get(w.id);
      const wgBasis = poly || (wallGeoApi && typeof wallGeoApi.computeWallBasis === 'function' ? wallGeoApi.computeWallBasis(w) : null);
      const cs = wgBasis ? wgBasis.centerStart : w.start;
      const ce = wgBasis ? wgBasis.centerEnd : w.end;
      const dx = ce.x - cs.x;
      const dy = ce.y - cs.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const angle = Math.atan2(dy, dx);
      const elev = Number.isFinite(Number(w.elevation)) ? Number(w.elevation) : 0;
      const wallH = this.cutaway ? Math.min(w.height || 2.9, 1.7) : (w.height || 2.9);
      const thick = w.thickness || 0.15;

      // Grupo raiz da parede (em Building Space para segmentos poligonais reais)
      const wallRootGroup = new THREE.Group();
      wallRootGroup.userData.entityType = 'wall';
      wallRootGroup.userData.entityId = w.id;

      // Subgrupo local alinhado ao eixo da parede para aberturas e componentes construtivos
      const wallGroup = new THREE.Group();
      wallGroup.userData.entityType = 'wall';
      wallGroup.userData.entityId = w.id;
      wallGroup.position.set(cs.x, levelWorldY + 0.08 + elev, cs.y);
      wallGroup.rotation.y = -angle;
      wallRootGroup.add(wallGroup);

      const ops = (openingsByWall.get(w.id) || []).slice().sort((a, b) => a.position - b.position);
      const coreMat = resolveWallCoreMat(w, len, wallH);
      const extMat = resolveFaceMat(w.finishExteriorId, coreMat, len, wallH);
      const intMat = resolveFaceMat(w.finishInteriorId, coreMat, len, wallH);
      const wallMats = [coreMat, extMat, intMat];

      const addSeg = (segStart, segEnd, zBot, zTop, mat) => {
        const sLen = segEnd - segStart;
        const sH = zTop - zBot;
        if (sLen <= 0.01 || sH <= 0.01) return;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sLen, sH, thick), mat);
        mesh.position.set((segStart + segEnd) / 2, zBot + sH / 2, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        wallGroup.add(mesh);
      };

      const addPolyWallSegments = () => {
        if (poly && meshBuilder && typeof meshBuilder.buildWallSegmentsData === 'function') {
          const segs = meshBuilder.buildWallSegmentsData(poly, ops, { height: wallH, baseY: levelWorldY + 0.08 });
          for (const seg of segs) {
            if (!seg.meshData || seg.meshData.positions.length === 0) continue;
            const geo = meshBuilder.toThreeBufferGeometry(THREE, seg.meshData);
            const mesh = new THREE.Mesh(geo, wallMats);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            wallRootGroup.add(mesh);
          }
          return true;
        }
        return false;
      };
      const glassMat = this._getPbrMat('vidro-transparente', { width: 1.2, height: 1.2 }, this.mats.glass);
      const frameMat = this.mats.steelDark || this._getPbrMat('metal-pintado', { width: 0.2, height: 2 }, this.mats.darkSteel || this.mats.steelDark);
      const doorLeafMat = this._getPbrMat('madeira-envernizada', { width: 0.9, height: 2.1 }, this.mats.woodWarm);

      const showDrywallComponents3D = w.assemblyId === 'wall-drywall-standard' && (this.structureOnly || this.xrayAssemblyWallId === w.id);
      const showSteelFrameComponents3D = !showDrywallComponents3D && (w.constructionSystemId === 'steel_frame' || w.assemblyId === 'wall-steel-frame') && (this.structureOnly || this.xrayAssemblyWallId === w.id);
      const isContainerWall = w.constructionSystemId === 'container' || w.assemblyId === 'wall-container-40hc';

      const buildDetailedOpening = (op, opStart, opEnd, sill, head) => {
        const opW = opEnd - opStart;
        const opH = head - sill;
        if (head <= sill || opW <= 0.1) return;
        const opCx = (opStart + opEnd) / 2;
        const opCy = sill + opH / 2;
        const opGroup = new THREE.Group();
        opGroup.userData.entityType = 'opening';
        opGroup.userData.entityId = op.id;

        const jambT = 0.04;
        const jambD = thick + 0.025;
        const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, opH, jambD), frameMat);
        leftJamb.position.set(opStart + jambT / 2, opCy, 0);
        opGroup.add(leftJamb);
        const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, opH, jambD), frameMat);
        rightJamb.position.set(opEnd - jambT / 2, opCy, 0);
        opGroup.add(rightJamb);
        const headBar = new THREE.Mesh(new THREE.BoxGeometry(opW, jambT, jambD), frameMat);
        headBar.position.set(opCx, head - jambT / 2, 0);
        opGroup.add(headBar);

        if (op.type === 'window') {
          const sillBar = new THREE.Mesh(new THREE.BoxGeometry(opW + 0.02, 0.045, jambD + 0.02), frameMat);
          sillBar.position.set(opCx, sill + 0.02, 0);
          opGroup.add(sillBar);
          if (opW > 0.9) {
            const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.03, opH - 0.08, jambD * 0.7), frameMat);
            mullion.position.set(opCx, opCy, 0);
            opGroup.add(mullion);
          }
          const gMesh = new THREE.Mesh(new THREE.BoxGeometry(opW - jambT * 2, Math.max(0.1, opH - 0.08), 0.024), glassMat);
          gMesh.position.set(opCx, opCy, 0);
          opGroup.add(gMesh);
        } else if (op.type === 'door' && !this.structureOnly) {
          const leafPivot = new THREE.Group();
          leafPivot.position.set(opStart + jambT, sill + opH / 2, 0);
          leafPivot.rotation.y = 0.36; // entreaberta ~20°
          const leafW = Math.max(0.1, opW - jambT * 2);
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, opH - jambT, 0.042), doorLeafMat);
          leaf.position.set(leafW / 2, 0, 0);
          leaf.castShadow = true;
          leafPivot.add(leaf);
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.09), this.mats.steelFrame || frameMat);
          handle.position.set(Math.max(0.08, leafW - 0.1), -0.05, 0);
          leafPivot.add(handle);
          opGroup.add(leafPivot);
        }
        wallGroup.add(opGroup);
      };

      if (showDrywallComponents3D) {
        wallGroup.userData.hasAssemblyComponents3D = true;
        const ap = w.assemblyParams || {};
        const spacingM = Number(ap.studSpacingM) > 0 ? Number(ap.studSpacingM) : 0.60;
        const studProfM = Math.max(0.048, (Number(ap.studProfileMm) || 70) / 1000);
        const boardThickM = Math.max(0.0125, ((Number(ap.boardThicknessMm) || 12.5) * (Number(ap.layersPerSide) === 2 ? 2 : 1)) / 1000);
        const steelMat = this.mats.steelFrame || frameMat;
        const woolMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.95, transparent: true, opacity: 0.55 });
        const boardXrayMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, transparent: true, opacity: this.structureOnly ? 0.22 : 0.35, side: THREE.DoubleSide });

        // Guia superior contínua
        const topTrack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, studProfM), steelMat);
        topTrack.position.set(len / 2, wallH - 0.0175, 0);
        topTrack.castShadow = true;
        wallGroup.add(topTrack);

        // Guias inferiores nos trechos sem porta
        let gCursor = 0;
        for (const op of ops) {
          const opS = Math.max(0, op.position - (op.width || 0.8) / 2);
          const opE = Math.min(len, op.position + (op.width || 0.8) / 2);
          if (op.type === 'door') {
            if (opS - gCursor > 0.02) {
              const bot = new THREE.Mesh(new THREE.BoxGeometry(opS - gCursor, 0.035, studProfM), steelMat);
              bot.position.set((gCursor + opS) / 2, 0.0175, 0);
              wallGroup.add(bot);
            }
            gCursor = opE;
          }
        }
        if (len - gCursor > 0.02) {
          const bot = new THREE.Mesh(new THREE.BoxGeometry(len - gCursor, 0.035, studProfM), steelMat);
          bot.position.set((gCursor + len) / 2, 0.0175, 0);
          wallGroup.add(bot);
        }

        // Montantes verticais conforme studSpacingM + reforços via InstancedMesh
        const studXs = [];
        const baseCount = Math.floor(len / spacingM) + 1;
        for (let i = 0; i < baseCount; i++) studXs.push(Math.min(len - 0.025, Math.max(0.025, i * spacingM)));
        if (len - (baseCount - 1) * spacingM > 0.08) studXs.push(len - 0.025);
        for (const op of ops) {
          const opS = Math.max(0.025, op.position - (op.width || 0.8) / 2);
          const opE = Math.min(len - 0.025, op.position + (op.width || 0.8) / 2);
          studXs.push(opS, opE);
        }
        const studMats = [];
        for (const sx of studXs) {
          const insideDoor = ops.some((op) => op.type === 'door' && sx > op.position - (op.width || 0.8) / 2 + 0.03 && sx < op.position + (op.width || 0.8) / 2 - 0.03);
          if (insideDoor) continue;
          studMats.push(new THREE.Matrix4().makeTranslation(sx, wallH / 2, 0));
        }
        this._addInstancedBoxes(wallGroup, 0.038, Math.max(0.1, wallH - 0.07), studProfM * 0.94, studMats, steelMat, true, false);

        // Lã mineral + chapas translúcidas nas 2 faces
        const boardOffZ = studProfM / 2 + boardThickM / 2;
        const addDrywallSeg = (s0, s1, zBot, zTop) => {
          const sLen = s1 - s0;
          const sH = zTop - zBot;
          if (sLen <= 0.02 || sH <= 0.02) return;
          const cxS = (s0 + s1) / 2;
          const cyS = zBot + sH / 2;
          if (ap.includeInsulation !== false) {
            const wool = new THREE.Mesh(new THREE.BoxGeometry(sLen, Math.max(0.05, sH - 0.08), Math.max(0.03, studProfM - 0.015)), woolMat);
            wool.position.set(cxS, cyS, 0);
            wallGroup.add(wool);
          }
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(sLen, sH, boardThickM), boardXrayMat);
          b1.position.set(cxS, cyS, boardOffZ);
          wallGroup.add(b1);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(sLen, sH, boardThickM), boardXrayMat);
          b2.position.set(cxS, cyS, -boardOffZ);
          wallGroup.add(b2);
        };
        let dCursor = 0;
        for (const op of ops) {
          const opS = Math.max(0, op.position - (op.width || 0.8) / 2);
          const opE = Math.min(len, op.position + (op.width || 0.8) / 2);
          addDrywallSeg(dCursor, opS, 0, wallH);
          const sill = Math.min(wallH, op.sillHeight || 0);
          const head = Math.min(wallH, sill + (op.height || 2.1));
          if (sill > 0.02) addDrywallSeg(opS, opE, 0, sill);
          if (wallH - head > 0.02) addDrywallSeg(opS, opE, head, wallH);
          buildDetailedOpening(op, opS, opE, sill, head);
          dCursor = opE;
        }
        addDrywallSeg(dCursor, len, 0, wallH);
        buildingGroup.add(wallGroup);
        this._registerPick(wallGroup, 'Parede Drywall (Componentes)', w.id, `${len.toFixed(2)}×${wallH.toFixed(2)} m · @${spacingM.toFixed(2)} m`);
        continue;
      }

      if (showSteelFrameComponents3D) {
        wallGroup.userData.hasAssemblyComponents3D = true;
        const sfMat = this.mats.galvSteel || frameMat;
        const spacingM = 0.40;
        // Guias U inferior e superior + bloqueador horizontal
        const topU = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, Math.max(0.09, thick * 0.75)), sfMat);
        topU.position.set(len / 2, wallH - 0.0225, 0);
        wallGroup.add(topU);
        const botU = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, Math.max(0.09, thick * 0.75)), sfMat);
        botU.position.set(len / 2, 0.0225, 0);
        wallGroup.add(botU);
        if (wallH > 1.3) {
          const nog = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, Math.max(0.07, thick * 0.6)), sfMat);
          nog.position.set(len / 2, Math.min(wallH * 0.5, 1.25), 0);
          wallGroup.add(nog);
        }
        const sfXs = [];
        for (let sx = 0.025; sx <= len - 0.02; sx += spacingM) sfXs.push(sx);
        sfXs.push(len - 0.025);
        for (const op of ops) {
          sfXs.push(Math.max(0.025, op.position - (op.width || 0.8) / 2), Math.min(len - 0.025, op.position + (op.width || 0.8) / 2));
        }
        const sfMats = [];
        for (const sx of sfXs) {
          const inOp = ops.some((op) => sx > op.position - (op.width || 0.8) / 2 + 0.03 && sx < op.position + (op.width || 0.8) / 2 - 0.03);
          if (!inOp) sfMats.push(new THREE.Matrix4().makeTranslation(sx, wallH / 2, 0));
        }
        this._addInstancedBoxes(wallGroup, 0.045, Math.max(0.1, wallH - 0.08), Math.max(0.085, thick * 0.7), sfMats, sfMat, true, false);
        for (const op of ops) {
          const opS = Math.max(0, op.position - (op.width || 0.8) / 2);
          const opE = Math.min(len, op.position + (op.width || 0.8) / 2);
          const sill = Math.min(wallH, op.sillHeight || 0);
          const head = Math.min(wallH, sill + (op.height || 2.1));
          buildDetailedOpening(op, opS, opE, sill, head);
        }
        buildingGroup.add(wallGroup);
        this._registerPick(wallGroup, 'Steel Frame Estrutural', w.id, `${len.toFixed(2)}×${wallH.toFixed(2)} m · @0,40 m`);
        continue;
      }

      // Container marítimo: colunas de canto ISO + longarinas + chapas corrugadas InstancedMesh + forração interna
      if (isContainerWall) {
        const isoMat = this.mats.steelDark || this.mats.darkSteel || frameMat;
        const postW = Math.min(0.11, len * 0.25);
        const postD = thick + 0.025;
        const leftPost = new THREE.Mesh(new THREE.BoxGeometry(postW, wallH, postD), isoMat);
        leftPost.position.set(postW / 2, wallH / 2, 0);
        leftPost.castShadow = true;
        wallGroup.add(leftPost);
        const rightPost = new THREE.Mesh(new THREE.BoxGeometry(postW, wallH, postD), isoMat);
        rightPost.position.set(len - postW / 2, wallH / 2, 0);
        rightPost.castShadow = true;
        wallGroup.add(rightPost);
        // Longarina superior e inferior
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, postD), isoMat);
        topRail.position.set(len / 2, wallH - 0.045, 0);
        topRail.castShadow = true;
        wallGroup.add(topRail);
        const botRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, postD), isoMat);
        botRail.position.set(len / 2, 0.045, 0);
        wallGroup.add(botRail);
      }

      const builtPoly = addPolyWallSegments();
      let cursor = 0;
      for (const op of ops) {
        const opStart = Math.max(0, op.position - (op.width || 0.8) / 2);
        const opEnd = Math.min(len, op.position + (op.width || 0.8) / 2);
        const sill = Math.min(wallH, op.sillHeight || 0);
        const head = Math.min(wallH, sill + (op.height || 2.1));
        if (!builtPoly) {
          addSeg(cursor, opStart, 0, wallH, coreMat);
          if (sill > 0.01) addSeg(opStart, opEnd, 0, sill, coreMat);
          if (wallH - head > 0.01) addSeg(opStart, opEnd, head, wallH, coreMat);
        }
        buildDetailedOpening(op, opStart, opEnd, sill, head);
        cursor = opEnd;
      }
      if (!builtPoly) {
        addSeg(cursor, len, 0, wallH, coreMat);
      }

      // Componentes construtivos conceituais em Raio-X / Estrutura para Alvenaria, Concreto e Madeira
      const showExtraSys3D = this.structureOnly || this.xrayAssemblyWallId === w.id;
      if (showExtraSys3D) {
        const rebarMat = this.mats.steelDark || frameMat;
        if (w.constructionSystemId === 'alvenaria') {
          for (const op of ops) {
            const opS = Math.max(0, op.position - (op.width || 0.8) / 2);
            const opE = Math.min(len, op.position + (op.width || 0.8) / 2);
            const sill = Math.min(wallH, op.sillHeight || 0);
            const head = Math.min(wallH, sill + (op.height || 2.1));
            const lintelW = Math.min(len, (opE - opS) + 0.40);
            const lintelCx = (opS + opE) / 2;
            if (head < wallH - 0.12) {
              const lintel = new THREE.Mesh(new THREE.BoxGeometry(lintelW, 0.14, thick * 0.92), rebarMat);
              lintel.position.set(lintelCx, head + 0.07, 0);
              wallGroup.add(lintel);
            }
            if (op.type === 'window' && sill > 0.14) {
              const sillBeam = new THREE.Mesh(new THREE.BoxGeometry(lintelW, 0.10, thick * 0.92), rebarMat);
              sillBeam.position.set(lintelCx, sill - 0.05, 0);
              wallGroup.add(sillBeam);
            }
          }
        } else if (w.constructionSystemId === 'concreto' && this.xrayAssemblyWallId === w.id) {
          const barMats = [];
          for (let bx = 0.20; bx <= len - 0.20; bx += 0.25) {
            const hitOp = ops.some((op) => bx > op.position - (op.width || 0.8) / 2 && bx < op.position + (op.width || 0.8) / 2);
            if (!hitOp) barMats.push(new THREE.Matrix4().makeTranslation(bx, wallH / 2, 0));
          }
          this._addInstancedBoxes(wallGroup, 0.016, Math.max(0.1, wallH - 0.1), 0.016, barMats, rebarMat, false, false);
        } else if (w.constructionSystemId === 'madeira') {
          const woodStudMat = this._getPbrMat('madeira-natural', { width: 0.1, height: wallH }, this.mats.woodWarm);
          const wMats = [];
          for (let wx = 0.05; wx <= len - 0.05; wx += 0.40) {
            const hitOp = ops.some((op) => wx > op.position - (op.width || 0.8) / 2 && wx < op.position + (op.width || 0.8) / 2);
            if (!hitOp) wMats.push(new THREE.Matrix4().makeTranslation(wx, wallH / 2, 0));
          }
          this._addInstancedBoxes(wallGroup, 0.045, Math.max(0.1, wallH - 0.08), Math.max(0.08, thick * 0.7), wMats, woodStudMat, true, false);
        }
      }

      // Nervuras corrugadas 3D via InstancedMesh nas chapas do container (pulando vãos!)
      if (isContainerWall) {
        const ribMats = [];
        const ribH = Math.max(0.1, wallH - 0.18);
        for (let rx = 0.14; rx <= len - 0.14; rx += 0.16) {
          const hitOp = ops.find((op) => rx >= op.position - (op.width || 0.8) / 2 - 0.02 && rx <= op.position + (op.width || 0.8) / 2 + 0.02);
          if (hitOp) continue;
          ribMats.push(new THREE.Matrix4().makeTranslation(rx, wallH / 2, 0));
        }
        this._addInstancedBoxes(wallGroup, 0.045, ribH, thick + 0.022, ribMats, coreMat, true, true);
      }

      buildingGroup.add(wallRootGroup);
    }

    // Cobertura arquitetônica automática sobre áreas cobertas (containers + núcleo SF + varanda/deck)
    if (coveredBoxes.length > 0) {
      let cMinX = Infinity, cMaxX = -Infinity, cMinY = Infinity, cMaxY = -Infinity;
      for (const b of coveredBoxes) {
        cMinX = Math.min(cMinX, b.x0); cMaxX = Math.max(cMaxX, b.x1);
        cMinY = Math.min(cMinY, b.y0); cMaxY = Math.max(cMaxY, b.y1);
      }
      const baseRoofH = (this.cutaway ? 1.7 : 2.9) + 0.08;
      // Verifica se existe área aberta de pátio/pérgola na parte posterior central (como em Minha Casa Container)
      const pergolaRooms = (lvl.entities.rooms || []).filter((r) => {
        const rm = String(r.floorMaterialId || '');
        return rm === 'pergola' || /\b(pergola|p[áa]rgola|p[áa]tio)\b/i.test(r.name || '');
      });
      if (pergolaRooms.length === 1 && coveredBoxes.length >= 4) {
        let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity;
        for (const pt of pergolaRooms[0].boundary || []) {
          pMinX = Math.min(pMinX, pt.x); pMaxX = Math.max(pMaxX, pt.x);
          pMinY = Math.min(pMinY, pt.y); pMaxY = Math.max(pMaxY, pt.y);
        }
        // Ala esquerda + Ala direita + Ala frontal (sala/recepção/varanda) mantendo o pátio aberto!
        if (pMinX - cMinX > 0.6) addRoofSpan(cMinX - 0.1, pMinX + 0.05, cMinY - 0.1, pMaxY, baseRoofH, 0.12, false);
        if (cMaxX - pMaxX > 0.6) addRoofSpan(pMaxX - 0.05, cMaxX + 0.1, cMinY - 0.1, pMaxY, baseRoofH, 0.12, false);
        if (cMaxY - pMaxY > 0.6) addRoofSpan(cMinX - 0.1, cMaxX + 0.1, pMaxY, cMaxY + 0.15, baseRoofH - 0.02, 0.22, true);
      } else {
        addRoofSpan(cMinX - 0.15, cMaxX + 0.15, cMinY - 0.15, cMaxY + 0.15, baseRoofH, 0.20, true);
      }
    }

    // Móveis realistas reutilizando _buildRealisticFurniture no sistema local de buildingGroup
    if (!this.structureOnly) {
      const woodMat = this._getPbrMat('madeira-natural', { width: 0.8, height: 0.8 }, this.mats.woodWarm);
      const FS = typeof globalThis !== 'undefined' ? globalThis.CasaFurnitureSupport : null;
      const roomsList = lvl.entities.rooms || [];
      for (const f of lvl.entities.furniture || []) {
        const fw = f.dimensions?.w || 0.8;
        const fh = f.dimensions?.h || 0.8;
        // Altura de apoio: laje do nível (interno), deck (varanda) ou terreno (pátio/pérgola)
        let baseY = levelWorldY + 0.08;
        if (FS && typeof FS.resolveFurnitureSupport === 'function') {
          const support = FS.resolveFurnitureSupport(f, roomsList, {
            roomBaseY,
            defaultBaseY: levelWorldY + 0.08,
            interiorFloorY: levelWorldY,
            slabThickness: 0.08,
            deckTopY: levelWorldY + 0.09,
            terrainY: 0,
          });
          baseY = support.baseY;
        }
        if (typeof this._buildRealisticFurniture === 'function') {
          const item = {
            kind: f.type,
            x: f.position.x - fw / 2,
            y: f.position.y - fh / 2,
            w: fw,
            h: fh,
            rot: f.rotation || 0,
          };
          const beforeLen = buildingGroup.children.length;
          // Offset (5.0, 25.0) anula exatamente o offset [-5.0, -25.0] de _pt()
          this._buildRealisticFurniture(buildingGroup, item, 5.0, 25.0, baseY);
          const added = buildingGroup.children[beforeLen];
          if (added) {
            added.userData.entityType = 'furniture';
            added.userData.entityId = f.id;
            this._registerPick(added, 'Mobiliário', f.label || f.type, `${fw.toFixed(2)} × ${fh.toFixed(2)} m`);
            continue;
          }
        }
        const m = addLocalBox(fw, 0.75, fh, f.position.x, f.position.y, baseY - levelWorldY, woodMat, true, true);
        m.rotation.y = -((f.rotation || 0) * Math.PI) / 180;
        m.userData.entityType = 'furniture';
        m.userData.entityId = f.id;
        this._registerPick(m, 'Mobiliário', f.label || f.type, `${fw.toFixed(2)} × ${fh.toFixed(2)} m`);
      }
    }

    // Paisagismo orgânico no recuo frontal em lotes amplos (sem colidir com elementos cadastrados)
    if (hasSite && !this.structureOnly && lot.length >= 24 && typeof this._buildOrganicTree === 'function') {
      const treeX = Math.min(lot.width - 1.6, Math.max(1.6, lot.width * 0.72));
      const treeY = Math.min(lot.length - 8.5, Math.max(2.0, (pl.y || 0) + 17.5));
      const overlapsSiteEl = (site.elements || []).some((el) => (
        treeX >= (el.x || 0) - 0.8 && treeX <= (el.x || 0) + (el.width || 1) + 0.8 &&
        treeY >= (el.y || 0) - 0.8 && treeY <= (el.y || 0) + (el.length || 1) + 0.8
      ));
      if (!overlapsSiteEl && treeY > (pl.y || 0) + 14.5 && treeY < lot.length - 7.0) {
        this._buildOrganicTree(g, treeX - lot.width / 2 + 5.0, treeY - lot.length / 2 + 25.0, 0.92);
      }
    }

    // Grade e eixos de referência apenas quando não há lote configurado (alinhados à origem/centro da geometria)
    if (!hasSite) {
      buildingGroup.updateMatrixWorld(true);
      const bBox = new THREE.Box3().setFromObject(buildingGroup);
      let gridCx = 0;
      let gridCz = 0;
      let gridSize = 24;
      if (!bBox.isEmpty()) {
        const bw = bBox.max.x - bBox.min.x;
        const bd = bBox.max.z - bBox.min.z;
        gridCx = Math.round((bBox.min.x + bBox.max.x) / 2);
        gridCz = Math.round((bBox.min.z + bBox.max.z) / 2);
        gridSize = Math.max(24, Math.ceil(Math.max(bw, bd) + 12));
        if (gridSize % 2 !== 0) gridSize += 1;
      }
      const grid = new THREE.GridHelper(gridSize, gridSize, 0x475569, 0x1e293b);
      grid.position.set(gridCx, 0, gridCz);
      grid.userData.isGuide = true;
      g.add(grid);
      const axes = new THREE.AxesHelper(1.5);
      axes.position.set(0, 0.01, 0);
      axes.userData.isGuide = true;
      g.add(axes);
    }
  }

  _disposeObjectResources(obj) {
    if (!obj) return;
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m || (m.userData && m.userData.shared)) continue;
        for (const texKey of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'aoMap']) {
          if (m[texKey] && !(m[texKey].userData && m[texKey].userData.shared)) {
            m[texKey].dispose();
          }
        }
        m.dispose();
      }
    });
  }

  _rebuildScene() {
    while (this.rootGroup.children.length) {
      const ch = this.rootGroup.children[0];
      this.rootGroup.remove(ch);
      this._disposeObjectResources(ch);
    }
    while (this.nightLightsGroup.children.length) {
      const ch = this.nightLightsGroup.children[0];
      this.nightLightsGroup.remove(ch);
      this._disposeObjectResources(ch);
    }

    if (this.archModel && this.archModel.metadata && this.archModel.metadata.projectMode === 'free_cad') {
      this._buildGenericArchScene(this.rootGroup);
      return;
    }

    if (!this.layout) return;
    this.pickables = [];
    const g = this.rootGroup;
    const C = this.layout.constants;
    const L = C.LOT;
    const hx = L.HOUSE_X0;
    const hy = L.HOUSE_Y0;
    const b = this.layout.bounds;
    const stage = this.constructionStage;
    const elev = C.ELEVATION_H;
    const contTop = elev + C.CONTAINER_H;
    const wallTop = this.cutaway ? elev + 1.80 : contTop;

    // Modos exclusivos de corte técnico 3D (Hidráulica ou Elétrica)
    if (this.plumbingOnly) {
      this._buildFullPlumbing3D(g, C, L, b, hx, hy, elev);
      return;
    }
    if (this.electricalOnly) {
      this._buildFullElectrical3D(g, C, L, b, hx, hy, elev);
      return;
    }

    // ========== ETAPA 1+: TERRENO 10x50m, MUROS ALVENARIA, PORTÃO ÚNICO & CALÇADA 1,20m ==========
    const sw = L.SIDEWALK_W || 1.20;
    this._addBox(g, L.W, 0.10, L.L, L.W / 2, L.L / 2, -0.10, this.mats.grass, false, true);
    // Calçada frontal EXATA de 1,20 m (na frente do lote 10 m) + meio-fio + rua
    this._addBox(g, L.W + 4, 0.10, sw, L.W / 2, L.L + sw / 2, -0.09, this.mats.concrete, false, true);
    this._addBox(g, L.W + 4, 0.12, 0.14, L.W / 2, L.L + sw + 0.07, -0.10, this.mats.masonry, false, true);
    this._addBox(g, L.W + 4, 0.12, 4.2, L.W / 2, L.L + sw + 2.24, -0.14, this.mats.steelDark, false, true);

    const wt = L.WALL_T;
    const wh = L.WALL_H;
    this._addBox(g, wt, wh, L.L, wt / 2, L.L / 2, 0, this.mats.masonry);
    this._addBox(g, wt, wh, L.L, L.W - wt / 2, L.L / 2, 0, this.mats.masonry);
    this._addBox(g, L.W, wh, wt, L.W / 2, wt / 2, 0, this.mats.masonry);
    this._addBox(g, L.GATE.x0, wh, wt, L.GATE.x0 / 2, L.L - wt / 2, 0, this.mats.masonry);
    this._addBox(g, L.W - L.GATE.x1, wh, wt, (L.W + L.GATE.x1) / 2, L.L - wt / 2, 0, this.mats.masonry);

    // Pingadeiras escuras no topo dos muros + pilares a cada 3,5m
    this._addBox(g, wt + 0.04, 0.05, L.L, wt / 2, L.L / 2, wh, this.mats.steelDark);
    this._addBox(g, wt + 0.04, 0.05, L.L, L.W - wt / 2, L.L / 2, wh, this.mats.steelDark);
    this._addBox(g, L.W, 0.05, wt + 0.04, L.W / 2, wt / 2, wh, this.mats.steelDark);
    for (let py = 0; py <= L.L; py += L.PILLAR_STEP) {
      this._addBox(g, wt + 0.05, wh + 0.06, 0.20, wt / 2, py, 0, this.mats.concrete);
      this._addBox(g, wt + 0.05, wh + 0.06, 0.20, L.W - wt / 2, py, 0, this.mats.concrete);
    }

    // Portão de correr único (4,40 m) + trilho
    this._addBox(g, L.GATE.width, wh - 0.08, 0.06, (L.GATE.x0 + L.GATE.x1) / 2, L.L - 0.12, 0.06, this.mats.gate);
    this._addBox(g, L.GATE.trackX1 - L.GATE.x0, 0.04, 0.06, (L.GATE.x0 + L.GATE.trackX1) / 2, L.L - 0.24, 0.01, this.mats.steelDark);

    // ========== ETAPA 2+: SAPATAS POR FASE (6 Sapatas C1 -> Apoios SF -> +6 Sapatas C2 -> Garagem) ==========
    if (stage >= 2 && this.footings) {
      for (const f of this.footings.list) {
        if ((f.phase || 2) > stage) continue;
        this._addBox(g, f.b, 0.16, f.l, f.lotX, f.lotY, -0.10, this.mats.concrete);
        this._addBox(g, f.pier, f.colH, f.pier, f.lotX, f.lotY, 0.0, this.mats.concrete);
        if (f.group !== 'garage') {
          this._addBox(g, 0.24, 0.02, 0.24, f.lotX, f.lotY, f.colH, this.mats.steelDark);
        }
      }
      // 2 Sapatinhas auxiliares da borda direita do Steel Frame (permitem montar o Steel Frame antes do Container 2)
      for (const sfY of [hy + b.steelY0 + 0.15, hy + b.steelY1 - 0.15]) {
        this._addBox(g, 0.55, 0.14, 0.55, hx + 5.90, sfY, -0.10, this.mats.concrete);
        this._addBox(g, 0.22, elev, 0.22, hx + 5.90, sfY, 0.0, this.mats.concrete);
        this._addBox(g, 0.20, 0.02, 0.20, hx + 5.90, sfY, elev, this.mats.steelDark);
      }
    }

    const hasGlass = stage >= 9;
    let leftOps = null;
    let rightOps = null;

    // ========== ETAPA 3+: 1º CONTAINER (ESQUERDO: x=0..2.44 · Suíte, Closet, Banho & Escritório) ==========
    if (stage >= 3) {
      this._addBox(g, 2.44, 0.135, 12.19, hx + 1.22, hy + 6.095, elev - 0.14, this.mats.steelDark);

      const leftOutOps = this.layout.windows
        .filter((w) => w.orientation === 'vertical' && w.x < 1.0)
        .map((w) => ({ s: hy + w.y0, e: hy + w.y1, z0: 0.95, z1: 2.05 }));
      const leftInOps = this.layout.doors
        .filter((d) => d.orientation === 'vertical' && Math.abs(d.x - b.leftX1) < 0.05)
        .map((d) => ({ s: hy + d.y0, e: hy + d.y1, z0: 0.02, z1: d.type === 'sliding_glass' ? 2.35 : 2.15, glass: d.type === 'sliding_glass' }));
      const leftBackOps = this.layout.windows
        .filter((w) => w.orientation === 'horizontal' && w.y < 1 && w.x0 < 3)
        .map((w) => ({ s: hx + w.x0, e: hx + w.x1, z0: 0.90, z1: 2.05 }));
      const leftFrontOps = this.layout.windows
        .filter((w) => w.orientation === 'horizontal' && w.y > 11 && w.x0 < 3)
        .map((w) => ({ s: hx + w.x0, e: hx + w.x1, z0: 0.70, z1: 2.15 }));

      this._addWallWithOpenings(g, 'y', hx + 0.05, hy, hy + 12.19, elev, wallTop, 0.10, leftOutOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'y', hx + 2.39, hy, hy + 12.19, elev, wallTop, 0.10, leftInOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'x', hy + 0.05, hx, hx + 2.44, elev, wallTop, 0.10, leftBackOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'x', hy + 12.14, hx, hx + 2.44, elev, wallTop, 0.10, leftFrontOps, this.mats.container, hasGlass);
      leftOps = { leftOutOps, leftInOps, leftBackOps, leftFrontOps };

      for (const cx of [hx + 0.06, hx + 2.38]) {
        for (const cy of [hy + 0.06, hy + 12.13]) {
          this._addBox(g, 0.14, wallTop - elev + 0.04, 0.14, cx, cy, elev - 0.02, this.mats.steelDark);
        }
      }
      if (stage >= 7 && !this.cutaway) {
        this._addBox(g, 2.44, 0.06, 12.19, hx + 1.22, hy + 6.095, contTop, this.mats.container);
      }
    }

    // ========== ETAPA 4+: PISO CENTRAL 5x3,5m + STEEL FRAME AUTO-PORTANTE (ANTES DO CONTAINER 2) ==========
    if (stage >= 4) {
      const sx0 = hx + b.midX0;
      const sx1 = hx + b.midX1;
      const sy0 = hy + b.steelY0;
      const sy1 = hy + b.steelY1;
      const recY0 = b.recepY0 || b.steelY1;
      const recY1 = b.recepY1 || (b.steelY1 + 1.00);

      if (this.floorSystem === 'painel_wall') {
        for (let i = 0; i <= 6; i++) {
          this._addBox(g, C.PATIO_W, 0.14, 0.07, (sx0 + sx1) / 2, sy0 + (i * 5.0) / 6, elev - 0.185, this.mats.steelDark);
        }
        this._addBox(g, C.PATIO_W, 0.04, C.STEEL_FRAME_LEN, (sx0 + sx1) / 2, (sy0 + sy1) / 2, elev - 0.045, this.mats.woodLight);
      } else if (this.floorSystem === 'steel_deck') {
        for (let i = 0; i <= 3; i++) {
          this._addBox(g, C.PATIO_W, 0.15, 0.09, (sx0 + sx1) / 2, sy0 + (i * 5.0) / 3, elev - 0.245, this.mats.steelDark);
        }
        this._addBox(g, C.PATIO_W, 0.10, C.STEEL_FRAME_LEN, (sx0 + sx1) / 2, (sy0 + sy1) / 2, elev - 0.105, this.mats.concrete);
      } else {
        this._addBox(g, C.PATIO_W, elev - 0.005, C.STEEL_FRAME_LEN, (sx0 + sx1) / 2, (sy0 + sy1) / 2, 0, this.mats.concrete);
      }
      // Subbase estrutural da Recepção (1,00 × 3,50 m)
      this._addBox(g, C.PATIO_W, 0.085, recY1 - recY0, hx + 4.19, hy + (recY0 + recY1) / 2, elev - 0.09, this.mats.steelDark);

      // Esqueleto Steel Frame auto-portante (Sala + Recepção + Tesouras + 3 pilares próprios na borda direita)
      this._buildSteelFrameSkeleton(g, C, b, hx, hy, elev, contTop, stage);

      // Painel cimentício provisório na borda direita enquanto o Container 2 ainda não chegou (Etapas 4 e 5)
      if (stage < 6) {
        this._addBox(g, 0.045, wallTop - elev, C.STEEL_FRAME_LEN, hx + b.midX1 - 0.01, hy + (b.steelY0 + b.steelY1) / 2, elev, this.mats.steelFrameWall);
        this._addBox(g, 0.055, 0.08, C.STEEL_FRAME_LEN, hx + b.midX1 - 0.01, hy + (b.steelY0 + b.steelY1) / 2, elev, this.mats.steelDark);
      }
    }

    // ========== ETAPA 6+: 2º CONTAINER (DIREITO: x=5.94..8.38 · Cozinha, Banho Social e Visitas) ==========
    if (stage >= 6) {
      this._addBox(g, 2.44, 0.135, 12.19, hx + 7.16, hy + 6.095, elev - 0.14, this.mats.steelDark);

      const rightInOps = this.layout.doors
        .filter((d) => d.orientation === 'vertical' && Math.abs(d.x - b.rightX0) < 0.05)
        .map((d) => ({ s: hy + d.y0, e: hy + d.y1, z0: 0.02, z1: d.type === 'open_pass' ? 2.35 : d.type === 'sliding_glass' ? 2.35 : 2.15, glass: d.type === 'sliding_glass' }));
      const rightOutOps = this.layout.windows
        .filter((w) => w.orientation === 'vertical' && w.x > 7.5)
        .map((w) => ({ s: hy + w.y0, e: hy + w.y1, z0: 0.95, z1: 2.05 }));
      const rightBackOps = this.layout.windows
        .filter((w) => w.orientation === 'horizontal' && w.y < 1 && w.x0 > 5)
        .map((w) => ({ s: hx + w.x0, e: hx + w.x1, z0: 0.90, z1: 2.05 }));
      const rightFrontOps = this.layout.windows
        .filter((w) => w.orientation === 'horizontal' && w.y > 11 && w.x0 > 5)
        .map((w) => ({ s: hx + w.x0, e: hx + w.x1, z0: 0.70, z1: 2.15 }));

      this._addWallWithOpenings(g, 'y', hx + 5.99, hy, hy + 12.19, elev, wallTop, 0.10, rightInOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'y', hx + 8.33, hy, hy + 12.19, elev, wallTop, 0.10, rightOutOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'x', hy + 0.05, hx + 5.94, hx + 8.38, elev, wallTop, 0.10, rightBackOps, this.mats.container, hasGlass);
      this._addWallWithOpenings(g, 'x', hy + 12.14, hx + 5.94, hx + 8.38, elev, wallTop, 0.10, rightFrontOps, this.mats.container, hasGlass);
      rightOps = { rightInOps, rightOutOps, rightBackOps, rightFrontOps };

      // Porta de MADEIRA maciça opaca da Sala de TI (única porta da sala, abrindo direto pro Pátio Interno)
      const woodDoor = this.layout.doors.find((d) => d.type === 'wood_panel' && Math.abs(d.x - b.rightX0) < 0.05);
      if (woodDoor) {
        const dw = woodDoor.y1 - woodDoor.y0;
        const dh = 2.15;
        const midY = hy + (woodDoor.y0 + woodDoor.y1) / 2;
        const leafX = hx + b.rightX0 + 0.05;
        // Batente de madeira + folha maciça fechando todo o vão — sem vidro
        this._addBox(g, 0.13, dh + 0.08, 0.07, leafX, midY - dw / 2 - 0.035, elev, this.mats.woodWarm);
        this._addBox(g, 0.13, dh + 0.08, 0.07, leafX, midY + dw / 2 + 0.035, elev, this.mats.woodWarm);
        this._addBox(g, 0.13, 0.07, dw + 0.14, leafX, midY, elev + dh + 0.035, this.mats.woodWarm);
        // Folha de madeira maciça (2,10 m) — totalmente opaca, fechando todo o vão da parede
        this._addBox(g, 0.10, dh, dw - 0.01, leafX, midY, elev, this.mats.woodLight);
        // 2 painéis rebaixados (moldura + fundo)
        for (const py of [0.52, 1.52]) {
          this._addBox(g, 0.11, 0.78, dw - 0.28, leafX, midY, elev + py, this.mats.woodWarm);
          this._addBox(g, 0.115, 0.66, dw - 0.40, leafX, midY, elev + py, this.mats.woodLight);
        }
        // Topo/base + maçaneta cromada + 3 dobradiças
        this._addBox(g, 0.115, 0.05, dw - 0.01, leafX, midY, elev + dh - 0.025, this.mats.woodWarm);
        this._addBox(g, 0.115, 0.22, dw - 0.01, leafX, midY, elev + 0.11, this.mats.steelDark);
        this._addBox(g, 0.15, 0.045, 0.16, leafX, midY + dw / 2 - 0.16, elev + 1.05, this.mats.chrome);
        for (const hyy of [-dw / 2 + 0.10, 0, dw / 2 - 0.10]) {
          this._addBox(g, 0.085, 0.11, 0.05, leafX, midY + hyy, elev + 0.30, this.mats.steelDark);
          this._addBox(g, 0.085, 0.11, 0.05, leafX, midY + hyy, elev + dh - 0.30, this.mats.steelDark);
        }
      }

      for (const cx of [hx + 6.00, hx + 8.32]) {
        for (const cy of [hy + 0.06, hy + 12.13]) {
          this._addBox(g, 0.14, wallTop - elev + 0.04, 0.14, cx, cy, elev - 0.02, this.mats.steelDark);
        }
      }
      if (stage >= 7 && !this.cutaway) {
        this._addBox(g, 2.44, 0.06, 12.19, hx + 7.16, hy + 6.095, contTop, this.mats.container);
      }
    }

    const ops = (leftOps && rightOps) ? Object.assign({}, leftOps, rightOps) : null;

    // ========== ETAPA 7+: TELHADOS, VARANDA COBERTA, CALÇADA ALTA PÁTIO & PÉRGOLA ==========
    if (stage >= 7) {
      const recY1 = b.recepY1 || (b.steelY1 + 1.00);
      this._addBox(g, b.midX0, 0.09, C.DECK_LEN, hx + b.midX0 / 2, hy + (b.deckY0 + b.deckY1) / 2, elev - 0.09, this.mats.woodDeck);
      this._addBox(g, C.TOTAL_W - b.midX1, 0.09, C.DECK_LEN, hx + (b.midX1 + C.TOTAL_W) / 2, hy + (b.deckY0 + b.deckY1) / 2, elev - 0.09, this.mats.woodDeck);
      this._addBox(g, C.PATIO_W, 0.09, b.deckY1 - recY1, hx + 4.19, hy + (recY1 + b.deckY1) / 2, elev - 0.09, this.mats.woodDeck);
      this._addBox(g, 1.80, 0.08, 0.36, hx + 4.19, hy + b.deckY1 + 0.18, 0.25, this.mats.woodDeck);
      this._addBox(g, 1.80, 0.08, 0.36, hx + 4.19, hy + b.deckY1 + 0.54, 0.08, this.mats.woodDeck);

      const pw = this.layout.patioWalkway;
      if (pw) {
        for (const wing of pw.wings) {
          const ww = wing.x1 - wing.x0;
          const wl = wing.y1 - wing.y0;
          const wcx = hx + (wing.x0 + wing.x1) / 2;
          const wcy = hy + (wing.y0 + wing.y1) / 2;
          this._addBox(g, ww, 0.08, wl, wcx, wcy, elev - 0.08, this.mats.woodDeck);
          this._addBox(g, ww + 0.02, 0.04, wl + 0.02, wcx, wcy, elev - 0.11, this.mats.steelDark);
          this._addBox(g, 0.14, elev - 0.10, 0.14, hx + wing.x0 + 0.15, hy + wing.y0 + 0.18, 0, this.mats.concrete);
          this._addBox(g, 0.14, elev - 0.10, 0.14, hx + wing.x1 - 0.15, hy + wing.y1 - 0.18, 0, this.mats.concrete);
        }
        for (const st of pw.stairs) {
          const swSt = st.x1 - st.x0;
          const run = st.yTop - st.yBottom;
          const tread = run / st.steps;
          for (let i = 0; i < st.steps; i++) {
            const stepTop = elev - (i + 1) * (elev / st.steps) + 0.04;
            const syMid = hy + st.yTop - (i + 0.5) * tread;
            this._addBox(g, swSt, 0.07, tread + 0.03, hx + (st.x0 + st.x1) / 2, syMid, Math.max(0.02, stepTop - 0.07), this.mats.woodDeck);
          }
        }
      }

      for (const px of [0.25, 3.35, 5.03, 8.13]) {
        const colH = (px > 3 && px < 6) ? 3.22 : 3.04;
        this._addBox(g, 0.12, colH - elev, 0.12, hx + px, hy + b.deckY1 - 0.16, elev, this.mats.steelDark);
      }
      for (const bx of [0.55, 0.72, 0.89, 7.49, 7.66, 7.83]) {
        this._addBox(g, 0.04, 3.02 - elev, 0.12, hx + bx, hy + b.deckY1 - 0.16, elev, this.mats.woodWarm);
      }

      this._addBox(g, 0.10, 0.16, b.pergolaY1, hx + b.midX0 + 0.08, hy + b.pergolaY1 / 2, contTop - 0.08, this.mats.woodWarm);
      this._addBox(g, 0.10, 0.16, b.pergolaY1, hx + b.midX1 - 0.08, hy + b.pergolaY1 / 2, contTop - 0.08, this.mats.woodWarm);
      for (let py = 0.18; py <= b.pergolaY1 - 0.08; py += 0.32) {
        this._addBox(g, C.PATIO_W, 0.14, 0.06, hx + 4.19, hy + py, contTop - 0.02, this.mats.woodWarm);
      }

      if (!this.cutaway) {
        this._addRibbedRoof(g, hx + b.midX0 - 0.05, hx + b.midX1 + 0.05, hy + b.steelY0 - 0.15, hy + b.deckY1 + 0.38, 4.55, 3.15, 0.09, this.mats.roofMetal, this.mats.roofRib);
        this._addSlopedSlab(g, hx + b.midX0, hx + b.midX1, hy + b.steelY0 - 0.10, hy + b.deckY1 + 0.32, 4.46, 3.06, 0.04, this.mats.woodSoffit);
        if (hasGlass) {
          this._addBox(g, C.PATIO_W, 1.05, 0.05, hx + 4.19, hy + b.steelY0, contTop, this.mats.glass, false, false);
        }

        this._addRibbedRoof(g, hx - 0.15, hx + 2.52, hy - 0.15, hy + 12.22, 3.82, 3.60, 0.07, this.mats.roofMetal, this.mats.roofRib);
        this._addRibbedRoof(g, hx + 5.86, hx + 8.53, hy - 0.15, hy + 12.22, 3.82, 3.60, 0.07, this.mats.roofMetal, this.mats.roofRib);

        this._addRibbedRoof(g, hx - 0.15, hx + b.midX0 - 0.02, hy + b.deckY0, hy + b.deckY1 + 0.36, 3.55, 2.98, 0.08, this.mats.roofMetal, this.mats.roofRib);
        this._addSlopedSlab(g, hx - 0.10, hx + b.midX0 - 0.04, hy + b.deckY0, hy + b.deckY1 + 0.30, 3.48, 2.91, 0.03, this.mats.woodSoffit);
        this._addRibbedRoof(g, hx + b.midX1 + 0.02, hx + C.TOTAL_W + 0.15, hy + b.deckY0, hy + b.deckY1 + 0.36, 3.55, 2.98, 0.08, this.mats.roofMetal, this.mats.roofRib);
        this._addSlopedSlab(g, hx + b.midX1 + 0.04, hx + C.TOTAL_W + 0.10, hy + b.deckY0, hy + b.deckY1 + 0.30, 3.48, 2.91, 0.03, this.mats.woodSoffit);

        this._addBox(g, 0.85, 0.05, 4.80, hx + b.rightX0 - 0.42, hy + 5.60, contTop - 0.18, this.mats.roofMetal);
        this._addBox(g, 0.85, 0.05, 3.60, hx + b.leftX1 + 0.42, hy + 2.50, contTop - 0.18, this.mats.roofMetal);

        this._buildHighRoofEnclosure(g, C, b, hx, hy, contTop, hasGlass);
      }
    }

    const sfTop = this.cutaway ? elev + 1.75 : contTop;

    // ========== ETAPA 8+: DRYWALL INTEGRAL, RECEPÇÃO FECHADA STEEL FRAME, QDC, TOMADAS 3D & HIDRÁULICA ==========
    if (stage >= 8) {
      const intTop = this.cutaway ? elev + 1.65 : contTop - 0.06;
      for (const w of this.layout.interiorWalls) {
        const wX = w.x1 - w.x0;
        const wY = w.y1 - w.y0;
        const door = w.doorId ? this.layout.doors.find((d) => d.id === w.doorId) : null;
        if (w.role === 'partition_glass_half') {
          // Divisória do Escritório: drywall 1,20 m (espessura 0,08 m) + vidro 1,00 m acima
          const dwH = 1.20;
          const glH = 1.00;
          const cxw = hx + (w.x0 + w.x1) / 2;
          const cyw = hy + (w.y0 + w.y1) / 2;
          // Base de drywall (1,20 m)
          this._addBox(g, wX, dwH, wY, cxw, cyw, elev, this.mats.drywall);
          // Painel de vidro acima (1,00 m) com perfis de aço no topo, base e pontas
          this._addBox(g, wX - 0.06, glH, 0.016, cxw, cyw, elev + dwH, this.mats.glass, false, false);
          this._addBox(g, wX, 0.05, wY, cxw, cyw, elev + dwH, this.mats.steelDark);
          this._addBox(g, wX, 0.05, wY, cxw, cyw, elev + dwH + glH - 0.05, this.mats.steelDark);
          this._addBox(g, 0.05, glH, wY, cxw - wX / 2 + 0.025, cyw, elev + dwH, this.mats.steelDark);
          this._addBox(g, 0.05, glH, wY, cxw + wX / 2 - 0.025, cyw, elev + dwH, this.mats.steelDark);
          continue;
        }
        if (door && wX > wY) {
          this._addWallWithOpenings(g, 'x', hy + (w.y0 + w.y1) / 2, hx + w.x0, hx + w.x1, elev, intTop, wY, [{ s: hx + door.x0, e: hx + door.x1, z0: 0, z1: 2.10, glass: false }], this.mats.drywall, false);
        } else if (door && wY >= wX) {
          this._addWallWithOpenings(g, 'y', hx + (w.x0 + w.x1) / 2, hy + w.y0, hy + w.y1, elev, intTop, wX, [{ s: hy + door.y0, e: hy + door.y1, z0: 0, z1: 2.10, glass: false }], this.mats.drywall, false);
        } else {
          this._addBox(g, wX, intTop - elev, wY, hx + (w.x0 + w.x1) / 2, hy + (w.y0 + w.y1) / 2, elev, this.mats.drywall);
        }
      }
      if (ops) {
        this._buildInteriorDrywallLining(g, C, b, hx, hy, elev, intTop, contTop, ops);
      }

      // Paredes fechadas da Recepção (Steel Frame externo + Drywall interno + parede central 1,60m)
      {
        const syInner = hy + b.steelY1;
        const ryOuter = hy + (b.recepY1 || (b.steelY1 + 1.00));
        const rwX0 = b.recepWallX0 || (b.midX0 + 0.95);
        const rwX1 = b.recepWallX1 || (b.midX1 - 0.95);
        const rdX0 = b.recepDoorX0 || (b.midX0 + 1.20);
        const rdX1 = b.recepDoorX1 || (b.midX1 - 1.20);
        const rwW = rwX1 - rwX0;
        const rwMid = hx + (rwX0 + rwX1) / 2;
        const doorW = rdX1 - rdX0;
        const doorH = this.cutaway ? 1.68 : 2.20;

        this._addBox(g, rwW, sfTop - elev, 0.11, rwMid, syInner, elev, this.mats.drywallInt);
        if (!this.cutaway) {
          const lintelH = sfTop - (elev + doorH);
          if (lintelH > 0.05) {
            this._addBox(g, C.PATIO_W, lintelH, 0.11, hx + 4.19, syInner, elev + doorH, this.mats.drywallInt);
          }
        }
        this._addWallWithOpenings(g, 'x', ryOuter + 0.03, hx + b.midX0, hx + b.midX1, elev, sfTop, 0.06, [{ s: hx + rdX0, e: hx + rdX1, z0: 0, z1: doorH, glass: false }], this.mats.steelFrameWall, false);
        this._addWallWithOpenings(g, 'x', ryOuter - 0.03, hx + b.midX0, hx + b.midX1, elev, sfTop, 0.06, [{ s: hx + rdX0, e: hx + rdX1, z0: 0, z1: doorH, glass: false }], this.mats.drywallInt, false);

        this._addBox(g, 0.04, doorH, 0.13, hx + rdX0, ryOuter, elev, this.mats.steelDark);
        this._addBox(g, 0.04, doorH, 0.13, hx + rdX1, ryOuter, elev, this.mats.steelDark);
        this._addBox(g, doorW, 0.04, 0.13, hx + 4.19, ryOuter, elev + doorH - 0.02, this.mats.steelDark);

        const recDepth = ryOuter - syInner;
        this._addBox(g, 0.06, sfTop - elev, recDepth, hx + b.midX0 + 0.02, (syInner + ryOuter) / 2, elev, this.mats.steelFrameWall);
        this._addBox(g, 0.06, sfTop - elev, recDepth, hx + b.midX0 + 0.08, (syInner + ryOuter) / 2, elev, this.mats.drywallInt);
        this._addBox(g, 0.06, sfTop - elev, recDepth, hx + b.midX1 - 0.02, (syInner + ryOuter) / 2, elev, this.mats.steelFrameWall);
        this._addBox(g, 0.06, sfTop - elev, recDepth, hx + b.midX1 - 0.08, (syInner + ryOuter) / 2, elev, this.mats.drywallInt);
      }

      // Quadro de Distribuição (QDC) + BEP + Tomadas Elétricas 3D + Torre & Hidráulica
      const qdc = this.layout.electrical.panel;
      const qdcMesh = this._addBox(g, 0.05, 0.46, 0.36, hx + b.midX0 + 0.055, hy + qdc.y, elev + 1.35, this.mats.concrete);
      this._registerPick(qdcMesh, 'Elétrica NBR 5410', 'QDC 24 DIN (Quadro Geral)', 'IDR 63A · DPS Classe II · Disjuntores C1–C12');
      this._addBox(g, 0.02, 0.34, 0.26, hx + b.midX0 + 0.075, hy + qdc.y, elev + 1.41, this.mats.steelDark);
      const bepMesh = this._addBox(g, 0.03, 0.12, 0.16, hx + b.midX0 + 0.055, hy + qdc.y - 0.35, elev + 0.35, this.mats.pipeSupply);
      this._registerPick(bepMesh, 'Aterramento BEP', 'Equipotencialização Chassi', '3 hastes Copperweld 2,4m · Cabo 16 mm²');

      if (this.showOutlets3D) {
        this._buildElectricalOutlets3D(g, b, hx, hy, elev);
      }
      this._buildWaterTowerAndHydraulics(g, L, hx, hy);
    }

    // ========== ETAPA 9+: PISOS ACABADOS, VIDRO PÁTIO, PORTA RECEPÇÃO (P/ FORA) & PORTA RIPADA SALA ==========
    if (stage >= 9) {
      for (const r of this.layout.rooms) {
        if (r.id === 'deck' || r.id === 'patio' || r.id === 'pergola') continue;
        const mat = r.floor === 'wood' ? this.mats.woodFloor : r.floor === 'steel' ? this.mats.steelFloor : this.mats.tileFloor;
        const isSide = r.side === 'left' || r.side === 'right';
        const fx0 = isSide ? (r.inX0 - 0.02) : r.x0;
        const fx1 = isSide ? (r.inX1 + 0.02) : r.x1;
        this._addBox(g, fx1 - fx0, 0.025, r.y1 - r.y0, hx + (fx0 + fx1) / 2, hy + (r.y0 + r.y1) / 2, elev, mat, false, true);
      }

      // Esquadria traseira da Sala voltada para o Pátio Interno (y = steelY0)
      {
        const sy = hy + b.steelY0;
        this._addBox(g, C.PATIO_W - 0.16, sfTop - elev, 0.04, hx + 4.19, sy, elev, this.mats.glass, false, false);
        this._addBox(g, C.PATIO_W, 0.05, 0.07, hx + 4.19, sy, elev, this.mats.steelDark);
        this._addBox(g, C.PATIO_W, 0.05, 0.07, hx + 4.19, sy, sfTop - 0.05, this.mats.steelDark);
        for (const mx of [hx + b.midX0 + 0.04, hx + 4.19, hx + b.midX1 - 0.04]) {
          this._addBox(g, 0.05, sfTop - elev, 0.07, mx, sy, elev, this.mats.steelDark);
        }
      }

      // PORTA CENTRAL PIVOTANTE / DE ABRIR PARA FORA (+Z em direção à varanda!)
      {
        const ryOuter = hy + (b.recepY1 || (b.steelY1 + 1.00));
        const rdX0 = b.recepDoorX0 || (b.midX0 + 1.20);
        const rdX1 = b.recepDoorX1 || (b.midX1 - 1.20);
        const doorW = rdX1 - rdX0;
        const doorH = this.cutaway ? 1.68 : 2.20;

        const hingePt = this._pt(hx + rdX0, ryOuter, elev + 0.015);
        const doorGrp = new THREE.Group();
        doorGrp.position.set(hingePt[0], hingePt[1], hingePt[2]);
        doorGrp.rotation.y = -0.58; // ~33 graus abrindo PARA FORA (+Z / varanda)
        g.add(doorGrp);

        const leafMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, doorH, 0.05), this.mats.woodWarm);
        leafMesh.position.set(doorW / 2, doorH / 2, 0);
        leafMesh.castShadow = true;
        leafMesh.receiveShadow = true;
        doorGrp.add(leafMesh);

        for (const fy of [0.55, 1.15, 1.75]) {
          if (fy < doorH - 0.15) {
            const strip = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.06, 0.014, 0.054), this.mats.steelDark);
            strip.position.set(doorW / 2, fy, 0);
            doorGrp.add(strip);
          }
        }
        for (const hz of [-0.055, 0.055]) {
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, Math.min(0.95, doorH * 0.55), 12), this.mats.chrome);
          handle.position.set(doorW - 0.14, Math.min(1.05, doorH * 0.55), hz);
          doorGrp.add(handle);
        }
        const bioLock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.068), this.mats.steelDark);
        bioLock.position.set(doorW - 0.07, 0.96, 0);
        doorGrp.add(bioLock);
      }

      // GRANDE PORTA DESLIZANTE DE MADEIRA COM FRESTAS separando Sala de TV e Sala de Estar/Jantar
      const divDoor = this.layout.doors.find((d) => d.id === 'd_sala_divisoria');
      if (divDoor) {
        const dy = hy + divDoor.y;
        const doorH = sfTop - elev - 0.08;
        // Trilho aparente aço preto fosco superior + guia inferior discreta
        this._addBox(g, C.PATIO_W, 0.06, 0.07, hx + 4.19, dy, sfTop - 0.06, this.mats.steelDark);
        this._addBox(g, C.PATIO_W, 0.015, 0.04, hx + 4.19, dy, elev, this.mats.steelDark);

        // 2 Grandes folhas deslizantes em madeira ripada com frestas abertas (passagem central ~0,75 m)
        const leafW = 1.38;
        const leafCenters = [
          [hx + b.midX0 + leafW / 2 + 0.04, dy - 0.028, 1],
          [hx + b.midX1 - leafW / 2 - 0.04, dy + 0.028, -1],
        ];
        for (const [lxMid, lyPos, innerSign] of leafCenters) {
          // Moldura perimetral (montantes esq./dir. + travessas superior/intermediária/inferior)
          this._addBox(g, leafW, 0.06, 0.04, lxMid, lyPos, elev + 0.02, this.mats.woodWarm);
          this._addBox(g, leafW, 0.06, 0.04, lxMid, lyPos, elev + doorH - 0.05, this.mats.woodWarm);
          this._addBox(g, leafW, 0.04, 0.036, lxMid, lyPos, elev + doorH * 0.45, this.mats.woodWarm);
          this._addBox(g, 0.05, doorH, 0.04, lxMid - leafW / 2 + 0.025, lyPos, elev + 0.02, this.mats.woodWarm);
          this._addBox(g, 0.05, doorH, 0.04, lxMid + leafW / 2 - 0.025, lyPos, elev + 0.02, this.mats.woodWarm);

          // 14 Ripas verticais de madeira com frestas abertas entre elas (~5,5 cm livres!)
          const nSlats = 14;
          const innerSpan = leafW - 0.14;
          for (let i = 0; i < nSlats; i++) {
            const sx = lxMid - innerSpan / 2 + (i * innerSpan) / (nSlats - 1);
            this._addBox(g, 0.034, doorH - 0.08, 0.026, sx, lyPos, elev + 0.05, this.mats.woodLight);
          }

          // Roldanas aparentes no trilho superior + puxador aço preto na borda interna
          for (const rx of [-leafW * 0.34, leafW * 0.34]) {
            this._addBox(g, 0.03, 0.11, 0.055, lxMid + rx, lyPos, sfTop - 0.12, this.mats.steelDark);
          }
          const pullX = lxMid + innerSign * (leafW / 2 - 0.06);
          this._addBox(g, 0.022, 0.50, 0.065, pullX, lyPos, elev + 0.85, this.mats.steelDark);
        }
      }
    }

    // ========== ETAPA 10: GARAGEM SEPARADA (PÓS-GUINDASTE), PAVER, MÓVEIS, ESCALA HUMANA, PASSARELA+CASCATA & CARROS ==========
    if (stage >= 10) {
      // Garagem separada (5,80 x 6,00 m · executada por último para não bloquear caminhão munck do C2!)
      const G = L.GARAGE;
      this._addBox(g, G.w, 0.12, G.l, (G.x0 + G.x1) / 2, (G.y0 + G.y1) / 2, 0.004, this.mats.concrete, false, true);
      for (const gx of [G.x0 + 0.12, G.x1 - 0.12]) {
        for (const gy of [G.y0 + 0.12, (G.y0 + G.y1) / 2, G.y1 - 0.12]) {
          const colTop = gy < G.y0 + 2 ? G.h + 0.15 : gy > G.y1 - 2 ? G.h - 0.28 : G.h - 0.06;
          this._addBox(g, 0.12, colTop - 0.12, 0.12, gx, gy, 0.124, this.mats.steelDark);
        }
      }
      if (!this.cutaway) {
        this._addRibbedRoof(g, G.x0 - 0.15, G.x1 + 0.15, G.y0 - 0.15, G.y1 + 0.15, G.h + 0.16, G.h - 0.28, 0.08, this.mats.roofMetal, this.mats.roofRib);
      }
      this._addBox(g, L.GATE.width, 0.03, L.L - wt - G.y1, (L.GATE.x0 + L.GATE.x1) / 2, (G.y1 + L.L - wt) / 2, 0.006, this.mats.paver, false, true);
      const pathLen = L.L - wt - (hy + b.deckY1);
      this._addBox(g, 1.05, 0.03, pathLen, 6.70, hy + b.deckY1 + pathLen / 2, 0.006, this.mats.paver, false, true);

      for (const item of this.furniture) {
        this._buildRealisticFurniture(g, item, hx, hy, elev + 0.028);
      }
      // Boneco referência 1,75 m na varanda para noção exata de escala real
      this._buildHumanScaleFigure(g, hx + 6.45, hy + 13.75, elev);

      // Passarela lateral direita arborizada + Cascata / Fonte de água na parede lateral
      this._buildRightCorridorAndCascade(g, L);

      // Árvores orgânicas (troncos + galhos + copas arredondadas)
      this._buildOrganicTree(g, hx + 4.19, hy + 3.95, 0.85);
      this._buildOrganicTree(g, 2.2, 4.4, 1.0);
      this._buildOrganicTree(g, 6.6, 5.8, 0.95);
      this._buildOrganicTree(g, 8.3, 33.0, 1.10);

      // 2 Carros esculpidos na garagem separada
      this._buildCar(g, G.x0 + 1.45, (G.y0 + G.y1) / 2, 0.12, 0x2b5b84);
      this._buildCar(g, G.x1 - 1.45, (G.y0 + G.y1) / 2, 0.12, 0xb8c0c8);

      // Iluminação noturna cálida
      if (this.nightMode) {
        const pts = [
          [hx + 4.19, hy + 10.8, 2.8, 3.6, 8],
          [hx + 4.19, hy + 8.3, 2.8, 3.2, 8],
          [hx + 4.19, hy + (b.recepY0 || b.steelY1) + 0.50, 2.7, 3.0, 6],
          [hx + 1.22, hy + 10.4, 2.5, 2.4, 7],
          [hx + 7.16, hy + 10.2, 2.5, 2.6, 7],
          [hx + 4.19, hy + 13.5, 2.8, 3.5, 9],
          [hx + 4.19, hy + 1.2, 2.9, 2.2, 7],
          [9.35, 18.2, 1.1, 2.8, 6],
          [(G.x0 + G.x1) / 2, (G.y0 + G.y1) / 2, 2.4, 2.5, 9],
        ];
        for (const [lx, ly, lh, inten, dist] of pts) {
          const pl = new THREE.PointLight(0xffb85c, inten, dist, 1.6);
          const p = this._pt(lx, ly, lh);
          pl.position.set(p[0], p[1], p[2]);
          this.nightLightsGroup.add(pl);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.mats.ledWarm);
          bulb.position.copy(pl.position);
          this.nightLightsGroup.add(bulb);
        }
      }
    }
  }

  // Esqueleto realista em Light Steel Framing galvanizado auto-portante (Etapa 4+ antes do Container 2 e antes do telhado)
  _buildSteelFrameSkeleton(parent, C, b, hx, hy, elev, contTop, stage = 10) {
    const m = this.mats.galvSteel;
    const x0 = hx + b.midX0 + 0.04;
    const x1 = hx + b.midX1 - 0.04;
    const yBack = hy + b.steelY0;
    const yFront = hy + b.steelY1;
    const hWall = this.cutaway ? 1.75 : (contTop - elev);

    // Estrutura do telhado do SF (versão leve): 3 tesouras Warren, altura 0,45 m, terças a cada ~1,20 m
    const trussXs = [hx + b.midX0 + 0.18, hx + 4.19, hx + b.midX1 - 0.18];
    const nPurlins = 5;
    const chordThick = 0.05;
    const webH = 0.45;

    // 3 Pilares estruturais auto-portantes na borda direita (x=5,90 m) permitindo erguer o SF antes do Container 2
    for (const py of [yBack + 0.12, hy + b.salaSplitY, yFront - 0.12]) {
      this._addBox(parent, 0.08, hWall, 0.08, x1, py, elev, this.mats.steelFrame);
    }

    // Guias U90 inferior e superior nas bordas da sala 5,00 x 3,50 m + extensão Recepção (1,00 m)
    const yRecep = hy + (b.recepY1 || (b.steelY1 + 1.00));
    const sfPlusRecep = yRecep - yBack;
    this._addBox(parent, 0.05, 0.04, sfPlusRecep, x0, (yBack + yRecep) / 2, elev, m);
    this._addBox(parent, 0.05, 0.04, sfPlusRecep, x1, (yBack + yRecep) / 2, elev, m);
    this._addBox(parent, 0.05, 0.04, sfPlusRecep, x0, (yBack + yRecep) / 2, elev + hWall - 0.04, m);
    this._addBox(parent, 0.05, 0.04, sfPlusRecep, x1, (yBack + yRecep) / 2, elev + hWall - 0.04, m);

    // Montantes verticais C90 a cada 60 cm ao longo das paredes do Steel Frame (respeitando vãos de porta)
    for (let sy = yBack; sy <= yFront + 0.01; sy += 0.625) {
      const localY = sy - hy;
      const inLeftDoor = localY > b.steelY0 + 1.50 && localY < b.steelY0 + 2.45;
      const inRightPass = localY > b.steelY0 + 1.30 && localY < b.steelY0 + 2.45;
      if (!inLeftDoor) this._addBox(parent, 0.045, hWall, 0.06, x0, sy, elev, m);
      if (!inRightPass) this._addBox(parent, 0.045, hWall, 0.06, x1, sy, elev, m);
    }
    // Montantes da Recepção Frontal (pórtico vidro + porta central p/ fora)
    this._addBox(parent, 0.05, hWall, 0.06, x0, yRecep, elev, m);
    this._addBox(parent, 0.05, hWall, 0.06, x1, yRecep, elev, m);
    this._addBox(parent, 0.05, hWall, 0.06, hx + (b.recepDoorX0 || (b.midX0 + 1.20)), yRecep, elev, m);
    this._addBox(parent, 0.05, hWall, 0.06, hx + (b.recepDoorX1 || (b.midX1 - 1.20)), yRecep, elev, m);

    // Vergas duplas (2xUe200) sobre os grandes vãos pátio, Recepção e sobre a divisória interna
    this._addBox(parent, C.PATIO_W, 0.16, 0.07, hx + 4.19, yBack, contTop - 0.22, m);
    this._addBox(parent, C.PATIO_W, 0.16, 0.07, hx + 4.19, yFront, contTop - 0.22, m);
    this._addBox(parent, C.PATIO_W, 0.16, 0.07, hx + 4.19, yRecep, contTop - 0.22, m);
    this._addBox(parent, C.PATIO_W, 0.10, 0.05, hx + 4.19, hy + b.salaSplitY, contTop - 0.14, m);

    // Registro da estrutura do steel frame (para conferência e painel técnico)
    this.stats = Object.assign(this.stats || {}, {
      tesourasSF: trussXs.length,
      tercasSF: nPurlins,
      alturaTreliça: webH,
      vaoTransversalM: 3.50,
      forroGesso: true,
    });

    if (this.cutaway) return;

    // Clerestório traseiro elevado + diagonais em X de contraventamento
    const zBackTop = 4.46;
    const zFrontTop = 3.06;
    const yEave = hy + b.deckY1 + 0.30;
    const totalLen = yEave - yBack;
    for (let sx = hx + b.midX0 + 0.06; sx <= hx + b.midX1; sx += 0.68) {
      this._addBox(parent, 0.045, zBackTop - contTop, 0.06, sx, yBack, contTop, m);
    }
    this._addBox(parent, C.PATIO_W, 0.05, 0.07, hx + 4.19, yBack, zBackTop - 0.05, m);

    // 3 Tesouras inclinadas longitudinais (Warren) — versão leve para o vão de 3,50 m:
    // menos treliças, mas com perfil mais alto (webH 0,45 m) para preservar a rigidez.
    // Ajustar com o calculista (NBR 15253 + vento de MT) antes de executar.
    const slopeAtY = (y) => {
      const t = (y - yBack) / totalLen;
      return zBackTop + t * (zFrontTop - zBackTop);
    };
    for (const tx of trussXs) {
      this._addSlopedSlab(parent, tx - 0.025, tx + 0.025, yBack - 0.08, yEave, zBackTop - chordThick, zFrontTop - chordThick, chordThick, m);
      this._addSlopedSlab(parent, tx - 0.025, tx + 0.025, yBack - 0.08, yEave, zBackTop - webH, zFrontTop - webH, chordThick, m);
      // Montantes e diagonais internos da treliça Warren
      const nBays = 7;
      for (let i = 0; i <= nBays; i++) {
        const yy = yBack + (i * totalLen) / nBays;
        const zTop = slopeAtY(yy);
        this._addBox(parent, 0.035, webH, 0.035, tx, yy, zTop - webH, m);
        if (i < nBays) {
          const yNext = yBack + ((i + 1) * totalLen) / nBays;
          const zNext = slopeAtY(yNext);
          const diagLen = Math.hypot(yNext - yy, webH * 0.75);
          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.025, diagLen, 0.03), m);
          const pMid = this._pt(tx, (yy + yNext) / 2, (zTop + zNext) / 2 - webH / 2);
          diag.position.set(pMid[0], pMid[1], pMid[2]);
          diag.rotation.x = (i % 2 === 0 ? 1 : -1) * Math.atan2(yNext - yy, webH);
          diag.castShadow = true;
          parent.add(diag);
        }
      }
    }

    // Terças metálicas transversais (Cartola) a cada ~1,20 m conectando as 3 tesouras
    for (let i = 0; i <= nPurlins; i++) {
      const py = yBack + (i * totalLen) / nPurlins;
      const pz = slopeAtY(py);
      this._addBox(parent, C.PATIO_W + 0.08, 0.04, 0.05, hx + 4.19, py, pz, m);
    }

    // Longarinas e caibros laterais da Varanda Frontal (só a partir da Etapa 7 com a cobertura completa)
    if (stage >= 7) {
      for (const [lx0, lx1] of [[hx, hx + b.midX0], [hx + b.midX1, hx + C.TOTAL_W]]) {
        for (let rx = lx0 + 0.25; rx <= lx1 - 0.15; rx += 0.65) {
          this._addSlopedSlab(parent, rx - 0.02, rx + 0.02, hy + b.deckY0, hy + b.deckY1 + 0.30, 3.48, 2.91, 0.05, m);
        }
      }
    }
  }

  // Passarela arborizada direita (1,12 m livre) + Cascata d'água na parede lateral direita
  _buildRightCorridorAndCascade(parent, L) {
    const rw = L.RIGHT_WALKWAY;
    const rc = L.RIGHT_CASCADE;
    if (!rw || !rc) return;

    // Camada de brita/pedrisco claro em todo o corredor direito (+4mm acima da grama, sem z-fighting)
    this._addBox(parent, rw.x1 - rw.x0, 0.020, rw.y1 - rw.y0, (rw.x0 + rw.x1) / 2, (rw.y0 + rw.y1) / 2, 0.004, this.mats.concrete, false, true);

    // Pisadas de pedra escura da passarela + pequenos canteiros verdes alternados
    for (let py = rw.y0 + 0.50; py < rw.y1 - 0.45; py += 0.85) {
      this._addBox(parent, 0.60, 0.035, 0.48, rw.x0 + 0.34, py, 0.024, this.mats.slateStone, false, true);
      // Plantas tropicais junto ao muro lateral (fora da área da cascata)
      if (py < rc.y0 - 0.2 || py > rc.y1 + 0.2) {
        const px = rw.x1 - 0.20;
        const p = this._pt(px, py + 0.22, 0.02);
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 1), (Math.round(py * 2) % 2 === 0) ? this.mats.foliage1 : this.mats.foliage2);
        tuft.position.set(p[0], p[1] + 0.18, p[2]);
        tuft.scale.set(1.0, 1.35, 1.0);
        tuft.castShadow = true;
        parent.add(tuft);
      }
    }

    // Cascata / Parede d'água em pedra ferro/ardósia encostada no muro direito
    const rcLen = rc.y1 - rc.y0;
    const rcMidY = (rc.y0 + rc.y1) / 2;
    this._addBox(parent, 0.10, 2.08, rcLen, rc.x1 - 0.05, rcMidY, 0.02, this.mats.slateStone);
    // Bacia/espelho d'água inferior com borda em ardósia
    this._addBox(parent, 0.46, 0.28, rcLen + 0.10, rc.x1 - 0.23, rcMidY, 0, this.mats.slateStone);
    this._addBox(parent, 0.34, 0.04, rcLen - 0.12, rc.x1 - 0.21, rcMidY, 0.22, this.mats.waterPool, false, true);
    // Bica linear inox no topo da cascata (H=1,68 m)
    this._addBox(parent, 0.14, 0.04, 1.85, rc.x1 - 0.12, rcMidY, 1.68, this.mats.chrome);
    // Véu de água caindo (textura animada verticalmente)
    const sheetMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.44), this.mats.waterSheet);
    const sp = this._pt(rc.x1 - 0.17, rcMidY, 0.96);
    sheetMesh.position.set(sp[0], sp[1], sp[2]);
    sheetMesh.rotation.y = -Math.PI / 2;
    parent.add(sheetMesh);
  }

  // ==================== CONSTRUTORES DE MÓVEIS REALISTAS (ZERO MINECRAFT) ====================
  _buildRealisticFurniture(parent, item, hx, hy, baseY) {
    const grp = new THREE.Group();
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    const p = this._pt(hx + cx, hy + cy, baseY);
    grp.position.set(p[0], p[1], p[2]);
    grp.rotation.y = -((item.rot || 0) * Math.PI) / 180;
    parent.add(grp);

    const addPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
      return m;
    };

    const w = item.w;
    const h = item.h;

    switch (item.kind) {
      case 'rug':
        addPart(this._roundedBoxGeo(w, 0.016, h, 0.05, 0.006), new THREE.MeshStandardMaterial({ color: 0xd8d0c5, roughness: 0.96 }), 0, 0.008, 0);
        break;

      case 'bed_queen': {
        // Estrado de madeira + 4 pés cônicos + colchão chanfrado + edredom + cabeceira estofada arredondada + travesseiros
        addPart(this._roundedBoxGeo(w, 0.14, h, 0.04, 0.015), this.mats.woodWarm, 0, 0.17, 0);
        for (const lx of [-w / 2 + 0.09, w / 2 - 0.09]) {
          for (const lz of [-h / 2 + 0.09, h / 2 - 0.09]) {
            addPart(new THREE.CylinderGeometry(0.032, 0.018, 0.11, 12), this.mats.steelDark, lx, 0.055, lz);
          }
        }
        addPart(this._roundedBoxGeo(w - 0.06, 0.22, h - 0.06, 0.06, 0.025), this.mats.linen, 0, 0.35, 0.02);
        addPart(this._roundedBoxGeo(w - 0.03, 0.07, h * 0.62, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x8f9dad, roughness: 0.88 }), 0, 0.445, h * 0.17);
        addPart(this._roundedBoxGeo(w + 0.08, 1.05, 0.09, 0.04, 0.02), new THREE.MeshStandardMaterial({ color: 0x566374, roughness: 0.84 }), 0, 0.56, -h / 2 + 0.03);
        for (const px of [-w * 0.24, w * 0.24]) {
          const pil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), this.mats.ceramic);
          pil.scale.set(1.8, 0.44, 1.1);
          pil.position.set(px, 0.50, -h / 2 + 0.28);
          pil.castShadow = true;
          grp.add(pil);
        }
        break;
      }

      case 'sofa3': {
        // Pés palito inclinados + base madeira + 3 assentos estofados arredondados + encosto inclinado + braços curvos + almofadas
        for (const lx of [-w / 2 + 0.10, w / 2 - 0.10]) {
          for (const lz of [-h / 2 + 0.10, h / 2 - 0.10]) {
            addPart(new THREE.CylinderGeometry(0.026, 0.016, 0.15, 10), this.mats.woodWarm, lx, 0.075, lz);
          }
        }
        addPart(this._roundedBoxGeo(w, 0.11, h, 0.04, 0.015), this.mats.woodWarm, 0, 0.18, 0);
        const cw = (w - 0.26) / 3;
        for (let i = -1; i <= 1; i++) {
          addPart(this._roundedBoxGeo(cw - 0.015, 0.16, h - 0.14, 0.06, 0.03), this.mats.fabric, i * cw, 0.31, 0.05);
          addPart(this._roundedBoxGeo(cw - 0.025, 0.38, 0.16, 0.06, 0.03), this.mats.fabric, i * cw, 0.54, -h / 2 + 0.14, -0.15, 0, 0);
        }
        addPart(this._roundedBoxGeo(0.13, 0.40, h - 0.02, 0.05, 0.028), this.mats.fabric, -w / 2 + 0.065, 0.42, 0);
        addPart(this._roundedBoxGeo(0.13, 0.40, h - 0.02, 0.05, 0.028), this.mats.fabric, w / 2 - 0.065, 0.42, 0);
        for (const [ax, rotY, col] of [[-w * 0.30, 0.25, 0xd99b52], [w * 0.30, -0.25, 0x3b82a6]]) {
          const throwP = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
          throwP.scale.set(1.0, 0.9, 0.36);
          throwP.position.set(ax, 0.49, -0.10);
          throwP.rotation.set(0.22, rotY, 0.1);
          throwP.castShadow = true;
          grp.add(throwP);
        }
        break;
      }

      case 'armchair': {
        for (const lx of [-w / 2 + 0.10, w / 2 - 0.10]) {
          for (const lz of [-h / 2 + 0.10, h / 2 - 0.10]) {
            addPart(new THREE.CylinderGeometry(0.022, 0.014, 0.16, 10), this.mats.woodWarm, lx, 0.08, lz);
          }
        }
        const leather = new THREE.MeshStandardMaterial({ color: 0xb67b44, roughness: 0.52 });
        addPart(this._roundedBoxGeo(w - 0.10, 0.14, h - 0.10, 0.06, 0.028), leather, 0, 0.24, 0.02);
        addPart(this._roundedBoxGeo(w - 0.12, 0.42, 0.15, 0.06, 0.028), leather, 0, 0.48, -h / 2 + 0.12, -0.16, 0, 0);
        addPart(this._roundedBoxGeo(0.10, 0.32, h - 0.12, 0.04, 0.02), leather, -w / 2 + 0.06, 0.38, 0);
        addPart(this._roundedBoxGeo(0.10, 0.32, h - 0.12, 0.04, 0.02), leather, w / 2 - 0.06, 0.38, 0);
        break;
      }

      case 'dining_table': {
        // Mesa de jantar com tampo chanfrado de madeira maciça + 4 pés metálicos inclinados + tigela central cerâmica
        addPart(this._roundedBoxGeo(w, 0.045, h, 0.08, 0.016), this.mats.woodLight, 0, 0.74, 0);
        for (const [lx, rx] of [[-w / 2 + 0.12, 0.12], [w / 2 - 0.12, -0.12]]) {
          for (const [lz, rz] of [[-h / 2 + 0.10, -0.10], [h / 2 - 0.10, 0.10]]) {
            addPart(new THREE.CylinderGeometry(0.024, 0.016, 0.73, 12), this.mats.steelDark, lx, 0.36, lz, rz, 0, rx);
          }
        }
        const bowl = this._latheGeo([[0.04, 0], [0.11, 0.02], [0.15, 0.07], [0.13, 0.075], [0.09, 0.025], [0, 0.02]], 20);
        addPart(bowl, this.mats.ceramic, 0, 0.765, 0);
        break;
      }

      case 'dining_chair': {
        // Cadeira de jantar esculpida: 4 pés inclinados, assento estofado ovalado, encosto curvado
        for (const [lx, rx] of [[-0.16, 0.08], [0.16, -0.08]]) {
          for (const [lz, rz] of [[-0.15, -0.08], [0.15, 0.08]]) {
            addPart(new THREE.CylinderGeometry(0.018, 0.012, 0.45, 10), this.mats.woodWarm, lx, 0.22, lz, rz, 0, rx);
          }
        }
        addPart(new THREE.CylinderGeometry(0.20, 0.19, 0.06, 20), this.mats.fabric, 0, 0.46, 0.01);
        for (const bx of [-0.15, 0.15]) {
          addPart(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 10), this.mats.woodWarm, bx, 0.62, -0.17, -0.10, 0, 0);
        }
        const backArc = this._curvedTube([[-0.18, 0.78, -0.14], [-0.09, 0.80, -0.20], [0.09, 0.80, -0.20], [0.18, 0.78, -0.14]], 0.024, 10, 14);
        addPart(backArc, this.mats.woodWarm, 0, 0, 0);
        break;
      }

      case 'round_table':
      case 'coffee_table': {
        if (item.kind === 'round_table') {
          addPart(new THREE.CylinderGeometry(w / 2, w / 2 - 0.01, 0.04, 28), this.mats.woodLight, 0, 0.55, 0);
          addPart(new THREE.CylinderGeometry(0.03, 0.04, 0.53, 14), this.mats.steelDark, 0, 0.27, 0);
          addPart(new THREE.CylinderGeometry(w * 0.28, w * 0.30, 0.025, 22), this.mats.steelDark, 0, 0.015, 0);
        } else {
          addPart(this._roundedBoxGeo(w, 0.04, h, 0.08, 0.012), this.mats.woodWarm, 0, 0.34, 0);
          for (const lx of [-w / 2 + 0.08, w / 2 - 0.08]) {
            for (const lz of [-h / 2 + 0.08, h / 2 - 0.08]) {
              addPart(new THREE.CylinderGeometry(0.018, 0.014, 0.32, 10), this.mats.steelDark, lx, 0.16, lz);
            }
          }
        }
        break;
      }

      case 'tv_console': {
        addPart(this._roundedBoxGeo(w, 0.44, h, 0.025, 0.01), this.mats.woodWarm, 0, 0.24, 0);
        if (h > w) {
          addPart(new THREE.BoxGeometry(0.03, 1.55, h + 0.10), this.mats.woodSoffit, -w / 2 + 0.04, 0.98, 0);
          addPart(new THREE.BoxGeometry(0.035, 0.80, Math.min(1.45, h * 0.72)), this.mats.steelDark, -w / 2 + 0.08, 1.15, 0);
        } else {
          addPart(new THREE.BoxGeometry(Math.min(1.10, w * 0.85), 0.62, 0.035), this.mats.steelDark, 0, 1.05, -h / 2 + 0.05);
        }
        break;
      }

      case 'double_desk': {
        addPart(this._roundedBoxGeo(w, 0.04, h, 0.03, 0.01), this.mats.woodLight, 0, 0.74, 0);
        for (const lz of [-h / 2 + 0.08, 0, h / 2 - 0.08]) {
          addPart(new THREE.BoxGeometry(w - 0.08, 0.72, 0.035), this.mats.steelDark, 0, 0.36, lz);
        }
        for (const mz of [-h * 0.25, h * 0.25]) {
          addPart(new THREE.BoxGeometry(0.028, 0.36, 0.62), this.mats.steelDark, -w * 0.25, 1.02, mz);
          addPart(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10), this.mats.chrome, -w * 0.27, 0.82, mz);
          addPart(this._roundedBoxGeo(0.14, 0.014, 0.36, 0.01, 0.004), this.mats.steelDark, 0.08, 0.77, mz);
        }
        break;
      }

      case 'office_chair': {
        // Base 5 pontas + rodízios + pistão cromado + assento ergonômico arredondado + encosto curvado + braços
        for (let i = 0; i < 5; i++) {
          const ang = (i * Math.PI * 2) / 5;
          const sx = Math.sin(ang) * 0.13;
          const sz = Math.cos(ang) * 0.13;
          addPart(new THREE.BoxGeometry(0.035, 0.03, 0.25), this.mats.chrome, sx, 0.06, sz, 0, ang, 0);
          addPart(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 10), this.mats.steelDark, sx * 1.85, 0.025, sz * 1.85, 0, ang, Math.PI / 2);
        }
        addPart(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 12), this.mats.chrome, 0, 0.25, 0);
        addPart(this._roundedBoxGeo(0.46, 0.07, 0.46, 0.07, 0.022), this.mats.steelDark, 0, 0.46, 0);
        addPart(this._roundedBoxGeo(0.42, 0.54, 0.06, 0.08, 0.02), this.mats.steelFrame, 0, 0.76, -0.20, -0.1, 0, 0);
        addPart(this._roundedBoxGeo(0.05, 0.03, 0.28, 0.02, 0.008), this.mats.steelDark, -0.24, 0.63, -0.02);
        addPart(this._roundedBoxGeo(0.05, 0.03, 0.28, 0.02, 0.008), this.mats.steelDark, 0.24, 0.63, -0.02);
        break;
      }

      case 'wardrobe': {
        const isWide = w > h;
        const garmentColors = [0x3b82f6, 0xe11d48, 0xf1f5f9, 0x1e293b, 0x10b981, 0xf59e0b];
        if (!isWide) {
          // Armário de Closet ABERTO (zero Z-fighting, cabides rigorosamente dentro da cavidade!)
          const backT = 0.025;
          const sideT = 0.025;
          addPart(new THREE.BoxGeometry(backT, 2.08, h), this.mats.woodWarm, -w / 2 + backT / 2, 1.04, 0);
          addPart(new THREE.BoxGeometry(w, 2.08, sideT), this.mats.woodWarm, 0, 1.04, -h / 2 + sideT / 2);
          addPart(new THREE.BoxGeometry(w, 2.08, sideT), this.mats.woodWarm, 0, 1.04, h / 2 - sideT / 2);
          // Prateleiras (base, tampo intermediário acima das gavetas, maleiro superior e teto)
          for (const sy of [0.04, 0.76, 1.78, 2.06]) {
            addPart(new THREE.BoxGeometry(w - 0.02, 0.028, h - 0.04), this.mats.woodLight, 0.01, sy, 0);
          }
          // 3 Gavetas inferiores com puxadores em latão
          for (let dIdx = 0; dIdx < 3; dIdx++) {
            const dy = 0.18 + dIdx * 0.21;
            addPart(this._roundedBoxGeo(w - 0.06, 0.18, h - 0.07, 0.015, 0.006), this.mats.linen, 0.015, dy, 0);
            addPart(new THREE.BoxGeometry(0.016, 0.02, 0.16), this.mats.brass, w / 2 - 0.01, dy, 0);
          }
          // Cabideiro cromado + cabides estritamente dentro de w*0.64
          const barLen = h - 0.08;
          addPart(new THREE.CylinderGeometry(0.013, 0.013, barLen, 10), this.mats.chrome, 0.02, 1.70, 0, Math.PI / 2, 0, 0);
          const count = Math.max(5, Math.floor(barLen / 0.14));
          const clothDepth = Math.max(0.24, w * 0.62);
          for (let i = 0; i < count; i++) {
            const gz = -barLen / 2 + 0.10 + (i * (barLen - 0.20)) / Math.max(1, count - 1);
            const gm = new THREE.MeshStandardMaterial({ color: garmentColors[i % garmentColors.length], roughness: 0.85 });
            addPart(this._roundedBoxGeo(clothDepth, 0.68, 0.045, 0.02, 0.008), gm, 0.02, 1.32, gz);
          }
          // Caixas organizadoras no maleiro superior (y=1.80)
          for (const bz of [-h * 0.26, h * 0.26]) {
            addPart(this._roundedBoxGeo(w * 0.65, 0.18, 0.34, 0.02, 0.008), this.mats.fabric, 0.02, 1.88, bz);
          }
        } else {
          // Guarda-roupa com portas de correr amadeiradas + friso espelhado (Quarto de Visitas)
          addPart(new THREE.BoxGeometry(w, 2.08, h), this.mats.woodWarm, 0, 1.04, 0);
          addPart(this._roundedBoxGeo(w * 0.48, 2.00, 0.025, 0.01, 0.006), this.mats.woodLight, -w * 0.245, 1.04, -h / 2 - 0.008);
          addPart(this._roundedBoxGeo(w * 0.48, 2.00, 0.025, 0.01, 0.006), new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.88, roughness: 0.10 }), w * 0.245, 1.04, -h / 2 - 0.012);
          addPart(new THREE.BoxGeometry(0.02, 0.90, 0.02), this.mats.chrome, -0.02, 1.05, -h / 2 - 0.025);
          addPart(new THREE.BoxGeometry(0.02, 0.90, 0.02), this.mats.chrome, 0.04, 1.05, -h / 2 - 0.025);
        }
        break;
      }

      case 'dresser': {
        // Módulo gaveteiro + bancadinha do Closet + espelho vertical em arco
        addPart(new THREE.BoxGeometry(w, 0.84, h), this.mats.woodWarm, 0, 0.42, 0);
        addPart(this._roundedBoxGeo(w + 0.03, 0.035, h + 0.03, 0.02, 0.008), this.mats.woodLight, 0, 0.855, 0);
        for (let r = 0; r < 3; r++) {
          const dy = 0.18 + r * 0.24;
          addPart(this._roundedBoxGeo(w - 0.06, 0.19, 0.025, 0.01, 0.005), this.mats.linen, 0, dy, h / 2 + 0.008);
          addPart(new THREE.BoxGeometry(0.14, 0.018, 0.02), this.mats.brass, 0, dy, h / 2 + 0.022);
        }
        // Espelho alto acima do gaveteiro
        addPart(new THREE.BoxGeometry(w * 0.72, 1.05, 0.025), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.9, roughness: 0.08 }), 0, 1.44, -h / 2 + 0.03);
        break;
      }

      case 'puff': {
        addPart(new THREE.CylinderGeometry(w * 0.48, w * 0.46, 0.04, 24), this.mats.brass, 0, 0.02, 0);
        addPart(new THREE.CylinderGeometry(w * 0.48, w * 0.48, 0.34, 24), this.mats.velvetTeal, 0, 0.21, 0);
        const cushion = new THREE.Mesh(new THREE.SphereGeometry(w * 0.48, 22, 12), this.mats.velvetTeal);
        cushion.scale.set(1, 0.24, 1);
        cushion.position.set(0, 0.38, 0);
        cushion.castShadow = true;
        grp.add(cushion);
        break;
      }

      case 'pantry_shelf': {
        addPart(new THREE.BoxGeometry(w, 1.85, 0.04), this.mats.woodWarm, 0, 0.925, -h / 2 + 0.02);
        addPart(new THREE.BoxGeometry(w, 1.85, 0.04), this.mats.woodWarm, 0, 0.925, h / 2 - 0.02);
        const jarCols = [0xf59e0b, 0xdc2626, 0x16a34a, 0xe2e8f0, 0x0284c7];
        for (const sy of [0.35, 0.78, 1.22, 1.66]) {
          addPart(new THREE.BoxGeometry(w, 0.03, h), this.mats.woodLight, 0, sy, 0);
          for (let j = 0; j < 4; j++) {
            const jz = -h / 2 + 0.18 + (j * (h - 0.36)) / 3;
            addPart(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 12), new THREE.MeshStandardMaterial({ color: jarCols[(j + Math.round(sy * 3)) % jarCols.length], roughness: 0.3 }), 0, sy + 0.09, jz);
          }
        }
        break;
      }

      case 'kitchen_sink': {
        addPart(new THREE.BoxGeometry(w, 0.86, h), this.mats.woodLight, 0, 0.43, 0);
        addPart(this._roundedBoxGeo(w + 0.03, 0.04, h + 0.02, 0.02, 0.008), this.mats.granite, 0, 0.88, 0);
        addPart(new THREE.BoxGeometry(0.38, 0.02, 0.52), this.mats.chrome, 0.02, 0.905, -0.15);
        const faucet = this._curvedTube([[0.22, 0.90, -0.15], [0.22, 1.18, -0.15], [0.12, 1.26, -0.15], [0.06, 1.14, -0.15]], 0.013, 8, 16);
        addPart(faucet, this.mats.chrome, 0, 0, 0);
        break;
      }

      case 'kitchen_island': {
        // Ilha Central Gourmet: rodapé recuado + gabinete ripado + tampo granito + cuba pia + cooktop 4 bocas + panela + coifa suspensa
        addPart(new THREE.BoxGeometry(w - 0.12, 0.12, h - 0.12), this.mats.steelDark, 0, 0.06, 0);
        addPart(this._roundedBoxGeo(w - 0.02, 0.74, h - 0.02, 0.02, 0.008), this.mats.woodWarm, 0, 0.49, 0);
        // Frentes de gavetas + puxadores em latão
        for (let i = 0; i < 3; i++) {
          const gz = -h * 0.30 + i * (h * 0.30);
          addPart(this._roundedBoxGeo(0.022, 0.28, h * 0.26, 0.01, 0.005), this.mats.woodLight, -w / 2 - 0.005, 0.62, gz);
          addPart(new THREE.BoxGeometry(0.018, 0.02, 0.16), this.mats.brass, -w / 2 - 0.018, 0.70, gz);
        }
        // Tampo chanfrado de granito escuro
        addPart(this._roundedBoxGeo(w + 0.05, 0.05, h + 0.04, 0.025, 0.01), this.mats.granite, 0, 0.885, 0);
        // Metade Norte (-Z): Cuba Inox + Torneira Gourmet Pescoço de Ganso
        const sinkZ = -h * 0.24;
        addPart(new THREE.BoxGeometry(0.42, 0.025, 0.54), this.mats.chrome, 0.02, 0.91, sinkZ);
        addPart(new THREE.BoxGeometry(0.36, 0.015, 0.48), this.mats.steelDark, 0.02, 0.916, sinkZ);
        const islFaucet = this._curvedTube([[0.22, 0.91, sinkZ], [0.22, 1.22, sinkZ], [0.10, 1.30, sinkZ], [0.03, 1.17, sinkZ]], 0.013, 8, 16);
        addPart(islFaucet, this.mats.chrome, 0, 0, 0);
        // Metade Sul (+Z): Cooktop Indução 4 Bocas + Panela Inox
        const cookZ = h * 0.24;
        addPart(this._roundedBoxGeo(0.54, 0.018, 0.66, 0.015, 0.005), this.mats.steelDark, 0, 0.914, cookZ);
        for (const [bx, bz] of [[-0.13, -0.15], [0.13, -0.15], [-0.13, 0.15], [0.13, 0.15]]) {
          addPart(new THREE.CylinderGeometry(0.07, 0.07, 0.006, 18), this.mats.chrome, bx, 0.925, cookZ + bz);
        }
        addPart(new THREE.CylinderGeometry(0.10, 0.09, 0.10, 18), this.mats.chrome, -0.13, 0.98, cookZ - 0.15);
        // Coifa de Ilha Suspensa no teto acima do Cooktop (quando telhado visível)
        if (!this.cutaway) {
          addPart(new THREE.BoxGeometry(0.68, 0.07, 0.80), this.mats.chrome, 0, 2.02, cookZ);
          addPart(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 16), this.mats.chrome, 0, 2.46, cookZ);
        }
        break;
      }

      case 'oven_tower': {
        // Torre Quente com Forno Elétrico + Micro-ondas embutidos (frente p/ -X)
        addPart(new THREE.BoxGeometry(w, 2.08, h), this.mats.woodWarm, 0, 1.04, 0);
        addPart(new THREE.BoxGeometry(0.03, 0.56, h - 0.08), this.mats.steelDark, -w / 2 - 0.005, 0.86, 0);
        addPart(new THREE.CylinderGeometry(0.012, 0.012, h - 0.16, 10), this.mats.chrome, -w / 2 - 0.03, 1.08, 0, Math.PI / 2, 0, 0);
        addPart(new THREE.BoxGeometry(0.03, 0.36, h - 0.10), this.mats.steelDark, -w / 2 - 0.005, 1.40, 0);
        addPart(new THREE.BoxGeometry(0.02, 0.015, 0.24), this.mats.chrome, -w / 2 - 0.02, 1.40, h * 0.25);
        break;
      }

      case 'stove': {
        addPart(new THREE.BoxGeometry(w, 0.86, h), this.mats.woodLight, 0, 0.43, 0);
        addPart(this._roundedBoxGeo(w + 0.02, 0.04, h, 0.02, 0.008), this.mats.granite, 0, 0.88, 0);
        addPart(new THREE.BoxGeometry(0.50, 0.02, 0.62), this.mats.steelDark, 0, 0.905, 0);
        for (const [bx, bz] of [[-0.12, -0.14], [0.12, -0.14], [-0.12, 0.14], [0.12, 0.14]]) {
          addPart(new THREE.CylinderGeometry(0.065, 0.065, 0.015, 16), this.mats.steelFrame, bx, 0.92, bz);
        }
        break;
      }

      case 'fridge': {
        const inox = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 });
        addPart(this._roundedBoxGeo(w, 1.85, h, 0.03, 0.012), inox, 0, 0.925, 0);
        addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 10), this.mats.chrome, -w / 2 - 0.012, 1.15, -0.10);
        addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 10), this.mats.chrome, -w / 2 - 0.012, 1.15, 0.10);
        break;
      }

      case 'island':
        addPart(new THREE.BoxGeometry(w, 0.86, h), this.mats.woodWarm, 0, 0.43, 0);
        addPart(this._roundedBoxGeo(w + 0.06, 0.05, h + 0.04, 0.025, 0.01), this.mats.granite, 0, 0.885, 0);
        break;

      case 'stool':
        addPart(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 18), this.mats.woodWarm, 0, 0.73, 0);
        addPart(new THREE.CylinderGeometry(0.02, 0.02, 0.70, 10), this.mats.steelDark, 0, 0.35, 0);
        addPart(new THREE.CylinderGeometry(0.15, 0.16, 0.02, 18), this.mats.steelDark, 0, 0.01, 0);
        break;

      case 'toilet': {
        // Bacia cerâmica torneada (LatheGeometry) + assento ovalado + caixa acoplada arredondada
        const bowlGeo = this._latheGeo([[0.09, 0], [0.12, 0.15], [0.18, 0.34], [0.17, 0.39], [0.11, 0.35], [0.06, 0.16]], 20);
        addPart(bowlGeo, this.mats.ceramic, 0, 0, 0.06);
        addPart(this._roundedBoxGeo(0.36, 0.38, 0.17, 0.04, 0.015), this.mats.ceramic, 0, 0.56, -h / 2 + 0.11);
        addPart(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 20), this.mats.ceramic, 0, 0.405, 0.06);
        break;
      }

      case 'vanity': {
        // Gabinete suspenso + tampo de pedra + cuba esculpida + torneira curva + espelho retroiluminado
        addPart(this._roundedBoxGeo(w, 0.40, h, 0.025, 0.01), this.mats.woodLight, 0, 0.61, 0);
        addPart(this._roundedBoxGeo(w + 0.02, 0.035, h + 0.02, 0.02, 0.008), this.mats.ceramic, 0, 0.825, 0);
        const basin = this._latheGeo([[0.11, 0], [0.14, 0.04], [0.20, 0.12], [0.18, 0.12], [0.12, 0.05], [0, 0.03]], 20);
        addPart(basin, this.mats.ceramic, 0.02, 0.84, 0);
        const tap = this._curvedTube([[-0.14, 0.84, 0], [-0.14, 1.04, 0], [-0.05, 1.06, 0], [-0.01, 0.97, 0]], 0.010, 8, 12);
        addPart(tap, this.mats.chrome, 0, 0, 0);
        addPart(this._roundedBoxGeo(0.03, 0.92, h - 0.08, 0.08, 0.008), new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.90, roughness: 0.08 }), -w / 2 + 0.03, 1.46, 0);
        if (h >= 1.10) {
          addPart(new THREE.BoxGeometry(0.015, 0.86, h - 0.14), this.mats.ledWarm, -w / 2 + 0.01, 1.46, 0);
        }
        break;
      }

      case 'shower': {
        addPart(new THREE.BoxGeometry(w, 0.04, h), this.mats.tileFloor, 0, 0.02, 0);
        addPart(new THREE.BoxGeometry(0.022, 2.08, h), this.mats.glass, w / 2 - 0.02, 1.04, 0);
        addPart(new THREE.BoxGeometry(0.025, 0.40, 0.025), this.mats.chrome, w / 2 - 0.02, 1.05, -h * 0.25);
        // Braço de chuveiro parede + ducha quadrada cromada
        addPart(new THREE.BoxGeometry(0.32, 0.022, 0.022), this.mats.chrome, -w / 2 + 0.18, 2.18, 0);
        addPart(new THREE.BoxGeometry(0.24, 0.02, 0.24), this.mats.chrome, -w / 2 + 0.34, 2.15, 0);
        break;
      }

      case 'console_table': {
        // Aparador elegante da Recepção: tampo madeira + gaveta flutuante + estrutura esguia aço preto + vaso + espelho redondo
        addPart(this._roundedBoxGeo(w, 0.04, h, 0.025, 0.01), this.mats.woodWarm, 0, 0.78, 0);
        addPart(this._roundedBoxGeo(w - 0.08, 0.11, h - 0.04, 0.02, 0.008), this.mats.woodLight, 0, 0.70, 0);
        for (const lx of [-w / 2 + 0.05, w / 2 - 0.05]) {
          for (const lz of [-h / 2 + 0.03, h / 2 - 0.03]) {
            addPart(new THREE.BoxGeometry(0.024, 0.65, 0.024), this.mats.steelDark, lx, 0.325, lz);
          }
          addPart(new THREE.BoxGeometry(0.022, 0.022, h - 0.04), this.mats.steelDark, lx, 0.06, 0);
        }
        const recVase = this._latheGeo([[0.035, 0], [0.065, 0.08], [0.075, 0.18], [0.04, 0.26], [0.048, 0.28], [0.032, 0.26]], 18);
        addPart(recVase, this.mats.ceramic, -w * 0.28, 0.80, 0);
        addPart(this._roundedBoxGeo(0.24, 0.025, 0.16, 0.02, 0.005), this.mats.steelDark, w * 0.26, 0.812, 0);
        // Espelho circular emoldurado no painel central voltado à entrada
        const mirRing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.022, 28), this.mats.steelDark);
        mirRing.rotation.x = Math.PI / 2;
        mirRing.position.set(0, 1.48, -h / 2 - 0.02);
        grp.add(mirRing);
        const mirGlass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.33, 0.33, 0.026, 28),
          new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.90, roughness: 0.08 })
        );
        mirGlass.rotation.x = Math.PI / 2;
        mirGlass.position.set(0, 1.48, -h / 2 - 0.015);
        grp.add(mirGlass);
        break;
      }

      case 'plant': {
        // Vaso cerâmico torneado + folhagens tropicais orgânicas
        const pot = this._latheGeo([[0.10, 0], [0.17, 0.24], [0.19, 0.36], [0.16, 0.36], [0.14, 0.24], [0, 0.08]], 18);
        addPart(pot, new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 }), 0, 0, 0);
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI * 2) / 6;
          const frond = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), i % 2 === 0 ? this.mats.foliage1 : this.mats.foliage2);
          frond.scale.set(0.75, 1.55, 0.55);
          frond.position.set(Math.sin(ang) * 0.10, 0.52 + (i % 2) * 0.06, Math.cos(ang) * 0.10);
          frond.rotation.set(Math.cos(ang) * 0.45, ang, -Math.sin(ang) * 0.45);
          frond.castShadow = true;
          grp.add(frond);
        }
        break;
      }

      case 'l_desk': {
        // Mesa em L: 2 tampos (principal 1,60×0,60 + retorno 0,60×0,60) + pernas + gaveteiro + monitor + teclado
        const armW = 0.60;
        const armD = 0.60;
        const topH = 0.74;
        // Tampo principal (faixa ao longo de X na parte de trás)
        addPart(this._roundedBoxGeo(w, 0.045, armD, 0.02, 0.008), this.mats.woodLight, 0, topH, -h / 2 + armD / 2);
        // Tampo de retorno (faixa ao longo de Y na lateral esquerda)
        addPart(this._roundedBoxGeo(armW, 0.045, h - armD, 0.02, 0.008), this.mats.woodLight, -w / 2 + armW / 2, topH, armD / 2 + (h - armD) / 2);
        // Saia de Continuous (perfil desteel sob o tampo)
        addPart(new THREE.BoxGeometry(w - 0.06, 0.05, 0.03), this.mats.steelDark, 0, topH - 0.05, -h / 2 + armD - 0.015);
        addPart(new THREE.BoxGeometry(0.03, 0.05, h - armD - 0.06), this.mats.steelDark, -w / 2 + armW - 0.015, topH - 0.05, armD / 2 + (h - armD) / 2);
        // Gaveteiro de 3 gavetas sob o tampo principal
        addPart(this._roundedBoxGeo(0.42, 0.58, 0.55, 0.015, 0.006), this.mats.woodWarm, w / 2 - 0.30, 0.42, -h / 2 + armD / 2);
        for (let dIdx = 0; dIdx < 3; dIdx++) {
          addPart(new THREE.BoxGeometry(0.014, 0.02, 0.16), this.mats.chrome, w / 2 - 0.09, 0.22 + dIdx * 0.19, -h / 2 + armD / 2);
        }
        // Pernas em A dos dois tampos
        for (const px of [-w / 2 + 0.08, w / 2 - 0.08]) {
          addPart(new THREE.CylinderGeometry(0.024, 0.016, topH - 0.03, 10), this.mats.steelDark, px, (topH - 0.03) / 2, -h / 2 + 0.08);
          addPart(new THREE.CylinderGeometry(0.024, 0.016, topH - 0.03, 10), this.mats.steelDark, px, (topH - 0.03) / 2, -h / 2 + armD - 0.08);
        }
        for (const pz of [armD + 0.06, h / 2 - 0.08]) {
          addPart(new THREE.CylinderGeometry(0.024, 0.016, topH - 0.03, 10), this.mats.steelDark, -w / 2 + 0.08, (topH - 0.03) / 2, pz);
        }
        // Monitor + pé + teclado (na diagonal do L)
        addPart(new THREE.BoxGeometry(0.035, 0.22, 0.22), this.mats.steelDark, 0.02, topH + 0.13, -h / 2 + 0.30);
        addPart(this._roundedBoxGeo(0.58, 0.34, 0.035, 0.015, 0.006), this.mats.steelDark, 0.02, topH + 0.36, -h / 2 + 0.24, -0.10, 0, 0);
        addPart(this._roundedBoxGeo(0.53, 0.30, 0.012, 0.01, 0.004), new THREE.MeshStandardMaterial({ color: 0x1b2836, roughness: 0.25, metalness: 0.2 }), 0.02, topH + 0.36, -h / 2 + 0.223, -0.10, 0, 0);
        addPart(this._roundedBoxGeo(0.40, 0.015, 0.14, 0.006, 0.003), this.mats.steelDark, 0.02, topH + 0.032, -h / 2 + 0.52);
        break;
      }

      case 'server_rack': {
        // Rack 19\" de 42U: 4 postes + 4 servers + NAS + patch panel + PDU + LEDs acesos
        const rackH = 2.02;
        const postT = 0.05;
        const rackMat = this.mats.steelDark;
        // 4 postes verticais
        for (const px of [-w / 2 + postT / 2, w / 2 - postT / 2]) {
          for (const pz of [-h / 2 + postT / 2, h / 2 - postT / 2]) {
            addPart(new THREE.BoxGeometry(postT, rackH, postT), rackMat, px, rackH / 2, pz);
          }
        }
        // Laterais em chapa perfurada
        addPart(new THREE.BoxGeometry(0.012, rackH - 0.12, h - 0.12), rackMat, -w / 2 + 0.006, rackH / 2, 0);
        addPart(new THREE.BoxGeometry(0.012, rackH - 0.12, h - 0.12), rackMat, w / 2 - 0.006, rackH / 2, 0);
        // Teto e base
        addPart(new THREE.BoxGeometry(w, 0.03, h), rackMat, 0, rackH - 0.015, 0);
        addPart(new THREE.BoxGeometry(w, 0.03, h), rackMat, 0, 0.015, 0);
        // 4 servers 2U + 1 NAS 4U + patch panel
        const units = [
          { y: 0.30, ht: 0.09 },
          { y: 0.46, ht: 0.09 },
          { y: 0.62, ht: 0.09 },
          { y: 0.86, ht: 0.18 },
          { y: 1.10, ht: 0.09 },
        ];
        for (const u of units) {
          addPart(new THREE.BoxGeometry(w - 0.06, u.ht, h - 0.10), new THREE.MeshStandardMaterial({ color: 0x2f3a45, roughness: 0.42, metalness: 0.5 }), 0, u.y, 0);
          addPart(new THREE.BoxGeometry(0.012, u.ht - 0.02, h - 0.14), new THREE.MeshStandardMaterial({ color: 0x121a22, roughness: 0.6 }), w / 2 - 0.03, u.y, 0);
          for (let li = 0; li < 3; li++) {
            const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshStandardMaterial({ color: li === 0 ? 0x22c55e : 0x38bdf8, emissive: li === 0 ? 0x22c55e : 0x38bdf8, emissiveIntensity: 1.8 }));
            led.position.set(w / 2 - 0.02, u.y + u.ht / 2 - 0.03, -h / 2 + 0.12 + li * 0.05);
            grp.add(led);
          }
        }
        // Patch panel com 12 portas
        addPart(new THREE.BoxGeometry(w - 0.06, 0.045, h - 0.12), new THREE.MeshStandardMaterial({ color: 0x1a222b, roughness: 0.55 }), 0, 1.30, 0);
        for (let pi = 0; pi < 12; pi++) {
          addPart(new THREE.BoxGeometry(0.008, 0.018, 0.014), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }), w / 2 - 0.025, 1.30, -h / 2 + 0.10 + (pi % 6) * 0.045);
        }
        // PDU vertical com tomadas
        addPart(new THREE.BoxGeometry(0.05, rackH - 0.30, 0.06), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }), w / 2 - 0.09, rackH / 2, h / 2 - 0.10);
        // Cabos de patch na frente
        for (let ci = 0; ci < 5; ci++) {
          const cab = this._curvedTube(
            [
              [w / 2 - 0.03, 1.30, -h / 2 + 0.12 + ci * 0.05],
              [w / 2 + 0.01, 1.24 - ci * 0.03, -h / 2 + 0.14 + ci * 0.05],
              [w / 2 + 0.01, 0.95 + ci * 0.04, -h / 2 + 0.20 + ci * 0.05],
            ],
            0.006, 8, 10
          );
          addPart(cab, new THREE.MeshStandardMaterial({ color: [0x22c55e, 0x0284c7, 0xf59e0b, 0xdc2626, 0x94a3b8][ci], roughness: 0.55 }), 0, 0, 0);
        }
        break;
      }

      case 'ti_bench': {
        // Bancada de TI: tampo 0,90 m + pernas + gavetas + monitor + kit de bancada
        const benchH = 0.90;
        addPart(this._roundedBoxGeo(w, 0.05, h, 0.02, 0.008), this.mats.woodLight, 0, benchH, 0);
        addPart(this._roundedBoxGeo(w - 0.04, 0.012, h - 0.04, 0.01, 0.004), new THREE.MeshStandardMaterial({ color: 0x2f4858, roughness: 0.72 }), 0, benchH + 0.03, 0);
        for (const px of [-w / 2 + 0.06, w / 2 - 0.06]) {
          for (const pz of [-h / 2 + 0.06, h / 2 - 0.06]) {
            addPart(new THREE.CylinderGeometry(0.022, 0.016, benchH - 0.03, 10), this.mats.steelDark, px, (benchH - 0.03) / 2, pz);
          }
        }
        addPart(new THREE.BoxGeometry(w - 0.10, 0.03, 0.03), this.mats.steelDark, 0, 0.20, -h / 2 + 0.06);
        // Gaveteiro lateral
        addPart(this._roundedBoxGeo(0.38, 0.52, h - 0.10, 0.012, 0.005), this.mats.steelFrame, w / 2 - 0.24, 0.44, 0);
        for (let dIdx = 0; dIdx < 2; dIdx++) {
          addPart(new THREE.BoxGeometry(0.012, 0.018, 0.14), this.mats.chrome, w / 2 - 0.44, 0.32 + dIdx * 0.24, 0);
        }
        // Monitor de bancada
        addPart(new THREE.BoxGeometry(0.03, 0.16, 0.20), this.mats.steelDark, -w / 2 + 0.20, benchH + 0.10, 0);
        addPart(this._roundedBoxGeo(0.50, 0.30, 0.03, 0.012, 0.005), this.mats.steelDark, -w / 2 + 0.20, benchH + 0.30, 0, 0, 0.32, 0);
        // Ferro de solda + multimímetro + caixa de partes
        addPart(new THREE.CylinderGeometry(0.012, 0.010, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }), -w / 2 + 0.12, benchH + 0.10, -h / 2 + 0.14);
        addPart(this._roundedBoxGeo(0.11, 0.05, 0.16, 0.008, 0.004), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 }), w / 2 - 0.14, benchH + 0.06, h / 2 - 0.16);
        addPart(new THREE.BoxGeometry(0.20, 0.09, 0.14), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }), -w / 2 + 0.16, benchH + 0.07, h / 2 - 0.16);
        break;
      }

      default:
        addPart(this._roundedBoxGeo(w, 0.70, h, 0.03, 0.01), this.mats.woodLight, 0, 0.35, 0);
    }

    if (grp.children.length && item.kind !== 'rug') {
      this._registerPick(grp.children[0], 'Móvel / Equip.', item.label, `${item.w.toFixed(2).replace('.', ',')} × ${item.h.toFixed(2).replace('.', ',')} m`);
    }
  }

  _buildOrganicTree(parent, lx, ly, scale) {
    const grp = new THREE.Group();
    const p = this._pt(lx, ly, 0);
    grp.position.set(p[0], p[1], p[2]);
    grp.scale.setScalar(scale);
    parent.add(grp);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 2.0, 12), this.mats.bark);
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    grp.add(trunk);

    const blobs = [
      [0, 2.55, 0, 0.92, this.mats.foliage1],
      [-0.55, 2.25, 0.38, 0.68, this.mats.foliage2],
      [0.58, 2.30, -0.32, 0.72, this.mats.foliage2],
      [0.15, 2.95, 0.25, 0.62, this.mats.foliage2],
      [-0.25, 2.40, -0.52, 0.64, this.mats.foliage1],
    ];
    for (const [bx, by, bz, r, mat] of blobs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      m.position.set(bx, by, bz);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
    }
  }

  _buildCar(parent, lx, ly, baseY, colorHex) {
    const grp = new THREE.Group();
    const p = this._pt(lx, ly, baseY);
    grp.position.set(p[0], p[1], p[2]);
    parent.add(grp);

    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.78, roughness: 0.20 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

    // Perfil lateral aerodinâmico extrudado (capô inclinado, para-brisa, teto curvo e traseira fastback)
    const carShape = new THREE.Shape();
    carShape.moveTo(-2.12, 0.20);
    carShape.lineTo(2.12, 0.20);
    carShape.lineTo(2.15, 0.56);
    carShape.quadraticCurveTo(2.08, 0.74, 1.38, 0.78);
    carShape.lineTo(0.68, 1.24);
    carShape.quadraticCurveTo(0.0, 1.30, -0.82, 1.23);
    carShape.lineTo(-1.72, 0.84);
    carShape.quadraticCurveTo(-2.14, 0.76, -2.14, 0.35);
    carShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(carShape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 10,
    });
    bodyGeo.rotateY(-Math.PI / 2);
    bodyGeo.translate(0.86, 0, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    grp.add(bodyMesh);

    // Banda de vidro lateral e para-brisa inclinado
    const winShape = new THREE.Shape();
    winShape.moveTo(-1.42, 0.82);
    winShape.lineTo(-0.78, 1.18);
    winShape.lineTo(0.62, 1.19);
    winShape.lineTo(1.26, 0.82);
    winShape.closePath();
    const winGeo = new THREE.ExtrudeGeometry(winShape, { depth: 1.78, bevelEnabled: false });
    winGeo.rotateY(-Math.PI / 2);
    winGeo.translate(0.89, 0, 0);
    const glassBand = new THREE.Mesh(winGeo, this.mats.glass);
    grp.add(glassBand);

    // 4 rodas cilíndricas com aro de liga
    for (const [wx, wz] of [[-0.86, -1.32], [0.86, -1.32], [-0.86, 1.32], [0.86, 1.32]]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.32, wz);
      tire.castShadow = true;
      grp.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.23, 14), this.mats.chrome);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.32, wz);
      grp.add(rim);
    }

    // Faróis dianteiros LED (+Z) e lanternas traseiras (-Z)
    for (const fx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(this._roundedBoxGeo(0.28, 0.11, 0.05, 0.02, 0.008), this.mats.ledWarm);
      hl.position.set(fx, 0.54, 2.16);
      grp.add(hl);
      const tl = new THREE.Mesh(this._roundedBoxGeo(0.30, 0.09, 0.05, 0.02, 0.008), new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d }));
      tl.position.set(fx, 0.64, -2.14);
      grp.add(tl);
    }
  }

  _buildWaterTowerAndHydraulics(parent, L, hx, hy) {
    const wt = L.WATER_TOWER;
    const tx = wt.x;
    const ty = wt.y;
    const towerH = 4.10;

    // 4 sapatas + 4 pilares metálicos da Torre nos fundos + plataforma
    for (const dx of [-0.65, 0.65]) {
      for (const dy of [-0.65, 0.65]) {
        this._addBox(parent, 0.45, 0.14, 0.45, tx + dx, ty + dy, -0.05, this.mats.concrete);
        this._addBox(parent, 0.10, towerH, 0.10, tx + dx, ty + dy, 0, this.mats.steelDark);
      }
    }
    this._addBox(parent, 1.55, 0.08, 1.55, tx, ty, towerH, this.mats.steelDark);
    this._addBox(parent, 1.35, 0.06, 0.06, tx, ty - 0.65, 2.1, this.mats.steelDark);
    this._addBox(parent, 1.35, 0.06, 0.06, tx, ty + 0.65, 2.1, this.mats.steelDark);

    // Caixa d'Água 2.000 L azul (cilindro + tampa)
    const tankPos = this._pt(tx, ty, towerH + 0.08 + 0.62);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.66, 1.24, 24), this.mats.tankBlue);
    tank.position.set(tankPos[0], tankPos[1], tankPos[2]);
    tank.castShadow = true;
    parent.add(tank);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 0.10, 24), this.mats.tankBlue);
    lid.position.set(tankPos[0], tankPos[1] + 0.66, tankPos[2]);
    lid.castShadow = true;
    parent.add(lid);

    // Tubo de descida (Barrilete Ø32mm) + distribuição lateral + espera Lavanderia no Fundão (y = 2,00 m)
    this._addBox(parent, 0.06, towerH - 0.10, 0.06, tx, ty + 0.45, 0.10, this.mats.pipeBlue);
    this._addBox(parent, 0.05, 0.05, 1.15, tx, hy - 0.25, 0.15, this.mats.pipeBlue);
    this._addBox(parent, 8.15, 0.05, 0.05, hx + 4.19, hy - 0.25, 0.15, this.mats.pipeBlue);

    if (L.LAUNDRY_STUB) {
      const lnd = L.LAUNDRY_STUB;
      // Tubo espera água fria Ø25 e esgoto Ø100 emergindo no fundão para lavanderia futura
      this._addBox(parent, 0.05, 0.05, ty - lnd.y, lnd.x, (ty + lnd.y) / 2, 0.08, this.mats.pipeBlue);
      this._addBox(parent, 3.55, 0.05, 0.05, (tx + lnd.x) / 2, ty, 0.08, this.mats.pipeBlue);
      this._addBox(parent, 0.07, 0.55, 0.07, lnd.x, lnd.y, 0.02, this.mats.pipeBlue);
      this._addBox(parent, 0.11, 0.42, 0.11, lnd.x + 0.35, lnd.y, 0.02, this.mats.pipeSewage);
    }

    // Caixas de Inspeção, Caixa de Gordura e Fossa/Sumidouro na FRENTE do lote
    const pl = this.layout.plumbing;
    if (pl.greaseTrap) {
      const cgPos = this._pt(hx + pl.greaseTrap.x, hy + pl.greaseTrap.y, 0.03);
      const cg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), this.mats.concrete);
      cg.position.set(cgPos[0], cgPos[1], cgPos[2]);
      parent.add(cg);
    }
    for (const ci of pl.inspectionBoxes || []) {
      this._addBox(parent, 0.40, 0.06, 0.40, hx + ci.x, hy + ci.y, 0, this.mats.concrete);
    }
    const sep = L.SEPTIC;
    this._addBox(parent, sep.x1 - sep.x0, 0.08, sep.y1 - sep.y0, (sep.x0 + sep.x1) / 2, (sep.y0 + sep.y1) / 2, 0.006, this.mats.concrete);
  }

  // Revestimento integral em Drywall interno tampando todo aço corrugado por dentro dos 2 containers e na Sala
  _buildInteriorDrywallLining(g, C, b, hx, hy, elev, intTop, contTop, ops) {
    const t = 0.025; // 2,5 cm chapa + montante leve interno
    const m = this.mats.drywallInt;
    const filterSpan = (list, yA, yB) => list.filter((op) => op.e > yA && op.s < yB);

    // Container Esquerdo (face interna: x=0.10..2.34, y=0.10..12.09)
    this._addWallWithOpenings(g, 'y', hx + 0.10 + t / 2, hy + 0.10, hy + 12.09, elev, intTop, t, ops.leftOutOps, m, false);
    this._addWallWithOpenings(g, 'y', hx + 2.34 - t / 2, hy + 0.10, hy + 12.09, elev, intTop, t, ops.leftInOps, m, false);
    this._addWallWithOpenings(g, 'x', hy + 0.10 + t / 2, hx + 0.125, hx + 2.315, elev, intTop, t, ops.leftBackOps, m, false);
    this._addWallWithOpenings(g, 'x', hy + 12.09 - t / 2, hx + 0.125, hx + 2.315, elev, intTop, t, ops.leftFrontOps, m, false);

    // Container Direito (face interna: x=6.04..8.28, y=0.10..12.09)
    this._addWallWithOpenings(g, 'y', hx + 6.04 + t / 2, hy + 0.10, hy + 12.09, elev, intTop, t, ops.rightInOps, m, false);
    this._addWallWithOpenings(g, 'y', hx + 8.28 - t / 2, hy + 0.10, hy + 12.09, elev, intTop, t, ops.rightOutOps, m, false);
    this._addWallWithOpenings(g, 'x', hy + 0.10 + t / 2, hx + 6.065, hx + 8.255, elev, intTop, t, ops.rightBackOps, m, false);
    this._addWallWithOpenings(g, 'x', hy + 12.09 - t / 2, hx + 6.065, hx + 8.255, elev, intTop, t, ops.rightFrontOps, m, false);

    // Flancos internos da Sala de Estar/TV (tampam a chapa externa dos containers dentro do vão central 5,00 × 3,50 m)
    const sy0 = hy + b.steelY0;
    const sy1 = hy + b.steelY1;
    this._addWallWithOpenings(g, 'y', hx + b.midX0 + t / 2, sy0, sy1, elev, intTop, t, filterSpan(ops.leftInOps, sy0, sy1), m, false);
    this._addWallWithOpenings(g, 'y', hx + b.midX1 - t / 2, sy0, sy1, elev, intTop, t, filterSpan(ops.rightInOps, sy0, sy1), m, false);

    // Forro de gesso do lado da SALA (face interna dos flancos do Steel Frame):
    // encosta nos montantes (nenhum perfil aparente), apoia no piso (elev) e respeita
    // os vãos de porta/passagem — as paredes que já têm vidro ficam sem gesso.
    const vaoEsq = { s: hy + b.steelY0 + 1.50, e: hy + b.steelY0 + 2.45, z0: 0, z1: 2.35, glass: false };
    const vaoDir = { s: hy + b.steelY0 + 1.30, e: hy + b.steelY0 + 2.45, z0: 0, z1: 2.35, glass: false };
    this._addWallWithOpenings(g, 'y', hx + b.midX0 + 0.075, sy0, sy1, elev, intTop, t, [vaoEsq], m, false);
    this._addWallWithOpenings(g, 'y', hx + b.midX1 - 0.075, sy0, sy1, elev, intTop, t, [vaoDir], m, false);

    // Conferência: o forro do SF encosta na face do montante (perfil 100% coberto)
    this.stats = Object.assign(this.stats || {}, {
      forroSF: {
        montanteEsq: [b.midX0 + 0.04 - 0.0225, b.midX0 + 0.04 + 0.0225],
        forroEsq: [b.midX0 + 0.075 - t / 2, b.midX0 + 0.075 + t / 2],
        montanteDir: [b.midX1 - 0.04 - 0.0225, b.midX1 - 0.04 + 0.0225],
        forroDir: [b.midX1 - 0.075 - t / 2, b.midX1 - 0.075 + t / 2],
        vaoEsq: [vaoEsq.s, vaoEsq.e],
        vaoDir: [vaoDir.s, vaoDir.e],
        apoiaNoPiso: true,
      },
    });

    // Forro de gesso liso no teto interno dos 2 containers (quando o telhado não estiver cortado)
    if (!this.cutaway) {
      this._addBox(g, 2.24, 0.03, 11.99, hx + 1.22, hy + 6.095, contTop - 0.09, m, false, true);
      this._addBox(g, 2.24, 0.03, 11.99, hx + 7.16, hy + 6.095, contTop - 0.09, m, false, true);
    }
  }

  // Tomadas Elétricas 3D visíveis na face do drywall (46 pontos ABNT NBR 5410)
  _buildElectricalOutlets3D(g, b, hx, hy, elev) {
    const outlets = (this.layout.electrical && this.layout.electrical.outlets) || [];
    for (const o of outlets) {
      let ox = o.x;
      let oy = o.y;
      let oz = elev + Math.min(2.15, o.heightM || 0.30);
      if (this.cutaway && oz > elev + 1.55) oz = elev + 1.52;
      let rotY = 0;

      // Posiciona face do espelho rente à parede/móvel correto
      if (o.roomId === 'recepcao') {
        oy = (b.recepY0 || b.steelY1) + 0.062;
        rotY = 0;
      } else if (o.roomId === 'deck') {
        oy = b.steelY1 + 0.008;
        rotY = 0;
      } else if (o.roomId === 'cozinha' && Math.abs(o.x - 7.16) < 0.15) {
        if ((o.heightM || 0) >= 1.9) {
          // Tomada suspensa da coifa sobre a ilha central
          ox = 7.16;
          oz = this.cutaway ? elev + 1.52 : elev + 2.05;
          rotY = -Math.PI / 2;
        } else {
          // Tomadas da Ilha Central montadas na lateral esquerda da ilha
          ox = 6.765;
          rotY = -Math.PI / 2;
        }
      } else if (o.roomId === 'banheiro_suite' && o.type === 'TUE') {
        ox = 0.132;
        rotY = Math.PI / 2;
      } else if (o.roomId === 'closet' && o.x < 1.80) {
        // Parede divisória superior do closet (entre closet e banheiro)
        const closetRoom = this.layout.rooms.find((r) => r.id === 'closet');
        oy = (closetRoom ? closetRoom.y0 : 6.69) + 0.048;
        rotY = 0;
      } else if (o.roomId === 'sala') {
        if (o.x < 3.0) { ox = 2.470; rotY = Math.PI / 2; }
        else { ox = 5.910; rotY = -Math.PI / 2; }
      } else if (o.x < 2.44) {
        // Container Esquerdo
        const r = this.layout.rooms.find((rm) => rm.id === o.roomId);
        if (r && Math.abs(o.y - r.y0) < 0.22 && r.y0 > 0.15) {
          oy = r.y0 + 0.048; rotY = 0;
        } else if (r && Math.abs(o.y - r.y1) < 0.24 && r.y1 < 12.05) {
          oy = r.y1 - 0.048; rotY = Math.PI;
        } else if (o.y < 0.26) {
          oy = 0.132; rotY = 0;
        } else if (o.y > 11.92) {
          oy = 12.058; rotY = Math.PI;
        } else if (o.x < 1.22) {
          ox = 0.132; rotY = Math.PI / 2;
        } else {
          ox = 2.308; rotY = -Math.PI / 2;
        }
      } else if (o.x >= 5.94) {
        // Container Direito
        const r = this.layout.rooms.find((rm) => rm.id === o.roomId);
        if (r && Math.abs(o.y - r.y0) < 0.22 && r.y0 > 0.15) {
          oy = r.y0 + 0.048; rotY = 0;
        } else if (r && Math.abs(o.y - r.y1) < 0.24 && r.y1 < 12.05) {
          oy = r.y1 - 0.048; rotY = Math.PI;
        } else if (o.y < 0.26) {
          oy = 0.132; rotY = 0;
        } else if (o.y > 11.92) {
          oy = 12.058; rotY = Math.PI;
        } else if (o.x < 7.16) {
          ox = 6.072; rotY = Math.PI / 2;
        } else {
          ox = 8.248; rotY = -Math.PI / 2;
        }
      }

      const grp = new THREE.Group();
      const pt = this._pt(hx + ox, hy + oy, oz);
      grp.position.set(pt[0], pt[1], pt[2]);
      grp.rotation.y = rotY;
      g.add(grp);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.128, 0.016), this.mats.outletWhite);
      grp.add(plate);
      this._registerPick(
        plate,
        `${o.type} · ${o.circuit}`,
        o.label,
        `${o.powerVA} VA · Altura ${((o.heightM || 0.30)).toFixed(2).replace('.', ',')} m · ${o.type === 'TUE' ? '220V Dedicado' : '127V'}`
      );
      const badgeMat = o.type === 'TUE' ? this.mats.outletRed : o.powerVA >= 600 ? this.mats.outletAmber : this.mats.outletBlue;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.019), badgeMat);
      strip.position.y = 0.053;
      grp.add(strip);
      const socket = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.050, 0.019), this.mats.steelDark);
      socket.position.y = -0.012;
      grp.add(socket);
    }
  }

  // Boneco silencioso de referência humana (1,75 m) na varanda para percepção imediata de escala
  _buildHumanScaleFigure(g, lx, ly, elev) {
    const grp = new THREE.Group();
    const p = this._pt(lx, ly, elev);
    grp.position.set(p[0], p[1], p[2]);
    g.add(grp);

    const m = this.mats.humanScaleMat;
    const addCyl = (rt, rb, h, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 12), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      grp.add(mesh);
    };
    addCyl(0.065, 0.050, 0.84, -0.09, 0.42, 0);
    addCyl(0.065, 0.050, 0.84, 0.09, 0.42, 0);
    addCyl(0.17, 0.135, 0.62, 0, 1.13, 0);
    addCyl(0.042, 0.034, 0.56, -0.22, 1.12, 0);
    addCyl(0.042, 0.034, 0.56, 0.22, 1.12, 0);
    addCyl(0.048, 0.052, 0.08, 0, 1.47, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), m);
    head.position.set(0, 1.63, 0);
    head.castShadow = true;
    grp.add(head);
  }

  // Conecta 2 pontos [lx, ly, z] em 3D com cilindro + joelho esférico na ponta
  _addPipeSeg(parent, p1, p2, radius, mat) {
    const a = new THREE.Vector3(...this._pt(p1[0], p1[1], p1[2]));
    const b = new THREE.Vector3(...this._pt(p2[0], p2[1], p2[2]));
    const diff = new THREE.Vector3().subVectors(b, a);
    const len = diff.length();
    if (len < 0.005) return;

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), mat);
    cyl.position.copy(a).add(b).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
    cyl.castShadow = true;
    parent.add(cyl);

    for (const pt of [a, b]) {
      const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 8, 8), mat);
      joint.position.copy(pt);
      parent.add(joint);
    }
  }

  // Vista exclusiva do corte hidráulico completo em 3D (Torre + Água Fria + Ilha + Fossa Frontal + Fundão + Ventilação + Pluvial)
  _buildFullPlumbing3D(g, C, L, b, hx, hy, elev) {
    // 1. Base de terreno escura sutil + lajes translúcidas da casa para contextualizar os encanamentos
    this._addBox(g, L.W, 0.06, L.L, L.W / 2, L.L / 2, -0.46, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 }), false, true);
    this._addBox(g, C.TOTAL_W, 0.03, C.CONTAINER_LEN, hx + C.TOTAL_W / 2, hy + C.CONTAINER_LEN / 2, elev - 0.02, this.mats.ghostMat, false, false);
    this._addBox(g, C.TOTAL_W, 0.03, C.DECK_LEN, hx + C.TOTAL_W / 2, hy + (b.deckY0 + b.deckY1) / 2, elev - 0.02, this.mats.ghostMat, false, false);

    // Contornos fantasma dos 2 containers e paredes hidráulicas
    const ghostWall = new THREE.MeshBasicMaterial({ color: 0x94a3b8, wireframe: true, transparent: true, opacity: 0.25 });
    this._addBox(g, 2.44, 2.90, 12.19, hx + 1.22, hy + 6.095, elev, ghostWall, false, false);
    this._addBox(g, 2.44, 2.90, 12.19, hx + 7.16, hy + 6.095, elev, ghostWall, false, false);
    this._addBox(g, 3.50, 2.90, 5.00, hx + 4.19, hy + (b.steelY0 + b.steelY1) / 2, elev, ghostWall, false, false);

    // Peças sanitárias translúcidas para leitura imediata dos pontos hidráulicos
    for (const item of this.furniture) {
      if (['toilet', 'vanity', 'shower', 'kitchen_island'].includes(item.kind)) {
        this._addBox(g, item.w, item.kind === 'shower' ? 2.0 : 0.85, item.h, hx + item.x + item.w / 2, hy + item.y + item.h / 2, elev + 0.02, this.mats.ghostMat, false, false);
      }
    }

    // 2. Torre Metálica + Caixa d'Água 2.000 L + Fossa Frontal + Espera Lavanderia
    const wt = L.WATER_TOWER;
    const tx = wt.x;
    const ty = wt.y;
    const towerH = 4.10;
    for (const dx of [-0.65, 0.65]) {
      for (const dy of [-0.65, 0.65]) {
        this._addBox(g, 0.09, towerH, 0.09, tx + dx, ty + dy, 0, this.mats.steelDark, false, false);
      }
    }
    this._addBox(g, 1.50, 0.07, 1.50, tx, ty, towerH, this.mats.steelDark, false, false);
    const tankPos = this._pt(tx, ty, towerH + 0.08 + 0.62);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.66, 1.24, 24), this.mats.tankBlue);
    tank.position.set(tankPos[0], tankPos[1], tankPos[2]);
    g.add(tank);
    this._registerPick(tank, 'Reservatório', "Caixa d'Água 2.000 L", 'Torre metálica H=4,50 m · Barrilete Ø32 mm');

    // Alimentação da Rua Ø25 (Hidrômetro frontal -> corredor direito -> topo da caixa d'água)
    this._addPipeSeg(g, [L.METER.x, L.METER.y, -0.20], [9.25, L.METER.y, -0.20], 0.020, this.mats.pipeSupply);
    this._addPipeSeg(g, [9.25, L.METER.y, -0.20], [9.25, ty, -0.20], 0.020, this.mats.pipeSupply);
    this._addPipeSeg(g, [9.25, ty, -0.20], [tx + 0.35, ty, -0.20], 0.020, this.mats.pipeSupply);
    this._addPipeSeg(g, [tx + 0.35, ty, -0.20], [tx + 0.35, ty, towerH + 1.32], 0.020, this.mats.pipeSupply);
    this._addPipeSeg(g, [tx + 0.35, ty, towerH + 1.32], [tx + 0.15, ty, towerH + 1.32], 0.020, this.mats.pipeSupply);

    // Barrilete Ø32 (saída da caixa + Registro Geral RG + divisão p/ esquerda e direita a z = 2.85 m)
    const zHigh = elev + 2.48; // 2.98 m (passeio hidráulico alto)
    this._addPipeSeg(g, [tx, ty + 0.45, towerH], [tx, ty + 0.45, zHigh], 0.028, this.mats.pipeBarrilete);
    this._addPipeSeg(g, [tx, ty + 0.45, zHigh], [tx, hy - 0.25, zHigh], 0.028, this.mats.pipeBarrilete);
    this._addPipeSeg(g, [hx + 0.14, hy - 0.25, zHigh], [hx + 8.24, hy - 0.25, zHigh], 0.022, this.mats.pipeCold);

    // Registros de gaveta (RG, R1, R2, R3, R4) em esferas/discos vermelhos destacados
    const addValve = (lx, ly, lz, lbl) => {
      const vp = this._pt(lx, ly, lz);
      const vm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 14), this.mats.valveRed);
      vm.position.set(vp[0], vp[1], vp[2]);
      vm.rotation.x = Math.PI / 2;
      g.add(vm);
      this._registerPick(vm, 'Registro Hidráulico', `Registro ${lbl}`, 'Registro de gaveta em metal p/ manutenção setorizada');
    };
    addValve(tx, hy - 0.85, zHigh, 'RG Geral'); // RG

    // Espera Lavanderia Fundão (R4 -> ponto y=2,0m)
    if (L.LAUNDRY_STUB) {
      const lnd = L.LAUNDRY_STUB;
      this._addPipeSeg(g, [tx, ty, 0.35], [lnd.x, ty, -0.18], 0.020, this.mats.pipeCold);
      this._addPipeSeg(g, [lnd.x, ty, -0.18], [lnd.x, lnd.y, -0.18], 0.020, this.mats.pipeCold);
      this._addPipeSeg(g, [lnd.x, lnd.y, -0.18], [lnd.x, lnd.y, 1.05], 0.020, this.mats.pipeCold);
      addValve(hx + 6.30, ty, 0.10, 'R4 Lavanderia Fundão'); // R4
    }

    // Ramais de Água Fria Ø25/Ø20 nos 2 containers + descidas verticais reais para chuveiros, vasos, pias e ILHA
    const rBanho = this.layout.rooms.find((r) => r.id === 'banheiro_visitas');
    const rDesp = this.layout.rooms.find((r) => r.id === 'despensa');
    const rCoz = this.layout.rooms.find((r) => r.id === 'cozinha');
    const yBoxMid = hy + (b.boxY0 + b.boxY1) / 2;
    const yWcMid = hy + (b.wcY0 + b.wcY1) / 2;
    const yLavMid = hy + (b.lavY0 + b.lavY1) / 2;
    const yRBMid = hy + (rBanho ? rBanho.y0 : 4.54);
    const yDespMid = hy + (rDesp ? (rDesp.y0 + rDesp.y1) / 2 : 7.0);
    const yIsland = hy + (rCoz ? rCoz.y0 + 1.45 : 9.35);

    // Coluna Esquerda (Banho Suíte + Varanda Esq)
    this._addPipeSeg(g, [hx + 0.14, hy - 0.25, zHigh], [hx + 0.14, hy + 12.40, zHigh], 0.020, this.mats.pipeCold);
    addValve(hx + 0.14, hy + b.boxY0 - 0.20, elev + 1.85, 'R1 Banho Suíte'); // R1
    // R1 -> Chuveiro Suíte, WC e bancada oposta (sobre forro) + Torneira Varanda
    this._addPipeSeg(g, [hx + 0.14, hy + b.boxY0 + 0.45, zHigh], [hx + 0.14, hy + b.boxY0 + 0.45, elev + 2.18], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 0.14, hy + b.boxY0 + 0.45, elev + 2.18], [hx + 0.42, hy + b.boxY0 + 0.45, elev + 2.18], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 0.14, yWcMid, zHigh], [hx + 0.14, yWcMid, elev + 0.35], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 0.14, hy + b.boxY0 + 0.12, zHigh], [hx + 2.28, hy + b.boxY0 + 0.12, zHigh], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 2.28, hy + b.boxY0 + 0.12, zHigh], [hx + 2.28, yLavMid, zHigh], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 2.28, yLavMid, zHigh], [hx + 2.28, yLavMid, elev + 0.65], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 0.14, hy + 12.40, zHigh], [hx + 0.14, hy + 12.40, elev + 0.65], 0.015, this.mats.pipeCold);

    // Coluna Direita (Banho Visitas + Despensa + Ilha Cozinha pelo piso + Varanda Dir)
    this._addPipeSeg(g, [hx + 8.24, hy - 0.25, zHigh], [hx + 8.24, hy + 12.40, zHigh], 0.020, this.mats.pipeCold);
    addValve(hx + 8.24, yRBMid - 0.20, elev + 1.85, 'R2 Banho Visitas'); // R2
    addValve(hx + 8.24, hy + (rCoz ? rCoz.y0 : 7.89) - 0.20, elev + 1.85, 'R3 Cozinha/Ilha'); // R3
    // Banho Visitas: Chuveiro, WC, Pia oposta
    this._addPipeSeg(g, [hx + 8.24, yRBMid + 0.85, zHigh], [hx + 8.24, yRBMid + 0.85, elev + 2.18], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 8.24, yRBMid + 0.40, zHigh], [hx + 6.26, yRBMid + 0.40, zHigh], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 6.26, yRBMid + 0.40, zHigh], [hx + 6.26, yRBMid + 0.40, elev + 0.65], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 8.24, yDespMid, zHigh], [hx + 8.24, yDespMid, elev + 1.15], 0.015, this.mats.pipeCold);
    // Ilha Cozinha: desce pela parede direita até sob o piso (elev - 0.10) e sobe dentro da ilha!
    this._addPipeSeg(g, [hx + 8.24, yIsland, zHigh], [hx + 8.24, yIsland, elev - 0.10], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 8.24, yIsland, elev - 0.10], [hx + 7.16, yIsland, elev - 0.10], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 7.16, yIsland, elev - 0.10], [hx + 7.16, yIsland, elev + 0.68], 0.015, this.mats.pipeCold);
    this._addPipeSeg(g, [hx + 8.24, hy + 12.40, zHigh], [hx + 8.24, hy + 12.40, elev + 0.65], 0.015, this.mats.pipeCold);

    // 3. Esgoto Primário Ø100 (marrom) & Secundário Ø50 (cinza) sob chassi (+0,32m -> caimento até Fossa -0,36m)
    const zSub = elev - 0.18;
    // Banho Suíte -> CI-1 -> travessa até CI-3
    this._addPipeSeg(g, [hx + 2.28, yLavMid, elev + 0.40], [hx + 2.28, yLavMid, zSub], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 2.28, yLavMid, zSub], [hx + 0.36, yLavMid, zSub], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 0.36, yBoxMid, elev], [hx + 0.36, yBoxMid, zSub], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 0.36, yWcMid, elev], [hx + 0.36, yWcMid, zSub], 0.052, this.mats.pipeSewage);
    this._addPipeSeg(g, [hx + 0.36, yBoxMid, zSub], [hx + 0.36, hy + 14.90, 0.08], 0.052, this.mats.pipeSewage);
    this._addPipeSeg(g, [hx + 0.36, hy + 14.90, 0.08], [hx + 8.68, hy + 15.10, -0.05], 0.052, this.mats.pipeSewage);

    // Espera Lavanderia Fundão -> CI-2 -> CG -> CI-3 -> Fossa Frontal
    if (L.LAUNDRY_STUB) {
      this._addPipeSeg(g, [L.LAUNDRY_STUB.x + 0.35, L.LAUNDRY_STUB.y, 0.25], [L.LAUNDRY_STUB.x + 0.35, L.LAUNDRY_STUB.y, -0.18], 0.052, this.mats.pipeSewage);
      this._addPipeSeg(g, [L.LAUNDRY_STUB.x + 0.35, L.LAUNDRY_STUB.y, -0.18], [hx + 8.68, hy - 1.20, 0.14], 0.052, this.mats.pipeSewage);
      this._addPipeSeg(g, [hx + 8.68, hy - 1.20, 0.14], [hx + 8.68, yRBMid + 0.90, 0.08], 0.052, this.mats.pipeSewage);
    }
    this._addPipeSeg(g, [hx + 6.26, yRBMid + 0.40, elev + 0.40], [hx + 7.80, yRBMid + 0.40, zSub], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 7.80, yRBMid + 0.40, elev], [hx + 8.68, yRBMid + 0.90, 0.08], 0.052, this.mats.pipeSewage);
    // Ilha Cozinha -> Caixa de Gordura (CG) -> CI-3
    this._addPipeSeg(g, [hx + 7.16, yIsland, elev + 0.45], [hx + 7.16, yIsland, zSub], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 7.16, yIsland, zSub], [hx + 8.68, yIsland, 0.04], 0.028, this.mats.pipeDrainSec);
    this._addPipeSeg(g, [hx + 8.68, yRBMid + 0.90, 0.08], [hx + 8.68, hy + 15.10, -0.05], 0.052, this.mats.pipeSewage);
    // Coletor tronco corredor direito até a Fossa na FRENTE (y = 44.8..48.2)
    const sep = L.SEPTIC;
    const sepMidX = (sep.x0 + sep.x1) / 2;
    this._addPipeSeg(g, [hx + 8.68, hy + 15.10, -0.05], [hx + 8.68, sep.y0, -0.32], 0.052, this.mats.pipeSewage);
    this._addPipeSeg(g, [hx + 8.68, sep.y0, -0.32], [sepMidX, sep.y0 + 0.60, -0.35], 0.052, this.mats.pipeSewage);

    // Caixas CI-1, CI-2, CI-3, Caixa de Gordura (CG) e Fossa Séptica + Filtro + Sumidouro
    for (const ci of (this.layout.plumbing.inspectionBoxes || [])) {
      const cim = this._addBox(g, 0.42, 0.36, 0.42, hx + ci.x, hy + ci.y, -0.18, this.mats.concrete);
      this._registerPick(cim, 'Esgoto NBR 8160', `Caixa de Inspeção ${ci.label}`, 'Desobstrução e mudança de direção Ø100 mm');
    }
    const cgm = this._addBox(g, 0.46, 0.42, 0.46, hx + 8.68, yIsland, -0.18, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
    this._registerPick(cgm, 'Esgoto Cozinha', 'Caixa de Gordura (CG)', 'Retenção de gorduras vinda da pia da Ilha Central');
    const sepm = this._addBox(g, sep.x1 - sep.x0, 0.55, sep.y1 - sep.y0, sepMidX, (sep.y0 + sep.y1) / 2, -0.42, new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 }));
    this._registerPick(sepm, 'Tratamento Frontal', 'Fossa 1.500 L + Filtro + Sumidouro', 'Próximo à rua para fácil limpeza pelo caminhão limpa-fossa');

    // 4. Colunas de Ventilação Ø50 (V1 & V2 em amarelo subindo até acima da cobertura)
    for (const vt of (this.layout.plumbing.vents || [])) {
      this._addPipeSeg(g, [hx + vt.x, hy + vt.y, zSub], [hx + vt.x, hy + vt.y, 3.85], 0.026, this.mats.pipeVent);
    }

    // 5. Drenagem Pluvial Ø100 (azul claro: calha frontal varanda + 2 descidas + coletor lateral até a rua)
    this._addPipeSeg(g, [hx, hy + b.deckY1 + 0.36, 2.95], [hx + C.TOTAL_W, hy + b.deckY1 + 0.36, 2.95], 0.045, this.mats.pipeStorm);
    this._addPipeSeg(g, [hx + 0.16, hy + b.deckY1 + 0.32, 2.95], [hx + 0.16, hy + b.deckY1 + 0.32, -0.15], 0.042, this.mats.pipeStorm);
    this._addPipeSeg(g, [hx + 0.16, hy + b.deckY1 + 0.32, -0.15], [hx + C.TOTAL_W - 0.16, hy + b.deckY1 + 0.32, -0.18], 0.042, this.mats.pipeStorm);
    this._addPipeSeg(g, [hx + C.TOTAL_W - 0.16, hy + b.deckY1 + 0.32, 2.95], [hx + C.TOTAL_W - 0.16, hy + b.deckY1 + 0.32, -0.18], 0.042, this.mats.pipeStorm);
    this._addPipeSeg(g, [hx + C.TOTAL_W - 0.16, hy + b.deckY1 + 0.32, -0.18], [9.35, L.L + 0.40, -0.28], 0.048, this.mats.pipeStorm);
  }

  // Vista exclusiva do corte elétrico completo em 3D (Padrão Rua -> QDC -> Eletrodutos C1..C11 -> 46 Tomadas & Pontos de Luz)
  _buildFullElectrical3D(g, C, L, b, hx, hy, elev) {
    // Base escura + laje fantasma + contornos dos 2 containers e vão central
    this._addBox(g, L.W, 0.06, L.L, L.W / 2, L.L / 2, -0.46, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 }), false, true);
    this._addBox(g, C.TOTAL_W, 0.03, C.CONTAINER_LEN, hx + C.TOTAL_W / 2, hy + C.CONTAINER_LEN / 2, elev - 0.02, this.mats.ghostMat, false, false);
    this._addBox(g, C.TOTAL_W, 0.03, C.DECK_LEN, hx + C.TOTAL_W / 2, hy + (b.deckY0 + b.deckY1) / 2, elev - 0.02, this.mats.ghostMat, false, false);

    const ghostWall = new THREE.MeshBasicMaterial({ color: 0x94a3b8, wireframe: true, transparent: true, opacity: 0.25 });
    this._addBox(g, 2.44, 2.90, 12.19, hx + 1.22, hy + 6.095, elev, ghostWall, false, false);
    this._addBox(g, 2.44, 2.90, 12.19, hx + 7.16, hy + 6.095, elev, ghostWall, false, false);
    this._addBox(g, 3.50, 2.90, 5.00, hx + 4.19, hy + (b.steelY0 + b.steelY1) / 2, elev, ghostWall, false, false);

    // Materiais coloridos por circuito NBR 5410
    const mEnt = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const mLight = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const mC3 = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
    const mC4 = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.35 });
    const mC5 = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
    const mC78 = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32 });
    const mC910 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35 });
    const mC11 = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.35 });

    // QDC & BEP em destaque
    const qdc = this.layout.electrical.panel;
    const qx = hx + b.midX0 + 0.055;
    const qy = hy + qdc.y;
    const qz = elev + 1.35;
    const qdcBox = this._addBox(g, 0.09, 0.50, 0.40, qx, qy, qz, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 }));
    this._registerPick(qdcBox, 'Elétrica NBR 5410', 'QDC 24 DIN (Quadro Geral)', 'Entrada 16 mm² · IDR 63A · DPS II · 12 Circuitos');
    const bepBox = this._addBox(g, 0.05, 0.16, 0.20, qx, qy - 0.35, elev + 0.35, this.mats.pipeSupply);
    this._registerPick(bepBox, 'Aterramento BEP', 'Equipotencialização Chassi', '3 hastes Copperweld 2,4m · Cabo Terra 16 mm²');

    // Entrada Padrão Rua (9.62, 49.00) -> PEAD enterrado -> QDC Sala
    const pm = L.POWER_METER;
    this._addPipeSeg(g, [pm.x, pm.y, 1.30], [pm.x, pm.y, -0.28], 0.028, mEnt);
    this._addPipeSeg(g, [pm.x, pm.y, -0.28], [9.15, pm.y, -0.28], 0.028, mEnt);
    this._addPipeSeg(g, [9.15, pm.y, -0.28], [9.15, qy, -0.28], 0.028, mEnt);
    this._addPipeSeg(g, [9.15, qy, -0.28], [qx, qy, -0.28], 0.028, mEnt);
    this._addPipeSeg(g, [qx, qy, -0.28], [qx, qy, qz], 0.028, mEnt);

    // Circuito C11 (Garagem + Portão + Carregador EV)
    this._addPipeSeg(g, [qx, qy, qz], [qx, qy, elev - 0.15], 0.020, mC11);
    this._addPipeSeg(g, [qx, qy, elev - 0.15], [L.GARAGE.x1 - 0.4, qy, -0.22], 0.020, mC11);
    this._addPipeSeg(g, [L.GARAGE.x1 - 0.4, qy, -0.22], [L.GARAGE.x1 - 0.4, L.GARAGE.y0 + 1.0, -0.22], 0.020, mC11);
    this._addPipeSeg(g, [L.GARAGE.x1 - 0.4, L.GARAGE.y0 + 1.0, -0.22], [L.GARAGE.x1 - 0.4, L.GARAGE.y0 + 1.0, 1.25], 0.020, mC11);
    this._addPipeSeg(g, [L.GARAGE.x1 - 0.4, L.GARAGE.y0 + 1.0, -0.22], [L.GATE.x1, L.L - 0.25, -0.22], 0.018, mC11);

    // Iluminação C1/C2 no forro (z = elev + 2.68) + luminárias
    const zCeil = elev + 2.68;
    this._addPipeSeg(g, [qx, qy, qz + 0.25], [qx, qy, zCeil], 0.018, mLight);
    for (const pt of (this.layout.electrical.lights || [])) {
      const lx = hx + pt.x;
      const ly = hy + pt.y;
      this._addPipeSeg(g, [qx, qy, zCeil], [lx, ly, zCeil], 0.013, mLight);
      const bulbPos = this._pt(lx, ly, zCeil - 0.04);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), this.mats.ledWarm);
      bulb.position.set(bulbPos[0], bulbPos[1], bulbPos[2]);
      g.add(bulb);
      this._registerPick(bulb, 'Iluminação LED', `Ponto de Luz (${pt.roomId})`, 'Circuito C1/C2 · Cabo 1,5/4,0 mm²');
    }

    // Troncos horizontais no forro para tomadas e TUEs + descidas individuais para cada tomada
    const zHigh = elev + 2.52;
    this._addPipeSeg(g, [qx, qy, qz + 0.25], [qx, qy, zHigh], 0.020, mC3);
    const circMat = { C3: mC3, C4: mC4, C5: mC5, C6: mC5, C7: mC78, C8: mC78, C9: mC910, C10: mC910 };

    for (const o of (this.layout.electrical.outlets || [])) {
      const cm = circMat[o.circuit] || mC3;
      const oz = elev + Math.min(2.15, o.heightM || 0.30);
      const ox = hx + o.x;
      const oy = hy + o.y;
      // Rota esquemática no plano de forro do QDC -> eixo do ponto -> descida vertical exata
      if (o.roomId === 'cozinha' && Math.abs(o.x - 7.16) < 0.15 && (o.heightM || 0) < 1.9) {
        // Ilha Cozinha: eletroduto pelo piso sob a laje!
        this._addPipeSeg(g, [qx, qy, elev - 0.08], [ox, oy, elev - 0.08], 0.015, cm);
        this._addPipeSeg(g, [ox, oy, elev - 0.08], [ox, oy, oz], 0.015, cm);
      } else {
        this._addPipeSeg(g, [qx, qy, zHigh], [ox, qy, zHigh], 0.013, cm);
        this._addPipeSeg(g, [ox, qy, zHigh], [ox, oy, zHigh], 0.013, cm);
        this._addPipeSeg(g, [ox, oy, zHigh], [ox, oy, oz], 0.013, cm);
      }
    }

    // Renderizar todas as 46 caixinhas 3D de tomadas sobre os respectivos pontos
    this._buildElectricalOutlets3D(g, b, hx, hy, elev);
  }
}
