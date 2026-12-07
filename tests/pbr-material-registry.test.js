'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');

const {
  PBRMaterialRegistry,
  DEFAULT_MATERIAL_DEFINITIONS,
  computeUVRepeat,
} = require('../pbr-material-registry.js');

const REQUIRED_IDS = [
  'concreto-aparente',
  'concreto-pintado',
  'reboco',
  'drywall',
  'madeira-natural',
  'madeira-envernizada',
  'porcelanato',
  'ceramica',
  'granito',
  'marmore',
  'vidro-transparente',
  'metal-pintado',
  'aco-escovado',
  'grama',
  'terra',
  'tecido',
];

test('PBRMaterialRegistry registra os 16 materiais obrigatórios e recupera por ID', () => {
  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 128 });
  assert.equal(DEFAULT_MATERIAL_DEFINITIONS.length, 16);

  for (const id of REQUIRED_IDS) {
    assert.equal(registry.has(id), true, `Falta material obrigatório: ${id}`);
    const def = registry.getDefinition(id);
    assert.ok(def && def.physicalSizeM.width > 0 && def.physicalSizeM.height > 0);
  }

  const custom = registry.register({
    id: 'tijolo-aparente-teste',
    name: 'Tijolo Teste',
    category: 'tijolos',
    physicalSizeM: { width: 0.5, height: 0.25 },
    pbr: { color: '#9a3412', roughness: 0.85, metalness: 0 },
  });
  assert.equal(registry.has('tijolo-aparente-teste'), true);
  assert.equal(custom.physicalSizeM.width, 0.5);

  registry.dispose();
});

test('Escala UV física em metros evita distorção entre madeira 20cm e parede 5m', () => {
  const repeat = computeUVRepeat({ width: 5.0, height: 2.4 }, { width: 0.2, height: 1.2 });
  assert.equal(repeat.repeatX, 25);
  assert.equal(repeat.repeatY, 2);

  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 128 });
  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.4, 0.15));
  const mat = registry.applyToObject(wallMesh, 'madeira-natural');

  assert.ok(mat.map, 'madeira-natural deve possuir baseColorMap');
  assert.equal(mat.map.repeat.x, 25);
  assert.equal(mat.map.repeat.y, 2);
  assert.ok(mat.normalMap, 'madeira-natural deve possuir normalMap');
  assert.ok(mat.roughnessMap, 'madeira-natural deve possuir roughnessMap');

  registry.dispose();
});

test('Cache reutiliza materiais e texturas base sem duplicação', () => {
  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 128 });

  const m1 = registry.getMaterial('porcelanato', { surfaceSizeM: { width: 3.0, height: 3.0 } });
  const m2 = registry.getMaterial('porcelanato', { surfaceSizeM: { width: 3.0, height: 3.0 } });
  assert.strictEqual(m1, m2, 'Mesma chave deve retornar instância em cache');

  const statsBefore = registry.getStats();
  const m3 = registry.getMaterial('porcelanato', { surfaceSizeM: { width: 6.0, height: 3.0 } });
  const statsAfter = registry.getStats();

  assert.notStrictEqual(m1, m3);
  assert.equal(statsAfter.cachedBaseTextures, statsBefore.cachedBaseTextures, 'Texturas base não devem ser duplicadas');
  assert.strictEqual(m3.map.source, m1.map.source, 'Variante de repeat deve compartilhar o mesmo Texture.source');

  registry.dispose();
});

test('Carregamento assíncrono, progresso e fallback offline funcionam sem erro', async () => {
  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 64 });
  registry.register({
    id: 'externo-offline',
    name: 'Externo Offline',
    category: 'externos',
    physicalSizeM: { width: 1.0, height: 1.0 },
    proceduralKind: 'concrete_raw',
    externalMaps: { baseColorMap: 'https://invalid.local/tex.jpg' },
    pbr: { color: '#888888', roughness: 0.8, metalness: 0 },
    maps: { baseColorMap: true, normalMap: true },
  });

  const res = await registry.loadMaterialAsync('externo-offline', {
    fetchTexture: async () => {
      throw new Error('ERR_NETWORK_OFFLINE');
    },
  });
  assert.equal(res.usedFallback, true);
  assert.ok(res.material instanceof THREE.Material);
  assert.ok(res.material.map);

  const progressEvents = [];
  const all = await registry.preloadAllAsync({
    onProgress: (ev) => progressEvents.push(ev),
  });
  assert.equal(all.length, registry.listDefinitions().length);
  assert.equal(progressEvents[progressEvents.length - 1].percent, 100);

  registry.dispose();
});

test('Compatibilidade entre Interactive e Photoreal (Path Tracer)', () => {
  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 128 });

  const glassPT = registry.getMaterial('vidro-transparente', { mode: 'photoreal' });
  assert.ok(glassPT instanceof THREE.MeshPhysicalMaterial);
  assert.equal(glassPT.transmission, 0.94);
  assert.equal(glassPT.ior, 1.5);

  const concreteInteractive = registry.getMaterial('concreto-aparente', { mode: 'interactive' });
  const concretePT = registry.getMaterial('concreto-aparente', { mode: 'photoreal' });
  assert.ok(concreteInteractive.aoMap, 'Interactive usa aoMap');
  assert.equal(concretePT.aoMap ?? null, null, 'Photoreal omite aoMap pois usa GI física');

  const steel = registry.getMaterial('aco-escovado', { mode: 'photoreal' });
  assert.equal(steel.metalness, 0.94);
  assert.ok(steel.metalnessMap);
  assert.ok(steel.normalMap);

  registry.dispose();
});

test('Dispose libera materiais e texturas e zera caches sem vazamento', () => {
  const registry = new PBRMaterialRegistry({ THREE, maxTextureSize: 64 });
  registry.getMaterial('madeira-envernizada', { surfaceSizeM: { width: 2, height: 2 } });
  registry.getMaterial('madeira-envernizada', { surfaceSizeM: { width: 4, height: 2 } });
  registry.getMaterial('granito');

  const before = registry.getStats();
  assert.ok(before.cachedMaterials >= 3);
  assert.ok(before.cachedBaseTextures > 0);

  registry.dispose();
  const after = registry.getStats();
  assert.equal(after.cachedMaterials, 0);
  assert.equal(after.cachedBaseTextures, 0);
  assert.equal(after.cachedTextureVariants, 0);
  assert.ok(after.disposedCount >= before.cachedMaterials + before.cachedBaseTextures);
});
