// Preferencias guardadas en el dispositivo (localStorage). Nunca salen de él.

import { CUSTOM_TUNING_ID, INSTRUMENTS, getInstrument, isValidStrings } from './instruments.js';

const STORAGE_KEY = 'afinador.settings.v1';

export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'chromatic', // "chromatic" o "instrument"
  instrumentId: INSTRUMENTS[0].id,
  tuningId: INSTRUMENTS[0].tunings[0].id,
  customTunings: {}, // { [instrumentId]: cuerdas }
});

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
