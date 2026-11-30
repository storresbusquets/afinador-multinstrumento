import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPitchTracker } from '../js/tuner.js';

const LOUD = 0.05;
const FRAME_MS = 50;

/** Envía una secuencia de frecuencias (null = sin detección) y devuelve las lecturas. */
function feed(tracker, frequencies, { level = LOUD, start = 0 } = {}) {
  return frequencies.map((frequency, i) =>
    tracker.update({ frequency, level, time: start + i * FRAME_MS }),
  );
}

const label = (reading) => (reading.note ? `${reading.note.name}${reading.note.octave}` : null);

test('silencio', () => {
  const tracker = createPitchTracker();
  const [reading] = feed(tracker, [null], { level: 0 });
  assert.equal(reading.status, 'silence');
  assert.equal(reading.note, null);
});

test('sonido sin altura definida', () => {
  const tracker = createPitchTracker();
  const [reading] = feed(tracker, [null]);
  assert.equal(reading.status, 'unclear');
});

test('una nota se acepta tras varias lecturas coherentes', () => {
  const tracker = createPitchTracker({ confirmFrames: 3 });
  const readings = feed(tracker, [110, 110.1, 109.9]);
  assert.deepEqual(readings.map((r) => r.status), ['unclear', 'unclear', 'note']);
  assert.equal(label(readings[2]), 'A2');
});

test('una lectura aislada de otra octava no mueve la nota', () => {
  const tracker = createPitchTracker();
  const readings = feed(tracker, [110, 110, 110, 220, 110, 110]);
  for (const reading of readings.slice(2)) {
    assert.equal(label(reading), 'A2');
  }
});

test('un cambio sostenido de nota se acepta', () => {
  const tracker = createPitchTracker({ confirmFrames: 3 });
  const readings = feed(tracker, [110, 110, 110, 146.8, 146.8, 146.8]);
  assert.equal(label(readings[4]), 'A2');
  assert.equal(label(readings[5]), 'D3');
});

test('la mediana descarta un valor atípico dentro de la misma nota', () => {
  const tracker = createPitchTracker({ medianSize: 5 });
  const readings = feed(tracker, [440, 440, 440, 440, 452]);
  assert.ok(Math.abs(readings[4].note.cents) < 0.01);
});

test('sigue una afinación gradual sin perder la nota', () => {
  const tracker = createPitchTracker();
  const steps = Array.from({ length: 20 }, (_, i) => 82.41 * 2 ** ((-40 + i * 2) / 1200));
  const readings = feed(tracker, steps);
  assert.ok(readings.slice(2).every((r) => label(r) === 'E2'));
  // La última lectura real es -2 cents; la mediana de 5 va ~2 cuadros detrás (-6).
  assert.ok(Math.abs(readings.at(-1).note.cents - -6) < 0.1);
});

test('mantiene la nota un instante y luego la borra', () => {
  const tracker = createPitchTracker({ holdMs: 1000 });
  feed(tracker, [196, 196, 196]);
  const held = tracker.update({ frequency: null, level: 0, time: 100 + 900 });
  assert.equal(held.status, 'hold');
  assert.equal(label(held), 'G3');
  const cleared = tracker.update({ frequency: null, level: 0, time: 100 + 1200 });
  assert.equal(cleared.status, 'silence');
  assert.equal(cleared.note, null);
});

test('respeta la referencia A4 configurada', () => {
  const tracker = createPitchTracker({ a4: 432 });
  const readings = feed(tracker, [432, 432, 432]);
  assert.equal(label(readings[2]), 'A4');
  assert.ok(Math.abs(readings[2].note.cents) < 0.01);

  tracker.setA4(440);
  const [reading] = feed(tracker, [432], { start: 200 });
  assert.ok(Math.abs(reading.note.cents - -31.77) < 0.01);
});

test('reset borra el estado', () => {
  const tracker = createPitchTracker();
  feed(tracker, [330, 330, 330]);
  tracker.reset();
  const [reading] = feed(tracker, [330], { start: 500 });
  assert.equal(reading.status, 'unclear');
});
