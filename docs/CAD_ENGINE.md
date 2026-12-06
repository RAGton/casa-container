# Arquitetura do Motor CAD 2D/3D (`CAD_ENGINE`)

## 1. Estado Atual

- **2D (`renderer2d.js` + `lot2d.js`):** Renderização via **SVG DOM** em metros (`U = 58 px/m`). Suporta pan/zoom via `viewBox`, 7 camadas alternáveis, arraste/rotação de móveis e trena com snap fixo de `0,05 m`.
- **Limitações atuais:** Não há criação/edição livre de paredes por vértices, nem seleção genérica de elementos estruturais, nem detecção de colisões entre móveis e paredes.

## 2. Arquitetura Implementada (P1–P2)

- **Modelo Único (`arch-model.js`):** Entidades `Project`, `Level`, `Wall`, `Room` (polígonos com cálculo de área/perímetro via Shoelace), `Opening` (`hostWallId`) e `Furniture`.
- **SelectionManager (`selection-manager.js`):** Seleção simples/múltipla, mover entidades, atualizar propriedades e exclusão com cascata de aberturas.
- **SnapEngine (`snap-engine.js`):** Snap configurável para `endpoint`, `intersection`, `midpoint`, `alignment` e `grid` (`0,05 m`), com tolerância escalada por `pxPerMeter`.
- **Detecção de Colisões (Próxima Etapa):** Verificação AABB / SAT 2D entre móveis, paredes e vãos de abertura.
