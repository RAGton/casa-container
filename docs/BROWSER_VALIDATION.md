# Validação de Integração Real no Navegador (`BROWSER_VALIDATION`)

Data: 2026-12-06  
Navegador: **Chromium `158.0.8127.88`** (headless via `playwright-core` com WebGL SwiftShader, servidor HTTP local `127.0.0.1`)

## 1. Resumo dos Resultados

Todas as etapas críticas foram validadas em navegador real com **0 erros de console**, **0 exceções (`pageerror`)** e **0 falhas de rede**.

| Etapa | Cenário Validado | Resultado | Evidência Observada |
| --- | --- | --- | --- |
| 1.1 | Inicialização completa e módulos JS | **PASS** | `CasaData`, `CasaBudget`, `CasaSecurity`, `CasaProjectStorage`, `__casaR3D` carregados |
| 1.2 | Dashboard + criação de múltiplos projetos | **PASS** | 2 projetos criados via `#btnDashNewTemplate` |
| 1.3 | Isolamento entre projetos | **PASS** | Edição de `slLeftQuarto=4.15` + paleta `Terracota` no Projeto 1 manteve Projeto 2 em `3.5` |
| 1.4 | Renomear, duplicar e excluir | **PASS** | Diálogos `prompt` e `confirm` validados; contagem de cards `2 -> 3 -> 2` |
| 2 | IndexedDB real (`arquiteto-virtual-projects-db`) | **PASS** | Banco criado ao lado de `casa-container-db`; stores `projects` (2 registros) e `meta` persistidos após `reload()` |
| 2b | Fallback `localStorage` sem IndexedDB | **PASS** | Contexto com `window.indexedDB = undefined` salvou e recuperou projeto após `reload()` (`fbCount=1`) |
| 3 | Autosave rápido com debounce | **PASS** | 5 alterações consecutivas em `<100ms` transicionaram `#saveStatusIndicator` (`"Salvando..."` → `"Salvo"`) e persistiram valor final (`4.15`) |
| 4 | Integridade do template v14 | **PASS** | Importação de `templates/casa-container-v14-original.json` exibiu `80,49 m²`, `17,45 m²` e `R$ 433.725` |
| 5 & 7 | Exportar/reimportar JSON + rejeição XSS | **PASS** | JSON v2 exportado (`palette` incluída) e reimportado; payload `<script>window.__xssHit=true</script>` rejeitado com feedback `.error` e `__xssHit === false` |
| 6 | PWA Service Worker e modo offline | **PASS** | SW ativo (`casa-container-v26`, `31` URLs em cache incluindo `project-security.js`); `setOffline(true)` + `reload()` manteve Dashboard com 4 projetos e abertura no editor |

## 2. Defeito Encontrado e Corrigido Durante a Validação

- **Defeito:** Na primeira execução em navegador limpo, `initApp()` chamava `recompute(true)` antes de `await projectStorage.init()`. Como `recompute()` aciona `savePersisted()`, a chave legada `casa_container_v14` era gravada no `localStorage` antes da migração, fazendo `migrateLegacyV14IfEmpty()` criar um projeto fantasma adicional em sessão nova.
- **Correção em [app.js](file:///home/ragton/Projetos/casa-container/app.js):** `await projectStorage.init()` foi movido para antes de `recompute(true)` em `initApp()`, e adicionado `flushPendingSave()` ao clicar em `← Projetos` (`#btnBackToProjects`) para garantir gravação imediata antes de voltar ao Dashboard.
- **Revalidação:** Após a correção, a suíte E2E passou integralmente (`2` projetos criados = `2` cards no Dashboard).

## 3. Limitações Restantes

- O teste de `QuotaExceededError` em IndexedDB não foi forçado fisicamente em disco no Chromium (validado apenas o caminho de tratamento de erro e o fallback quando `indexedDB` é indisponível).
- Os interpoladores legados de [section.js](file:///home/ragton/Projetos/casa-container/section.js) continuam lendo dados estáticos internos de `CasaData` e `CasaBudget`.
