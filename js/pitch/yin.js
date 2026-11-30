// Detector de frecuencia fundamental basado en el algoritmo YIN
// (de Cheveigné y Kawahara, 2002). Módulo puro: recibe un bloque de
// muestras y devuelve la frecuencia estimada, sin DOM ni Web Audio.
//
// YIN busca el primer período en el que la señal se parece a sí misma
// desplazada. Al quedarse con el PRIMER mínimo bajo el umbral, y no con
// el mínimo global, evita confundir la fundamental con sus armónicos o
// subarmónicos.

export const YIN_DEFAULTS = Object.freeze({
  // Rango de búsqueda. 50 Hz cubre la cuerda más grave prevista (E2 = 82,4 Hz)
  // con margen; 1500 Hz cubre de sobra la más aguda (E5 = 659 Hz).
  minFrequency: 50,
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
        `a ${sampleRate} Hz (se necesitan al menos ${2 * tauMax}).`,
    );
  }

  // Función de diferencia normalizada (paso 3 del paper), índices 0..tauMax+1.
  const cmnd = new Float32Array(tauMax + 2);

  return function detect(samples) {
    if (samples.length < bufferSize) {
      throw new Error(`Se esperaban ${bufferSize} muestras y llegaron ${samples.length}.`);
    }

    // Pasos 2 y 3: función de diferencia y su media acumulada normalizada.
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let diff = 0;
      for (let j = 0; j < windowSize; j++) {
        const delta = samples[j] - samples[j + tau];
        diff += delta * delta;
      }
      runningSum += diff;
      cmnd[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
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
    const before = cmnd[tau - 1];
    const center = cmnd[tau];
    const after = cmnd[tau + 1];
    const curvature = before - 2 * center + after;
    const shift = curvature > 0 ? (before - after) / (2 * curvature) : 0;
    const period = tau + Math.max(-1, Math.min(1, shift));

    return {
      frequency: sampleRate / period,
      confidence: 1 - center,
    };
  };
}
