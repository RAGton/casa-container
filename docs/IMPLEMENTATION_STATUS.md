# Status Real de Implementação

Classificação rigorosa conforme auditoria:
- **Implementada:** funcional ponta a ponta no estado atual.
- **Parcial:** existe parcialmente na UI ou no código, com lacunas.
- **Simulada:** visual/estática ou apenas demonstrativa.
- **Inexistente:** não existe no código atual.

| Funcionalidade | Status | Evidência / Observação |
| --- | --- | --- |
| Planta 2D paramétrica (Casa Container) | **Implementada** | `renderer2d.js`, sliders de divisórias em `index.html` e `data.js` |
| Planta do Terreno 50×10 m | **Implementada** | `lot2d.js`, toggles hidráulica/elétrica |
| Motor 3D Three.js PBR + UX Obra 3D | **Implementada** | `renderer3d.js` + `.toolbar-3d` (4 grupos GarCAD, 7 câmeras padrão, popovers exclusivos, `Orbit`/`Pan`, pausa de loop, zero vazamento WebGL) |
| Simulador Solar e Modo Dia/Noite | **Implementada** | `renderer3d.js` + controles em `index.html` |
| Modo 1ª Pessoa (WASD + mouse) | **Implementada** | `renderer3d.js` |
| Cortes 3D Hidráulico e Elétrico | **Implementada** | `renderer3d.js` + legendas |
| Paleta de cores em tempo real | **Implementada** | `app.js` + `renderer3d.js` (salva apenas em `localStorage`, não no `.json`) |
| Edição de móveis 2D (arrastar, girar, excluir) | **Implementada** | `renderer2d.js` + `app.js` |
| Trena / medição livre 2D | **Implementada** | `renderer2d.js` (snap de 0,05 m) |
| Desfazer (`Undo`) | **Implementada** | Botão `#btnUndo` + `Ctrl+Z` (`MAX_HISTORY = 30`) |
| Refazer (`Redo`) | **Implementada** | Botão `#btnRedo` + `Ctrl+Y`/`Ctrl+Shift+Z` em `index.html` e `app.js` |
| Autosave local (`localStorage`) | **Implementada** | Chave única `casa_container_v14` |
| Exportar / Importar `.JSON` | **Implementada** | `project-security.js` valida tamanho (`2 MB`), profundidade (`12`), prototype pollution e XSS; export inclui `palette` |
| Dashboard local multi-projetos | **Implementada** | `project-storage.js` (`IndexedDB` + fallback `localStorage` + migração v14) e UI em `index.html`/`app.js` (criar, abrir, duplicar, renomear, excluir, importar, exportar) |
| Exportar SVG e Foto PNG 3D | **Implementada** | `btnExportSvg` e `btnSnap3d` |
| Dossiê técnico para PDF (impressão) | **Implementada** | `section.js` (`buildDossierHtml`) + modal |
| Orçamento paramétrico (SINAPI/MT) e CSV | **Implementada** | `budget.js` + aba Orçamento |
| Checklist de Compras (`IndexedDB`) | **Implementada** | `compras.js` |
| Dashboard multi-projetos (criar, duplicar, excluir) | **Inexistente** | Apenas 1 projeto ativo por vez |
| Editor CAD livre (paredes/cômodos genéricos) | **Inexistente** | Restrito às divisórias dos 2 containers |
| Múltiplos sistemas construtivos genéricos | **Inexistente** | Apenas Container + Steel Frame + Alvenaria de muro |
| Biblioteca PBR externa / móveis customizados 3D | **Inexistente** | Apenas formas procedurais em `renderer3d.js` |
| Arquiteto Virtual com IA (chat + function calling) | **Inexistente** | Não implementado |
| Exportação DXF / GLB | **Inexistente** | Não implementado |
| Autenticação / Cloud / SaaS | **Inexistente** | Fora de escopo nas fases P0–P8 |
| Testes automatizados de regressão | **Implementada** | `tests/regression.test.js`, `tests/storage-security.test.js`, `tests/arch-model.test.js` e `tests/command-manager.test.js` (`23` testes) |
| Modelo Arquitetônico Genérico (P2) | **Implementada** | `arch-model.js` (`Project`, `Level`, `Wall`, `Room`, `Opening`, `Furniture`), detecção de cômodos fechados (`detectClosedRoomsFromWalls`) e validação de colisão/limites de aberturas |
| SelectionManager & SnapEngine | **Implementada** | `selection-manager.js` (seleção múltipla, mover, excluir em cascata) e `snap-engine.js` (grid, endpoint, midpoint, intersection, alignment) |
| CommandManager & Ferramentas CAD P0 | **Implementada** | `command-manager.js` (`move_entity`, `resize_entity`, `update_entity`, `duplicate_entity`, `split_wall`, `merge_walls`, `set_material`, transações atômicas) e Inspetor editável |
| Renderização 2D/3D de Edificação Genérica | **Implementada** | `renderer2d.js` (`_renderGenericArchModel` c/ grade/eixos/escala) e `renderer3d.js` (`_buildGenericArchScene`) para `projectMode: 'free_cad'` (inicia vazio) |
| Shell Global, Rail CAD SVG e Parâmetros Contextuais (Missão 07) | **Implementada** | `index.html`, `styles.css` e `app.js`: topbar em linha única (1366×768 e 1920×1080) com menu `Arquivo ▾`, rail CAD com ícones SVG `1.5px` em 3 grupos e `cadParamsPanel` contextual por ferramenta |
| PoC Path Tracing WebGL2 (Missão R0) | **Implementada (PoC)** | `poc-pathtracing/` com `three-gpu-pathtracer@0.0.28` + `three@0.187.0` (`720p`/`1080p`/`1440p`, exportação PNG, cancelamento) |
| PBR Material Engine (Missão R1) | **Implementada** | `pbr-material-registry.js` (16 materiais arquitetônicos, escala física em metros, cache sem duplicação, fallback offline, `dispose`) |
| Domínio Terreno/Implantação e Templates (Missão 10 — Passos 3 e 4) | **Implementada** | `arch-model.js` (`site`, recuos 4 orientações), `template-registry.js` (`minha-casa-container` isolado), `command-manager.js` e modal de criação (Vazio vs Template) em `index.html`/`app.js` |
| Planta 2D e Obra 3D integradas ao Terreno (Missão 10 — Passos 5 e 6) | **Implementada** | `renderer2d.js` (`_renderGenericSite`, `#archBuildingGroup`, `_clientToBuilding`) e `renderer3d.js` (`_buildGenericSite3D`, `buildingGroup` com `site.placement` único e `PBRMaterialRegistry`) |
| Recuperação Visual 2D/3D e Correção `fromLegacyV14` (Passo 6.1) | **Implementada** | `arch-model.js` (centro dos móveis + `isExternal`), `renderer3d.js` (materiais diferenciados, pérgola, esquadrias, `_buildRealisticFurniture`), `renderer2d.js` (`resetView` proporcional ao viewport), `app.js` (KPI `80,48 m²` / `42,62 m²`) |
| Construction Intelligence Engine — Fases A–C + Custo Preliminar | **Implementada** | `construction/component-registry.js`, `construction/assembly-engine.js`, `engineering/quantity-engine.js`, `engineering/cost-engine.js`, integração `ArchModel`/`CommandManager`/Inspetor Drywall (`39/39` testes) |
| Isolamento Multi-Projeto/Perfil (`ownerId`) & Espelhamento Total `ArchModel` | **Implementada** | `project-storage.js` (`ownerId`, `project.data.compras`), `project-security.js`, `section.js` (Engenharia/Orçamento/Dossiê dinâmicos), `compras.js` (`buildProjectComprasCatalog`), `app.js` (KPIs dinâmicos, `buildThumbSvg` real, `full-width-view`, Inspetor `furniture`/`site_element`, `#garcadDialogModal`/`#garcadToast`, sidebar mobile recolhida), `styles.css`, `tests/project-isolation-engines.test.js` (`48/48` testes) |
| GarCAD Construction Intelligence (Auditoria Funcional & Fatia Vertical Real) | **Implementada** | `construction/component-registry.js` (procurement + 4 coberturas), `construction/assembly-engine.js` (`boardOrientation` + 5 composições), `engineering/quantity-engine.js` (`unitMassSpec`, `specificationSource` explícita vs hipótese), `engineering/cost-engine.js` (4 origens de preço, `bySystem`, `byWall`, M.O. configurável), `construction/material-intelligence.js` (comparador multicritério cobertura/parede), `ai/construction-tools.js` (13 ferramentas LLM-agnósticas com aprovação explícita + Undo/Redo), `renderer2d.js`/`renderer3d.js` (camadas físicas + Raio-X 3D drywall), `app.js`/`section.js`/`compras.js` (inspetor individual de componentes + preço inline + materiais por cômodo + fornecedor/pendência em Compras), `tests/construction-intelligence-vertical.test.js` (`55/55` testes) |
| Integridade Multi-Projeto & Motor Gráfico 2D/3D Individualizado | **Implementada** | `app.js` + `project-storage.js` (remoção de fallback legado v14 no boot, `skipSave` ao abrir, fila atômica `projectSaveChain`, proteção contra sobrescrita `free_cad` ↔ `parametric_v14`), `renderer3d.js` (`InstancedMesh` em nervuras corrugadas de containers, montantes Steel Frame/Drywall, terças/tesouras/telhas de cobertura, deck ripado, pérgola, garagem metálica, torre d'água, passarela modular e paisagismo), `renderer2d.js` (diferenciação por sistema construtivo + portas com folha/arco 90° + janelas duplas), `tests/project-identity-persistence.test.js` (`58/58` testes) |
| Motor Geométrico e Coordenadas CAD (Fase 1) | **Implementada** | `geometry/viewport-transform.js` (`screenToWorld`/`worldToScreen`/`zoomViewBox`/`panViewBox` em um único canal), `ResizeObserver`, `preserveAspectRatio="xMidYMid meet"`, Snap OFF sem snap em grade, HUD coordenada/comprimento/ângulo, enquadramento independente Construção/Lote/Tudo (`8adf4c8`) |
| Saneamento Geométrico e Visual da Planta 2D | **Implementada** | `geometry/plan2d-geometry.js` + `arch-model.js` (`fromLegacyV14` sem paredes diagonais ou aberturas inválidas, 45 móveis categorizados, texto nunca invertido/rotacionado, junções L/T, LOD por zoom) (`851a38e`) |
| Novo Motor de Paredes Paramétricas (Fase 2) | **Implementada** | `geometry/wall-geometry.js` (linha de referência, alinhamentos `center`/`interior`/`exterior`, faces reais, junções L/T/X, detecção paralela/coincidente), 6 modos de criação, parâmetros e 8 sistemas (`concreto`/`vidro`/`personalizado`), operações transacionais (`Mover`, `Dividir` c/ proteção de vãos, `Unir`, `Aparar`, `Estender`, `Rotacionar`, `Duplicar`, `Excluir`, Undo/Redo), integração `Renderer2D`/`Renderer3D`/`SnapEngine`/`QuantityEngine`/`CasaAITools`, `tests/wall-engine.test.js` (`73/73` testes + E2E Chromium) |
| Motor Paramétrico de Fundações (Fase 2) | **Implementada** | `geometry/foundation-geometry.js` (`sapata`/`bloco`/`baldrame`/`pedestal`, validação tipo+geometria, polígono de planta, quantitativos determinísticos de concreto/escavação/forma/armadura, geração paramétrica a partir das paredes), entidades persistentes em `arch-model.js` (`level.entities.foundations`, `createFoundation`/`addFoundation(s)`/`removeFoundation`/`generateFoundationsFromWalls`/`foundationsFromLegacyFootings`), Vertical Datum (`resolveFoundationWorldY` sobre `foundation_base`/`foundation_top`/`plinth_top`), `CommandManager` (`createAddFoundation(s)Command`/`createRemoveFoundationCommand` + mover/redimensionar/duplicar/excluir em cascata com Undo/Redo), `SelectionManager` (seleção e movimento), `project-security.js` (validação e sanitização na importação), render `renderer2d.js` (camada `#archFoundations` com checkbox "Fundações") e `renderer3d.js` (grupo `foundations` ancorado no datum), botão "Gerar Fundações" no painel CAD, `tests/foundation-engine.test.js` (`9/9` testes + validação visual em Chromium) |
