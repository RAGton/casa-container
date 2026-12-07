import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WebGLPathTracer, ProceduralEquirectTexture } from 'three-gpu-pathtracer';

const canvas = document.getElementById('renderCanvas');
const statusBanner = document.getElementById('statusBanner');

const ui = {
  btnInteractive: document.getElementById('btnModeInteractive'),
  btnPhotoreal: document.getElementById('btnModePhotoreal'),
  selectResolution: document.getElementById('selectResolution'),
  inputTargetSamples: document.getElementById('inputTargetSamples'),
  inputBounces: document.getElementById('inputBounces'),
  progressFill: document.getElementById('progressFill'),
  statStatus: document.getElementById('statStatus'),
  statSamples: document.getElementById('statSamples'),
  statPercent: document.getElementById('statPercent'),
  statInitMs: document.getElementById('statInitMs'),
  statElapsed: document.getElementById('statElapsed'),
  statSps: document.getElementById('statSps'),
  btnStart: document.getElementById('btnStart'),
  btnCancel: document.getElementById('btnCancel'),
  btnExportPng: document.getElementById('btnExportPng'),
  statGpu: document.getElementById('statGpu'),
  statCanvasSize: document.getElementById('statCanvasSize'),
  statMemory: document.getElementById('statMemory'),
  statExtFloat: document.getElementById('statExtFloat'),
  statExtBlend: document.getElementById('statExtBlend'),
  statErrors: document.getElementById('statErrors'),
};

const state = {
  mode: 'interactive', // 'interactive' | 'photoreal'
  running: false,
  cancelled: false,
  converged: false,
  width: 1280,
  height: 720,
  targetSamples: 64,
  bounces: 5,
  initMs: 0,
  startTimeMs: 0,
  elapsedMs: 0,
  errors: [],
  sceneReady: false,
};

function recordError(msg) {
  state.errors.push(String(msg));
  ui.statErrors.textContent = String(state.errors.length);
  ui.statErrors.style.color = '#fca5a5';
}

window.addEventListener('error', (e) => recordError(e.message || e.error));
window.addEventListener('unhandledrejection', (e) => recordError(e.reason));

