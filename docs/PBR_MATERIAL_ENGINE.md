# PBR_MATERIAL_ENGINE.md — Arquitetura, Integração e Limitações (Missão R1)

## 1. Visão Geral

O `PBRMaterialRegistry` (`pbr-material-registry.js`) centraliza registro, geração procedural de mapas PBR, cálculo de escala UV física em metros, cache sem duplicação, carregamento assíncrono com fallback offline e ciclo de vida (`dispose`) para uso compartilhado entre o modo **Interactive** (`WebGLRenderer`) e o modo **Photoreal** (`three-gpu-pathtracer@0.0.28`).

---

## 2. Arquitetura e Fluxo de Recursos

1. **Injeção de dependência:** recebe `THREE` no construtor (`new PBRMaterialRegistry({ THREE, maxTextureSize: 512 })`), mantendo o módulo desacoplado de `renderer3d.js`, `arch-model.js` e testável diretamente em Node.js.
2. **Escala física em metros (`computeUVRepeat` / `inferSurfaceSizeFromObject`):**
   - Cada material define `physicalSizeM: { width, height }` em metros (ex.: `madeira-natural` = `0,20 × 1,20 m`).
   - Ao aplicar o material a uma superfície de `5,0 × 2,4 m`, o motor calcula automaticamente `repeat = (25, 2)` e armazena uma variante leve de `THREE.Texture` via `clone()`, compartilhando o mesmo `Texture.source` na GPU.
3. **Cache em 3 camadas:**
   - `baseTextureCache`: 1 instância mestre por mapa (`albedo`, `normal`, `roughness`, `metalness`, `ao`).
   - `textureVariantCache`: clones leves apenas quando `repeatX/Y !== 1`.
   - `materialCache`: chaveado por `${id}|${mode}|${repeatX}x${repeatY}`.
4. **Carregamento assíncrono e fallback offline:**
   - `loadMaterialAsync(id)` e `preloadAllAsync({ onProgress })` suportam mapas externos opcionais e ativam automaticamente o fallback procedural local quando offline ou em falha de rede.
5. **Descarte seguro (`dispose()`):**
   - Libera materiais, variantes de textura e texturas base e zera os mapas internos.

---

## 3. Compatibilidade e Diferenças: `WebGLRenderer` vs `three-gpu-pathtracer@0.0.28`

| Recurso | `WebGLRenderer` (`interactive`) | `WebGLPathTracer` (`photoreal`) | Estratégia adotada |
| :--- | :--- | :--- | :--- |
| `MeshStandardMaterial` | Suporte total | Suporte total | Mesmo pipeline base (`map`, `normalMap`, `roughnessMap`, `metalnessMap`). |
| `MeshPhysicalMaterial` (`transmission`, `ior`, `thickness`) | Refração rasterizada aproximada | Refração física com múltiplos bounces | Vidro usa `transmission: 0.94`, `ior: 1.5`; no `photoreal` exige `transmissiveBounces >= 4`. |
| `clearcoat` / `sheen` | Suportado | Suportado no shader físico `0.0.28` | Aplicado em `madeira-envernizada`, `granito`, `marmore` e `tecido`. |
| `aoMap` | Aplicado no fragment shader (requer `uv2`) | Não utilizado diretamente (GI física calcula oclusão) | Omitido automaticamente no modo `photoreal`; `uv2` preenchido automaticamente em `interactive`. |
| `bumpMap` | Suportado | Suporte limitado frente a `normalMap` | Todos os materiais com relevo geram `normalMap` derivado por Sobel. |

---

## 4. Limitações Conhecidas

- O `renderer3d.js` atual (v14 e `free_cad`) ainda mantém suas texturas procedurais legadas até a fase de integração dedicada; `pbr-material-registry.js` foi preparado com interface limpa (`applyToObject`, `getMaterial`) para plugar sem alterar `ArchModel`.
- Em texturas procedurais geradas em Node.js sem DOM, o módulo utiliza `THREE.DataTexture`; no navegador utiliza `THREE.CanvasTexture`.
- O limite padrão de resolução é `512×512` (`maxTextureSize`), equilibrando qualidade e consumo de VRAM no `TextureAtlas` do Path Tracer.

---

## 5. Resultados de Testes e Validação Visual

- **Testes automatizados (`npm test`):** `29/29` passando (`113,02 ms`), incluindo `6` novos testes em `tests/pbr-material-registry.test.js` e toda a suíte de regressão da `casa-container` v14 e `free_cad`.
- **Validação no Chromium (`poc-pathtracing/materials.html`):**
  - `Interactive`: `16` definições, `17` materiais em cache, `53` texturas base, `0` erros.
  - `Photoreal (48 spp)`: `34` materiais em cache (reutilizando exatamente as mesmas `53` texturas base), `0` erros.
  - `disposeAndRebuildTest()`: `140` recursos descartados, caches zerados (`0 / 0 / 0`) e reconstrução limpa sem vazamento.
