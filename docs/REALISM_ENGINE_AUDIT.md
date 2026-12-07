# Auditoria Técnica do Realism Engine Atual (`REALISM_ENGINE_AUDIT`)

**Data:** 2026-12-06  
**Escopo:** `renderer3d.js`, `node_modules/three` (`0.187.0`), integração com `arch-model.js` e `app.js`.  
**Regra:** Auditoria somente leitura — nenhuma alteração de código foi realizada.

---

## 1. Estado Técnico Atual

### 1.1 Pipeline de Renderização e WebGLRenderer
- **Biblioteca:** `three` `^0.187.0` via `importmap` (`OrbitControls`, `RoomEnvironment`).
- **Configuração atual (`_initThree`):**
  - `WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })`
  - `pixelRatio`: `Math.min(window.devicePixelRatio || 1, 2)`
  - `outputColorSpace`: `THREE.SRGBColorSpace`
  - `toneMapping`: `THREE.ACESFilmicToneMapping`, `toneMappingExposure: 1.06`
  - `shadowMap`: `PCFSoftShadowMap` habilitado
- **Pós-processamento:** **Inexistente.** A cena é renderizada diretamente via `this.renderer.render(this.scene, this.camera)`. Embora `node_modules/three/examples/jsm/postprocessing/` já possua `EffectComposer`, `GTAOPass`, `SSRPass`, `SMAAPass`, `TAARenderPass`, `UnrealBloomPass` e `OutputPass`, nenhum passe está conectado.

### 1.2 Iluminação, Sombras e Ambiente
- **Luz ambiente/hemisférica:** `HemisphereLight(0xdbeafe, 0x5c6b57, 0.72)` (reduzida para `0.25` à noite).
- **Luz solar direcional:** `DirectionalLight` com shadow map `2048×2048`, frustum fixo `[-22..22, -28..28]`, `bias: -0.0005`.
- **Simulador solar (`setSolar`):** calcula elevação/azimute (`6h–18h`, Norte `0°–345°`) e varia temperatura de cor e intensidade (`1.40` a `2.45`).
- **Ambiente / IBL:** `PMREMGenerator` gera `scene.environment` a partir de `RoomEnvironment` (caixa de estúdio sintética, não um HDRI arquitetônico real).
- **Céu:** `_updateSky()` pinta um gradiente 2D em `<canvas>` `256×256` sobre uma `SphereGeometry(115, 28, 16)`. Não utiliza `Sky.js` físico nem HDRI equiretangular.
- **Iluminação global (GI):** **Ausente.** Não há bounces indiretos de luz (nem baked lightmaps, nem probe grids, nem path tracing).

### 1.3 Materiais, Texturas, AO e Reflexos
- **Materiais PBR:** `MeshStandardMaterial` e `MeshPhysicalMaterial` (apenas `glass`).
- **Texturas procedurais (`<canvas>`):** presentes em `container`, `woodDeck`, `woodFloor`, `tileFloor`, `masonry`, `paver`, `grass` (com `bumpMap` e `roughnessMap` básicos).
- **Ausentes:**
  - `normalMap` (usa apenas `bumpMap` em escala de cinza).
  - `aoMap` (nenhum material usa mapa de oclusão ou SSAO/GTAO em tela).
  - Materiais planos sem textura: `concrete`, `drywall`, `drywallInt`, `granite`, `ceramic`, `fabric`, `linen`, `woodWarm`, `woodLight`, `foliage1`, `foliage2`, `bark`.
  - Reflexos reais de piso/vidro (`SSRPass` ou `Reflector` ausentes; depende apenas de `RoomEnvironment`).

### 1.4 Geometria, Vegetação e Desempenho
- **Casa Container v14:** `1.271` geometrias e `18` texturas em WebGL (`renderer.info.memory`).
- **Gargalos identificados:**
  1. **Reconstrução monolítica:** `_rebuildScene()` destrói e recria toda a árvore de objetos a cada mudança de parâmetro, sem atualização incremental.
  2. **Ausência de `InstancedMesh`:** elementos repetidos (pilares, sapatas, tábuas do deck, ripas, árvores, móveis idênticos) geram draw calls individuais.
  3. **Geometria ortogonal simples:** móveis em `free_cad` usam `BoxGeometry` simples; vegetação usa esferas/cones procedurais em vez de folhagem com alpha-cutout ou modelos GLTF/GLB otimizados.
  4. **Memória WebGL:** corrigida na Fase 8A (`0` vazamentos entre rebuilds, pausa de `_animate()` fora da aba 3D).

---

## 2. Matriz de Capacidades: Existente vs. Ausente

| Capacidade | Estado Atual | Lacuna para Fotorrealismo |
| --- | --- | --- |
| Tone Mapping ACES + sRGB | **Implementado** | Exposição fixa (`1.06`), sem ajuste por cena |
| Sombras direcionais suaves | **Implementado** (`PCFSoftShadowMap` 2K) | Sem Contact Shadows / PCSS nem frustum dinâmico para `free_cad` |
| IBL / Reflexos | **Parcial** (`RoomEnvironment`) | Falta HDRI arquitetônico real + `SSR` / `PMREM` |
| Materiais PBR | **Parcial** (`bump`/`roughness` procedural) | Falta `normalMap`, `aoMap`, `clearcoat`, `transmission`, UV em escala física |
| Ambient Occlusion | **Ausente** | Falta `GTAOPass` (WebGL) ou AO baked |
| Iluminação Global (GI) | **Ausente** | Falta modo **Render Foto** (Path Tracing GPU client-side) |
| Pós-processamento | **Ausente** | Falta `EffectComposer` (`GTAO` + `SMAA`/`TAA` + `Bloom` sutil) |
| Vegetação e Paisagismo | **Simples** (primitivas) | Falta biblioteca `.glb` instanciada |
| Céu físico | **Parcial** (gradiente 2D) | Falta `Sky.js` (Preetham/Hosek) ou Skybox HDRI |
