# Roadmap Técnico Priorizado

Ordem estrita de evolução do produto, preservando a v14 e evitando SaaS prematuro.

## P0 — Auditoria e Preservação
- [x] Auditoria técnica completa (`docs/AUDIT.md`).
- [x] Template oficial da Casa Container v14 (`templates/casa-container-v14-original.json`).
- [ ] Commit e tag Git `v14-casa-container-original` (após revisão das alterações pendentes).
- [x] Suíte de testes de regressão automatizados (`tests/regression.test.js`) para área (`80,49 m²`) e orçamento (`R$ 433.725,45`).

## P1 — Software Funcional (Base de Editor)
- [x] Completar UX de histórico (botão Refazer `#btnRedo` na barra superior).
- [x] Validação segura e sanitização na importação de `.JSON` (`project-security.js`).
- [x] Dashboard local de projetos (criar a partir de template, abrir, duplicar, excluir, renomear) usando `IndexedDB` + autosave/recuperação (`project-storage.js`).
- [x] Ferramentas de edição 2D: seleção unificada (`selection-manager.js`), snap configurável (`snap-engine.js`) e desfazer/refazer.

## P2 — Motor Arquitetônico
- [x] Modelo de dados unificado (`arch-model.js`, `docs/ARCHITECTURAL_MODEL.md`) desacoplado da Casa Container fixa + adaptador v14.
- [x] Entidades iniciais: Pavimentos, Paredes, Cômodos (polígonos com área/perímetro), Portas, Janelas e Móveis integrados ao 2D e 3D (novos projetos `free_cad` iniciam completamente vazios com grade/eixos/escala).
- [ ] Entidades complementares: Terreno genérico, Pilares, Vigas, Lajes, Telhados, Escadas, Rodapés, Instalações e Detecção de colisões.

## P3 — Sistemas Construtivos
Implementação progressiva com camadas, espessuras, representação 2D/3D, quantitativos e regras próprias:
1. Alvenaria convencional
2. Light Steel Frame
3. Container marítimo (generalização da v14)
4. EPS monolítico
5. Alvenaria estrutural
6. Wood Frame
7. Pré-moldado
- Suporte a sistemas híbridos por parede, módulo ou elemento.

## P4 — Biblioteca de Materiais e Realismo
- Catálogo estruturado PBR (base color, normal, roughness, AO, escala física, rotação, repetição, cor).
- Biblioteca de pisos/revestimentos com metadados de fabricante/dimensão quando licenciados.
- Biblioteca de móveis e objetos 3D (sofás, camas, mesas, louças, luminárias, eletros) com posicionamento, rotação e escala controlada.

## P5 — Renderização e Iluminação
- Evolução do `Renderer3D`: HDRI, sombras suaves configuráveis, reflexos, vidros físicos, iluminação artificial por ambiente, tone mapping, câmeras/cenas salvas, render em alta resolução e otimização WebGL (`dispose` de geometrias/materiais).

## P6 — Orçamento e Planejamento
- Motor determinístico de quantitativos conectado ao modelo unificado (`P2` + `P3`).
- Composições de custos (material, mão de obra, equipamentos, perdas, transporte), etapas da obra, referências SINAPI/mercado com fonte e data explícitas.

## P7 — Arquiteto Virtual com IA
- Módulo isolado com chat contextual e Function Calling estrito.
- Operações via comandos validados (criar cômodos, ajustar paredes, aplicar materiais, posicionar móveis, consultar orçamento/quantitativos) com histórico e rollback.

## P8 — Exportação e Compartilhamento
- PDF avançado, imagens HD, relatórios, JSON v2, SVG, DXF, GLB e pacotes de apresentação.

## P9 — SaaS e Infraestrutura Comercial (Somente após maturidade P0–P8)
- Autenticação (Supabase Auth: Google, Microsoft, Apple, e-mail), PostgreSQL + RLS, sincronização, workspaces, permissões e cobrança (Mercado Pago).
