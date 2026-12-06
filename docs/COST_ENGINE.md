# Motor de Quantitativos e Orçamento (`COST_ENGINE`)

## 1. Estado Atual (`budget.js`)

- Função pura `computeBudget(layout, footings, options)` recebendo opções (`floorSystem`, `finishLevel`, `includeWalls`, `includeGarage`, `includeLabor`, `includeFurniture`, `includeAutomation`, `customPrices`).
- Base regional versionada: `PRICE_BASE = { regiao: 'Pontes e Lacerda/MT', ref: 'set/2026', version: 'mt-2026-09c' }`.
- Multiplicadores de acabamento (`FINISH_MULTIPLIERS`): Econômico (`0,82×`), Padrão Médio (`1,00×`), Alto Padrão (`1,32×`).
- Baseline v14 (`DEFAULT_CONFIG`): **R$ 433.725,45** (`R$ 305.486,30` material + `R$ 128.239,15` mão de obra; `R$ 3.267,48/m²` sobre `132,74 m²`).
- Exportação CSV (`budgetToCsv`) compatível com Excel PT-BR (`;` e `,`).

## 2. Arquitetura-Alvo (P6)

1. **Separação total da IA:** Todos os cálculos permanecem 100% determinísticos e auditáveis.
2. **Pipeline em 3 etapas:**
   - **Takeoff (Quantitativos):** Extrai áreas de parede líquida (descontando vãos), áreas de piso/forro/cobertura, volumes de concreto/escavação, comprimentos lineares de tubos/cabos e unidades de esquadrias/louças diretamente do `PROJECT_SCHEMA` e das regras de `CONSTRUCTION_SYSTEMS`.
   - **Composições (CPU):** Cada serviço referencia insumos (material, mão de obra, equipamento), fator de perda (%) e transporte/frete.
   - **Tabela de Preços:** Registro explícito de `source` (ex.: SINAPI, Sinfra-MT, cotação local), `region`, `referenceDate` e `customOverride`.
3. **Comparativo entre Sistemas:** Permitir simular o mesmo projeto em Alvenaria, Steel Frame, Container, EPS ou Wood Frame mantendo rastreabilidade por etapa.
