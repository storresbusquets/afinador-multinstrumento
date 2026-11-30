// Estabilizador de lecturas del afinador. Recibe una detección por cuadro de
// análisis y decide qué mostrar: evita saltos entre notas, descarta lecturas
// aisladas (por ejemplo, el golpe inicial de la cuerda o un error de octava)
// y mantiene la última nota un instante cuando el sonido se apaga.
// Módulo puro: sin DOM ni Web Audio, se puede probar en Node.

import { DEFAULT_A4, centsBetween, nearestNote } from './notes.js';

export const TRACKER_DEFAULTS = Object.freeze({
  a4: DEFAULT_A4,
  // Volumen RMS mínimo para considerar que hay señal.
  minLevel: 0.004,
  // Lecturas seguidas y coherentes necesarias para aceptar una nota nueva.
  confirmFrames: 3,
  // Diferencia máxima (cents) para considerar dos lecturas como la misma nota.
  maxJumpCents: 60,
  // Cantidad de lecturas recientes sobre las que se calcula la mediana.
  medianSize: 5,
  // Tiempo (ms) que se mantiene la última nota después de perder la señal.
  holdMs: 1500,
});

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Estados posibles de la lectura devuelta por `update`:
 * - "silence": no hay señal suficiente.
 * - "unclear": hay sonido, pero todavía no hay una nota estable.
 * - "note":    nota estable; incluye `note` (ver nearestNote).
 * - "hold":    se perdió la señal y se sigue mostrando la última nota.
 */
export function createPitchTracker(options = {}) {
  const config = { ...TRACKER_DEFAULTS, ...options };
  let history = []; // Frecuencias recientes de la nota actual.
  let candidate = []; // Frecuencias de una posible nota nueva.
  let lastValidTime = -Infinity;

  const currentReading = (status) => ({ status, note: nearestNote(median(history), config.a4) });

  function update({ frequency, level, time }) {
    const valid = level >= config.minLevel && frequency > 0;

    if (!valid) {
      candidate = [];
      if (history.length && time - lastValidTime <= config.holdMs) {
        return currentReading('hold');
      }
      history = [];
      return { status: level >= config.minLevel ? 'unclear' : 'silence', note: null };
    }

    lastValidTime = time;
    const sameAsCurrent =
      history.length && Math.abs(centsBetween(frequency, median(history))) <= config.maxJumpCents;

    if (sameAsCurrent) {
      candidate = [];
      history.push(frequency);
      if (history.length > config.medianSize) history.shift();
      return currentReading('note');
    }

    // Lectura distinta de la nota actual: solo se acepta si se repite.
    const sameAsCandidate =
      candidate.length &&
      Math.abs(centsBetween(frequency, candidate[candidate.length - 1])) <= config.maxJumpCents;
    candidate = sameAsCandidate ? [...candidate, frequency] : [frequency];

    if (candidate.length >= config.confirmFrames) {
      history = candidate.slice(-config.medianSize);
      candidate = [];
      return currentReading('note');
    }

    return history.length ? currentReading('note') : { status: 'unclear', note: null };
  }

  function reset() {
    history = [];
    candidate = [];
    lastValidTime = -Infinity;
  }

  /** Cambia la referencia A4 sin perder la lectura actual. */
  function setA4(a4) {
    config.a4 = a4;
  }

  return { update, reset, setA4 };
}
