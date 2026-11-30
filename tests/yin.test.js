import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYinDetector, rms } from '../js/pitch/yin.js';
import { centsBetween, noteNameToFrequency } from '../js/notes.js';

const BUFFER_SIZE = 4096;

// Todas las cuerdas de los instrumentos previstos (guitarra estándar, Drop D y
// DADGAD, violín, ukelele estándar y Low G, charango), sin repetir.
const STRING_NOTES = [
  'D2', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4', 'A3', 'D4', 'A4', 'E5', 'C4', 'G4', 'C5',
];

/** Genera una señal periódica a partir de amplitudes de armónicos [a1, a2, ...]. */
function synth(frequency, harmonics, { sampleRate = 48000, length = BUFFER_SIZE, noise = 0, seed = 1 } = {}) {
  const samples = new Float32Array(length);
  let state = seed;
  const random = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296 - 0.5;
  };
  for (let i = 0; i < length; i++) {
    let value = 0;
    harmonics.forEach((amplitude, index) => {
      const n = index + 1;
      value += amplitude * Math.sin(2 * Math.PI * frequency * n * (i / sampleRate) + n * 0.7);
    });
    samples[i] = 0.3 * value + noise * random();
  }
  return samples;
}

const SINE = [1];
// Similar a una cuerda pulsada: muchos armónicos decrecientes.
const PLUCKED = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12, 0.08];
// Segundo armónico más fuerte que la fundamental (típico de cuerdas graves).
const STRONG_SECOND = [0.4, 1, 0.5, 0.3, 0.2];
// Fundamental casi ausente (micrófonos de celular con pocos graves).
const WEAK_FUNDAMENTAL = [0.05, 1, 0.8, 0.5, 0.3];

function assertDetects(detect, frequency, signal, toleranceCents, label) {
  const result = detect(signal);
  assert.ok(result, `${label}: no detectó nada`);
  const error = centsBetween(result.frequency, frequency);
  assert.ok(
    Math.abs(error) <= toleranceCents,
    `${label}: esperado ${frequency.toFixed(2)} Hz, detectó ${result.frequency.toFixed(2)} Hz (${error.toFixed(2)} cents)`,
  );
}

for (const sampleRate of [48000, 44100]) {
  const detect = createYinDetector(sampleRate, BUFFER_SIZE);

  test(`senoidal pura en todas las cuerdas a ${sampleRate} Hz (±1 cent)`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      assertDetects(detect, f, synth(f, SINE, { sampleRate }), 1, note);
    }
  });

  test(`cuerda pulsada con armónicos a ${sampleRate} Hz (±1 cent)`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      assertDetects(detect, f, synth(f, PLUCKED, { sampleRate }), 1, note);
    }
  });

  test(`segundo armónico dominante no causa error de octava a ${sampleRate} Hz`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      assertDetects(detect, f, synth(f, STRONG_SECOND, { sampleRate }), 2, note);
    }
  });

  test(`fundamental débil a ${sampleRate} Hz`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      assertDetects(detect, f, synth(f, WEAK_FUNDAMENTAL, { sampleRate }), 2, note);
    }
  });

  test(`señal con ruido moderado a ${sampleRate} Hz (±3 cents)`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      assertDetects(detect, f, synth(f, PLUCKED, { sampleRate, noise: 0.1 }), 3, note);
    }
  });
}

test('detecta desafinaciones pequeñas con precisión', () => {
  const detect = createYinDetector(48000, BUFFER_SIZE);
  for (const note of ['E2', 'A4', 'E5']) {
    for (const offset of [-25, -5, 5, 25]) {
      const f = noteNameToFrequency(note) * 2 ** (offset / 1200);
      assertDetects(detect, f, synth(f, PLUCKED), 1, `${note} ${offset} cents`);
    }
  }
});

test('silencio y ruido blanco no devuelven nota', () => {
  const detect = createYinDetector(48000, BUFFER_SIZE);
  assert.equal(detect(new Float32Array(BUFFER_SIZE)), null);
  assert.equal(detect(synth(440, [], { noise: 1, seed: 7 })), null);
});

test('rms', () => {
  assert.equal(rms(new Float32Array(16)), 0);
  const sine = synth(440, SINE); // amplitud 0.3
  assert.ok(Math.abs(rms(sine) - 0.3 / Math.SQRT2) < 0.005);
});

test('rechaza bloques demasiado chicos para la nota más grave', () => {
  assert.throws(() => createYinDetector(48000, 1024));
});
