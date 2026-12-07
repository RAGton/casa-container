import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WebGLPathTracer, ProceduralEquirectTexture } from 'three-gpu-pathtracer';

const { PBRMaterialRegistry } = window.CasaPBRMaterialRegistry;

const canvas = document.getElementById('canvas');
const ui = {
  btnInteractive: document.getElementById('btnInteractive'),
  btnPhotoreal: document.getElementById('btnPhotoreal'),
  statStatus: document.getElementById('statStatus'),
  statSamples: document.getElementById('statSamples'),
  statCache: document.getElementById('statCache'),
  statMem: document.getElementById('statMem'),
};

const WIDTH = 1280;
const HEIGHT = 720;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;

const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.1, 100);
camera.position.set(0, 5.2, 8.6);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.55, 0);
controls.update();

const scene = new THREE.Scene();

const sunDir = new THREE.Vector3(6, 8, 5).normalize();
const env = new ProceduralEquirectTexture(512, 256);
const skyTop = new THREE.Color('#3b82f6');
const skyHorizon = new THREE.Color('#e0f2fe');
const groundCol = new THREE.Color('#475569');
const sunCol = new THREE.Color('#fff4d6');
const tmpCol = new THREE.Color();
const dir = new THREE.Vector3();
env.generationCallback = (polar, _uv, _c, color) => {
  dir.setFromSpherical(polar);
  if (dir.y >= 0) {
    color.copy(skyHorizon).lerp(skyTop, Math.pow(dir.y, 0.55)).multiplyScalar(1.3);
    const dot = Math.max(0, dir.dot(sunDir));
    if (dot > 0.996) color.add(tmpCol.copy(sunCol).multiplyScalar(22));
  } else {
    color.copy(skyHorizon).lerp(groundCol, Math.min(1, -dir.y * 3)).multiplyScalar(0.5);
  }
};
env.update();
scene.environment = env;
scene.background = env;

const sun = new THREE.DirectionalLight('#fff5e0', 3.2);
sun.position.copy(sunDir).multiplyScalar(20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
scene.add(new THREE.HemisphereLight('#dbeafe', '#475569', 0.45));

let registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 512 });
const defs = registry.listDefinitions();
const sampleMeshes = [];

// Piso base de concreto
const baseFloor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, 10));
baseFloor.position.set(0, -0.08, 0);
baseFloor.receiveShadow = true;
scene.add(baseFloor);

function applyMaterialsForMode(mode) {
  registry.applyToObject(baseFloor, 'concreto-pintado', { mode, surfaceSizeM: { width: 12, height: 10 } });
  for (const item of sampleMeshes) {
    registry.applyToObject(item.pedestal, item.id, { mode, surfaceSizeM: { width: 1.2, height: 1.2 } });
    registry.applyToObject(item.sphere, item.id, { mode, surfaceSizeM: { width: 1.2, height: 1.2 } });
  }
  const st = registry.getStats();
  ui.statCache.textContent = `${st.cachedMaterials} / ${st.cachedBaseTextures}`;
}

// Grade 4x4 com todos os 16 materiais
const cols = 4;
const spacing = 1.9;
defs.forEach((def, i) => {
  const col = i % cols;
  const row = Math.floor(i / cols);
  const x = (col - 1.5) * spacing;
  const z = (row - 1.5) * spacing;

  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2));
  pedestal.position.set(x, 0.175, z);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  scene.add(pedestal);

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 28));
  sphere.position.set(x, 0.77, z);
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  scene.add(sphere);

  sampleMeshes.push({ id: def.id, pedestal, sphere });
});

applyMaterialsForMode('interactive');

const pathTracer = new WebGLPathTracer(renderer);
pathTracer.synchronizeRenderSize = true;
pathTracer.renderDelay = 0;
pathTracer.minSamples = 1;
pathTracer.fadeDuration = 0;
pathTracer.bounces = 5;
pathTracer.transmissiveBounces = 4;
pathTracer.tiles.set(2, 2);

let currentMode = 'interactive';
let ptRunning = false;
let ptTarget = 48;
let ptReady = false;
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));

async function switchMode(nextMode, targetSamples = 48) {
  currentMode = nextMode;
  ptTarget = targetSamples;
  if (nextMode === 'interactive') {
    ptRunning = false;
    applyMaterialsForMode('interactive');
    ui.btnInteractive.className = '';
    ui.btnPhotoreal.className = 'secondary';
    ui.statStatus.textContent = 'Interactive';
  } else {
    applyMaterialsForMode('photoreal');
    ui.btnInteractive.className = 'secondary';
    ui.btnPhotoreal.className = '';
    ui.statStatus.textContent = 'Compilando PT…';
    if (!ptReady) {
      pathTracer.setScene(scene, camera);
      ptReady = true;
    } else {
      pathTracer.updateMaterials();
      pathTracer.reset();
    }
    ptRunning = true;
    ui.statStatus.textContent = 'Photoreal (PT)';
  }
}

ui.btnInteractive.addEventListener('click', () => switchMode('interactive'));
ui.btnPhotoreal.addEventListener('click', () => switchMode('photoreal', 48));

function animate() {
  requestAnimationFrame(animate);
  if (currentMode === 'interactive') {
    controls.update();
    renderer.render(scene, camera);
  } else if (ptRunning) {
    pathTracer.renderSample();
    ui.statSamples.textContent = `${Math.floor(pathTracer.samples)} / ${ptTarget}`;
    if (pathTracer.samples >= ptTarget) {
      ptRunning = false;
      ui.statStatus.textContent = 'Convergido';
    }
  }
  const m = renderer.info.memory;
  ui.statMem.textContent = `${m.geometries} / ${m.textures}`;
}
animate();

window.__PBR_DEMO__ = {
  getState: () => ({
    mode: currentMode,
    ptRunning,
    samples: Math.floor(pathTracer.samples),
    registryStats: registry.getStats(),
    memory: { ...renderer.info.memory },
    errors,
  }),
  switchMode,
  disposeAndRebuildTest: () => {
    registry.dispose();
    const afterDispose = registry.getStats();
    registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 512 });
    applyMaterialsForMode('interactive');
    return { afterDispose, afterRebuild: registry.getStats() };
  },
  exportPngDataUrl: () => {
    if (currentMode === 'interactive') renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  },
};
