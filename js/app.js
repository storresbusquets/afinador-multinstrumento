// Interfaz del afinador: conecta micrófono, detector, estabilizador,
// instrumentos, calibración y pantalla.

import { describeMicrophoneError, isMicrophoneSupported, startMicrophone } from './audio.js';
import { createGauge } from './gauge.js';
import { createInstrumentPanel } from './instrument-panel.js';
import { courseNumber, findTarget } from './instruments.js';
import { NOTE_NAMES, NOTE_NAMES_ES, midiToFrequency } from './notes.js';
import { createYinDetector, rms } from './pitch/yin.js';
import { registerServiceWorker } from './pwa.js';
import { NEAR_FACTOR, createSettingsDialog, formatHz } from './settings-dialog.js';
import { loadSettings, saveSettings } from './settings.js';
import { createTonePlayer } from './tone.js';
import { TRACKER_DEFAULTS, createPitchTracker } from './tuner.js';

// Cada cuánto se analiza el audio. La aguja se anima a la frecuencia de la
// pantalla, pero el análisis es lo costoso y ~20 veces por segundo alcanza.
const ANALYSIS_INTERVAL_MS = 45;
// Rango visible de la aguja, en cents a cada lado.
const METER_RANGE_CENTS = 50;
// Fracción del camino que recorre la aguja en cada cuadro (suavizado). Con
// "reducir movimiento" activado en el sistema, la aguja salta sin animarse.
const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const needleEasing = () => (reduceMotion?.matches ? 1 : 0.25);
// Números con formato español (coma decimal) y espacio fijo antes de la unidad.
const hzFormat = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NBSP = ' ';
// En modo automático, una nota a más de media octava de toda cuerda no se
// asigna a ninguna (por ejemplo, un bajo sonando cerca de la guitarra).
const AUTO_MAX_CENTS = 600;
// Margen extra para salir de un color: evita que parpadee cuando la lectura
// queda justo en el límite (por ejemplo, oscilando entre 4,9 y 5,1 cents).
const STATE_HYSTERESIS_CENTS = 0.5;
// Tras la nota de referencia se espera un poco más antes de volver a
// escuchar, para no captar el final del sonido del parlante.
const REFERENCE_TAIL_MS = 250;

const settings = loadSettings();
const tonePlayer = createTonePlayer();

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
  tolerance: $('tolerance'),
  modeButtons: [...document.querySelectorAll('.mode-switch [data-mode]')],
  instrumentPanel: $('instrument-panel'),
};

const gauge = createGauge(ui.meter);

let session = null;
let lastReading = { status: 'silence', note: null };
let detailKey = null;
let lastState = 'none';
// Nota de referencia sonando: { token, index } o null.
let reference = null;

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
  {
    onChange() {
      cancelReference();
      saveSettings(settings);
      renderReading(lastReading);
    },
    onStringPressed(index) {
      if (index === null) {
        cancelReference();
        renderReading(lastReading);
      } else {
        playReference(index);
      }
    },
  },
);

createSettingsDialog(
  {
    dialog: $('settings-dialog'),
    openButton: $('calibration-button'),
    a4Input: $('a4-input'),
    a4Down: $('a4-down'),
    a4Up: $('a4-up'),
    a4Presets: $('a4-presets'),
    toleranceOutput: $('tolerance-output'),
    toleranceHint: $('tolerance-hint'),
    toleranceDown: $('tolerance-down'),
    toleranceUp: $('tolerance-up'),
    referenceTone: $('reference-tone'),
    resetButton: $('settings-reset'),
  },
  settings,
  () => {
    saveSettings(settings);
    session?.tracker.setA4(settings.a4);
    renderCalibration();
    renderReading(lastReading);
  },
);

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setStatus(text, { error = false, neutral = false } = {}) {
  setText(ui.status, text);
  ui.status.classList.toggle('is-error', error);
  ui.status.classList.toggle('is-neutral', neutral);
}

/** Línea bajo la nota: "Cuerda 6" en gris y "E2" resaltado, sin separadores. */
function setDetail(label = '', letter = '') {
  const key = `${label}|${letter}`;
  if (key === detailKey) return;
  detailKey = key;
  const parts = [];
  if (label) parts.push(Object.assign(document.createElement('span'), { className: 'detail-label', textContent: label }));
  if (label && letter) parts.push(' ');
  if (letter) parts.push(Object.assign(document.createElement('span'), { className: 'detail-letter', textContent: letter }));
  ui.noteLetter.replaceChildren(...parts);
}

function renderCalibration() {
  setText(ui.reference, formatHz(settings.a4));
  setText(ui.tolerance, String(settings.tolerance));
  gauge.setZones(settings.tolerance, settings.tolerance * NEAR_FACTOR);
}

function tuningState(cents) {
  const distance = Math.abs(cents);
  const inTune = settings.tolerance;
  const near = settings.tolerance * NEAR_FACTOR;
  const inTuneLimit = inTune + (lastState === 'in-tune' ? STATE_HYSTERESIS_CENTS : 0);
  const nearLimit = near + (lastState === 'in-tune' || lastState === 'near' ? STATE_HYSTERESIS_CENTS : 0);
  lastState = distance <= inTuneLimit ? 'in-tune' : distance <= nearLimit ? 'near' : 'off';
  return lastState;
}

function pitchClassOf(midi) {
  return ((midi % 12) + 12) % 12;
}

