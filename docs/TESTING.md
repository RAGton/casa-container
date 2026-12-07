# Estratégia de Testes (`TESTING`)

## 1. Estado Atual (v14)

- Não há suíte de testes automatizados (`package.json` possui placeholder que retorna erro).
- Verificações anteriores foram manuais (evidenciadas pelas capturas `val-2d-ti.png` e `val-3d-ti.png`).

## 2. Pirâmide de Testes Incremental

### Nível 1 — Testes Unitários e de Regressão (Node.js nativo `node --test`)
- **Sem dependências pesadas:** Aproveita Node.js 22+ (`node:test` e `node:assert/strict`) para testar módulos puros (`data.js`, `budget.js`, futuros `cad-engine`, `cost-engine`, `validators`).
- **Validação Obra 3D (Fases 8A/8B):** testadas 7 câmeras padrão, presets v14, `Orbit`/`Pan`, Zoom `+/-`, `Enquadrar`, 1ª pessoa, hidráulica/elétrica, simulador solar, popovers exclusivos, captura PNG e responsividade em `1280×720`, `1366×768`, `1440×900` e `1920×1080` com `0` vazamentos de memória WebGL.
- **Suítes atuais (`npm test`, 23 testes):**
  - `tests/regression.test.js` (4 testes): área `80,49 m²`, `clampConfig`, orçamento `R$ 433.725,45`, template v14.
  - `tests/storage-security.test.js` (9 testes): CRUD, export/import, rejeição de JSON inválido/grande/XSS/prototype pollution, migração v14.
  - `tests/arch-model.test.js` (6 testes): projeto genérico, projeto `free_cad` vazio, paredes, cômodos, aberturas, `SelectionManager`, `SnapEngine` e `fromLegacyV14`.
  - `tests/command-manager.test.js` (4 testes): `execute`/`undo`/`redo`, `runTransaction` com rollback atômico, exclusão em cascata, detecção de cômodos fechados, colisão de aberturas, `resize_entity`, `duplicate_entity`, `split_wall`, `merge_walls` e `set_material`.

### Nível 2 — Testes de Contrato e Segurança
- Validação de importação JSON (rejeição de arquivos malformados, valores `NaN`/`Infinity`, chaves de prototype pollution e strings com payload XSS).
- Validação de comandos da futura IA (P7).

### Nível 3 — Verificação Visual e E2E (Navegador)
- Validado em Chromium `158.0.8127.88` (ver [BROWSER_VALIDATION.md](file:///home/ragton/Projetos/casa-container/docs/BROWSER_VALIDATION.md)):
  - Inicialização sem erros no console, Dashboard multiprojeto, isolamento entre projetos, IndexedDB real (`arquiteto-virtual-projects-db`), fallback `localStorage`, autosave com debounce, integridade v14 (`80,49 m²` / `R$ 433.725`), ciclo export/import JSON, rejeição XSS e modo offline via Service Worker (`casa-container-v26`).
  - **Missão 07 (Shell Global + Rail CAD):** validado em `1366×768` (topbar em linha única `57,19 px`), `1920×1080` e `900×700` com zero erros no console; menu `Arquivo ▾` (`Salvar .JSON`, `Abrir .JSON`, `Exportar SVG`, `Gerar Dossiê PDF`), troca de ferramentas no rail CAD e parâmetros contextuais em `#cadParamsPanel`.

## 3. Critério de Aceitação

Nenhuma alteração em `data.js`, `budget.js` ou no motor de cálculo pode ser considerada concluída sem `npm test` passando 100%.
