# Biblioteca de Materiais, Texturas e Objetos (`MATERIALS_LIBRARY`)

## 1. Implementação Atual (`pbr-material-registry.js`)

O módulo `CasaPBRMaterialRegistry` (`pbr-material-registry.js`) fornece um registro independente de materiais PBR arquitetônicos com escala física em metros, cache de texturas base, variantes de repetição UV sem duplicação de `Texture.source` e suporte aos modos `interactive` (`WebGLRenderer`) e `photoreal` (`three-gpu-pathtracer@0.0.28`).

### Catálogo Inicial (16 Materiais)

| ID | Nome | Categoria | Tipo Three.js | Escala física (m) | Mapas PBR gerados |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `concreto-aparente` | Concreto Aparente | `concreto` | `MeshStandardMaterial` | `2,00 × 2,00` | `baseColor`, `normal`, `roughness`, `ao` |
| `concreto-pintado` | Concreto Pintado | `concreto` | `MeshStandardMaterial` | `1,50 × 1,50` | `baseColor`, `normal`, `roughness` |
| `reboco` | Reboco Acrílico | `pinturas` | `MeshStandardMaterial` | `1,50 × 1,50` | `baseColor`, `normal`, `roughness`, `bumpScale` |
| `drywall` | Drywall Gesso Acartonado | `revestimentos` | `MeshStandardMaterial` | `1,20 × 2,40` | `baseColor`, `normal`, `roughness` |
| `madeira-natural` | Madeira Natural | `madeira` | `MeshStandardMaterial` | `0,20 × 1,20` | `baseColor`, `normal`, `roughness`, `ao` |
| `madeira-envernizada` | Madeira Envernizada | `madeira` | `MeshPhysicalMaterial` | `0,20 × 1,20` | `baseColor`, `normal`, `roughness` (`clearcoat`) |
| `porcelanato` | Porcelanato Acetinado 60×60 | `porcelanato` | `MeshStandardMaterial` | `0,60 × 0,60` | `baseColor`, `normal`, `roughness`, `ao` |
| `ceramica` | Cerâmica Fosca 45×45 | `ceramica` | `MeshStandardMaterial` | `0,45 × 0,45` | `baseColor`, `normal`, `roughness`, `ao` |
| `granito` | Granito Cinza Polido | `granito` | `MeshPhysicalMaterial` | `0,80 × 0,80` | `baseColor`, `normal`, `roughness` (`clearcoat`) |
| `marmore` | Mármore Carrara | `marmore` | `MeshPhysicalMaterial` | `1,20 × 1,20` | `baseColor`, `normal`, `roughness` (`clearcoat`) |
| `vidro-transparente` | Vidro Transparente Temperado | `vidro` | `MeshPhysicalMaterial` | `1,00 × 1,00` | `transmission: 0.94`, `ior: 1.5`, `thickness: 0.02` |
| `metal-pintado` | Metal Pintado Eletrostático | `aco` | `MeshStandardMaterial` | `0,80 × 0,80` | `baseColor`, `normal`, `roughness`, `metalness` |
| `aco-escovado` | Aço Escovado Inox | `aco` | `MeshStandardMaterial` | `0,50 × 0,50` | `baseColor`, `normal`, `roughness`, `metalness` |
| `grama` | Grama Natural | `externos` | `MeshStandardMaterial` | `1,50 × 1,50` | `baseColor`, `normal`, `roughness`, `ao` |
| `terra` | Terra Compactada | `externos` | `MeshStandardMaterial` | `1,50 × 1,50` | `baseColor`, `normal`, `roughness`, `ao` |
| `tecido` | Tecido Linho Natural | `revestimentos` | `MeshPhysicalMaterial` | `0,35 × 0,35` | `baseColor`, `normal`, `roughness`, `sheen` |

## 2. Demonstração Visual Isolada

- Página interativa: [materials.html](file:///home/ragton/Projetos/casa-container/poc-pathtracing/materials.html) + [materials.js](file:///home/ragton/Projetos/casa-container/poc-pathtracing/materials.js)
- Permite alternar em tempo real entre `Interactive` e `Photoreal (PT)` exibindo os 16 materiais lado a lado.
