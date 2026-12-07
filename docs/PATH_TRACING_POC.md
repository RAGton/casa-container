# PATH_TRACING_POC.md — Prova de Viabilidade do Path Tracing no Navegador (Missão R0)

## 1. Resumo Executivo

- **Objetivo:** Validar a viabilidade técnica de adicionar um modo **Photoreal** (Path Tracing progressivo client-side) ao GarCAD utilizando `three-gpu-pathtracer`, mantendo o Three.js `0.187.0` instalado e a aplicação 100% web.
- **Resultado:** **Aprovado com restrições.** O Path Tracing progressivo funciona em WebGL2 com Three.js `0.187.0` e `three-mesh-bvh@0.10.0`, entregando iluminação indireta física, reflexos metálicos, refração/transmissão em vidro e exportação PNG nas resoluções `1280×720`, `1920×1080` e `2560×1440` sem erros ou travamentos em GPU dedicada.

---

## 2. Verificação de Compatibilidade (Etapa 1)

| Componente | Versão verificada | Compatibilidade | Observação técnica |
| :--- | :--- | :--- | :--- |
| `three` | `0.187.0` (preservado) | Base mantida | Nenhuma atualização aplicada. |
| `three-mesh-bvh` | `0.10.0` | Compatível (`three >= 0.159.0`) | Usado na construção do BVH de cena. |
| `three-gpu-pathtracer` (latest) | `0.0.30` | **Incompatível com WebGL2** | Removeu `WebGLPathTracer`; exige exclusivamente `WebGPUPathTracer` (`three/webgpu`). |
| `three-gpu-pathtracer` (selecionada) | `0.0.28` | **Compatível com WebGL2 e `three@0.187.0`** | Última release com `WebGLPathTracer` (`peerDependencies`: `three >= 0.187.0`, `three-mesh-bvh >= 0.9.17`). |

### Requisitos de WebGL2 e Shaders
Testado no Chromium `158.0.8127.88` com `WebGL2`:
- `EXT_color_buffer_float`: obrigatório para acúmulo em ponto flutuante (presente).
- `EXT_float_blend`: utilizado para blending em targets float; quando ausente, `WebGLPathTracer` ativa fallback manual (`pathTracer.alpha = true`) (presente nos testes).
- `OES_texture_float_linear`: utilizado para filtragem linear de environment maps HDR (presente).

### Limitações Conhecidas Identificadas na PoC
1. **Depreciação de `WebGLPathTracer`:** A partir de `0.0.29`/`0.0.30`, o mantenedor removeu o backend WebGL2 em favor de `WebGPUPathTracer`. Adotar `0.0.28` fixa a dependência nessa versão até uma eventual migração do GarCAD para `WebGPURenderer` no futuro.
2. **Compilação síncrona sem Worker:** `setSceneAsync()` exige configurar `setBVHWorker(...)`; sem worker dedicado, `setScene(scene, camera)` é síncrono (mediu `36.9 ms` na cena da PoC, mas pode escalar em cenas maiores).
3. **Configuração de tamanho:** `pathTracer.synchronizeRenderSize = true` é obrigatório ao redimensionar o `WebGLRenderer`; desabilitá-lo sem chamar `_pathTracer.setSize(w, h)` causa erros `GL_INVALID_VALUE : glScissor: width/height < 0`.
4. **Ruído em baixas amostras (64 spp):** Sem denoiser (OIDN existe apenas no pipeline WebGPU em `0.0.30`), superfícies internas sombreadas e vidros ainda apresentam granulação Monte Carlo com 64 amostras.
5. **Dependência de GPU:** Em fallback software (`SwiftShader`), o throughput cai para `0.17 spp/s` em `720p`, inviabilizando uso interativo sem GPU dedicada/integrada compatível.
6. **Alertas de API no Three.js `0.187.0`:** Foram observados apenas warnings não bloqueantes no console (`PCFSoftShadowMap` removido em favor de `PCFShadowMap`, `THREE.Clock` depreciado em favor de `THREE.Timer`, e depreciação do `WebGLPathTracer`).

---

## 3. Protótipo Isolado (Etapa 2)

Arquivos criados de forma totalmente isolada do núcleo do GarCAD:
- `poc-pathtracing/index.html`
- `poc-pathtracing/main.js`

### Recursos Implementados
- **Cena arquitetônica:** casa compacta (`6 m × 5 m × 2,9 m`) com paredes, porta envidraçada, janelas frontal e lateral, claraboia no teto, piso de concreto procedural, mesa e painel ripado de madeira procedural, vidro físico (`MeshPhysicalMaterial` com `transmission: 0.94`, `ior: 1.5`, `thickness: 0.04`), objetos metálicos (latão escovado e cromo polido), `DirectionalLight` solar e `ProceduralEquirectTexture` HDR de céu com disco solar.
- **Modos:** alternância entre `Interactive` (`WebGLRenderer` + `OrbitControls`) e `Photoreal` (`WebGLPathTracer` com `bounces = 5`, `transmissiveBounces = 4`, `multipleImportanceSampling = true`).
- **Controles:** barra de progresso, contagem de amostras (`samples / targetSamples`), tempo de inicialização BVH, tempo decorrido, `spp/s`, cancelamento imediato e exportação PNG na resolução exata selecionada (`preserveDrawingBuffer: true`, `pixelRatio = 1`).

---

## 4. Instruções para Reproduzir os Testes

1. Certifique-se de que as dependências estão instaladas (`npm install` já inclui `three@0.187.0`, `three-mesh-bvh@0.10.0` e `three-gpu-pathtracer@0.0.28` em `devDependencies`).
2. Sirva a raiz do repositório por HTTP estático:
   ```bash
   python3 -m http.server 8080
   ```
3. Abra no navegador com suporte a WebGL2:
   - `http://127.0.0.1:8080/poc-pathtracing/`
4. Selecione a resolução (`1280×720`, `1920×1080` ou `2560×1440`), defina as amostras alvo e clique em **Iniciar PT** (ou **Cancelar** durante o processo, ou **Exportar PNG** ao finalizar).
5. Para validar que a aplicação principal permanece intacta:
   ```bash
   npm test
   ```

---

## 5. Recomendação Técnica

**Recomendação: Aprovado com restrições.**

### Motivos Técnicos
1. **Viabilidade comprovada:** Todos os 6 critérios de aceite foram atendidos com `0` erros de console/página/shader em GPU dedicada (RTX 4060) e tempos entre `5,97 s` (`1080p`) e `10,24 s` (`1440p`) para `64` amostras.
2. **Restrições para a integração futura (Fases R1+):**
   - Fixar `three-gpu-pathtracer@0.0.28` enquanto o GarCAD utilizar `WebGLRenderer` (WebGL2), planejando migração para `WebGPUPathTracer` apenas quando o motor principal adotar `WebGPURenderer`.
   - Usar renderização em **tiles** (`2×2` em `720p`/`1080p` e `3×3` ou maior em `1440p+`) para evitar timeout de driver (TDR) em GPUs mais modestas.
   - Adotar **BVH Worker** (`setBVHWorker`) na integração com cenas completas do GarCAD para não bloquear a UI na inicialização.
   - Exibir aviso de desempenho quando o ambiente rodar em GPU software (`SwiftShader` ou equivalente) e oferecer presets de amostras (`32` prévia, `64–128` alta, `256+` final) com pós-suavização/denoising leve ou maior contagem de amostras para exportação final.
