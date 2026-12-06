'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CasaData = require('../data.js');
const CasaBudget = require('../budget.js');

const TEMPLATE_PATH = path.join(__dirname, '..', 'templates', 'casa-container-v14-original.json');

test('v14 layout preserves 80.49 m² covered internal area and 14 rooms', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  assert.equal(layout.summary.coveredInternalArea, 80.49);
  assert.equal(layout.summary.containersArea, 59.49);
  assert.equal(layout.summary.steelArea, 17.5);
  assert.equal(layout.summary.recepArea, 3.5);
  assert.equal(layout.rooms.length, 14);
});

test('clampConfig enforces container length bounds and minimum room sizes', () => {
  const clamped = CasaData.clampConfig({
    leftQuartoLen: 10,
    leftBanheiroLen: 10,
    leftClosetLen: 10,
    rightCozinhaLen: 0.5,
    rightDespensaLen: 0.1,
    rightTiLen: 0.1,
    rightBanheiroLen: 0.1,
  });

  const leftSum = clamped.leftQuartoLen + clamped.leftBanheiroLen + clamped.leftClosetLen;
  assert.ok(leftSum <= CasaData.CONSTANTS.CONTAINER_LEN - CasaData.CONSTANTS.MIN_ROOM_LEFT.escritorio + 1e-9);
  assert.ok(clamped.rightCozinhaLen >= CasaData.CONSTANTS.MIN_ROOM_RIGHT.cozinha);
  assert.ok(clamped.rightDespensaLen >= CasaData.CONSTANTS.MIN_ROOM_RIGHT.despensa);
  assert.ok(clamped.rightTiLen >= CasaData.CONSTANTS.MIN_ROOM_RIGHT.ti);
  assert.ok(clamped.rightBanheiroLen >= CasaData.CONSTANTS.MIN_ROOM_RIGHT.banheiro);
});

test('v14 budget is deterministic and matches current baseline', () => {
  const layout = CasaData.computeLayout(CasaData.DEFAULT_CONFIG);
  const footings = CasaData.computeFootings(layout, 'medio');
  const budget = CasaBudget.computeBudget(layout, footings, {
    floorSystem: 'painel_wall',
    finishLevel: 'medio',
    includeWalls: true,
    includeGarage: true,
    includeLabor: true,
    includeFurniture: true,
    includeAutomation: true,
  });

  assert.equal(budget.grandTotal, 433725.45);
  assert.equal(budget.totalMaterial, 305486.3);
  assert.equal(budget.totalLabor, 128239.15);
  assert.equal(budget.areaBaseM2, 132.74);

  const csv = CasaBudget.budgetToCsv(budget);
  assert.ok(csv.startsWith('Etapa;Item;Unidade;'));
  assert.ok(csv.includes('Total Geral Estimado'));
});

test('v14 preserved template JSON matches live calculation', () => {
  const raw = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const tpl = JSON.parse(raw);

  assert.equal(tpl.schemaVersion, 'casa-container-v14');
  assert.equal(tpl.summary.coveredInternalArea, 80.49);
  assert.equal(tpl.budgetSummary.grandTotal, 433725.45);
  assert.equal(tpl.rooms.length, 14);
});
