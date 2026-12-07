# Especificação Técnica e UX — Experiência Obra 3D do GarCAD (`3D_UX_SPEC`)

**Status:** Proposta técnica da Missão 08 (etapa de auditoria e especificação; implementação de UI coordenada após conclusão da frente Shell Global / Rail CAD).  
**Arquivos analisados:** `renderer3d.js`, `app.js`, `index.html`, `styles.css`, `docs/CAD_ENGINE.md`, `docs/RENDER_ENGINE.md`.

---

## 1. Auditoria Técnica do Estado Atual (`renderer3d.js`)

### 1.1 O que já funciona bem
- **Motor WebGL PBR:** `THREE.WebGLRenderer` (`antialias: true`, `pixelRatio <= 2`, `SRGBColorSpace`, `ACESFilmicToneMapping` exposição `1.06`, `PCFSoftShadowMap`).
- **Iluminação e Ambiente:** `RoomEnvironment` via `PMREMGenerator`, `HemisphereLight`, `DirectionalLight` solar com shadow map `2048×2048`, céu procedural dia/noite (`_updateSky`), `FogExp2` e `setSolar(hour, northDeg)`.
- **Modos existentes:** 10 etapas construtivas (`constructionStage`), corte de telhado (`cutaway`), 1ª pessoa (`WASD` + mouse), cortes 3D hidráulico/elétrico, tomadas ABNT 3D, paleta em tempo real e captura PNG (`capturePngDataUrl`).
- **Dualidade v14 / `free_cad`:** `_rebuildScene()` preserva integralmente a cena PBR da Casa Container v14 e renderiza projetos `free_cad` via `_buildGenericArchScene()`.

### 1.2 Limitações e Pontos de Melhoria Identificados
1. **Proliferação de botões soltos:** `index.html` exibe 18 botões em `.floating-controls.top-left` + 2 painéis flutuantes (`.solar-control`, `.palette-control`) + `.stepper-panel`, causando sobreposição sobre o modelo 3D em resoluções menores (`<= 1366px`).
2. **Câmeras acopladas à v14:** `setPreset(name)` usa coordenadas fixas do lote `10×50 m` (`cx = -0.49`, `cz = -4.5`). Projetos `free_cad` não possuem vistas padrão calculadas pelo bounding box nem enquadramento do elemento selecionado.
3. **1ª Pessoa acoplada à v14:** `setFirstPerson()` e `_animate()` restringem a posição da câmera aos limites `x ∈ [-4.75, 4.75]`, `z ∈ [-24.2, 24.2]` e `inHouseFootprint`.
4. **Ciclo de recursos e performance WebGL:**
   - `_rebuildScene()` descarta `o.geometry.dispose()`, mas **não descarta materiais criados dinamicamente** (ex.: `new THREE.MeshStandardMaterial(...)` dentro de `_buildRealisticFurniture`).
   - `_animate()` executa `requestAnimationFrame` continuamente mesmo quando `#view3d` não está ativo.
5. **Ausência de plano de corte (`clippingPlanes`) configurável** e ausência de alternância explícita de modo de navegação (`Orbitar` / `Pan`).

---

## 2. Organização dos Controles (Agrupamento Proposto)

Substituir os 18 botões soltos por **4 grupos compactos** em uma barra superior/dock 3D colapsável, usando a paleta grafite GarCAD (`--bg-panel: #161d26`, `--bg-card: #1e2733`, `--accent: #38bdf8`) e ícones SVG consistentes:

| Grupo | Controles | Comportamento |
| --- | --- | --- |
| **1. Câmeras** | Seletor dropdown/popover: `Perspectiva`, `Fachada`, `Fundos`, `Lateral Esquerda`, `Lateral Direita`, `Superior`, `Isométrica` (+ presets específicos da v14 em subseção quando `parametric_v14`) | Calcula posição/alvo automaticamente via `Box3` da cena ativa (`archModel` ou `layout` v14). Modo `Isométrica` / `Superior` ajusta FOV/projeção limpa. |
| **2. Navegação** | `Orbitar`, `Pan`, `Zoom +/-`, `Enquadrar Projeto`, `Enquadrar Selecionado` | Alterna `OrbitControls.mouseButtons` (`ROTATE` vs `PAN`), e `frameBounds(box)` / `frameSelected(selectionManager)` centraliza a câmera com margem de 15%. |
| **3. Modos de Visualização** | `Modelo Completo`, `Estrutura` (oculta acabamentos/móveis), `Telhado` (corte), `1ª Pessoa`, `Hidráulica`, `Elétrica`, `Instalações` (ambos) | Unifica toggles dispersos. Em `free_cad`, oculta modos exclusivos da v14 (`Hidráulica`/`Elétrica` v14) se não houver instalações. |
| **4. Apresentação** | Popovers compactos (1 aberto por vez): `Iluminação (Dia/Noite + Tomadas)`, `Simulação Solar`, `Materiais e Cores`, `Renderização (Foto PNG + Qualidade)`, `Etapas Construtivas` | Evita múltiplos painéis abertos simultaneamente sobre o viewport 3D. |

