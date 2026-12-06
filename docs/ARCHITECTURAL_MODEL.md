# Modelo Arquitetônico Genérico (`ARCHITECTURAL_MODEL`)

Implementado em [arch-model.js](file:///home/ragton/Projetos/casa-container/arch-model.js) (`CasaArchModel`), inaugurando a fase **P2** como fonte única de verdade entre o editor 2D (`renderer2d.js`) e o motor 3D (`renderer3d.js`).

## 1. Entidades e Contratos

| Entidade | Campos Principais | Invariantes |
| --- | --- | --- |
| `Project` | `id`, `name`, `schemaVersion`, `units` (`"m"`), `levels`, `metadata` | Ao menos 1 `Level`; `metadata.projectMode` ∈ `{"parametric_v14", "free_cad"}` |
| `Level` | `id`, `name`, `elevation`, `height`, `entities: { walls, rooms, openings, furniture }` | `height > 0` |
| `Wall` | `id`, `start: {x,y}`, `end: {x,y}`, `thickness`, `height`, `constructionSystemId`, `materialId` | Comprimento `>= 0,05 m`; `thickness > 0`; `height > 0` |
| `Room` | `id`, `name`, `boundary: [{x,y}...]`, `floorArea`, `perimeter`, `floorMaterialId` | `boundary.length >= 3`; `floorArea` e `perimeter` calculados pela fórmula de Shoelace |
| `Opening` | `id`, `type` (`"door"\|"window"`), `hostWallId`, `position`, `width`, `height`, `sillHeight`, `label` | `hostWallId` deve existir no `Level`; `position` limitado ao comprimento da parede |
| `Furniture` | `id`, `type`, `label`, `position: {x,y}`, `rotation`, `dimensions: {w,h}`, `modelId` | `dimensions.w,h >= 0,10 m`; `rotation` normalizado `0..359` |

## 2. Entidades Futuras Avaliadas (Não Implementadas Ainda)

`Column`, `Beam`, `Slab`, `Roof` e `Stair` permanecem planejadas para a próxima entrega da fase **P2/P3**, sem impacto no contrato atual.
