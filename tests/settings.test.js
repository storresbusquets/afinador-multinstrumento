import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  normalizeA4,
  normalizeTolerance,
  sanitizeSettings,
  saveSettings,
} from '../js/settings.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
  };
}

test('sin datos guardados usa los valores por defecto', () => {
  assert.deepEqual(loadSettings(memoryStorage()), { ...DEFAULT_SETTINGS, customTunings: {} });
});

test('guarda y recupera', () => {
  const storage = memoryStorage();
  const settings = {
    mode: 'instrument',
    instrumentId: 'charango',
    tuningId: 'custom',
    customTunings: { charango: ['A4', 'D5', ['F#4', 'F#5'], 'B4', 'F#5'] },
    a4: 441.5,
    tolerance: 3,
    referenceTone: false,
  };
  saveSettings(settings, storage);
  assert.deepEqual(loadSettings(storage), settings);
});

test('preferencias guardadas por una versión anterior reciben la calibración por defecto', () => {
  const old = sanitizeSettings({ mode: 'instrument', instrumentId: 'violin', tuningId: 'standard', customTunings: {} });
  assert.equal(old.a4, 440);
  assert.equal(old.tolerance, 5);
  assert.equal(old.referenceTone, true);
  assert.equal(old.instrumentId, 'violin');
});

test('calibración: valida y redondea A4 y la tolerancia', () => {
  assert.equal(normalizeA4(432), 432);
  assert.equal(normalizeA4('441,56'), 441.6);
  assert.equal(normalizeA4(' 442.0 '), 442);
  assert.equal(normalizeA4(399.9), null);
  assert.equal(normalizeA4(480.1), null);
  assert.equal(normalizeA4('abc'), null);
  assert.equal(normalizeA4(''), null);
  assert.equal(normalizeTolerance(5), 5);
  assert.equal(normalizeTolerance(2.6), 3);
  assert.equal(normalizeTolerance(0), null);
  assert.equal(normalizeTolerance(21), null);

  const bad = sanitizeSettings({ a4: 1000, tolerance: -3, referenceTone: 'sí' });
  assert.equal(bad.a4, 440);
  assert.equal(bad.tolerance, 5);
  assert.equal(bad.referenceTone, true);
});

test('datos dañados o viejos no rompen la app', () => {
  const corrupt = memoryStorage({ 'afinador.settings.v1': '{no es json' });
  assert.equal(loadSettings(corrupt).mode, 'chromatic');

  const stale = sanitizeSettings({
    mode: 'otro',
    instrumentId: 'theremin',
    tuningId: 'x',
    customTunings: { guitar: ['H9'], theremin: ['A4'], violin: ['G3', 'D4', 'A4', 'F5'] },
  });
  assert.equal(stale.mode, 'chromatic');
  assert.equal(stale.instrumentId, 'guitar');
  assert.equal(stale.tuningId, 'standard');
  assert.deepEqual(stale.customTunings, { violin: ['G3', 'D4', 'A4', 'F5'] });

  // Afinación personalizada elegida pero inexistente → la primera del instrumento.
  assert.equal(sanitizeSettings({ instrumentId: 'bass', tuningId: 'custom' }).tuningId, 'standard-4');
});

test('si el almacenamiento falla, la app sigue', () => {
  const broken = {
    getItem() {
      throw new Error('bloqueado');
    },
    setItem() {
      throw new Error('bloqueado');
    },
  };
  assert.equal(loadSettings(broken).mode, 'chromatic');
  assert.doesNotThrow(() => saveSettings(DEFAULT_SETTINGS, broken));
});
