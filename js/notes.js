// Conversión entre frecuencias, notas MIDI, nombres de notas y cents.
// Módulo puro: sin DOM ni Web Audio, se puede probar en Node.

export const DEFAULT_A4 = 440;

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_NAMES_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

const A4_MIDI = 69;

/** Número MIDI (con decimales) correspondiente a una frecuencia. */
export function frequencyToMidi(frequency, a4 = DEFAULT_A4) {
  return A4_MIDI + 12 * Math.log2(frequency / a4);
}

/** Frecuencia en Hz de una nota MIDI (admite decimales). */
export function midiToFrequency(midi, a4 = DEFAULT_A4) {
  return a4 * 2 ** ((midi - A4_MIDI) / 12);
}

/** Diferencia en cents de `frequency` respecto de `target` (positivo = más alto). */
export function centsBetween(frequency, target) {
  return 1200 * Math.log2(frequency / target);
}

/** Nombre científico de una nota MIDI entera, por ejemplo 40 → "E2". */
export function midiToNoteName(midi) {
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[pitchClass]}${octave}`;
}

/** Nombre en español de una nota MIDI entera, por ejemplo 40 → "Mi2". */
export function midiToSpanishName(midi) {
  const pitchClass = ((midi % 12) + 12) % 12;
  return `${NOTE_NAMES_ES[pitchClass]}${Math.floor(midi / 12) - 1}`;
}

const NOTE_PATTERN = /^([A-G])([#b]?)(-?\d+)$/;
const NATURAL_OFFSETS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Convierte un nombre como "E2", "F#3" o "Bb4" a número MIDI. */
export function noteNameToMidi(name) {
  const match = NOTE_PATTERN.exec(String(name).trim());
  if (!match) {
    throw new Error(`Nombre de nota inválido: "${name}"`);
  }
  const [, letter, accidental, octaveText] = match;
  const alteration = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return (Number(octaveText) + 1) * 12 + NATURAL_OFFSETS[letter] + alteration;
}

/** Frecuencia en Hz de un nombre de nota, por ejemplo "A4" → 440. */
export function noteNameToFrequency(name, a4 = DEFAULT_A4) {
  return midiToFrequency(noteNameToMidi(name), a4);
}

/**
 * Nota temperada más cercana a una frecuencia.
 * Devuelve nombre, octava, frecuencia objetivo y desviación en cents (-50 a +50).
 */
export function nearestNote(frequency, a4 = DEFAULT_A4) {
  if (!(frequency > 0) || !Number.isFinite(frequency)) {
    return null;
  }
  const midi = Math.round(frequencyToMidi(frequency, a4));
  const pitchClass = ((midi % 12) + 12) % 12;
  const targetFrequency = midiToFrequency(midi, a4);
  return {
    midi,
    name: NOTE_NAMES[pitchClass],
    nameEs: NOTE_NAMES_ES[pitchClass],
    octave: Math.floor(midi / 12) - 1,
    frequency,
    targetFrequency,
    cents: centsBetween(frequency, targetFrequency),
  };
}
