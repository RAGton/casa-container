# Decisões Arquiteturais (ADR)

## ADR-001 — Preservação da v14 sem reescrita imediata
- **Contexto:** O repositório possui uma aplicação funcional (v14) com 12.483 linhas de código em JS Vanilla, Three.js PBR, 2D SVG, engenharia e orçamento regional.
- **Decisão:** Manter a stack atual (HTML/CSS/JS modular + Node.js para testes) durante as fases P0 e P1, evoluindo por extração incremental de módulos em vez de reescrever o projeto em React/TypeScript agora.
- **Consequência:** Zero risco de regressão na v14; futura migração de UI ou tipagem (TypeScript/JSDoc) pode ocorrer de forma gradual após estabilizar o `PROJECT_SCHEMA`.

## ADR-002 — Divergência do Orçamento de Referência (R$ 474.198,18 vs R$ 433.725,45)
- **Contexto:** A referência histórica citada era R$ 474.198,18, porém a execução determinística de `CasaBudget.computeBudget` com `DEFAULT_CONFIG` retorna **R$ 433.725,45**.
- **Decisão:** Não forçar o valor antigo no código. Documentar a divergência causada pela reprecificação regional (`PRICE_BASE` `mt-2026-09c`), inclusão de frete/munck no valor do container e atualização da porta da Sala de TI.
- **Consequência:** Os testes de regressão da v14 usarão `80,49 m²` e `R$ 433.725,45` como baseline real atual.

## ADR-003 — Separação Estrita entre Motor Determinístico e IA
- **Contexto:** A evolução prevê um Arquiteto Virtual com IA (P7) além de orçamento auditável (P6).
- **Decisão:** A IA nunca calculará orçamentos nem manipulará geometria ou banco diretamente. Todas as mutações passarão por comandos tipados e validados no núcleo CAD/Orçamento.
- **Consequência:** Orçamentos permanecem 100% determinísticos, reproduzíveis e auditáveis.

## ADR-004 — Adiamento Completo de SaaS e Paywalls (P9)
- **Contexto:** A prioridade é construir um software de arquitetura sólido antes de monetização.
- **Decisão:** Não implementar login, banco remoto, planos ou bloqueios comerciais nas fases P0–P8, preparando apenas interfaces de persistência (`StorageAdapter`) desacopladas.

## ADR-005 — Estratégia de Preservação Git e StorageAdapter em IndexedDB Separado
- **Contexto:** O repositório possuía alterações não commitadas do usuário sobre o commit `fec92ef` (porta de madeira da Sala de TI e ajustes de cache), além das adições de auditoria e Missão 02. `compras.js` já utilizava `casa-container-db` no IndexedDB.
- **Decisão:** Não descartar alterações nem criar tag histórica sobre estado misto. Criar banco IndexedDB dedicado (`arquiteto-virtual-projects-db`) em `project-storage.js` com fallback automático para `localStorage` e migração automática da chave legada `casa_container_v14`, evitando colisão de versão com `compras.js`.
- **Consequência:** Zero perda de dados para usuários existentes e testabilidade completa em Node.js.

## ADR-006 — Fundações como Entidades de Nível no ArchModel (Fase 2)
- **Contexto:** A v14 calcula sapatas em `data.js` (`computeFootings`) de forma determinística, mas fora do modelo arquitetônico: não são editáveis, não têm Undo/Redo e não respeitam o Vertical Datum introduzido na Fase 1. O Roadmap P2 exige "pilares, vigas, lajes, telhados" como entidades complementares.
- **Decisão:** Criar `geometry/foundation-geometry.js` como módulo puro (sem DOM) e persistir as fundações em `level.entities.foundations` do ArchModel, com quatro tipos (`sapata`, `bloco`, `baldrame`, `pedestal`). Cada fundação carrega `reference` do Vertical Datum (`foundation_base`, `foundation_top`, `plinth_top`) e `elevation`, de modo que a posição vertical é sempre derivada do datum — nunca um número solto. A conversão da v14 é **opt-in** (`options.footings`): `fromLegacyV14` só cria fundações quando recebe as sapatas legadas, preservando `computeLayout`, `computeBudget` e a baseline `80,49 m²` / `R$ 433.725,45` sem alteração.
- **Consequência:** ArchModel permanece a única fonte de verdade geométrica; mutações passam por `CommandManager` (Undo/Redo atômico), importação é sanitizada em `project-security.js` e a quantificação de fundações é determinística e auditável. Nenhuma mudança em `data.js`/`budget.js`.
