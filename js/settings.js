// Preferencias guardadas en el dispositivo (localStorage). Nunca salen de él.

import { CUSTOM_TUNING_ID, INSTRUMENTS, getInstrument, isValidStrings } from './instruments.js';
import { DEFAULT_A4 } from './notes.js';

const STORAGE_KEY = 'afinador.settings.v1';

// Límites de la calibración. 400–480 Hz cubre desde el diapasón barroco
// (415 Hz) hasta las orquestas que afinan más alto (443–446 Hz).
export const A4_RANGE = Object.freeze({ min: 400, max: 480 });
export const TOLERANCE_RANGE = Object.freeze({ min: 1, max: 20 });

export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'chromatic', // "chromatic" o "instrument"
  instrumentId: INSTRUMENTS[0].id,
  tuningId: INSTRUMENTS[0].tunings[0].id,
  customTunings: {}, // { [instrumentId]: cuerdas }
  a4: DEFAULT_A4, // Hz
  tolerance: 5, // cents a cada lado para considerar la nota afinada
  referenceTone: true, // reproducir la nota al tocar una cuerda
});

/** A4 válido redondeado a décimas, o null si no es un número dentro del rango. */
export function normalizeA4(value) {
  const number = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : Number(value);
  if (!Number.isFinite(number) || number < A4_RANGE.min || number > A4_RANGE.max) return null;
  return Math.round(number * 10) / 10;
}

/** Tolerancia válida (entero), o null si está fuera del rango. */
export function normalizeTolerance(value) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number < TOLERANCE_RANGE.min || number > TOLERANCE_RANGE.max) return null;
  return number;
}

/** Devuelve preferencias válidas a partir de datos guardados que pueden estar dañados o ser viejos. */
export function sanitizeSettings(raw) {
  const settings = { ...DEFAULT_SETTINGS, customTunings: {} };
  if (!raw || typeof raw !== 'object') return settings;

  if (raw.mode === 'chromatic' || raw.mode === 'instrument') settings.mode = raw.mode;
  if (getInstrument(raw.instrumentId)) settings.instrumentId = raw.instrumentId;

  if (raw.customTunings && typeof raw.customTunings === 'object') {
    for (const [instrumentId, strings] of Object.entries(raw.customTunings)) {
      if (getInstrument(instrumentId) && isValidStrings(strings)) {
        settings.customTunings[instrumentId] = strings;
      }
    }
  }

  const instrument = getInstrument(settings.instrumentId);
  const tuningExists =
    raw.tuningId === CUSTOM_TUNING_ID
      ? Boolean(settings.customTunings[instrument.id])
      : instrument.tunings.some((tuning) => tuning.id === raw.tuningId);
  settings.tuningId = tuningExists ? raw.tuningId : instrument.tunings[0].id;

  settings.a4 = normalizeA4(raw.a4) ?? DEFAULT_SETTINGS.a4;
  settings.tolerance = normalizeTolerance(raw.tolerance) ?? DEFAULT_SETTINGS.tolerance;
  if (typeof raw.referenceTone === 'boolean') settings.referenceTone = raw.referenceTone;

  return settings;
}

export function loadSettings(storage = globalThis.localStorage) {
  try {
    return sanitizeSettings(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    // Sin almacenamiento disponible (por ejemplo, navegación privada) o datos dañados.
    return sanitizeSettings(null);
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Si no se puede guardar, la app sigue funcionando con la configuración en memoria.
  }
}
