// Acceso al micrófono mediante la Web Audio API. El audio se lee en memoria
// para analizarlo y nunca se graba, guarda ni envía.

const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;

export function isMicrophoneSupported() {
  return Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && AudioContextClass);
}

// Bloque de ~170 ms redondeado a potencia de 2: 8192 muestras a 44,1 y 48 kHz.
// Contiene unos cuatro períodos del Si0 del bajo de 5 cuerdas (30,9 Hz), lo
// que da lecturas estables en notas graves aun con ruido.
function pickBufferSize(sampleRate) {
  return 2 ** Math.ceil(Math.log2(sampleRate * 0.17));
}

/**
 * Activa el micrófono. Debe llamarse directamente desde un toque o clic del
 * usuario: iOS solo permite iniciar el audio dentro de ese gesto.
 */
export async function startMicrophone() {
  // El contexto se crea y reanuda ANTES de cualquier await para no perder
  // el gesto del usuario en Safari.
  const context = new AudioContextClass();
  const resuming = context.resume();

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        // Estos filtros están pensados para la voz y deforman el sonido de
        // los instrumentos, así que se desactivan.
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });
    await resuming;
  } catch (error) {
    context.close();
    throw error;
  }

  const bufferSize = pickBufferSize(context.sampleRate);
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = bufferSize;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);

  // Algunas versiones de Safari no procesan nodos que no llegan a la salida.
  // Se conecta a la salida con volumen cero: no se escucha nada.
  const mute = context.createGain();
  mute.gain.value = 0;
  analyser.connect(mute);
  mute.connect(context.destination);

  const [track] = stream.getAudioTracks();

  return {
    sampleRate: context.sampleRate,
    bufferSize,

    /** Copia en `buffer` las últimas `bufferSize` muestras del micrófono. */
    read(buffer) {
      analyser.getFloatTimeDomainData(buffer);
    },

    /** Reanuda el audio si el sistema lo suspendió (llamada, app en segundo plano). */
    resume() {
      return context.state === 'running' ? Promise.resolve() : context.resume();
    },

    /** Avisa si el sistema cierra el micrófono (por ejemplo, otra app lo tomó). */
    onEnded(callback) {
      track?.addEventListener('ended', callback, { once: true });
    },

    stop() {
      stream.getTracks().forEach((t) => t.stop());
      source.disconnect();
      analyser.disconnect();
      mute.disconnect();
      return context.close();
    },
  };
}

/** Mensaje comprensible para los errores habituales al pedir el micrófono. */
export function describeMicrophoneError(error) {
  if (!globalThis.isSecureContext) {
    return 'El micrófono solo funciona en una conexión segura (HTTPS).';
  }
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Permiso de micrófono denegado. Habilítalo en los ajustes del navegador para este sitio.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No se encontró ningún micrófono.';
    case 'NotReadableError':
    case 'AbortError':
      return 'El micrófono está siendo usado por otra aplicación.';
    default:
      return 'No se pudo activar el micrófono.';
  }
}
