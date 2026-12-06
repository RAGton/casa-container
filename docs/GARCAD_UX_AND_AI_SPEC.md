# GarCAD — Especificação UX e Arquitetura do Assistente Inteligente

**Status:** Especificação aprovada para orientar implementação.

## 1. Decisões de Produto
- **Nome:** GarCAD
- **Assistente:** Dock lateral expansível
- **Autonomia:** `Confirm` (toda mutação exige proposta + aprovação explícita)
- **Frontend:** HTML, CSS e JavaScript ES Modules
- **Motor:** Arch Model compartilhado entre 2D e 3D
- **Persistência atual:** IndexedDB (`arquiteto-virtual-projects-db`)
- **Login, SaaS e cloud:** fases futuras

## 2. Princípios de UX
1. O desenho é o elemento central da interface.
2. O usuário trabalha normalmente sem utilizar IA.
3. A IA conhece o contexto resumido do projeto.
4. Todas as propostas são compreensíveis (preview visual + resumo).
5. Nenhuma alteração arquitetônica é aplicada sem aprovação explícita.
6. Todas as operações (manuais e IA) são reversíveis via Undo/Redo.
7. A interface é responsiva e configurável.

## 3. Layout-Alvo
- **Barra superior:** Identidade GarCAD, nome do projeto, indicador de salvamento, Undo/Redo, 2D/3D, configurações, acesso ao assistente.
- **Barra esquerda:** Seleção, Navegação, Parede, Cômodo, Porta, Janela, Cotas, Medição, Construção, Móveis, Materiais, Terreno.
- **Área central:** Canvas 2D, Visualização 3D, Grid, Snap, Coordenadas, Zoom, Indicadores de seleção.
- **Painel direito:** Inspetor de propriedades, Configurações de entidade, Camadas, Materiais, Pavimentos (ocultando controles legados de containers no modo `free_cad`).
- **AI Dock:** Histórico, mensagens, entrada, contexto do projeto/seleção, processamento, propostas (aprovar/rejeitar), redimensionamento e recolhimento persistidos localmente.

## 4. Estados do AI Dock
`closed` | `compact` | `expanded` | `processing` | `proposal_pending` | `error`

## 5. Autonomia Confirm (11 Etapas)
1. Receber instrução → 2. Interpretar intenção → 3. Obter contexto → 4. Construir operações → 5. Validar operações → 6. Mostrar preview → 7. Aguardar aprovação explícita → 8. Revalidar versão do projeto → 9. Aplicar transação atômica → 10. Atualizar 2D/3D → 11. Registrar histórico.  
Rejeitar uma proposta não altera o projeto.

## 6. Contexto e Contratos de Ferramentas
- **Contexto resumido:** `projectId`, `projectVersion`, `activeLevelId`, `selectedEntityIds`, `activeTool`, `units`, `projectGeometrySummary`, `roomSummary`, `constructionSystem`, `materialSummary`.
- **Consulta direta:** `get_project_context`, `get_selected_entity`, `calculate_area`, `estimate_construction_cost`.
- **Mutáveis (geram proposta):** `create_wall`, `create_room`, `create_opening`, `move_entity`, `resize_entity`, `delete_entity`, `set_material`.

## 7. Segurança, Integridade e Histórico
- Validação por schema, zero execução de JS gerado por modelo, validação de IDs/relações/colisões, proteção contra propostas desatualizadas (`projectVersion`), transações atômicas com rollback.
- Histórico unificado (`proposalId`, `projectId`, `timestamp`, `operações`, `versão anterior/posterior`, `origem: usuário | IA`, `resultado`).

## 8. Roadmap do Assistente e CAD
- **P0** — Ferramentas CAD básicas e Command Manager
- **P1** — Inspetor de propriedades e AI Dock sem LLM
- **P2** — Proposal Engine e aprovação visual
- **P3** — Integração de LLM e Function Calling
- **P4** — Contexto por projeto e histórico de conversas
- **P5** — Materiais, orçamento e planejamento construtivo via IA
- **P6** — Avaliação de autonomia progressiva (somente mediante decisão futura)
