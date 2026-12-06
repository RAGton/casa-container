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
| Motor 3D Three.js PBR + Fase 8A | **Implementada** | `renderer3d.js`: 10 etapas, solar, 1ª pessoa dinâmica, 7 câmeras padrão, `frameProject`/`frameEntity`, `Orbit`/`Pan`, pausa de loop e zero vazamento WebGL |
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
