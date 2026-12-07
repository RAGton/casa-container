# Roadmap do Realism Engine (`REALISM_ENGINE_ROADMAP`)

Evolução incremental em 5 fases sobre o Three.js atual (`0.187.0`), sem quebrar o CAD nem a Casa Container v14.

---

## Fase R1 — Materiais PBR Reais e Escala Física
- **Escopo:** Introduzir `PBRMaterialRegistry` com `normalMap`, `roughnessMap`, `aoMap`, UV tiling em escala física (metros) e `MeshPhysicalMaterial` (`transmission`, `ior`, `clearcoat`) para vidros e metais.
- **Dependências:** `MATERIALS_LIBRARY.md` (P4).
- **Aceite:** Materiais diferenciam claramente brilho/rugosidade/relevo sob luz solar; zero regressão de memória WebGL.

## Fase R2 — Iluminação Física, Céu e HDRI
- **Escopo:** Substituir gradiente 2D por `Sky.js` físico sincronizado com `solarHour`/`northDeg`, adicionar HDRI arquitetônico via `PMREMGenerator` (com fallback `RoomEnvironment` offline) e sombras com frustum dinâmico para `free_cad`.
- **Aceite:** Variação realista entre amanhecer, meio-dia, pôr do sol e noite em `free_cad` e `v14`.

## Fase R3 — Pós-processamento Tempo Real (`EffectComposer`)
- **Escopo:** Pipeline `RenderPass → GTAOPass → UnrealBloomPass (sutil) → SMAAPass → OutputPass` com toggle de qualidade (`Econômico` / `Padrão` / `Alto`).
- **Risco técnico:** Queda de FPS em GPUs integradas; mitigado por escala de resolução no `GTAOPass` e fallback direto.
- **Aceite:** `>= 45 FPS` em PC intermediário (`1280×720`) com oclusão de contato visível nos cantos de paredes e móveis.

## Fase R4 — Assets 3D e Instanciação (`InstancedMesh` + `.glb`)
- **Escopo:** Carregamento assíncrono de modelos `.glb` (vegetação, móveis, luminárias) com cache e `InstancedMesh` para elementos repetidos.
- **Aceite:** Redução de draw calls na v14 (`< 300` draw calls) e biblioteca visual realista em `free_cad`.

## Fase R5 — Modo Render Foto (Path Tracing Progressivo no Navegador)
- **Escopo:** Integrar `three-gpu-pathtracer` (ou módulo WebGPU compute quando disponível) acionado sob demanda pelo botão `Render Foto` para gerar imagens com iluminação global real, reflexos físicos e exportação 2K/4K.
- **Risco técnico:** Tempo de convergência em cenas complexas e compatibilidade de shaders com materiais customizados; mitigado por conversão padronizada para `MeshPhysicalMaterial` e barra de progresso cancelável.
- **Aceite:** Renderização progressiva funcional 100% no navegador, sem servidor externo, exportando PNG de alta resolução.
