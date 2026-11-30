import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings } from '../js/settings.js';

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
  };
  saveSettings(settings, storage);
  assert.deepEqual(loadSettings(storage), settings);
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
