# Auditoria Técnica Completa — Estado Atual (v14)

Data da auditoria: 2026-12-06  
Repositório: `/home/ragton/Projetos/casa-container`

## 1. Resumo Executivo

O software atual é uma aplicação web PWA funcional em **HTML + CSS + JavaScript Vanilla** (sem bundler e sem TypeScript), com dependência única de runtime `three` (`^0.187.0`). O produto está fortemente especializado no projeto paramétrico **Casa Container 40ft HC + Steel Frame (lote 10×50 m)**, identificado internamente pela chave `casa_container_v14`.

## 2. Estado do Git e Preservação da v14

- **Branch ativa:** `main`
- **Último commit:** `fec92ef` (`docs(paleta): telha clara ...`)
- **Tags existentes:** `v1.1.0`, `v1.1.1`, `v1.2.0`
- **Alterações não commitadas detectadas na auditoria:**
  - Modificados: `app.js`, `budget.js`, `compras.js`, `data.js`, `index.html`, `paleta-cores.html`, `renderer2d.js`, `renderer3d.js`, `sw.js` (troca da porta da Sala de TI para madeira maciça R$ 1.250, ajustes de cache/versão `v24`/`v25`/`v29`).
  - Não rastreados: `val-2d-ti.png`, `val-3d-ti.png`.
- **Ação tomada:** Nenhuma alteração do usuário foi descartada ou sobrescrita. Foi gerado o template `templates/casa-container-v14-original.json` e recomenda-se o commit + tag `v14-casa-container-original` após revisão do usuário.

## 3. Validação dos Valores de Referência

| Métrica | Valor de Referência Informado | Valor Calculado Atual | Status / Divergência |
| --- | --- | --- | --- |
| Área interna coberta | `80,49 m²` | `80,49 m²` (`59,49` containers + `17,50` steel frame + `3,50` recepção) | **Exato** |
| Orçamento total (`grandTotal`) | `R$ 474.198,18` | `R$ 433.725,45` (`R$ 305.486,30` material + `R$ 128.239,15` M.O.) | **Divergência explicada** |

**Causa da divergência no orçamento:** O histórico do Git (`b0606a1` até `4bd68fa`) mostra reprecificação regional para Pontes e Lacerda/MT (`PRICE_BASE.version = 'mt-2026-09c'`), inclusão do munck/frete nos R$ 15.000 do container, redução do Steel Frame para R$ 510/m² e ajuste não commitado da porta da Sala de TI para R$ 1.250. O valor atual calculado de forma determinística é **R$ 433.725,45** (base `132,74 m²`, `R$ 3.267,48/m²`).

## 4. Inventário de Arquivos e Tecnologias

| Arquivo | Linhas | Papel |
| --- | ---: | --- |
| `index.html` | 388 | Shell da UI, abas, barra superior, inspetor, sliders e modal de dossiê |
| `styles.css` | 1.577 | Estilos responsivos, tema escuro/claro, impressão PDF |
| `app.js` | 1.370 | Controlador principal, `state`, `localStorage`, undo/redo, import/export JSON |
| `data.js` | 1.812 | Modelo paramétrico da Casa Container, sapatas, hidráulica, elétrica, catálogo |
| `budget.js` | 348 | Orçamento paramétrico regional (Pontes e Lacerda/MT) e exportação CSV |
| `compras.js` | 628 | Checklist de compras com `IndexedDB` + fallback `localStorage` |
| `renderer2d.js` | 1.645 | Motor 2D SVG interativo (camadas, móveis, trena, cotas, export SVG) |
| `lot2d.js` | 666 | Planta do terreno 10×50 m em SVG |
| `section.js` | 990 | Aba Engenharia + gerador HTML do Dossiê PDF |
| `renderer3d.js` | 2.938 | Motor 3D Three.js PBR, texturas procedurais, 10 etapas, solar, 1ª pessoa |
| `sw.js` / `manifest.json` | 48 / 18 | PWA offline-first (Service Worker `casa-container-v25`) |
| `paleta-cores.html` | 73 | Página auxiliar de referência da paleta de cores |

## 5. Bugs, Lacunas e Riscos Identificados

1. **Botão "Refazer" (Redo) ausente na UI:** `redo()` e os atalhos `Ctrl+Y` / `Ctrl+Shift+Z` existem em `app.js`, mas não há botão `#btnRedo` na barra superior.
2. **Divergência inicial no HTML:** `index.html` exibe `value="4.30"` no slider da cozinha, enquanto `DEFAULT_CONFIG.rightCozinhaLen` em `data.js` é `3.50` (corrigido em runtime pelo JS).
3. **Paleta de cores fora do `.json` exportado:** `btnSaveJson` não inclui `state.palette` no arquivo baixado, apenas no `localStorage`.
4. **Segurança na importação JSON:** `inpLoadJson` faz `JSON.parse` sem validar tamanho do arquivo, esquema ou sanitizar strings que são renderizadas via `innerHTML` em `app.js` e `section.js` (risco de XSS via projeto importado malicioso).
5. **Acoplamento ao projeto único:** Toda a geometria, sliders e orçamento assumem exatamente 2 containers 40ft HC + módulo central Steel Frame em lote 10×50 m. Não existe conceito de múltiplos projetos, criação livre de paredes ou outros sistemas construtivos genéricos.
6. **Ausência de testes automatizados:** `npm test` retorna erro (`no test specified`).
7. **Dependências:** `npm audit` reportou **0 vulnerabilidades** (`three` `^0.187.0`).
