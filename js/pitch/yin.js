// Detector de frecuencia fundamental basado en el algoritmo YIN
// (de Cheveigné y Kawahara, 2002). Módulo puro: recibe un bloque de
// muestras y devuelve la frecuencia estimada, sin DOM ni Web Audio.
//
// YIN busca el primer período en el que la señal se parece a sí misma
// desplazada. Al quedarse con el PRIMER mínimo bajo el umbral, y no con
// el mínimo global, evita confundir la fundamental con sus armónicos o
// subarmónicos.

import { createFft } from './fft.js';

export const YIN_DEFAULTS = Object.freeze({
  // Rango de búsqueda. 29 Hz cubre la cuerda más grave prevista (Si0 del bajo
  // de 5 cuerdas = 30,9 Hz) aunque esté medio tono baja; 1500 Hz cubre de
  // sobra la más aguda (Mi5 = 659 Hz).
  minFrequency: 29,
  maxFrequency: 1500,
  // Umbral de aperiodicidad (paso 4 del paper). Más bajo = más exigente.
  threshold: 0.15,
});

/** Volumen eficaz (RMS) de un bloque de muestras. */
export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Función de diferencia de YIN (paso 2 del paper) calculada con FFT:
 *
 *   d(τ) = Σ (x[j] − x[j+τ])²  =  Σ x[j]²  +  Σ x[j+τ]²  −  2·Σ x[j]·x[j+τ]
 *
 * con j de 0 a windowSize−1. Los dos primeros términos salen de sumas
 * acumuladas y el tercero es una correlación, que con FFT cuesta
 * O(N log N) en vez de O(N·τ). El resultado es el mismo que el cálculo
 * directo (ver tests/yin.test.js).
 *
 * @returns {(samples: ArrayLike<number>, out: Float64Array) => void}
 *   Escribe d(0..maxLag) en `out`.
 */
export function createDifferenceFunction(bufferSize, windowSize, maxLag) {
  if (windowSize + maxLag > bufferSize) {
    throw new Error('La ventana más el desplazamiento máximo no entran en el bloque.');
  }
  const fft = createFft(2 ** Math.ceil(Math.log2(bufferSize)));
  const size = fft.size;
  const windowRe = new Float64Array(size);
  const windowIm = new Float64Array(size);
  const signalRe = new Float64Array(size);
  const signalIm = new Float64Array(size);
  const squares = new Float64Array(bufferSize + 1); // sumas acumuladas de x²

  return function difference(samples, out) {
    windowRe.fill(0);
    windowIm.fill(0);
    signalRe.fill(0);
    signalIm.fill(0);
    squares[0] = 0;
    for (let i = 0; i < bufferSize; i++) {
      const x = samples[i];
      signalRe[i] = x;
      if (i < windowSize) windowRe[i] = x;
      squares[i + 1] = squares[i] + x * x;
    }

    // Correlación: IFFT(conj(FFT(ventana)) · FFT(señal)). Como j + τ nunca
    // pasa de bufferSize − 1, no hay solapamiento circular.
    fft.forward(windowRe, windowIm);
    fft.forward(signalRe, signalIm);
    for (let k = 0; k < size; k++) {
      const re = windowRe[k] * signalRe[k] + windowIm[k] * signalIm[k];
      const im = windowRe[k] * signalIm[k] - windowIm[k] * signalRe[k];
      windowRe[k] = re;
      windowIm[k] = im;
    }
    fft.inverse(windowRe, windowIm);

    const windowEnergy = squares[windowSize];
    for (let tau = 0; tau <= maxLag; tau++) {
      const shiftedEnergy = squares[tau + windowSize] - squares[tau];
      // El redondeo puede dar valores levemente negativos; d(τ) nunca lo es.
      out[tau] = Math.max(0, windowEnergy + shiftedEnergy - 2 * windowRe[tau]);
    }
  };
}

/**
 * Crea un detector YIN reutilizable para una frecuencia de muestreo y un
 * tamaño de bloque fijos. Reserva la memoria una sola vez para no generar
 * basura en cada cuadro.
 *
 * @returns {(samples: Float32Array) => {frequency: number, confidence: number} | null}
 */
export function createYinDetector(sampleRate, bufferSize, options = {}) {
  const { minFrequency, maxFrequency, threshold } = { ...YIN_DEFAULTS, ...options };

  const tauMin = Math.max(2, Math.floor(sampleRate / maxFrequency));
  const tauMax = Math.ceil(sampleRate / minFrequency);
  // Se calcula la diferencia hasta tauMax + 1 (para interpolar), así que la
  // ventana deja ese margen dentro del bloque.
  const windowSize = bufferSize - tauMax - 1;

  if (windowSize < tauMax) {
    throw new Error(
      `Bloque de ${bufferSize} muestras demasiado chico para detectar ${minFrequency} Hz ` +
        `a ${sampleRate} Hz (se necesitan al menos ${2 * tauMax + 1}).`,
    );
  }

  const difference = createDifferenceFunction(bufferSize, windowSize, tauMax + 1);
  const diff = new Float64Array(tauMax + 2);
  // Diferencia normalizada por su media acumulada (paso 3 del paper).
  const cmnd = new Float64Array(tauMax + 2);

  return function detect(samples) {
    if (samples.length < bufferSize) {
      throw new Error(`Se esperaban ${bufferSize} muestras y llegaron ${samples.length}.`);
    }

    difference(samples, diff);
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      runningSum += diff[tau];
      cmnd[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
    }

    // Paso 4: primer tau bajo el umbral, avanzando hasta su mínimo local.
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (cmnd[t] < threshold) {
        while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) {
          t++;
        }
        tau = t;
        break;
      }
    }
    if (tau === -1) {
      return null; // Sin periodicidad clara: ruido, silencio o señal inestable.
    }

    // Paso 5: interpolación parabólica para obtener precisión sub-muestra.
    // Se hace sobre la diferencia sin normalizar, como indica el paper: la
    // normalización inclina la curva y desplaza levemente el mínimo.
    const before = diff[tau - 1];
    const center = diff[tau];
    const after = diff[tau + 1];
    const curvature = before - 2 * center + after;
    const shift = curvature > 0 ? (before - after) / (2 * curvature) : 0;
    const period = tau + Math.max(-1, Math.min(1, shift));

    return {
      frequency: sampleRate / period,
      confidence: 1 - cmnd[tau],
    };
  };
}
