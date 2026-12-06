# Arquitetura do Arquiteto Virtual com IA (`AI_ENGINE`)

> **Especificação UX e Arquitetural Aprovada:** Consulte [GARCAD_UX_AND_AI_SPEC.md](file:///home/ragton/Projetos/casa-container/docs/GARCAD_UX_AND_AI_SPEC.md) para os contratos completos do AI Dock, estados, autonomia `Confirm`, contexto resumido e roadmap P0–P6 do GarCAD.

## 1. Estado Atual

Inexistente. A implementação será iniciada somente na fase **P7**, após a consolidação do `PROJECT_SCHEMA` (P2), sistemas construtivos (P3), biblioteca de materiais (P4) e motor de orçamento determinístico (P6).

## 2. Princípios de Segurança e Controle

1. **Zero acesso direto ao banco ou à geometria crua:** A IA opera exclusivamente via **Function Calling** tipado sobre a camada de comandos da aplicação.
2. **Orçamento fora da IA:** A IA consulta o `COST_ENGINE` determinístico; nunca estima preços "de cabeça" como dado oficial.
3. **Auditabilidade e Rollback:** Toda ação executada pela IA gera uma entrada no histórico (`Undo`/`Redo`) com registro do prompt, ferramenta chamada, argumentos validados e diff aplicado.

## 3. Contratos de Ferramentas Planejados (P7)

| Ferramenta | Entrada Validada | Efeito |
| --- | --- | --- |
| `get_project_summary` | `{ projectId }` | Retorna áreas, cômodos, sistema construtivo e resumo de orçamento (somente leitura) |
| `create_room` | `{ levelId, name, widthM, lengthM, systemId }` | Valida dimensões mínimas e cria cômodo via `CAD_ENGINE` |
| `update_wall` | `{ wallId, start, end, thicknessM, systemId }` | Atualiza parede com checagem de colisão |
| `apply_material` | `{ targetIds, surface, materialId }` | Aplica material existente no catálogo |
| `place_furniture` | `{ itemId, x, y, rotationDeg }` | Posiciona móvel validando colisões |
| `query_budget` | `{ projectId, groupBy }` | Retorna quantitativos e custos do `COST_ENGINE` |

## 4. Fluxo de Execução

`Usuário (linguagem natural)` -> `LLM + Contexto do Projeto` -> `Tool Call` -> `Validador de Schema + Permissões` -> `Command Bus (Undoable)` -> `Recálculo CAD/Orçamento` -> `Resposta explicativa ao usuário`.
