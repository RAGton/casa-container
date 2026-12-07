# CONSTRUCTION_INTELLIGENCE_ENGINE.md — Arquitetura e Primeira Entrega

## 1. Auditoria Real do Código Existente

- **`arch-model.js`:** fonte única de verdade geométrica (`Project`, `Level`, `Wall`, `Room`, `Opening`, `Furniture`, `Site`). Passou a suportar `assemblyId` e `assemblyParams` em `Wall` sem duplicar geometria.
- **`command-manager.js`:** gerencia transações reversíveis (`execute`, `runTransaction`, `undo`, `redo`). Estendido com `createSetWallAssemblyCommand`.
- **`pbr-material-registry.js`:** gerencia materiais visuais PBR para WebGL2 e Path Tracer.
- **`budget.js`, `compras.js`, `section.js`:** módulos paramétricos específicos da `casa-container` v14 (preservados integralmente).
- **`renderer2d.js` e `renderer3d.js`:** renderizam diretamente o `ArchModel` mantendo separação entre geometria, composição e visualização.

---

## 2. Módulos Implementados (Primeira Entrega)

| Módulo | Responsabilidade | Schema |
| :--- | :--- | :---: |
| `construction/component-registry.js` | Catálogo de componentes construtivos (guias, montantes, chapas ST/RU, lã mineral, parafusos, fita, massa), com massa e custo de referência claramente identificados (e `null` quando desconhecidos). | `1.0.0` |
| `construction/assembly-engine.js` | Composições construtivas parametrizáveis (`wall-drywall-standard`), calculando `computedThicknessM` e camadas de componentes. | `1.0.0` |
| `engineering/quantity-engine.js` | Quantitativos rastreáveis de parede drywall (área bruta/líquida descontando vãos, perdas, embalagens comerciais arredondadas para cima, peso estimado e fórmulas). | `1.0.0` |
| `engineering/cost-engine.js` | Custo preliminar configurável (`user_configured` vs `reference_estimate` vs `unknown`), separando materiais e mão de obra. | `1.0.0` |

---

## 3. Integração CAD, `Minha Casa Container` e UI

- Em `fromLegacyV14()` (`arch-model.js`), a primeira divisória interna (`idx === 0`) é vinculada à composição `wall-drywall-standard` (`studProfileMm: 48`, `studSpacingM: 0.60`, `boardThicknessMm: 12.5`, `includeInsulation: true`), preservando todas as demais paredes sem alteração automática.
- No Inspetor de Parede (`app.js`), o usuário pode vincular/desvincular a composição, alterar perfil (`48/70/90 mm`), espaçamento (`0,40/0,60 m`), chapa (`12,5/15 mm`) e isolamento, recalculando espessura 2D/3D, área, peso e custo preliminar via `CommandManager` (com Undo/Redo).

---

## 4. Testes e Evidências

- **`npm test`:** `39/39` testes passando (`123,28 ms`), incluindo `5` novos testes em `tests/construction-intelligence.test.js`.
- **Chromium E2E:** desenho de parede, vínculo Drywall, alteração de perfil/espaçamento (`0,10 m` → `0,12 m`), exibição de quantitativos/peso/custo preliminar e restauração via `Undo` com `0` erros de console/página.
