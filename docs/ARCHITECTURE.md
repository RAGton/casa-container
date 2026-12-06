# Arquitetura Proposta — Arquiteto Virtual AI

## 1. Arquitetura Atual (v14)

Atualmente, a aplicação opera como um monólito modular no navegador:
- `app.js` centraliza estado global (`state`), histórico (`undoStack`/`redoStack`), persistência (`localStorage`), DOM e orquestração das 6 abas.
- `data.js` mistura constantes da Casa Container, regras paramétricas (`computeLayout`), sapatas (`computeFootings`), quantitativos e catálogo de móveis.
- `renderer2d.js`, `lot2d.js`, `section.js` e `renderer3d.js` consomem o objeto `layout` produzido por `CasaData`.

## 2. Arquitetura-Alvo Modular

Evolução incremental em camadas desacopladas (sem reescrita imediata):

```text
+-------------------------------------------------------------------+
| UI Shell & Views (Dashboard, Editor 2D, Editor 3D, Orçamento)     |
+-------------------------------------------------------------------+
         |                    |                        |
         v                    v                        v
+----------------+   +-----------------+   +------------------------+
| Command / Undo |   | CAD Engine (P2) |   | AI Orchestrator (P7)   |
| History Bus    |-->| Scene Graph     |   | Function Calling (MCP) |
+----------------+   | Snap / Collision|   +------------------------+
                     +-----------------+               | (comandos)
                              |                        v
         +--------------------+------------------------+
         v                    v                        v
+----------------+   +-----------------+   +------------------------+
| Construction   |   | Materials &     |   | Cost Engine (P6)       |
| Systems (P3)   |   | Objects Lib(P4) |   | Quantitativos + SINAPI |
+----------------+   +-----------------+   +------------------------+
                              |
                              v
+-------------------------------------------------------------------+
| Storage & Export Layer (IndexedDB, JSON v2, SVG, DXF, GLB, PDF)   |
+-------------------------------------------------------------------+
```

## 3. Princípios de Transição (Em Execução)

1. **Adaptador v14 -> Schema Unificado (Implementado):** `arch-model.js` (`fromLegacyV14`) traduz `CasaData.computeLayout` para o modelo arquitetônico unificado, permitindo que a Casa Container continue funcionando enquanto projetos `free_cad` usam `Renderer2D` e `Renderer3D` diretamente a partir de `archModel`.
2. **Núcleo Puro em JS:** `data.js`, `budget.js`, `project-security.js`, `project-storage.js`, `arch-model.js`, `selection-manager.js` e `snap-engine.js` executam sem `window`/`document` em `node --test`.
3. **StorageAdapter (Implementado):** `project-storage.js` abstrai `IndexedDB` e `localStorage` atrás de uma interface assíncrona pronta para sincronização futura na fase P9.
