# Biblioteca de Materiais, Texturas e Objetos (`MATERIALS_LIBRARY`)

## 1. Estado Atual

- **Paleta em Tempo Real (`app.js` / `renderer3d.js`):** 6 chaves (`container`, `telhado`, `estrutura`, `gesso`, `paredeSF`, `piso`) e 6 presets (`Areia/Grafite`, `Verde Sálvia`, `Terracota`, `Azul Petróleo`, `Grafite`, `Off-white`), com texturas procedurais em `<canvas>`.
- **Móveis (`data.js` / `renderer3d.js`):** Catálogo `FURNITURE_CATALOG` com representação 2D (`renderer2d.js`) e formas 3D compostas (`_buildRealisticFurniture`).

## 2. Catálogo Estruturado de Materiais (P4)

Categorias obrigatórias:
- Porcelanato, Cerâmica, Madeira, Concreto, Cimento queimado, Granito, Mármore, Revestimentos, Pinturas, Tijolos, Aço, Vidro, Telhas e Materiais externos.

Schema de cada material:
```json
{
  "id": "porcelanato-cinza-acetinado-60x60",
  "name": "Porcelanato Cinza Acetinado 60×60 cm",
  "category": "porcelanato",
  "manufacturer": "Opcional (dados licenciados)",
  "model": "Código do fabricante",
  "dimensionsM": { "width": 0.60, "height": 0.60 },
  "finish": "acetinado",
  "pbr": {
    "baseColor": "#c8c6c0",
    "mapUrl": null,
    "normalMapUrl": null,
    "roughnessMapUrl": null,
    "aoMapUrl": null,
    "roughness": 0.45,
    "metalness": 0.0
  },
  "uv": { "scaleX": 0.60, "scaleY": 0.60, "rotationDeg": 0, "repeat": true },
  "license": "CC0 / Procedural"
}
```

## 3. Biblioteca de Móveis e Objetos 3D (P4)

Categorias: Sofás, Camas, Mesas, Cadeiras, Armários, Cozinhas planejadas, Louças, Metais sanitários, Luminárias, Eletrodomésticos e Decoração.
- Suporte a modelos procedurais e arquivos `.glb` otimizados (Draco/KTX2 quando aplicável) com bounding box normalizada em metros, pivô no piso (`y = 0`), ponto de snap e controle de licença/autoria obrigatório.
