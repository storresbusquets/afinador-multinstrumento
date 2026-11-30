import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_TUNING_ID,
  INSTRUMENTS,
  MAX_MIDI,
  MIN_MIDI,
  courseLabel,
  courseNumber,
  coursesToStrings,
  findTarget,
  getInstrument,
  getTuning,
  isValidStrings,
  toCourses,
  transposeCourse,
} from '../js/instruments.js';
import { noteNameToFrequency, noteNameToMidi } from '../js/notes.js';
import { YIN_DEFAULTS } from '../js/pitch/yin.js';

const tuningOf = (instrumentId, tuningId) => getTuning(getInstrument(instrumentId), tuningId);

test('todas las afinaciones son válidas y están en el rango del detector', () => {
  const ids = new Set();
  for (const instrument of INSTRUMENTS) {
    assert.ok(!ids.has(instrument.id), `id repetido: ${instrument.id}`);
    ids.add(instrument.id);
    const tuningIds = new Set();
    for (const tuning of instrument.tunings) {
      assert.ok(!tuningIds.has(tuning.id), `${instrument.id}: afinación repetida ${tuning.id}`);
      tuningIds.add(tuning.id);
      assert.ok(isValidStrings(tuning.strings), `${instrument.id}/${tuning.id} inválida`);
    }
  }
  assert.ok(noteNameToFrequency('B0') * 2 ** (-50 / 1200) >= YIN_DEFAULTS.minFrequency, 'Si0 desafinado debe detectarse');
  assert.ok(noteNameToFrequency('E6') <= YIN_DEFAULTS.maxFrequency);
  assert.equal(MIN_MIDI, noteNameToMidi('B0'));
  assert.equal(MAX_MIDI, noteNameToMidi('E6'));
});