// ---------------------------------------------------------------------------
// Texturas procedurais (concreto e madeira)
// ---------------------------------------------------------------------------
function createConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
    const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * 512;
    const shade = 132 + Math.floor(((Math.sin(i * 45.164) + 1) * 0.5) * 42);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 2},0.22)`;
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = 'rgba(55, 65, 81, 0.25)';
  ctx.lineWidth = 2;
  for (let g = 128; g < 512; g += 128) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(512, g); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9a6539';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.025) * 8;
    const v = Math.max(0, Math.min(255, Math.floor(125 + wave)));
    ctx.fillStyle = `rgba(${v + 25}, ${Math.floor(v * 0.7)}, ${Math.floor(v * 0.4)}, 0.32)`;
    ctx.fillRect(0, y, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyEnvironment(sunDir) {
  const env = new ProceduralEquirectTexture(512, 256);
  const skyTop = new THREE.Color('#3b82f6');
  const skyHorizon = new THREE.Color('#dbeafe');
  const groundColor = new THREE.Color('#475569');
  const sunColor = new THREE.Color('#fff4d6');
  const tmpColor = new THREE.Color();
  const dir = new THREE.Vector3();
  const normSun = sunDir.clone().normalize();

  env.generationCallback = (polar, _uv, _coord, color) => {
    dir.setFromSpherical(polar);
    if (dir.y >= 0) {
      const t = Math.pow(dir.y, 0.55);
      color.copy(skyHorizon).lerp(skyTop, t).multiplyScalar(1.35);
      const sunDot = Math.max(0, dir.dot(normSun));
      if (sunDot > 0.9965) {
        color.add(tmpColor.copy(sunColor).multiplyScalar(26.0));
      } else if (sunDot > 0.96) {
        color.add(tmpColor.copy(sunColor).multiplyScalar(Math.pow((sunDot - 0.96) / 0.0365, 3) * 2.5));
      }
    } else {
      const g = Math.min(1, -dir.y * 3.0);
      color.copy(skyHorizon).lerp(groundColor, g).multiplyScalar(0.55);
    }
  };
  env.update();
  return env;
}

// ---------------------------------------------------------------------------
// Cena arquitetônica isolada
// ---------------------------------------------------------------------------
function buildArchitecturalScene() {
  const scene = new THREE.Scene();

  const sunDirection = new THREE.Vector3(7.5, 6.2, 6.8).normalize();
  const envTex = createSkyEnvironment(sunDirection);
  scene.environment = envTex;
  scene.background = envTex;

  const sunLight = new THREE.DirectionalLight('#fff2d6', 3.4);
  sunLight.position.copy(sunDirection).multiplyScalar(22);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 50;
  sunLight.shadow.camera.left = -10;
  sunLight.shadow.camera.right = 10;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -10;
  scene.add(sunLight);

  const hemi = new THREE.HemisphereLight('#cfe8ff', '#52525b', 0.45);
  scene.add(hemi);

  const concreteTex = createConcreteTexture();
  const woodTex = createWoodTexture();

  const matConcrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matGround = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.92,
    metalness: 0.0,
  });
  const matWall = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.86,
    metalness: 0.0,
  });
  const matAccentWall = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.82,
    metalness: 0.02,
  });
  const matWood = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.44,
    metalness: 0.02,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    transmission: 0.94,
    ior: 1.5,
    roughness: 0.04,
    metalness: 0.0,
    thickness: 0.04,
    attenuationDistance: 2.5,
    attenuationColor: new THREE.Color('#bae6fd'),
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.92,
    roughness: 0.24,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: '#eab308',
    metalness: 0.95,
    roughness: 0.16,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    metalness: 1.0,
    roughness: 0.07,
  });

  const addBox = (w, h, d, x, y, z, mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Terreno externo e piso de concreto da casa (6m x 5m)
  addBox(28, 0.2, 28, 0, -0.1, 0, matGround);
  addBox(6.4, 0.16, 5.4, 0, 0.08, 0, matConcrete);

  const wallH = 2.9;
  const wallT = 0.18;
  const baseY = 0.16;

  // Parede fundo (z = -2.5) e parede esquerda (x = -3.0)
  addBox(6.18, wallH, wallT, 0, baseY + wallH / 2, -2.5, matWall);
  addBox(wallT, wallH, 5.18, -3.0, baseY + wallH / 2, 0, matAccentWall);

  // Parede frontal (z = +2.5) com abertura de porta (x: -1.8..-0.6) e janela (x: 0.4..2.2)
  addBox(1.2, wallH, wallT, -2.4, baseY + wallH / 2, 2.5, matWall); // esquerda da porta
  addBox(1.2, 0.7, wallT, -1.2, baseY + 2.2 + 0.35, 2.5, matWall); // verga porta
  addBox(1.0, wallH, wallT, -0.1, baseY + wallH / 2, 2.5, matWall); // pilar entre porta e janela
  addBox(1.8, 0.9, wallT, 1.3, baseY + 0.45, 2.5, matWall); // peitoril janela
  addBox(1.8, 0.6, wallT, 1.3, baseY + 2.3 + 0.3, 2.5, matWall); // verga janela
  addBox(0.89, wallH, wallT, 2.645, baseY + wallH / 2, 2.5, matWall); // direita da janela

  // Parede direita (x = +3.0) com grande janela lateral (z: -1.4..+1.4)
  addBox(wallT, wallH, 1.19, 3.0, baseY + wallH / 2, -1.995, matWall);
  addBox(wallT, 0.85, 2.8, 3.0, baseY + 0.425, 0, matWall);
  addBox(wallT, 0.55, 2.8, 3.0, baseY + 2.35 + 0.275, 0, matWall);
  addBox(wallT, wallH, 1.19, 3.0, baseY + wallH / 2, 1.995, matWall);

  // Laje de cobertura com claraboia central (para iluminação indireta natural)
  addBox(6.8, 0.16, 1.9, 0, baseY + wallH + 0.08, -1.85, matWall);
  addBox(6.8, 0.16, 1.9, 0, baseY + wallH + 0.08, 1.85, matWall);
  addBox(2.2, 0.16, 1.8, -2.3, baseY + wallH + 0.08, 0, matWall);
  addBox(2.2, 0.16, 1.8, 2.3, baseY + wallH + 0.08, 0, matWall);
  // Vidro da claraboia
  addBox(2.4, 0.03, 1.8, 0, baseY + wallH + 0.12, 0, matGlass);

  // Esquadrias metálicas e vidros (porta frontal e janelas)
  addBox(0.05, 2.2, 0.08, -1.8, baseY + 1.1, 2.5, matDarkMetal);
  addBox(0.05, 2.2, 0.08, -0.6, baseY + 1.1, 2.5, matDarkMetal);
  addBox(1.14, 0.05, 0.08, -1.2, baseY + 2.18, 2.5, matDarkMetal);
  addBox(1.12, 2.14, 0.025, -1.2, baseY + 1.08, 2.5, matGlass); // folha de vidro porta
  addBox(0.04, 0.16, 0.14, -0.74, baseY + 1.05, 2.5, matBrass); // maçaneta

  // Janela frontal
  addBox(1.8, 0.05, 0.08, 1.3, baseY + 0.92, 2.5, matDarkMetal);
  addBox(1.8, 0.05, 0.08, 1.3, baseY + 2.28, 2.5, matDarkMetal);
  addBox(1.76, 1.32, 0.025, 1.3, baseY + 1.6, 2.5, matGlass);

  // Janela lateral direita
  addBox(0.08, 0.05, 2.8, 3.0, baseY + 0.87, 0, matDarkMetal);
  addBox(0.08, 0.05, 2.8, 3.0, baseY + 2.33, 0, matDarkMetal);
  addBox(0.025, 1.42, 2.76, 3.0, baseY + 1.6, 0, matGlass);

  // Superfície de madeira: mesa central + pés metálicos + painel ripado ao fundo
  addBox(2.0, 0.08, 1.05, 0.2, baseY + 0.78, -0.3, matWood);
  addBox(0.06, 0.74, 0.06, -0.7, baseY + 0.37, -0.72, matDarkMetal);
  addBox(0.06, 0.74, 0.06, 1.1, baseY + 0.37, -0.72, matDarkMetal);
  addBox(0.06, 0.74, 0.06, -0.7, baseY + 0.37, 0.12, matDarkMetal);
  addBox(0.06, 0.74, 0.06, 1.1, baseY + 0.37, 0.12, matDarkMetal);

  for (let i = 0; i < 8; i++) {
    addBox(0.08, 2.5, 0.06, -1.8 + i * 0.22, baseY + 1.25, -2.36, matWood);
  }

  // Objetos metálicos sobre a mesa + luminária pendente
  const sphereChrome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 48, 32), matChrome);
  sphereChrome.position.set(-0.25, baseY + 0.82 + 0.22, -0.35);
  sphereChrome.castShadow = true;
  scene.add(sphereChrome);

  const torusBrass = new THREE.Mesh(new THREE.TorusKnotGeometry(0.15, 0.045, 96, 24), matBrass);
  torusBrass.position.set(0.55, baseY + 0.82 + 0.2, -0.25);
  torusBrass.castShadow = true;
  scene.add(torusBrass);

  const pendantShade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 32, 1, true), matBrass);
  pendantShade.position.set(0.2, baseY + 2.15, -0.3);
  scene.add(pendantShade);
  addBox(0.02, 0.75, 0.02, 0.2, baseY + 2.6, -0.3, matDarkMetal);

  return scene;
}

// ---------------------------------------------------------------------------
// Inicialização Renderer, Camera, Controls e WebGLPathTracer
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(state.width, state.height, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(46, state.width / state.height, 0.1, 100);
camera.position.set(5.8, 3.1, 6.4);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0.1, 1.15, -0.2);
controls.enableDamping = true;
controls.update();

const scene = buildArchitecturalScene();

const pathTracer = new WebGLPathTracer(renderer);
pathTracer.synchronizeRenderSize = true;
pathTracer.renderScale = 1;
pathTracer.renderDelay = 0;
pathTracer.minSamples = 1;
pathTracer.fadeDuration = 0;
pathTracer.multipleImportanceSampling = true;
pathTracer.bounces = state.bounces;
pathTracer.transmissiveBounces = 4;
pathTracer.filterGlossyFactor = 0.5;
pathTracer.tiles.set(2, 2);

// Telemetria de GPU e extensões WebGL2
const gl = renderer.getContext();
const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
ui.statGpu.textContent = gpuName;
ui.statGpu.title = gpuName;
ui.statExtFloat.textContent = renderer.extensions.get('EXT_color_buffer_float') ? 'Sim' : 'Não';
ui.statExtBlend.textContent = renderer.extensions.get('EXT_float_blend') ? 'Sim' : 'Não';

function updateCanvasTelemetry() {
  ui.statCanvasSize.textContent = `${canvas.width} × ${canvas.height}`;
  const mem = renderer.info.memory;
  ui.statMemory.textContent = `${mem.geometries} / ${mem.textures}`;
}

function setStatus(text, variant = '') {
  ui.statStatus.textContent = text;
  ui.statStatus.className = `badge ${variant}`.trim();
  statusBanner.textContent = `${state.mode === 'photoreal' ? 'Photoreal (PT)' : 'Interactive'} • ${state.width}×${state.height} • ${text}`;
}

function updateProgressUI() {
  const s = Math.floor(pathTracer.samples);
  const target = state.targetSamples;
  const pct = Math.min(100, Math.round((s / Math.max(1, target)) * 100));
  ui.progressFill.style.width = `${pct}%`;
  ui.statSamples.textContent = `${s} / ${target}`;
  ui.statPercent.textContent = `${pct}%`;
  ui.statInitMs.textContent = state.initMs ? `${state.initMs.toFixed(1)} ms` : '-';
  ui.statElapsed.textContent = state.elapsedMs ? `${(state.elapsedMs / 1000).toFixed(2)} s` : '-';
  const sps = state.elapsedMs > 0 ? (s / (state.elapsedMs / 1000)).toFixed(2) : '-';
  ui.statSps.textContent = sps !== '-' ? `${sps} spp/s` : '-';
  updateCanvasTelemetry();
}

async function ensureSceneCompiled() {
  const t0 = performance.now();
  setStatus('Compilando BVH / Shaders…', 'warn');
  pathTracer.setScene(scene, camera);
  state.initMs = performance.now() - t0;
  state.sceneReady = true;
  updateProgressUI();
}

function applyResolution(w, h) {
  state.width = w;
  state.height = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  // Ajustar tiles para resoluções maiores evitando TDR na GPU
  if (w >= 2560) {
    pathTracer.tiles.set(3, 3);
  } else {
    pathTracer.tiles.set(2, 2);
  }
  pathTracer.updateCamera();
  if (state.mode === 'photoreal') {
    pathTracer.reset();
  }
  updateCanvasTelemetry();
}

function setMode(nextMode) {
  state.mode = nextMode;
  if (nextMode === 'interactive') {
    state.running = false;
    ui.btnStart.disabled = false;
    ui.btnCancel.disabled = true;
    ui.btnInteractive.className = '';
    ui.btnPhotoreal.className = 'secondary';
    setStatus('Interactive', '');
  } else {
    ui.btnInteractive.className = 'secondary';
    ui.btnPhotoreal.className = '';
    setStatus('Photoreal pronto', '');
  }
}

async function startPathTracing() {
  state.targetSamples = Math.max(4, Number(ui.inputTargetSamples.value) || 64);
  state.bounces = Math.max(1, Math.min(12, Number(ui.inputBounces.value) || 5));
  pathTracer.bounces = state.bounces;

  setMode('photoreal');
  state.cancelled = false;
  state.converged = false;
  ui.btnStart.disabled = true;
  ui.btnCancel.disabled = false;

  if (!state.sceneReady) {
    await ensureSceneCompiled();
  }
  pathTracer.updateCamera();
  pathTracer.reset();

  state.startTimeMs = performance.now();
  state.elapsedMs = 0;
  state.running = true;
  setStatus('Renderizando…', 'warn');
  updateProgressUI();
}

function cancelPathTracing() {
  if (!state.running) return;
  state.running = false;
  state.cancelled = true;
  ui.btnStart.disabled = false;
  ui.btnCancel.disabled = true;
  setStatus('Cancelado', 'err');
  updateProgressUI();
}

function exportPngDataUrl() {
  // Garantir que o buffer atual do canvas esteja atualizado
  if (state.mode === 'interactive') {
    renderer.render(scene, camera);
  }
  return canvas.toDataURL('image/png');
}

function triggerPngDownload() {
  const url = exportPngDataUrl();
  const a = document.createElement('a');
  a.href = url;
  a.download = `garcad-pathtracer-${state.width}x${state.height}-${Math.floor(pathTracer.samples)}spp.png`;
  a.click();
}

// Eventos UI
ui.btnInteractive.addEventListener('click', () => setMode('interactive'));
ui.btnPhotoreal.addEventListener('click', () => startPathTracing());
ui.btnStart.addEventListener('click', () => startPathTracing());
ui.btnCancel.addEventListener('click', () => cancelPathTracing());
ui.btnExportPng.addEventListener('click', () => triggerPngDownload());

ui.selectResolution.addEventListener('change', () => {
  const [w, h] = ui.selectResolution.value.split('x').map(Number);
  const wasRunning = state.running;
  state.running = false;
  applyResolution(w, h);
  if (wasRunning) {
    startPathTracing();
  }
});

controls.addEventListener('change', () => {
  if (state.mode === 'photoreal' && state.running) {
    pathTracer.updateCamera();
    pathTracer.reset();
    state.startTimeMs = performance.now();
    state.elapsedMs = 0;
  }
});

// Loop principal
function animate() {
  requestAnimationFrame(animate);
  if (state.mode === 'interactive') {
    controls.update();
    renderer.render(scene, camera);
    updateCanvasTelemetry();
  } else if (state.running) {
    pathTracer.renderSample();
    state.elapsedMs = performance.now() - state.startTimeMs;
    if (pathTracer.samples >= state.targetSamples) {
      state.running = false;
      state.converged = true;
      ui.btnStart.disabled = false;
      ui.btnCancel.disabled = true;
      setStatus('Convergido', 'ok');
    }
    updateProgressUI();
  }
}

setMode('interactive');
applyResolution(1280, 720);
animate();

// API para benchmark automatizado
window.__PATHTRACER_POC__ = {
  getState: () => ({
    ...state,
    samples: pathTracer.samples,
    gpuName,
    memory: { ...renderer.info.memory },
    extensions: {
      EXT_color_buffer_float: Boolean(renderer.extensions.get('EXT_color_buffer_float')),
      EXT_float_blend: Boolean(renderer.extensions.get('EXT_float_blend')),
      OES_texture_float_linear: Boolean(renderer.extensions.get('OES_texture_float_linear')),
    },
  }),
  setResolution: (w, h) => {
    ui.selectResolution.value = `${w}x${h}`;
    applyResolution(w, h);
  },
  startBenchmark: async (targetSamples = 32, bounces = 5) => {
    ui.inputTargetSamples.value = String(targetSamples);
    ui.inputBounces.value = String(bounces);
    await startPathTracing();
  },
  cancel: () => cancelPathTracing(),
  setMode: (m) => setMode(m),
  exportPngDataUrl,
};
