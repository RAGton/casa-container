# Compatibilidade com Casa Container v14 (`LEGACY_COMPATIBILITY`)

## 1. Matriz de Acoplamento Identificada (Etapa 1)

| Módulo | Acoplamento à Casa Container v14 | Estratégia Incremental |
| --- | --- | --- |
| `data.js` | Constantes `CONTAINER_LEN` (`12,19 m`), `PATIO_W` (`3,50 m`), 14 cômodos fixos em `computeLayout` | Preservado intacto para projetos `parametric_v14`; espelhado via `fromLegacyV14` |
| `renderer2d.js` | Consome `layout.bounds`, `layout.rooms`, `layout.interiorWalls`, `C.CONTAINER_LEN` | Mantém renderização rica v14 e adiciona `_renderGenericArchModel()` para `free_cad` |
| `renderer3d.js` | Usa `C.PATIO_W`, `C.STEEL_FRAME_LEN`, IDs fixos de cômodos | Mantém cena PBR v14 e adiciona `_buildGenericArchScene()` para `free_cad` |
| `budget.js` | Calcula itens a partir de `layout.summary` e `L.GARAGE.area` | Preservado sem alteração para v14 (`R$ 433.725,45`) |
| `section.js` | Tabela de 14 cômodos e corte transversal fixo | Preservado para v14 |
| `app.js` | Sliders de divisórias ligados a `DEFAULT_CONFIG` | Mantém sliders em `parametric_v14`; suporta `projectMode: 'free_cad'` |

## 2. Adaptador `fromLegacyV14`

`CasaArchModel.fromLegacyV14(layout, options)` converte dinamicamente:
- Contornos externos dos 2 containers + módulo Steel Frame + `interiorWalls` → `Wall`s com `constructionSystemId` (`container`, `steel_frame`, `drywall`).
- Todos os 14 `rooms` → `Room`s preservando `grossArea` (`80,49 m²` cobertos).
- Todas as `doors` e `windows` → `Opening`s vinculadas via `hostWallId` à parede mais próxima.
- Todo o mobiliário → `Furniture`s.
- Metadados (`config`, `summary`, `palette`) preservados em `metadata`.
