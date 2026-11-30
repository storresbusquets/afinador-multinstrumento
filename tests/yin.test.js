import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDifferenceFunction, createYinDetector, rms } from '../js/pitch/yin.js';
import { createFft } from '../js/pitch/fft.js';
import { centsBetween, midiToNoteName, noteNameToFrequency } from '../js/notes.js';
import { INSTRUMENTS, toCourses } from '../js/instruments.js';

// El mismo tamaño que usa la app a 44,1 y 48 kHz (~170 ms, ver js/audio.js).
const BUFFER_SIZE = 8192;

// Todas las cuerdas de todas las afinaciones de todos los instrumentos, sin repetir.
const STRING_NOTES = [
  ...new Set(
    INSTRUMENTS.flatMap((instrument) =>
      instrument.tunings.flatMap((tuning) => toCourses(tuning.strings).flatMap((course) => course.midis)),
    ),
  ),
]
  .sort((a, b) => a - b)
  .map(midiToNoteName);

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

  // Con ruido, un bloque suelto de una nota muy grave tiene pocos ciclos y
  // puede desviarse algunos cents. La app no muestra bloques sueltos sino la
  // mediana de 5 (js/tuner.js), así que se exige lo mismo aquí.
  test(`señal con ruido moderado a ${sampleRate} Hz (mediana de 5 bloques ±2 cents)`, () => {
    for (const note of STRING_NOTES) {
      const f = noteNameToFrequency(note);
      const errors = [1, 2, 3, 4, 5].map((seed) => {
        const result = detect(synth(f, PLUCKED, { sampleRate, noise: 0.1, seed }));
        assert.ok(result, `${note}: no detectó nada con ruido`);
        return centsBetween(result.frequency, f);
      });
      const worst = Math.max(...errors.map(Math.abs));
      const median = [...errors].sort((a, b) => a - b)[2];
      assert.ok(worst <= 6, `${note}: un bloque se desvió ${worst.toFixed(2)} cents`);
      assert.ok(Math.abs(median) <= 2, `${note}: mediana ${median.toFixed(2)} cents`);
    }
  });
}

test('las pruebas cubren del Si0 del bajo al Mi5', () => {
  assert.equal(STRING_NOTES[0], 'B0');
  assert.equal(STRING_NOTES.at(-1), 'E5');
});

test('detecta desafinaciones pequeñas con precisión', () => {
  const detect = createYinDetector(48000, BUFFER_SIZE);
  for (const note of ['B0', 'E1', 'E2', 'A4', 'E5']) {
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
  assert.throws(() => createYinDetector(48000, 2048));
});

test('FFT: coincide con la transformada calculada directamente', () => {
  const size = 64;
  const fft = createFft(size);
  const input = Array.from({ length: size }, (_, i) => Math.sin(i * 0.37) + 0.5 * Math.cos(i * 1.9) + (i % 7) / 10);
  const re = Float64Array.from(input);
  const im = new Float64Array(size);
  fft.forward(re, im);
  for (let k = 0; k < size; k++) {
    let sumRe = 0;
    let sumIm = 0;
    for (let n = 0; n < size; n++) {
      sumRe += input[n] * Math.cos((-2 * Math.PI * k * n) / size);
      sumIm += input[n] * Math.sin((-2 * Math.PI * k * n) / size);
    }
    assert.ok(Math.abs(re[k] - sumRe) < 1e-9 && Math.abs(im[k] - sumIm) < 1e-9, `bin ${k}`);
  }
  fft.inverse(re, im);
  input.forEach((value, i) => assert.ok(Math.abs(re[i] - value) < 1e-12 && Math.abs(im[i]) < 1e-12));
  assert.throws(() => createFft(100));
});

test('la función de diferencia con FFT coincide con el cálculo directo', () => {
  const bufferSize = 2048;
  const maxLag = 700;
  const windowSize = bufferSize - maxLag;
  const signal = synth(97.3, PLUCKED, { length: bufferSize, noise: 0.2, seed: 3 });
  const fast = new Float64Array(maxLag + 1);
  createDifferenceFunction(bufferSize, windowSize, maxLag)(signal, fast);
  for (let tau = 0; tau <= maxLag; tau++) {
    let direct = 0;
    for (let j = 0; j < windowSize; j++) {
      const delta = signal[j] - signal[j + tau];
      direct += delta * delta;
    }
    assert.ok(Math.abs(fast[tau] - direct) < 1e-9 * Math.max(1, direct), `τ=${tau}: ${fast[tau]} vs ${direct}`);
  }
});
