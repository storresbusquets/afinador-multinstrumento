// Interfaz del afinador cromático: conecta micrófono, detector,
// estabilizador y pantalla.

import { describeMicrophoneError, isMicrophoneSupported, startMicrophone } from './audio.js';
import { DEFAULT_A4 } from './notes.js';
import { createYinDetector, rms } from './pitch/yin.js';
import { registerServiceWorker } from './pwa.js';
import { TRACKER_DEFAULTS, createPitchTracker } from './tuner.js';

// Cada cuánto se analiza el audio. La aguja se anima a la frecuencia de la
// pantalla, pero el análisis es lo costoso y ~20 veces por segundo alcanza.
const ANALYSIS_INTERVAL_MS = 45;
// Márgenes de color del indicador, en cents (configurables más adelante).
const IN_TUNE_CENTS = 5;
const NEAR_CENTS = 15;
// Rango visible de la aguja, en cents a cada lado.
const METER_RANGE_CENTS = 50;
// Fracción del camino que recorre la aguja en cada cuadro (suavizado).
const NEEDLE_EASING = 0.25;

const a4 = DEFAULT_A4;

const $ = (id) => document.getElementById(id);
const ui = {
  app: $('app'),
  button: $('mic-button'),
  status: $('status'),
  noteName: $('note-name'),
  noteOctave: $('note-octave'),
  noteLetter: $('note-letter'),
  cents: $('cents'),
  frequency: $('frequency'),
  meter: $('meter'),
  reference: $('reference'),
};

let session = null;

const STATUS_TEXT = {
  idle: 'Activa el micrófono y toca una cuerda',
  starting: 'Activando el micrófono…',
  silence: 'Toca una cuerda',
  unclear: 'Escuchando…',
};

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setStatus(text, isError = false) {
  setText(ui.status, text);
  ui.status.classList.toggle('is-error', isError);
}

function tuningState(cents) {
  const distance = Math.abs(cents);
  if (distance <= IN_TUNE_CENTS) return 'in-tune';
  if (distance <= NEAR_CENTS) return 'near';
  return 'off';
}

function renderReading(reading) {
  const { note, status } = reading;
  ui.app.dataset.held = String(status === 'hold');
  ui.app.dataset.hasNote = String(Boolean(note));

  if (!note) {
    setText(ui.noteName, '–');
    setText(ui.noteOctave, '');
    setText(ui.noteLetter, '');
    setText(ui.cents, '— cents');
    setText(ui.frequency, '— Hz');
    ui.meter.dataset.state = 'none';
    setStatus(STATUS_TEXT[status]);
    return;
  }

  const cents = Math.round(note.cents);
  const state = tuningState(note.cents);
  setText(ui.noteName, note.nameEs);
  setText(ui.noteOctave, String(note.octave));
  setText(ui.noteLetter, `${note.name}${note.octave}`);
  setText(ui.cents, `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} cents`);
  setText(ui.frequency, `${note.frequency.toFixed(1)} Hz`);
  ui.meter.dataset.state = state;
  setStatus(state === 'in-tune' ? 'Afinada' : note.cents < 0 ? 'Baja: sube la afinación' : 'Alta: baja la afinación');
}

function animateNeedle() {
  const note = session.reading?.note;
  const target = note ? Math.max(-METER_RANGE_CENTS, Math.min(METER_RANGE_CENTS, note.cents)) : 0;
  session.needleCents += (target - session.needleCents) * NEEDLE_EASING;
  const position = 0.5 + session.needleCents / (2 * METER_RANGE_CENTS);
  ui.meter.style.setProperty('--needle', position.toFixed(4));
}

function loop(now) {
  if (!session) return;
  session.frame = requestAnimationFrame(loop);

  if (now - session.lastAnalysis >= ANALYSIS_INTERVAL_MS) {
    session.lastAnalysis = now;
    session.mic.read(session.buffer);
    const level = rms(session.buffer);
    // Si no hay sonido suficiente no se ejecuta el detector: ahorra batería.
    const detection = level >= TRACKER_DEFAULTS.minLevel ? session.detect(session.buffer) : null;
    session.reading = session.tracker.update({
      frequency: detection?.frequency ?? null,
      level,
      time: now,
    });
    renderReading(session.reading);
  }

  animateNeedle();
}

// Mantiene la pantalla encendida mientras se afina, si el navegador lo permite.
async function requestWakeLock() {
  if (!session || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    session.wakeLock = await navigator.wakeLock.request('screen');
  } catch {
    // No es imprescindible: si falla, la app sigue funcionando.
  }
}

async function start() {
  if (!isMicrophoneSupported()) {
    setStatus(
      globalThis.isSecureContext
        ? 'Este navegador no permite usar el micrófono.'
        : 'El micrófono solo funciona en una conexión segura (HTTPS).',
      true,
    );
    return;
  }

  ui.button.disabled = true;
  setStatus(STATUS_TEXT.starting);

  let mic;
  try {
    mic = await startMicrophone();
  } catch (error) {
    console.error(error);
    ui.button.disabled = false;
    setStatus(describeMicrophoneError(error), true);
    return;
  }

  session = {
    mic,
    buffer: new Float32Array(mic.bufferSize),
    detect: createYinDetector(mic.sampleRate, mic.bufferSize),
    tracker: createPitchTracker({ a4 }),
    reading: null,
    needleCents: 0,
    lastAnalysis: -Infinity,
    frame: 0,
    wakeLock: null,
  };

  mic.onEnded(() => {
    stop();
    setStatus('El micrófono se desactivó. Vuelve a activarlo para seguir.', true);
  });

  ui.app.dataset.listening = 'true';
  ui.button.disabled = false;
  ui.button.setAttribute('aria-pressed', 'true');
  setText(ui.button, 'Detener micrófono');
  setStatus(STATUS_TEXT.silence);
  requestWakeLock();
  session.frame = requestAnimationFrame(loop);
}

function stop() {
  if (!session) return;
  const { mic, frame, wakeLock } = session;
  session = null;
  cancelAnimationFrame(frame);
  wakeLock?.release().catch(() => {});
  mic.stop();

  ui.app.dataset.listening = 'false';
  ui.button.setAttribute('aria-pressed', 'false');
  setText(ui.button, 'Activar micrófono');
  renderReading({ status: 'silence', note: null });
  setStatus(STATUS_TEXT.idle);
  ui.meter.style.setProperty('--needle', '0.5');
}

ui.button.addEventListener('click', () => (session ? stop() : start()));

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && session) {
    // iOS suspende el audio al salir de la app o durante una llamada.
    session.mic.resume().catch(() => {});
    requestWakeLock();
  }
});

setText(ui.reference, String(a4));
setStatus(STATUS_TEXT.idle);
registerServiceWorker();