function signedCents(cents) {
  const rounded = Math.round(cents);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}${NBSP}cents`;
}

function formatFrequency(hz) {
  return `${hzFormat.format(hz)}${NBSP}Hz`;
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
    label: '',
    letter: `${note.name}${note.octave}`,
    cents: note.cents,
    frequency: note.frequency,
    matches: [],
  };
  if (settings.mode === 'chromatic') return chromatic;

  const courses = panel.getCourses();
  const selectedIndex = panel.getSelectedIndex();
  const target = findTarget(note.frequency, courses, { a4: settings.a4, selectedIndex });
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
    label: `${panel.getCourseWord()} ${numbers}`,
    letter: `${NOTE_NAMES[pitchClass]}${octave}`,
    cents: target.cents,
    frequency: note.frequency,
    matches: target.matches,
  };
}

function directionText(cents, state) {
  if (state === 'in-tune') return 'Afinada';
  if (Math.abs(cents) > METER_RANGE_CENTS) {
    return cents < 0 ? 'Muy baja: sube la afinación' : 'Muy alta: baja la afinación';
  }
  return cents < 0 ? 'Baja: sube la afinación' : 'Alta: baja la afinación';
}

function renderReading(reading) {
  lastReading = reading;
  if (reference) {
    renderReference();
    return;
  }
  const display = describe(reading);
  if (session) session.display = display;

  ui.app.dataset.held = String(reading.status === 'hold');
  ui.app.dataset.hasNote = String(Boolean(display));

  if (!display) {
    setText(ui.noteName, '–');
    setText(ui.noteOctave, '');
    setDetail();
    setText(ui.cents, `—${NBSP}cents`);
    ui.cents.classList.add('is-empty');
    setText(ui.frequency, `—${NBSP}Hz`);
    ui.meter.dataset.state = 'none';
    lastState = 'none';
    panel.highlight([], 'none');
    setStatus(session ? STATUS_TEXT[reading.status] ?? STATUS_TEXT.silence : STATUS_TEXT.idle);
    return;
  }

  const state = tuningState(display.cents);
  setText(ui.noteName, display.name);
  setText(ui.noteOctave, String(display.octave));
  setDetail(display.label, display.letter);
  setText(ui.cents, signedCents(display.cents));
  ui.cents.classList.remove('is-empty');
  setText(ui.frequency, formatFrequency(display.frequency));
  ui.meter.dataset.state = state;
  panel.highlight(display.matches, state);
  if (display.outOfRange) {
    setStatus('No corresponde a ninguna cuerda', { neutral: true });
  } else {
    setStatus(directionText(display.cents, state));
  }
}

// Nota de referencia -------------------------------------------------------

function renderReference() {
  const courses = panel.getCourses();
  const course = courses[reference.index];
  const lowest = course.midis[0];
  const pitchClass = pitchClassOf(lowest);
  const octave = Math.floor(lowest / 12) - 1;
  const notes = course.notes.join(' y ');
  if (session) session.display = null;

  ui.app.dataset.held = 'false';
  ui.app.dataset.hasNote = 'true';
  setText(ui.noteName, NOTE_NAMES_ES[pitchClass]);
  setText(ui.noteOctave, String(octave));
  setDetail(`${panel.getCourseWord()} ${courseNumber(courses, reference.index)}`, notes);
  setText(ui.cents, `—${NBSP}cents`);
  ui.cents.classList.add('is-empty');
  setText(ui.frequency, formatFrequency(midiToFrequency(lowest, settings.a4)));
  ui.meter.dataset.state = 'none';
  lastState = 'none';
  panel.highlight([], 'none');
  setStatus('Nota de referencia', { neutral: true });
}

function playReference(index) {
  if (!settings.referenceTone) {
    // Si seguía sonando una referencia anterior, se corta.
    cancelReference();
    renderReading(lastReading);
    return;
  }
  const course = panel.getCourses()[index];
  const duration = tonePlayer.play(course.midis.map((midi) => midiToFrequency(midi, settings.a4)));
  if (!duration) return;

  const token = Symbol('referencia');
  reference = { token, index };
  // Mientras suena no se analiza el micrófono (escucharía al propio parlante).
  session?.tracker.reset();
  renderReference();
  setTimeout(() => {
    if (reference?.token === token) endReference();
  }, duration * 1000 + REFERENCE_TAIL_MS);
}

function endReference() {
  reference = null;
  session?.tracker.reset();
  renderReading({ status: 'silence', note: null });
}

function cancelReference() {
  tonePlayer.stop();
  if (reference) endReference();
}

// Bucle de análisis ----------------------------------------------------------

function animateNeedle() {
  const cents = session.display?.cents;
  const target = cents === undefined ? 0 : Math.max(-METER_RANGE_CENTS, Math.min(METER_RANGE_CENTS, cents));
  session.needleCents += (target - session.needleCents) * needleEasing();
  gauge.setNeedle(session.needleCents);
}

function loop(now) {
  if (!session) return;
  session.frame = requestAnimationFrame(loop);

  if (!reference && now - session.lastAnalysis >= ANALYSIS_INTERVAL_MS) {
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

// Micrófono ------------------------------------------------------------------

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
      { error: true },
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
    setStatus(describeMicrophoneError(error), { error: true });
    return;
  }

  session = {
    mic,
    buffer: new Float32Array(mic.bufferSize),
    detect: createYinDetector(mic.sampleRate, mic.bufferSize),
    tracker: createPitchTracker({ a4: settings.a4 }),
    display: null,
    needleCents: 0,
    lastAnalysis: -Infinity,
    frame: 0,
    wakeLock: null,
  };

  mic.onEnded(() => {
    stop();
    setStatus('El micrófono se desactivó. Vuelve a activarlo para seguir.', { error: true });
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
  gauge.setNeedle(0);
}

// Modo -----------------------------------------------------------------------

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
    cancelReference();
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

renderCalibration();
applyMode();
renderReading(lastReading);
registerServiceWorker();