test('afinaciones de referencia del documento de especificaciones', () => {
  const notes = (instrumentId, tuningId) =>
    toCourses(tuningOf(instrumentId, tuningId).strings).map((course) => course.notes.join('+'));
  assert.deepEqual(notes('guitar', 'standard'), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.deepEqual(notes('guitar', 'drop-d'), ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.deepEqual(notes('guitar', 'dadgad'), ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']);
  assert.deepEqual(notes('violin', 'standard'), ['G3', 'D4', 'A4', 'E5']);
  assert.deepEqual(notes('ukulele', 'standard'), ['G4', 'C4', 'E4', 'A4']);
  assert.deepEqual(notes('ukulele', 'low-g'), ['G3', 'C4', 'E4', 'A4']);
  // Charango: 3er orden en octavas (Mi4 y Mi5).
  assert.deepEqual(notes('charango', 'standard'), ['G4', 'C5', 'E4+E5', 'A4', 'E5']);
  assert.deepEqual(notes('bass', 'standard-5'), ['B0', 'E1', 'A1', 'D2', 'G2']);
  assert.deepEqual(notes('cello', 'standard'), ['C2', 'G2', 'D3', 'A3']);
  assert.deepEqual(notes('viola', 'standard'), ['C3', 'G3', 'D4', 'A4']);
});

test('rótulos y numeración de cuerdas', () => {
  const charango = toCourses(tuningOf('charango', 'standard').strings);
  assert.deepEqual(charango.map(courseLabel), ['Sol4', 'Do5', 'Mi4/5', 'La4', 'Mi5']);
  assert.equal(courseNumber(charango, 0), 5);
  assert.equal(courseNumber(charango, 4), 1);
  assert.equal(courseLabel({ midis: [noteNameToMidi('G3'), noteNameToMidi('D4')] }), 'Sol3/Re4');
  assert.equal(courseLabel(toCourses(['F#4'])[0]), 'Fa#4');
});

test('modo automático: encuentra la cuerda más cercana', () => {
  const guitar = toCourses(tuningOf('guitar', 'standard').strings);
  const low = findTarget(noteNameToFrequency('E2') * 2 ** (-20 / 1200), guitar, { a4: 440 });
  assert.equal(low.index, 0);
  assert.deepEqual(low.matches, [0]);
  assert.ok(Math.abs(low.cents - -20) < 1e-9);

  const g = findTarget(noteNameToFrequency('G3') * 2 ** (15 / 1200), guitar, { a4: 440 });
  assert.equal(g.index, 3);
  assert.ok(Math.abs(g.cents - 15) < 1e-9);
});

test('charango: el 3er orden acepta las dos octavas y Mi5 marca ambos órdenes', () => {
  const charango = toCourses(tuningOf('charango', 'standard').strings);
  const e4 = findTarget(noteNameToFrequency('E4'), charango, { a4: 440 });
  assert.equal(e4.index, 2);
  assert.deepEqual(e4.matches, [2]);

  const e5 = findTarget(noteNameToFrequency('E5'), charango, { a4: 440 });
  assert.deepEqual(e5.matches, [2, 4]);

  // Con el 3er orden elegido, cada cuerda se compara con su propia octava.
  for (const note of ['E4', 'E5']) {
    const target = findTarget(noteNameToFrequency(note) * 2 ** (10 / 1200), charango, { a4: 440, selectedIndex: 2 });
    assert.equal(target.index, 2);
    assert.equal(target.midi, noteNameToMidi(note));
    assert.ok(Math.abs(target.cents - 10) < 1e-9);
  }
});

test('cuerda elegida: compara aunque esté muy lejos', () => {
  const guitar = toCourses(tuningOf('guitar', 'standard').strings);
  // Se toca un D2 (Drop D) con la 6ª cuerda (E2) elegida: 200 cents abajo.
  const target = findTarget(noteNameToFrequency('D2'), guitar, { a4: 440, selectedIndex: 0 });
  assert.equal(target.index, 0);
  assert.ok(Math.abs(target.cents - -200) < 1e-9);
  assert.deepEqual(target.matches, [0]);
});

test('respeta la calibración A4', () => {
  const violin = toCourses(tuningOf('violin', 'standard').strings);
  const target = findTarget(442, violin, { a4: 442 });
  assert.equal(target.index, 2);
  assert.ok(Math.abs(target.cents) < 1e-9);
});

test('transposición de órdenes con límite de rango', () => {
  const [e3] = toCourses([['E4', 'E5']]);
  assert.deepEqual(transposeCourse(e3, 2).notes, ['F#4', 'F#5']);
  assert.deepEqual(transposeCourse(e3, -12).notes, ['E3', 'E4']);
  const [b0] = toCourses(['B0']);
  assert.deepEqual(transposeCourse(b0, -1).notes, ['B0']);
  const [e6] = toCourses(['E6']);
  assert.deepEqual(transposeCourse(e6, 1).notes, ['E6']);
});

test('afinación personalizada', () => {
  const guitar = getInstrument('guitar');
  const custom = { guitar: ['C2', 'G2', 'C3', 'G3', 'C4', 'E4'] };
  assert.equal(getTuning(guitar, CUSTOM_TUNING_ID, custom).name, 'Personalizada');
  assert.deepEqual(getTuning(guitar, CUSTOM_TUNING_ID, custom).strings, custom.guitar);
  // Si no existe la personalizada, vuelve a la primera.
  assert.equal(getTuning(guitar, CUSTOM_TUNING_ID, {}).id, 'standard');
  assert.equal(getTuning(guitar, 'no-existe').id, 'standard');

  const courses = toCourses(tuningOf('charango', 'standard').strings);
  assert.deepEqual(coursesToStrings(courses), ['G4', 'C5', ['E4', 'E5'], 'A4', 'E5']);
});

test('validación de cuerdas guardadas', () => {
  assert.ok(isValidStrings(['E2', ['E4', 'E5']]));
  assert.ok(!isValidStrings([]));
  assert.ok(!isValidStrings('E2'));
  assert.ok(!isValidStrings(['H2']));
  assert.ok(!isValidStrings(['A0'])); // por debajo del rango
  assert.ok(!isValidStrings(['C7'])); // por encima del rango
  assert.ok(!isValidStrings([[]]));
});
