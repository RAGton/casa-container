# Arquitetura de Renderização (`RENDER_ENGINE`)

## 1. Estado Atual (`renderer3d.js`)

- **Biblioteca:** `three` `^0.187.0` (`OrbitControls`, `RoomEnvironment`).
- **Materiais:** `MeshStandardMaterial` com texturas procedurais geradas em `<canvas>` (`paintContainerSurface`, bump, roughness, madeira, alvenaria, paver, grama).
- **Iluminação:** Luz solar direcional com shadow map, luz ambiente/hemisférica, modo Dia/Noite, simulador solar (hora `6h–18h` e ângulo Norte `0°–345°`) e luzes por cômodo.
- **Recursos:** 10 etapas construtivas, corte de telhado, modo 1ª pessoa (WASD + mouse), cortes hidráulico/elétrico 3D e captura PNG (`capturePngDataUrl`).
- **Ponto de atenção:** `_rebuildScene()` reconstrói a cena inteira a cada mudança de estado; precisa de política explícita de `dispose()` de geometrias/materiais/texturas para evitar vazamento de memória WebGL em sessões longas.

## 2. Evolução Planejada (P4–P5)

1. **Gerenciamento de Recursos WebGL (Implementado na Fase 8A):** Materiais compartilhados em `this.mats` marcados com `userData.shared = true`; `_disposeObjectResources()` descarta geometrias, materiais e texturas não-compartilhadas a cada `_rebuildScene()`. `setActive(visible)` pausa o loop `requestAnimationFrame` fora da aba 3D.
2. **Câmeras e Navegação Universal (Implementado na Fase 8A):** `getSceneBounds()`, `frameProject()`, `frameEntity(entityId)`, `setStandardCamera()` (7 vistas padrão) e `setNavMode('orbit' | 'pan')` para `free_cad` e `v14`.
2. **Materiais PBR Completos:** Suporte a `map`, `normalMap`, `roughnessMap`, `aoMap`, escala física em metros (UV tiling proporcional às dimensões reais) e rotação de textura.
3. **Iluminação e Pós-processamento:**
   - Tone mapping (`ACESFilmicToneMapping`) calibrado e exposição ajustável.
   - Suporte opcional a HDRI externo/local via `PMREMGenerator` mantendo `RoomEnvironment` como fallback offline.
   - Vidros com `MeshPhysicalMaterial` (`transmission` / reflexo controlado) e modo de qualidade (Rascunho / Padrão / Alta Resolução) para preservar fluidez no editor.
4. **Câmeras e Cenas Salvas:** Persistir posições de câmera (`position`, `target`, `fov`, `solarHour`, `nightMode`) no projeto e permitir renderização em alta resolução (ex.: 2×/4× `pixelRatio` offscreen).
