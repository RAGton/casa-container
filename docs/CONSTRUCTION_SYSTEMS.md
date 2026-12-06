# Catálogo de Sistemas Construtivos (`CONSTRUCTION_SYSTEMS`)

## 1. Estado Atual

A v14 implementa implicitamente três sistemas acoplados em `data.js`, `budget.js` e `renderer3d.js`:
- **Container marítimo 40ft HC** (2 módulos de `2,44 × 12,19 × 2,90 m`, aço corrugado + isolamento lã de rocha + drywall).
- **Light Steel Frame** (módulo central `3,50 × 5,00 m`, 3 tesouras Warren, telha sanduíche EPS 50 mm).
- **Alvenaria convencional** (usada nos muros do terreno 10×50 m, bloco `14×19×39 cm`).

## 2. Contrato de Sistema Construtivo (P3)

Cada sistema construtivo será registrado em um catálogo declarativo com:
- `id`, `name`, `category`
- `layers`: lista ordenada de camadas (ex.: reboco externo, bloco/perfil, isolamento termoacústico, placa cimentícia/drywall, acabamento) com espessura (m) e material padrão.
- `totalThicknessM`: soma automática das camadas.
- `representation2D`: padrão de hachura/espessura de linha/cor em planta.
- `representation3D`: perfil estrutural, textura PBR e geração de camadas em corte.
- `quantityRules`: fórmulas determinísticas de consumo por m² de parede/laje/cobertura (com fator de perda).
- `constructionStages`: vínculo com etapas da obra.
- `constraints`: regras de vão máximo, altura máxima e compatibilidade com fundações.

## 3. Ordem de Implementação (P3)

1. **Alvenaria convencional** (tijolo/bloco cerâmico ou concreto + argamassa + chapisco/reboco).
2. **Light Steel Frame** (perfis montantes/guias galvanizados, OSB/placa cimentícia, lã de vidro/rocha, drywall).
3. **Container marítimo** (20ft, 40ft, 40ft HC; cortes/requadros estruturais e isolamento).
4. **EPS monolítico** (painel EPS + malha metálica + argamassa projetada).
5. **Alvenaria estrutural** (blocos estruturais modulados, graute e armadura).
6. **Wood Frame** (montantes de madeira tratada, OSB, membrana hidrófuga, drywall).
7. **Pré-moldado** (painéis/pilares/vigas pré-fabricados de concreto).

Sistemas híbridos serão permitidos por elemento (ex.: parede externa em container/alvenaria e divisória interna em drywall/Steel Frame).
