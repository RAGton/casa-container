# Comparação Técnica de Motores para Renderização Fotorrealista Web (`RENDER_ENGINE_COMPARISON`)

**Objetivo:** Avaliar opções 100% web (e streaming remoto) para evoluir o GarCAD ao fotorrealismo sem substituir o CAD Engine nem criar dependência obrigatória de nuvem cara.

---

## 1. Matriz Comparativa

| Critério | Three.js WebGL2 (+ Post + PathTracer) | Three.js WebGPU + TSL | Babylon.js (WebGL2/WebGPU) | PlayCanvas | GPU Cloud Streaming (Pixel Streaming) |
| --- | --- | --- | --- | --- | --- |
| **Qualidade Máxima** | **Fotorrealista** (via `three-gpu-pathtracer` progressivo) + Muito Boa em tempo real (`GTAO`+`SSR`+HDRI) | **Fotorrealista** (compute shaders + TSL + `WebGPURenderer` nativo no `0.187.0`) | Muito Boa em tempo real (CSM, NME, PBR avançado); sem path tracer nativo equivalente | Muito Boa (Clustered Forward lighting para dezenas de luzes internas) | **Fotorrealista em tempo real** (Unreal/Blender Cycles) |
| **Iluminação Global (GI)** | Real no modo **Render Foto** (Path Tracing client-side) | Real via Compute Shaders / Path Tracing | Aproximada (IBL + Lightmaps) | Aproximada (IBL + Lightmaps) | Real (Lumen / Path Tracer remoto) |
| **Compatibilidade Browsers** | **~98%+** (Chrome, Edge, Firefox, Safari desktop/mobile) | **Crescente (2026)**: Chrome/Edge/Safari modernos OK; Firefox parcial (exige fallback WebGL) | Alta (WebGL2 + fallback) | Alta (WebGL2 + fallback) | Alta (vídeo WebRTC), mas sensível à latência |
| **PCs Intermediários** | **Excelente** no modo Editor; modo Foto converge em 3–15 s em GPU integrada | Boa em GPUs com driver Vulkan/Metal/DX12 atualizado | Boa | Excelente para muitas luzes | Independe da GPU local (depende de rede) |
| **Custo de Infraestrutura** | **R\$ 0** (100% cliente) | **R\$ 0** (100% cliente) | **R\$ 0** (100% cliente) | **R\$ 0** (runtime OSS); editor é cloud | **Alto** (US\$ 0,50–2,00+/hora por GPU dedicada simultânea) |
| **Complexidade de Integração** | **Baixa** (já está instalado na v`0.187.0`, preserva `renderer3d.js`) | **Média** (TSL exige reescrever materiais customizados para node-based) | **Muito Alta** (reescrever 3.100 linhas e trocar API inteira) | **Muito Alta** (trocar engine, pipeline e scene graph) | **Muito Alta** (infra WebRTC, filas, sincronização CAD->Unreal) |
| **Render Progressivo** | **Sim** (`three-gpu-pathtracer` sobre `three-mesh-bvh`) | **Sim** (nativo em compute shaders) | Não nativo | Não nativo | Sim |

---

## 2. Análise das Alternativas

1. **Babylon.js / PlayCanvas:** Apesar de excelentes engines (destaque para Clustered Forward no PlayCanvas e Inspector/CSM no Babylon), exigiriam **reescrever 100% do `renderer3d.js`** (~3.100 linhas), quebrando a compatibilidade imediata da Casa Container v14 sem entregar GI fotorrealista superior ao Path Tracing em Three.js.
2. **GPU Cloud Streaming:** Inviável como dependência obrigatória na fase atual (custo recorrente alto por usuário simultâneo, latência de rede e complexidade de sincronizar um CAD interativo local com cena remota). Deve permanecer apenas como opção futura B2B/SaaS (P9+) sob demanda.
3. **Three.js WebGL2 (Atual) + Pipeline Dual (Tempo Real + Path Tracing) com preparação WebGPU:**
   - O repositório já utiliza **`three@0.187.0`**, que contém tanto `EffectComposer`/`GTAOPass`/`SSRPass`/`Sky.js` quanto `three.webgpu.js` pronto para migração gradual.
   - A combinação **Modo Editor (WebGL2 rápido com HDRI + GTAO + PBR completo)** + **Modo Render Foto (Path Tracing GPU progressivo no navegador)** atinge qualidade próxima à fotografia com **custo zero de servidor** e **compatibilidade universal**.

---

## 3. Recomendação Fundamentada

**Manter Three.js (`0.187.0+`) com arquitetura híbrida em dois modos no navegador:**
1. **Viewport Técnico/Interativo (WebGL2):** `EffectComposer` (`GTAOPass` + `SMAAPass` + `Bloom` sutil), HDRI arquitetônico via `PMREMGenerator`, `Sky.js` físico, materiais PBR completos (`map`, `normalMap`, `roughnessMap`, `aoMap`) e `InstancedMesh`.
2. **Modo Render Foto (Path Tracing progressivo client-side):** `three-gpu-pathtracer` (ou equivalente WebGPU compute quando disponível) acionado sob demanda sobre a mesma cena do `ArchModel`, produzindo iluminação global real, reflexos físicos, vidros refrativos e sombras suaves em 3–15 segundos no navegador, com exportação em alta resolução (2K/4K).
