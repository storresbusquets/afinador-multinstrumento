// Nota de referencia: genera con la Web Audio API un sonido parecido al de
// una cuerda pulsada, con la frecuencia exacta de la cuerda. No usa
// archivos de audio, así que funciona sin conexión.
//
// El sonido tiene muchos armónicos a propósito: los parlantes de los
// teléfonos casi no reproducen frecuencias por debajo de ~150 Hz, pero el
// oído reconoce la altura de una nota grave por sus armónicos.

const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;

export const TONE_DURATION = 2; // segundos
const HARMONICS = 32;
const ATTACK = 0.01; // segundos
const PEAK = 0.6;

function createWave(context) {
  const real = new Float32Array(HARMONICS + 1);
  const imag = new Float32Array(HARMONICS + 1);
  for (let n = 1; n <= HARMONICS; n++) {
    imag[n] = 1 / n ** 1.3; // los armónicos decrecen como en una cuerda
  }
  return context.createPeriodicWave(real, imag);
}

/**
 * Programa el sonido en `context` desde `startTime`. Sirve tanto para un
 * AudioContext real como para un OfflineAudioContext (pruebas).
 * Si son varias frecuencias (un orden en octavas), suenan juntas.
 */
export function scheduleTone(context, destination, frequencies, startTime, duration = TONE_DURATION) {
  const wave = createWave(context);
  const output = context.createGain();
  output.gain.setValueAtTime(0, startTime);
  output.gain.linearRampToValueAtTime(PEAK / frequencies.length, startTime + ATTACK);
  output.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  output.connect(destination);

  const nyquist = context.sampleRate / 2;
  const oscillators = frequencies.map((frequency) => {
    const oscillator = context.createOscillator();
    oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = frequency;

    // Filtro que se va cerrando: el sonido empieza brillante y se apaga
    // opaco, como una cuerda real.
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    const bright = Math.min(nyquist * 0.9, Math.max(2500, frequency * 12));
    const dull = Math.min(bright, Math.max(600, frequency * 3));
    filter.frequency.setValueAtTime(bright, startTime);
    filter.frequency.exponentialRampToValueAtTime(dull, startTime + duration);

    oscillator.connect(filter);
    filter.connect(output);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
    return oscillator;
  });

  return { output, oscillators };
}

/** Reproductor de notas de referencia. Crea su contexto de audio en el primer uso. */
export function createTonePlayer() {
  let context = null;
  let current = null;

  function stop() {
    if (!current) return;
    const now = context.currentTime;
    const { output, oscillators } = current;
    current = null;
    // Se apaga en 30 ms para que no haga "clic".
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(output.gain.value, now);
    output.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const oscillator of oscillators) {
      try {
        oscillator.stop(now + 0.05);
      } catch {
        // Ya estaba detenido.
      }
    }
  }

  /**
   * Reproduce las frecuencias dadas (debe llamarse desde un toque del
   * usuario). Devuelve la duración en segundos, o 0 si no hay audio.
   */
  function play(frequencies) {
    if (!AudioContextClass || !frequencies.length) return 0;
    context ??= new AudioContextClass();
    if (context.state !== 'running') context.resume().catch(() => {});
    stop();
    current = scheduleTone(context, context.destination, frequencies, context.currentTime + 0.02);
    return TONE_DURATION;
  }

  return { play, stop };
}
