# Arquitetura Proposta — Separação CAD Engine / Realism Engine (`REALISM_ENGINE_ARCHITECTURE`)

## 1. Princípio de Separação de Responsabilidades

O GarCAD mantém duas camadas estritamente desacopladas consumindo a mesma fonte de verdade (`ArchModel`):

```text
+-----------------------------------------------------------------------+
|                       ARCH MODEL (Fonte Única)                        |
|  Project · Level · Wall · Opening · Room · Furniture · MaterialRef    |
+-----------------------------------------------------------------------+
            |                                           |
            v                                           v
+-------------------------------+       +-------------------------------+
|          CAD ENGINE           |       |        REALISM ENGINE         |
|  - Edição 2D (Renderer2D)     |       |  - SceneSync (Arch -> Three)  |
|  - SelectionManager           |       |  - PBRMaterialLibrary         |
|  - SnapEngine                 |       |  - Lighting & HDRI Studio     |
|  - CommandManager (Undo/Redo) |       |  - PostProcessing (GTAO/SMAA) |
|  - Quantitativos / Colisões   |       |  - PhotoRender (Path Tracer)  |
+-------------------------------+       +-------------------------------+
```

**Invariante fundamental:** O Realism Engine **nunca** altera coordenadas, paredes, aberturas ou móveis no `ArchModel`. Ele apenas lê snapshots/diffs e atualiza a cena Three.js.

---

## 2. Módulos Propostos para o Realism Engine

1. **`SceneAdapter` (Sync Incremental):**
   - Traduz `ArchModel` (e legado v14) para `THREE.Group` indexado por `entityId`, evitando destruir/recriar objetos intactos durante edições pontuais.
2. **`PBRMaterialRegistry`:**
   - Catálogo de materiais com `baseColorMap`, `normalMap`, `roughnessMap`, `aoMap`, `metalness`, `roughness`, `clearcoat`, `transmission` e escala física em metros (`repeat = dimensãoM / tileSizeM`).
   - Preserva suporte offline via texturas procedurais de alta resolução (1024×1024) e carregamento progressivo de mapas externos licenciados (CC0).
3. **`EnvironmentAndLighting`:**
   - `Sky.js` físico sincronizado com `solarHour` e `northDeg` + fallback HDRI equiretangular (`PMREMGenerator`).
   - Luzes artificiais por ambiente (IES/spot/area lights no Modo Render Foto; `PointLight` otimizado no Modo Editor).
4. **`RenderPipeline` (Dois Modos):**
   - **`interactive` (padrão no editor):** WebGL2 + `EffectComposer` (`RenderPass` → `GTAOPass` → `UnrealBloomPass` sutil → `SMAAPass` → `OutputPass`), garantindo 60 FPS em PCs intermediários.
   - **`photoreal` (Render Foto sob demanda):** Path Tracing progressivo (`three-gpu-pathtracer`) com acúmulo de amostras (`samples: 64..256`), denoiser opcional e exportação PNG 2K/4K sem custo de servidor.

---

## 3. Contratos de Interface

```js
// Contrato consumido pelo app.js sem acoplamento ao Three.js
realismEngine.setQualityMode('interactive' | 'photoreal');
realismEngine.syncProject(archModel, legacyLayoutOpt);
realismEngine.setEnvironment({ preset: 'day_clear' | 'golden_hour' | 'night', hdriUrl });
realismEngine.renderPhoto({ width: 1920, height: 1080, samples: 128, onProgress });
```
