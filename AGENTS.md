# AGENTS.md — Contrato de Desenvolvimento do Arquiteto Virtual AI

Este documento define as regras permanentes de arquitetura, preservação, qualidade e fluxo de trabalho para qualquer agente ou engenheiro atuando neste repositório.

## 1. Visão Geral e Arquitetura Atual

O projeto nasceu como uma aplicação web estática/PWA (sem bundler e sem TypeScript) para planejamento paramétrico da **Casa Container 40ft HC + Módulo Central Steel Frame** em lote 10×50 m.

- **Entrada:** `index.html`, `styles.css`, `manifest.json`, `sw.js`
- **Núcleo paramétrico e cálculos:**
  - `data.js` (`CasaData`): constantes da Casa Container, `DEFAULT_CONFIG`, `clampConfig`, `computeLayout`, `computeFootings`, quantitativos hidráulicos/elétricos e catálogo de móveis.
  - `budget.js` (`CasaBudget`): base de preços regional (`PRICE_BASE` `mt-2026-09c`), `computeBudget` e exportação CSV.
  - `compras.js`: catálogo de materiais de obra e checklist com persistência em `IndexedDB` (fallback para `localStorage`).
- **Motores de visualização:**
  - `renderer2d.js` (`Renderer2D`): planta baixa 2D em SVG interativo (zoom, pan, camadas, edição/rotação de móveis, trena, exportação SVG).
  - `lot2d.js` (`Lot2DRenderer`): planta do terreno 10×50 m em SVG.
  - `section.js` (`SectionRenderer`): engenharia (sapatas, sistemas de piso, corte transversal, áreas e gerador de dossiê HTML/PDF).
  - `renderer3d.js` (`Renderer3D`): motor WebGL PBR usando `three` (`^0.187.0` via `importmap`), texturas procedurais em `<canvas>`, 10 etapas construtivas, simulador solar, paleta em tempo real, modo 1ª pessoa e cortes hidráulico/elétrico 3D.
- **Controlador:** `app.js` (ES module importando `Renderer3D`, gerenciando `state`, `localStorage` sob a chave `casa_container_v14`, histórico `undoStack`/`redoStack` e eventos de UI).
- **Template preservado:** `templates/casa-container-v14-original.json`.

## 2. Como Executar o Projeto

Não há etapa de build. Basta servir a raiz do repositório via HTTP estático (necessário para ES modules e `importmap` do Three.js):

```bash
npx serve .
# ou
python3 -m http.server 8080
```

## 3. Como Executar os Testes

```bash
npm test
```

Os testes de regressão em `tests/` validam o modelo paramétrico (`data.js`) e o orçamento (`budget.js`) da Casa Container v14 sem dependências externas, usando `node --test`.

## 4. Regras de Programação e Preservação

1. **Preservar a v14:** Nunca quebrar `CasaData.computeLayout(DEFAULT_CONFIG)` (área interna coberta `80,49 m²`) nem `CasaBudget.computeBudget` sem testes de regressão e justificativa registrada em `docs/DECISIONS.md`.
2. **Evolução incremental:** Não reescrever o projeto inteiro nem introduzir frameworks/bundlers sem decisão arquitetural documentada.
3. **Separação de responsabilidades:**
   - Geometria, regras construtivas e quantitativos ficam em módulos puros (testáveis em Node.js, sem dependência de DOM).
   - Orçamento é determinístico e auditável, separado de renderização e separado da futura IA.
   - A futura IA nunca altera estado persistido ou geometria diretamente; deve operar via comandos/contratos validados.
4. **Segurança desde o primeiro dia:**
   - Validar tipo, esquema e tamanho de qualquer arquivo JSON importado.
   - Nunca usar `eval`, `new Function` ou injetar dados externos não sanitizados em `innerHTML`.
5. **Sem SaaS prematuro:** Não implementar login, paywalls ou cobrança antes da maturidade do software de arquitetura (P0–P8).

## 5. Arquivos Protegidos (Não Modificar Sem Justificativa Técnica)

- `templates/casa-container-v14-original.json` (referência imutável da v14).
- `data.js` e `budget.js` (alterações exigem execução e atualização consciente dos testes de regressão).
- `sw.js` e `manifest.json` (atualizar `CACHE_NAME` apenas quando ativos estáticos em cache forem alterados).

## 6. Fluxo Obrigatório para Novas Funcionalidades

1. Descrever o problema e critérios de aceitação.
2. Identificar módulos afetados e verificar impacto em `docs/ARCHITECTURE.md` e `docs/IMPLEMENTATION_STATUS.md`.
3. Implementar de forma modular.
4. Executar `npm test` e verificar console/interface no navegador.
5. Atualizar `docs/IMPLEMENTATION_STATUS.md` e registrar decisões relevantes em `docs/DECISIONS.md`.
