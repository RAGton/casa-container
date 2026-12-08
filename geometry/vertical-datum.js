(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CasaVerticalDatum = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DATUM_TYPES = Object.freeze({
    TN: 'TN',
    NAT: 'NAT',
    NPA: 'NPA',
    FOUNDATION_BASE: 'foundation_base',
    FOUNDATION_TOP: 'foundation_top',
    PLINTH_TOP: 'plinth_top',
  });

  function round3(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
  }

  function createDefaultVerticalDatum(options = {}) {
    const tn = round3(options.tn ?? 0);
    const nat = round3(options.nat ?? tn);
    const npa = round3(options.npa ?? 0.50);
    const foundationBase = round3(options.foundationBase ?? (nat - 0.80));
    const foundationTop = round3(options.foundationTop ?? (nat - 0.15));
    const plinthTop = round3(options.plinthTop ?? npa);

    return {
      schemaVersion: '1.0',
      references: {
        [DATUM_TYPES.TN]: { id: DATUM_TYPES.TN, name: 'Terreno Natural (TN)', elevation: tn },
        [DATUM_TYPES.NAT]: { id: DATUM_TYPES.NAT, name: 'Nível Acabado do Terreno (NAT)', elevation: nat },
        [DATUM_TYPES.NPA]: { id: DATUM_TYPES.NPA, name: 'Nível do Piso Acabado (NPA)', elevation: npa },
        [DATUM_TYPES.FOUNDATION_BASE]: { id: DATUM_TYPES.FOUNDATION_BASE, name: 'Base da Fundação', elevation: foundationBase },
        [DATUM_TYPES.FOUNDATION_TOP]: { id: DATUM_TYPES.FOUNDATION_TOP, name: 'Topo da Fundação', elevation: foundationTop },
        [DATUM_TYPES.PLINTH_TOP]: { id: DATUM_TYPES.PLINTH_TOP, name: 'Topo do Embasamento', elevation: plinthTop },
      },
    };
  }

  function normalizeVerticalDatum(raw, fallbackOptions = {}) {
    const base = createDefaultVerticalDatum(fallbackOptions);
    if (!raw || typeof raw !== 'object' || !raw.references) return base;
    for (const key of Object.values(DATUM_TYPES)) {
      const ref = raw.references[key];
      if (ref && Number.isFinite(Number(ref.elevation))) {
        base.references[key].elevation = round3(ref.elevation);
        if (typeof ref.name === 'string' && ref.name.trim()) {
          base.references[key].name = ref.name.trim();
        }
      }
    }
    return base;
  }

  function normalizeLevel(level, index = 0) {
    const l = level && typeof level === 'object' ? level : {};
    const elevation = Number.isFinite(Number(l.elevation)) ? round3(l.elevation) : 0;
    const height = Number.isFinite(Number(l.height)) && Number(l.height) > 0.2 ? round3(l.height) : 2.9;
    return {
      ...l,
      id: typeof l.id === 'string' && l.id.trim() ? l.id.trim() : `lvl_${index + 1}`,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim() : `Nível ${index + 1}`,
      elevation,
      height,
      type: typeof l.type === 'string' && l.type.trim() ? l.type.trim() : 'architectural',
      reference: typeof l.reference === 'string' && l.reference.trim() ? l.reference.trim() : null,
      visible: l.visible !== false,
      order: Number.isFinite(Number(l.order)) ? Number(l.order) : index,
    };
  }

  function getReferenceElevation(datum, refId) {
    if (!refId || !datum || !datum.references || !datum.references[refId]) return 0;
    return round3(datum.references[refId].elevation);
  }

  /**
   * Resolves a level's absolute world Y elevation.
   * If level.reference is null/unset, preserves level.elevation directly (safe migration).
   */
  function resolveLevelWorldElevation(level, datum) {
    if (!level) return 0;
    const rel = Number.isFinite(Number(level.elevation)) ? Number(level.elevation) : 0;
    if (!level.reference) return round3(rel);
    return round3(getReferenceElevation(datum, level.reference) + rel);
  }

  /**
   * Resolves a component's world Y span [yBot, yTop] respecting datum reference, level, and component elevation.
   */
  function resolveComponentWorldY(component, level, datum) {
    const comp = component && typeof component === 'object' ? component : {};
    const baseLevelY = comp.reference
      ? getReferenceElevation(datum, comp.reference)
      : resolveLevelWorldElevation(level, datum);
    const localElev = Number.isFinite(Number(comp.elevation)) ? Number(comp.elevation) : 0;
    const height = Number.isFinite(Number(comp.height)) ? Number(comp.height) : 0;
    const yBot = round3(baseLevelY + localElev);
    const yTop = round3(yBot + height);
    return { yBot, yTop };
  }

  return {
    DATUM_TYPES,
    createDefaultVerticalDatum,
    normalizeVerticalDatum,
    normalizeLevel,
    getReferenceElevation,
    resolveLevelWorldElevation,
    resolveComponentWorldY,
  };
});
