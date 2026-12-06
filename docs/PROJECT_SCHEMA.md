# Modelo de Dados dos Projetos (`PROJECT_SCHEMA`)

## 1. Formato Atual (v14)

O `.json` exportado pela v14 (`app.js`) contém:
- `version`: `"casa-container-v14"`
- `config`: comprimentos das divisórias internas (`leftQuartoLen`, `leftBanheiroLen`, `leftClosetLen`, `rightCozinhaLen`, `rightDespensaLen`, `rightTiLen`, `rightBanheiroLen`)
- `soilType`, `floorSystem`, `finishLevel`
- `budgetOptions`, `customPrices`
- `customFurniture`, `furniture`
- `stageStatus`, `actualSpent`, `monthlyBudget`
- `solarHour`, `northDeg`

## 2. Schema Unificado Proposto (v2 — P1/P2)

```json
{
  "schemaVersion": "2.0.0",
  "id": "uuid-v4",
  "name": "Nome do Projeto",
  "projectMode": "parametric_v14 | free_cad",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601",
  "units": "m",
  "site": {
    "width": 10.0,
    "length": 50.0,
    "northDeg": 0,
    "soilType": "medio",
    "setbacks": { "front": 5.0, "back": 2.0, "left": 0.32, "right": 1.12 }
  },
  "levels": [
    {
      "id": "level-0",
      "name": "Térreo",
      "elevation": 0.5,
      "height": 2.9,
      "walls": [],
      "rooms": [],
      "openings": [],
      "slabs": [],
      "roofs": [],
      "columns": [],
      "beams": [],
      "stairs": [],
      "furniture": [],
      "installations": { "plumbing": [], "electrical": [] }
    }
  ],
  "palette": {},
  "budgetConfig": {
    "finishLevel": "medio",
    "priceBaseVersion": "mt-2026-09c",
    "customPrices": {},
    "options": {}
  },
  "legacyV14": {
    "config": {},
    "floorSystem": "painel_wall",
    "stageStatus": {},
    "actualSpent": {}
  }
}
```

## 3. Regras de Migração e Validação

- Todo projeto `casa-container-v14` importado é validado por `CasaSecurity.validateProjectPayload` e convertido para `CasaArchModel` em runtime via `fromLegacyV14` mantendo 100% de compatibilidade.
- Projetos genéricos (`projectMode: "free_cad"`) persistem `archModel` diretamente (ver [ARCHITECTURAL_MODEL.md](file:///home/ragton/Projetos/casa-container/docs/ARCHITECTURAL_MODEL.md)).
- Todo campo textual exibido na UI passa por sanitização/escape antes de renderização.
