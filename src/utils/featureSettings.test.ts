import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FEATURES_SETTINGS,
  DEFAULT_FEATURE_SETTINGS,
  FEATURE_TOGGLE_DEFINITIONS,
  countEnabledFeatures,
  normalizeFeatureSettings,
} from './featureSettings';

test('DEFAULT_FEATURE_SETTINGS starts calm with only Clients enabled for repeat billing', () => {
  assert.equal(DEFAULT_FEATURE_SETTINGS.showClientsDirectory, true);
  assert.equal(DEFAULT_FEATURE_SETTINGS.showTemplates, false);
  assert.equal(DEFAULT_FEATURE_SETTINGS.showDiscountsAndDeposits, false);
  assert.equal(countEnabledFeatures(DEFAULT_FEATURE_SETTINGS), 1);
});

test('ALL_FEATURES_SETTINGS enables every defined toggle', () => {
  assert.equal(
    countEnabledFeatures(ALL_FEATURES_SETTINGS),
    FEATURE_TOGGLE_DEFINITIONS.length
  );
});

test('normalizeFeatureSettings fills missing fields safely from older backups', () => {
  const normalized = normalizeFeatureSettings({
    showTemplates: true,
    showDiscountsAndDeposits: true,
  });
  assert.equal(normalized.showTemplates, true);
  assert.equal(normalized.showDiscountsAndDeposits, true);
  assert.equal(normalized.showClientsDirectory, true);
  assert.equal(normalized.showStyleControls, false);
  assert.equal(normalized.showPoAndTaxIds, false);
});

test('normalizeFeatureSettings handles null or undefined cleanly', () => {
  assert.deepEqual(normalizeFeatureSettings(null), DEFAULT_FEATURE_SETTINGS);
  assert.deepEqual(normalizeFeatureSettings(undefined), DEFAULT_FEATURE_SETTINGS);
});
