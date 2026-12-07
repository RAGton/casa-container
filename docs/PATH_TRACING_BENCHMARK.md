# PATH_TRACING_BENCHMARK.md — Benchmark de Path Tracing (Missão R0)

## 1. Ambiente de Teste

- **Aplicação:** PoC isolada (`/poc-pathtracing/index.html` + `/poc-pathtracing/main.js`)
- **Motor:** `three@0.187.0` + `three-gpu-pathtracer@0.0.28` (`WebGLPathTracer`) + `three-mesh-bvh@0.10.0`
- **Parâmetros do Path Tracer:** `bounces = 5`, `transmissiveBounces = 4`, `multipleImportanceSampling = true`, `filterGlossyFactor = 0.5`, `renderScale = 1`, `pixelRatio = 1`
- **Navegador:** Chromium `158.0.8127.88` (Playwright headless)
- **Extensões WebGL2 detectadas:** `EXT_color_buffer_float = true`, `EXT_float_blend = true`, `OES_texture_float_linear = true`

---

## 2. Resultados — GPU Dedicada (`ANGLE NVIDIA GeForce RTX 4060 / OpenGL ES 3.2`)

Configuração de tiles: `2×2` para `1280×720` e `1920×1080`; `3×3` para `2560×1440`.

| Resolução | Amostras | Tiles | Init BVH | Tempo Total (64 spp) | Velocidade | Geometrias / Texturas | PNG Exportado | Tamanho PNG | Erros |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `1280×720` | `64 / 64` | `2×2` | `36,9 ms` | `7107,7 ms` (`7,11 s`) | `9,00 spp/s` | `50 / 32` | `1280×720` | `1,87 MB` (`1.875.417 B`) | `0` |
| `1920×1080` | `64 / 64` | `2×2` | `36,9 ms` | `5969,3 ms` (`5,97 s`) | `10,72 spp/s` | `50 / 32` | `1920×1080` | `4,04 MB` (`4.040.168 B`) | `0` |
| `2560×1440` | `64 / 64` | `3×3` | `36,9 ms` | `10240,1 ms` (`10,24 s`) | `6,25 spp/s` | `50 / 32` | `2560×1440` | `7,09 MB` (`7.093.029 B`) | `0` |

> **Nota de medição:** O primeiro benchmark (`1280×720`) absorveu a compilação inicial do programa de shader GLSL do path tracer no primeiro frame de `renderSample()`, explicando por que `1920×1080` concluiu em `5,97 s` contra `7,11 s` de `1280×720`.

### Teste de Cancelamento
- Execução iniciada em `1280×720` com alvo `256` amostras.
- Cancelamento acionado ao atingir `4` amostras: `running = false`, `cancelled = true`, `samplesAtCancel = 4`, sem erros ou travamentos.

---

## 3. Compatibilidade entre GPUs / Backends Testados

| Backend / GPU | Resultado | Observações |
| :--- | :--- | :--- |
| **NVIDIA GeForce RTX 4060 (ANGLE OpenGL ES 3.2)** | **Sucesso total** | `9,00` a `10,72 spp/s` em `720p`/`1080p`, `6,25 spp/s` em `1440p`, `0` erros. |
| **SwiftShader (Vulkan 1.3.0 CPU fallback)** | **Funciona com baixa performance** | `1280×720` (`8` amostras): `initMs = 220,2 ms`, `elapsedMs = 47984,2 ms` (`0,17 spp/s`), `0` erros. Inviável para altas amostras em tempo real. |
| **ANGLE Vulkan headless (`--use-angle=vulkan`)** | **Instável no ambiente headless** | Ocorreu `WebGL: CONTEXT_LOST_WEBGL` durante inicialização nesse backend específico do driver headless; o backend OpenGL ES (`--use-angle=gl`) operou estável. |

---

## 4. Avaliação Visual e dos Critérios de Aceite

1. **Path Tracing com Three.js `0.187.0`:** Comprovado com `three-gpu-pathtracer@0.0.28` (`WebGLPathTracer`).
2. **Iluminação indireta:** Visível nas projeções suaves do beiral, iluminação difusa dentro do cômodo pelas aberturas/claraboia e bounce de cor no piso de concreto.
3. **Comportamento físico dos materiais:** Vidro (`transmission = 0.94`, `ior = 1.5`) exibe refração e reflexos do céu; metais (`metalness = 0.95–1.0`) e madeira/concreto respondem coerentemente à luz direta e ambiente HDR.
4. **Convergência progressiva:** Acúmulo contínuo de amostras com redução gradual de ruído Monte Carlo (em `64` amostras ainda há granulação residual em sombras internas e vidros, natural sem denoiser).
5. **Resolução do PNG exportado:** Verificada via leitura binária do cabeçalho `IHDR` de cada PNG exportado (`1280×720`, `1920×1080`, `2560×1440` exatos).
6. **Estabilidade do navegador:** `0` `console.error`, `0` `pageerror`, sem travamento de UI e cancelamento responsivo.

---

## 5. Regressão do GarCAD Principal

- `npm test`: `23/23` testes passando (`61,98 ms`) após todas as entregas da Missão R0.
- `renderer3d.js`, `arch-model.js`, `data.js`, `budget.js` e `templates/casa-container-v14-original.json` permaneceram inalterados.
