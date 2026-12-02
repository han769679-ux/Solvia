import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelForStep, modelLabel, MODEL_SETTINGS, OPUS, SONNET, AUTO, DEFAULT_MODEL_SETTING } from '../js/models.js';

test('auto uses Opus for evidence and Sonnet for later steps', () => {
  assert.equal(modelForStep(AUTO, 'evidence'), OPUS);
  assert.equal(modelForStep(AUTO, 'conti'), SONNET);
  assert.equal(modelForStep(AUTO, 'mockup'), SONNET);
});

test('fixed settings use the same model for every step', () => {
  for (const step of ['evidence', 'conti', 'mockup']) {
    assert.equal(modelForStep(OPUS, step), OPUS);
    assert.equal(modelForStep(SONNET, step), SONNET);
  }
});

test('unknown or missing setting falls back to auto behaviour', () => {
  assert.equal(modelForStep(undefined, 'evidence'), OPUS);
  assert.equal(modelForStep('claude-old-model', 'conti'), SONNET);
});

test('auto is the default and first option; labels are short', () => {
  assert.equal(DEFAULT_MODEL_SETTING, AUTO);
  assert.equal(MODEL_SETTINGS[0].id, AUTO);
  assert.equal(modelLabel(OPUS), 'Opus 5.5');
  assert.equal(modelLabel('x'), 'x');
});
