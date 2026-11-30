// Instrumentos, afinaciones y búsqueda de la cuerda que se está tocando.
// Módulo puro: sin DOM ni Web Audio, se puede probar en Node.
//
// Las cuerdas se listan en el orden físico del instrumento, de la que se
// numera más alta a la 1 (en la guitarra: de la 6ª, la más grave, a la 1ª).
// Una cuerda es un nombre de nota ("E2"); un orden doble con cuerdas en
// octavas distintas es una lista (["E4", "E5"]). Los órdenes dobles al
// unísono se escriben como una sola nota, porque suenan igual.

import {
  centsBetween,
  midiToFrequency,
  midiToNoteName,
  midiToSpanishName,
  noteNameToMidi,
} from './notes.js';

// Rango que admite el detector (js/pitch/yin.js): de Si0 a Mi6.
export const MIN_MIDI = noteNameToMidi('B0');
export const MAX_MIDI = noteNameToMidi('E6');

export const CUSTOM_TUNING_ID = 'custom';
export const CUSTOM_TUNING_NAME = 'Personalizada';

export const INSTRUMENTS = [
  {
    id: 'guitar',
    name: 'Guitarra',
    tunings: [
      { id: 'standard', name: 'Estándar', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'drop-d', name: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'dadgad', name: 'DADGAD', strings: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
      { id: 'half-down', name: 'Medio tono abajo', strings: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'] },
      { id: 'open-g', name: 'Open G', strings: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
    ],
  },
  {
    id: 'bass',
    name: 'Bajo',
    tunings: [
      { id: 'standard-4', name: '4 cuerdas', strings: ['E1', 'A1', 'D2', 'G2'] },
      { id: 'drop-d-4', name: 'Drop D (4)', strings: ['D1', 'A1', 'D2', 'G2'] },
      { id: 'standard-5', name: '5 cuerdas', strings: ['B0', 'E1', 'A1', 'D2', 'G2'] },
    ],
  },
  {
    id: 'ukulele',
    name: 'Ukelele',
    tunings: [
      { id: 'standard', name: 'Estándar', strings: ['G4', 'C4', 'E4', 'A4'] },
      { id: 'low-g', name: 'Low G', strings: ['G3', 'C4', 'E4', 'A4'] },
      { id: 'baritone', name: 'Barítono', strings: ['D3', 'G3', 'B3', 'E4'] },
    ],
  },
  {
    id: 'charango',
    name: 'Charango',
    courseWord: 'Orden',
    tunings: [
      // El 3er orden lleva una cuerda en Mi4 y otra una octava más arriba.
      { id: 'standard', name: 'Tradicional', strings: ['G4', 'C5', ['E4', 'E5'], 'A4', 'E5'] },
    ],
  },
  {
    id: 'violin',
    name: 'Violín',
    tunings: [{ id: 'standard', name: 'Estándar', strings: ['G3', 'D4', 'A4', 'E5'] }],
  },
  {
    id: 'viola',
    name: 'Viola',
    tunings: [{ id: 'standard', name: 'Estándar', strings: ['C3', 'G3', 'D4', 'A4'] }],
  },
  {
    id: 'cello',
    name: 'Violonchelo',
    tunings: [{ id: 'standard', name: 'Estándar', strings: ['C2', 'G2', 'D3', 'A3'] }],
  },
  {
    id: 'double-bass',
    name: 'Contrabajo',
    tunings: [
      { id: 'orchestral', name: 'Orquestal', strings: ['E1', 'A1', 'D2', 'G2'] },
      { id: 'solo', name: 'Solista', strings: ['F#1', 'B1', 'E2', 'A2'] },
    ],
  },
  {
    id: 'mandolin',
    name: 'Mandolina',
    courseWord: 'Orden',
    tunings: [{ id: 'standard', name: 'Estándar', strings: ['G3', 'D4', 'A4', 'E5'] }],
  },
  {
    id: 'banjo',
    name: 'Banjo (5 cuerdas)',
    tunings: [{ id: 'open-g', name: 'Open G', strings: ['G4', 'D3', 'G3', 'B3', 'D4'] }],
  },
  {
    id: 'cuatro',
    name: 'Cuatro venezolano',
    tunings: [{ id: 'standard', name: 'Tradicional', strings: ['A3', 'D4', 'F#4', 'B3'] }],
  },
];

export function getInstrument(id) {
  return INSTRUMENTS.find((instrument) => instrument.id === id) ?? null;
}

/**
 * Afinación activa: la personalizada si se pidió y existe; si no, la
 * preestablecida con ese id; si tampoco existe, la primera del instrumento.
 */
export function getTuning(instrument, tuningId, customTunings = {}) {
  const custom = customTunings[instrument.id];
  if (tuningId === CUSTOM_TUNING_ID && custom) {
    return { id: CUSTOM_TUNING_ID, name: CUSTOM_TUNING_NAME, strings: custom };
  }
  return instrument.tunings.find((tuning) => tuning.id === tuningId) ?? instrument.tunings[0];
}

/** Convierte las cuerdas de una afinación a órdenes con sus notas MIDI, de grave a agudo. */
export function toCourses(strings) {
  return strings.map((entry) => {
    const midis = (Array.isArray(entry) ? entry : [entry]).map(noteNameToMidi).sort((a, b) => a - b);
    return { midis, notes: midis.map(midiToNoteName) };
  });
}

/** Rótulo de un orden: "Mi2", o "Mi4/5" si tiene la misma nota en dos octavas. */
export function courseLabel(course) {
  const names = course.midis.map(midiToSpanishName);
  if (names.length === 1) return names[0];
  const base = names[0].replace(/-?\d+$/, '');
  const sameNote = names.every((name) => name.replace(/-?\d+$/, '') === base);
  return sameNote ? `${base}${names.map((name) => name.slice(base.length)).join('/')}` : names.join('/');
}

/** Número de cuerda u orden según su posición (la primera de la lista es la de número más alto). */
export function courseNumber(courses, index) {
  return courses.length - index;
}

/**
 * Busca la nota objetivo más cercana a `frequency`.
 * - Sin `selectedIndex` (modo automático): entre todas las cuerdas.
 * - Con `selectedIndex`: solo en esa cuerda (si es un orden en octavas, la
 *   octava más cercana).
 * `matches` lista todas las cuerdas que tienen esa misma nota (en el
 * charango, Mi5 está en el 3er y el 1er orden).
 */
export function findTarget(frequency, courses, { a4, selectedIndex = null } = {}) {
  if (!(frequency > 0) || !courses.length) return null;
  let best = null;
  courses.forEach((course, index) => {
    if (selectedIndex !== null && index !== selectedIndex) return;
    for (const midi of course.midis) {
      const targetFrequency = midiToFrequency(midi, a4);
      const cents = centsBetween(frequency, targetFrequency);
      if (!best || Math.abs(cents) < Math.abs(best.cents)) {
        best = { index, midi, targetFrequency, cents };
      }
    }
  });
  if (!best) return null;
  best.matches =
    selectedIndex !== null
      ? [best.index]
      : courses.flatMap((course, index) => (course.midis.includes(best.midi) ? [index] : []));
  return best;
}

/** Sube o baja todas las notas de un orden por semitonos, sin salir del rango del detector. */
export function transposeCourse(course, semitones) {
  const lowest = course.midis[0];
  const highest = course.midis[course.midis.length - 1];
  const shift = Math.max(MIN_MIDI - lowest, Math.min(MAX_MIDI - highest, semitones));
  const midis = course.midis.map((midi) => midi + shift);
  return { midis, notes: midis.map(midiToNoteName) };
}

/** Pasa órdenes al formato guardado: nota suelta o lista de notas. */
export function coursesToStrings(courses) {
  return courses.map((course) => (course.notes.length === 1 ? course.notes[0] : [...course.notes]));
}

/** Comprueba que una lista de cuerdas guardada sea válida y esté dentro del rango. */
export function isValidStrings(strings) {
  if (!Array.isArray(strings) || strings.length < 1 || strings.length > 12) return false;
  return strings.every((entry) => {
    const notes = Array.isArray(entry) ? entry : [entry];
    if (notes.length < 1 || notes.length > 3) return false;
    return notes.every((note) => {
      try {
        const midi = noteNameToMidi(note);
        return midi >= MIN_MIDI && midi <= MAX_MIDI;
      } catch {
        return false;
      }
    });
  });
}
