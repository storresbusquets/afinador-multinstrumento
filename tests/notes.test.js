import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  centsBetween,
  frequencyToMidi,
  midiToFrequency,
  midiToNoteName,
  nearestNote,
  noteNameToFrequency,
  noteNameToMidi,
} from '../js/notes.js';

const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} esperado ${expected}, obtenido ${actual}`);

test('A4 = 440 Hz es MIDI 69', () => {
  assert.equal(frequencyToMidi(440), 69);
  assert.equal(midiToFrequency(69), 440);
});

test('frecuencias de referencia de las cuerdas', () => {
  const reference = {
    E2: 82.4069, A2: 110, D3: 146.8324, G3: 195.9977, B3: 246.9417, E4: 329.6276,
    C4: 261.6256, D4: 293.6648, G4: 391.9954, A4: 440, C5: 523.2511, E5: 659.2551,
  };
  for (const [name, hz] of Object.entries(reference)) {
    close(noteNameToFrequency(name), hz, 0.001, name);
  }
});

test('nombres de nota ida y vuelta', () => {
  for (let midi = 24; midi <= 96; midi++) {
    assert.equal(noteNameToMidi(midiToNoteName(midi)), midi);
  }
  assert.equal(noteNameToMidi('Bb3'), noteNameToMidi('A#3'));
  assert.equal(midiToNoteName(60), 'C4');
  assert.throws(() => noteNameToMidi('H2'));
});

test('cents', () => {
  close(centsBetween(880, 440), 1200, 1e-9);
  close(centsBetween(440 * 2 ** (1 / 1200), 440), 1, 1e-9);
  close(centsBetween(440, 440), 0, 1e-12);
});

test('nota más cercana con desviación', () => {
  const sharp = nearestNote(440 * 2 ** (10 / 1200));
  assert.equal(sharp.name, 'A');
  assert.equal(sharp.nameEs, 'La');
  assert.equal(sharp.octave, 4);
  close(sharp.cents, 10, 1e-9);

  const flat = nearestNote(82.4069 * 2 ** (-30 / 1200));
  assert.equal(`${flat.name}${flat.octave}`, 'E2');
  close(flat.cents, -30, 0.01);

  assert.equal(nearestNote(0), null);
  assert.equal(nearestNote(NaN), null);
});

test('calibración A4 configurable', () => {
  const note = nearestNote(432, 432);
  assert.equal(`${note.name}${note.octave}`, 'A4');
  close(note.cents, 0, 1e-9);
  close(centsBetween(440, 432), 31.77, 0.01);
  close(noteNameToFrequency('A4', 442), 442, 1e-9);
});