---

## 3. Melhorias de Qualidade Visual e Performance (`renderer3d.js`)

1. **Pausa de Renderização Fora da Aba 3D:** `setActive(isVisible)` pausa/retoma o loop `_animate()` quando o usuário está no Dashboard ou em 2D, zerando uso de GPU em segundo plano.
2. **Descarte Seguro de Materiais:** Rastrear materiais não-compartilhados criados em `_rebuildScene()` (ex.: via `userData.ownedMaterial = true`) e chamar `o.material.dispose()` no cleanup.
3. **Enquadramento Universal (`frameBounds` / `frameSelected`):** Calcular `THREE.Box3().setFromObject(this.rootGroup)` (ignorando `GridHelper`/`AxesHelper` quando houver entidades) para posicionar qualquer vista ortogonal/isométrica/perspectiva.
4. **Plano de Corte Horizontal Opcional:** Suporte a `renderer.localClippingEnabled = true` para corte em altura configurável sem destruir geometria.
5. **Preservação de Performance:** Manter `pixelRatio <= 2` e shadow map `2048×2048` como padrão; adicionar preset opcional `Econômico` (`pixelRatio = 1`, sombras `1024`) apenas sob escolha do usuário.

---

## 4. Plano Incremental de Implementação (Após Liberação dos Arquivos Compartilhados)

- **Fase 8A (`renderer3d.js` puro — CONCLUÍDA):**
  - Implementados `setActive(visible)` (pausa/retomada de `_animate()`), `getSceneBounds()`, `frameBounds()`, `frameProject()`, `frameEntity(entityId)`, 7 câmeras padrão (`setStandardCamera`), `setNavMode('orbit' | 'pan')`, limites dinâmicos na 1ª pessoa em `free_cad` e descarte seguro de materiais/texturas não-compartilhadas (`_disposeObjectResources`).
  - **Evidência WebGL (Chromium `158.0.8127.88`, 15 rebuilds):** `free_cad` estável em `geometries: 5, textures: 6`; `v14` estável em `geometries: 1271, textures: 18` (`0` vazamentos, `0` erros de console).
- **Fase 8B (UI `#view3d` — CONCLUÍDA):**
  - Substituídos os 18 botões soltos por `.toolbar-3d` em 4 grupos (`Câmeras`, `Navegação`, `Modos`, `Apresentação`) com SVGs grafite GarCAD e popovers exclusivos (`.pop-3d`, apenas 1 aberto por vez).
  - Controles exclusivos da v14 ocultados automaticamente em `free_cad` (`.v14-only-3d`).
  - `switchView(view)` conectado a `r3d.setActive(view === '3d')` e `r3d.frameProject()` automático ao entrar em 3D no modo `free_cad`.

---

## 5. Critérios de Aceitação e Teste

1. **Compatibilidade v14:** Todos os presets legados, 10 etapas, solar, 1ª pessoa, hidráulica/elétrica 3D e `Foto 3D` continuam funcionando sem regressão.
2. **`free_cad`:** Todas as 7 câmeras padrão + `Enquadrar Projeto` + `Enquadrar Selecionado` funcionam sobre paredes/cômodos/aberturas genéricos.
3. **Performance:** Loop `_animate()` interrompido quando fora da aba `3d`; zero crescimento contínuo de `renderer.info.memory.geometries` / `textures` após múltiplos rebuilds.
4. **Responsividade e Console:** Zero sobreposição de painéis em `1280×720` e `1440×900`; **0 erros de console** no Chromium e `npm test` 100% verde.
