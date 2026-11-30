// Interfaz del afinador: conecta micrófono, detector, estabilizador,
// instrumentos y pantalla.

import { describeMicrophoneError, isMicrophoneSupported, startMicrophone } from './audio.js';
import { createInstrumentPanel } from './instrument-panel.js';
import { courseNumber, findTarget } from './instruments.js';
import { DEFAULT_A4, NOTE_NAMES, NOTE_NAMES_ES } from './notes.js';
import { createYinDetector, rms } from './pitch/yin.js';
import { registerServiceWorker } from './pwa.js';
import { loadSettings, saveSettings } from './settings.js';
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
// En modo automático, una nota a más de media octava de toda cuerda no se
// asigna a ninguna (por ejemplo, un bajo sonando cerca de la guitarra).
const AUTO_MAX_CENTS = 600;

const a4 = DEFAULT_A4;
const settings = loadSettings();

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
  modeButtons: [...document.querySelectorAll('[data-mode]')],
  instrumentPanel: $('instrument-panel'),
};

let session = null;
let lastReading = { status: 'silence', note: null };

const STATUS_TEXT = {
  idle: 'Activa el micrófono y toca una cuerda',
  starting: 'Activando el micrófono…',
  silence: 'Toca una cuerda',
  unclear: 'Escuchando…',
};

const panel = createInstrumentPanel(
  {
    instrumentSelect: $('instrument-select'),
    tuningSelect: $('tuning-select'),
    editButton: $('edit-tuning'),
    stringsGroup: $('strings'),
    editor: $('tuning-editor'),
    editorTitle: $('editor-title'),
    editorList: $('editor-strings'),
    editorDelete: $('editor-delete'),
  },
  settings,
  () => {
    saveSettings(settings);
    renderReading(lastReading);
  },
);

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setStatus(text, isError = false) {
  setText(ui.status, text);
  ui.status.classList.toggle('is-error', isError);
}

// Margen extra para salir de un color: evita que parpadee cuando la lectura
// queda justo en el límite (por ejemplo, oscilando entre 4,9 y 5,1 cents).
const STATE_HYSTERESIS_CENTS = 0.5;
let lastState = 'none';

function tuningState(cents) {
  const distance = Math.abs(cents);
  const inTuneLimit = IN_TUNE_CENTS + (lastState === 'in-tune' ? STATE_HYSTERESIS_CENTS : 0);
  const nearLimit = NEAR_CENTS + (lastState === 'in-tune' || lastState === 'near' ? STATE_HYSTERESIS_CENTS : 0);
  lastState = distance <= inTuneLimit ? 'in-tune' : distance <= nearLimit ? 'near' : 'off';
  return lastState;
}

function pitchClassOf(midi) {
  return ((midi % 12) + 12) % 12;
}

/**
 * Qué mostrar para una lectura según el modo:
 * - Cromático: la nota temperada más cercana.
 * - Instrumento: la cuerda objetivo (la elegida o la más cercana).
 */
function describe(reading) {
  const { note } = reading;
  if (!note) return null;

  const chromatic = {
    name: note.nameEs,
    octave: note.octave,
    detail: `${note.name}${note.octave}`,
    cents: note.cents,
    frequency: note.frequency,
    matches: [],
  };
  if (settings.mode === 'chromatic') return chromatic;

  const courses = panel.getCourses();
  const selectedIndex = panel.getSelectedIndex();
  const target = findTarget(note.frequency, courses, { a4, selectedIndex });
  if (!target) return null;
  if (selectedIndex === null && Math.abs(target.cents) > AUTO_MAX_CENTS) {
    return { ...chromatic, outOfRange: true };
  }
  const pitchClass = pitchClassOf(target.midi);
  const octave = Math.floor(target.midi / 12) - 1;
  const numbers = target.matches.map((index) => courseNumber(courses, index)).join(' y ');
  return {
    name: NOTE_NAMES_ES[pitchClass],
    octave,
    detail: `${panel.getCourseWord()} ${numbers} · ${NOTE_NAMES[pitchClass]}${octave}`,
    cents: target.cents,
    frequency: note.frequency,
    matches: target.matches,
  };
}

function directionText(cents, state) {
  if (state === 'in-tune') return 'Afinada';
  const far = Math.abs(cents) > METER_RANGE_CENTS ? 'Muy ' : '';
  return cents < 0 ? `${far}${far ? 'baja' : 'Baja'}: sube la afinación` : `${far}${far ? 'alta' : 'Alta'}: baja la afinación`;
}

function renderReading(reading) {
  lastReading = reading;
  const display = describe(reading);
  if (session) session.display = display;

  ui.app.dataset.held = String(reading.status === 'hold');
  ui.app.dataset.hasNote = String(Boolean(display));

  if (!display) {
    setText(ui.noteName, '–');
    setText(ui.noteOctave, '');
    setText(ui.noteLetter, '');
    setText(ui.cents, '— cents');
    setText(ui.frequency, '— Hz');
    ui.meter.dataset.state = 'none';
    lastState = 'none';
    ui.status.classList.remove('is-neutral');
    panel.highlight([], 'none');
    setStatus(session ? STATUS_TEXT[reading.status] ?? STATUS_TEXT.silence : STATUS_TEXT.idle);
    return;
  }

  const cents = Math.round(display.cents);
  const state = tuningState(display.cents);
  setText(ui.noteName, display.name);
  setText(ui.noteOctave, String(display.octave));
  setText(ui.noteLetter, display.detail);
  setText(ui.cents, `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} cents`);
  setText(ui.frequency, `${display.frequency.toFixed(1)} Hz`);
  ui.meter.dataset.state = state;
  panel.highlight(display.matches, state);
  setStatus(display.outOfRange ? 'No corresponde a ninguna cuerda' : directionText(display.cents, state));
  ui.status.classList.toggle('is-neutral', Boolean(display.outOfRange));
}

function animateNeedle() {
  const cents = session.display?.cents;
  const target = cents === undefined ? 0 : Math.max(-METER_RANGE_CENTS, Math.min(METER_RANGE_CENTS, cents));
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
    renderReading(
      session.tracker.update({
        frequency: detection?.frequency ?? null,
        level,
        time: now,
      }),
    );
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
    display: null,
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
  renderReading({ status: 'silence', note: null });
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
  ui.meter.style.setProperty('--needle', '0.5');
}

function applyMode() {
  ui.app.dataset.mode = settings.mode;
  ui.instrumentPanel.hidden = settings.mode !== 'instrument';
  for (const button of ui.modeButtons) {
    button.setAttribute('aria-checked', String(button.dataset.mode === settings.mode));
  }
}

for (const button of ui.modeButtons) {
  button.addEventListener('click', () => {
    settings.mode = button.dataset.mode;
    applyMode();
    saveSettings(settings);
    renderReading(lastReading);
  });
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
applyMode();
renderReading(lastReading);
registerServiceWorker();
