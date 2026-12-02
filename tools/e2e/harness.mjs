// Arnés de las pruebas en el navegador: sirve el proyecto, abre Chrome sin
// ventana con un archivo WAV como micrófono falso y lo controla mediante el
// protocolo de depuración de Chrome (CDP). Sin dependencias: solo Node 22+.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Carpeta donde quedan los audios de prueba y las capturas. */
export const OUT_DIR = path.join(os.tmpdir(), 'argentuner-e2e');
fs.mkdirSync(OUT_DIR, { recursive: true });

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Frecuencia de una nota MIDI, opcionalmente desafinada en cents y con otra referencia A4. */
export const freq = (midi, { cents = 0, a4 = 440 } = {}) => a4 * 2 ** ((midi - 69) / 12) * 2 ** (cents / 1200);
export const centsBetween = (f, reference) => 1200 * Math.log2(f / reference);

// Espectros de prueba: cuerda pulsada, y bajo captado por un micrófono de
// celular (fundamental débil).
export const PLUCKED = [1, 0.7, 0.5, 0.35, 0.25, 0.18];
export const BASS = [0.3, 1, 0.7, 0.5, 0.3, 0.2];

// Chrome --------------------------------------------------------------------

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

export function findChrome() {
  const found = CHROME_CANDIDATES.find((candidate) => candidate && fs.existsSync(candidate));
  if (!found) {
    throw new Error('No se encontró Google Chrome. Indica su ruta con la variable de entorno CHROME_PATH.');
  }
  return found;
}

// Audio de prueba -------------------------------------------------------------

/**
 * Escribe un WAV mono de 16 bits con una nota y sus armónicos. Dura 12 s:
 * Chrome repite el archivo en bucle y el empalme produce un salto en la
 * onda, que así queda fuera del tiempo de cada prueba.
 */
export function writeWav(name, frequency, harmonics, { seconds = 12, sampleRate = 48000 } = {}) {
  const samples = sampleRate * seconds;
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    let value = 0;
    harmonics.forEach((amplitude, k) => {
      value += amplitude * Math.sin(2 * Math.PI * frequency * (k + 1) * (i / sampleRate) + k);
    });
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, 0.25 * value)) * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, Buffer.concat([header, data]));
  return file;
}

// Servidor --------------------------------------------------------------------

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/**
 * Sirve el proyecto en localhost. `transform(rutaPublicada, contenido)` puede
 * modificar un archivo al servirlo. `stop()` lo apaga del todo (para probar
 * sin conexión) y `start()` lo vuelve a encender en el mismo puerto.
 */
export async function startServer({ transform } = {}) {
  let server;
  const handler = (request, response) => {
    const published = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const file = path.join(ROOT, published === '/' ? 'index.html' : published);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404).end();
      return;
    }
    let body = fs.readFileSync(file);
    if (transform) body = transform(published, body);
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  };
  const listen = (port) =>
    new Promise((resolve, reject) => {
      server = http.createServer(handler);
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });

  await listen(0);
  const port = server.address().port;
  return {
    url: `http://localhost:${port}/`,
    stop: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
    start: () => listen(port),
  };
}

// Resultados ------------------------------------------------------------------

export function createReporter() {
  let failures = 0;
  return {
    check(ok, label, detail = '') {
      if (!ok) failures++;
      console.log(`  ${ok ? '✔' : '✖'} ${label}${detail ? ` — ${detail}` : ''}`);
    },
    get failures() {
      return failures;
    },
  };
}

// Navegador -------------------------------------------------------------------

const READ_SCREEN = `JSON.stringify({
  nota: document.getElementById('note-name').textContent + document.getElementById('note-octave').textContent,
  detalle: document.getElementById('note-letter').textContent,
  cents: document.getElementById('cents').textContent,
  hz: document.getElementById('frequency').textContent,
  estado: document.getElementById('status').textContent,
  color: document.getElementById('meter').dataset.state,
  cuerdas: [...document.querySelectorAll('#strings .string')].map((b) => b.textContent),
  detectadas: [...document.querySelectorAll('#strings .is-detected')].map((b) => b.dataset.index),
  elegida: document.querySelector('#strings [aria-pressed="true"]')?.dataset.index,
  afinacion: document.getElementById('tuning-select').value,
  instrumento: document.getElementById('instrument-select').value,
  modo: document.getElementById('app').dataset.mode,
  boton: document.getElementById('mic-button').textContent,
  escuchando: document.getElementById('app').dataset.listening,
  calibracion: document.getElementById('calibration-button').textContent.replace(/\\s+/g, ' ').trim(),
})`;

/**
 * Abre Chrome sin ventana, ejecuta `body(app)` y lo cierra.
 * - wav: archivo que Chrome usa como micrófono.
 * - initScript: código que corre en la página antes que la app.
 * - ignoreErrors: expresión regular de errores de consola esperables.
 */
export async function withChrome({ report, wav, initScript, ignoreErrors } = {}, body) {
  // Perfil en una ruta corta: Chrome guarda la caché del Service Worker muy
  // adentro del perfil y en Windows una ruta larga supera los 260 caracteres.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'atn-'));
  const debugPort = 9300 + Math.floor(Math.random() * 600);
  const chrome = spawn(findChrome(), [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    ...(wav ? [`--use-file-for-fake-audio-capture=${wav}`] : []),
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ]);

  try {
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      await sleep(200);
      try {
        const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        target = targets.find((t) => t.type === 'page');
      } catch {
        // Chrome todavía no está listo.
      }
    }
    if (!target) throw new Error('Chrome no respondió.');

    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve) => socket.addEventListener('open', resolve));
    let id = 0;
    const pending = new Map();
    const errors = [];
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id && pending.has(message.id)) pending.get(message.id)(message);
      if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
        errors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        errors.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`);
      }
      if (message.method === 'ServiceWorker.workerErrorReported') {
        errors.push(`Service Worker: ${message.params.errorMessage.errorMessage}`);
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const messageId = ++id;
        const timer = setTimeout(() => reject(new Error(`Sin respuesta de Chrome: ${method}`)), 20000);
        pending.set(messageId, (message) => {
          clearTimeout(timer);
          resolve(message);
        });
        socket.send(JSON.stringify({ id: messageId, method, params }));
      });

    const evaluate = async (expression) => {
      const { result } = await send('Runtime.evaluate', {
        expression,
        userGesture: true,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result?.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      }
      return result?.result?.value;
    };

    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('ServiceWorker.enable');
    if (initScript) await send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });

    const setViewport = (width, height) =>
      send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await setViewport(390, 844);

    /** Espera a que `expression` sea verdadera en la página (o falla a los `timeout` ms). */
    const waitFor = async (expression, timeout = 10000) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        try {
          if (await evaluate(`Boolean(${expression})`)) return;
        } catch {
          // La página todavía está navegando.
        }
        await sleep(100);
      }
      throw new Error(`La página no llegó a cumplir: ${expression}`);
    };

    // La app está lista cuando terminó de iniciarse: los botones de cuerda
    // los dibuja js/app.js al final de su arranque, después de conectar
    // todos los controles. Antes de eso, un clic se perdería.
    const APP_READY = `document.readyState === 'complete' && document.querySelectorAll('#strings .string').length > 0`;

    const app = {
      send,
      evaluate,
      setViewport,
      waitFor,
      async open(url) {
        await send('Page.navigate', { url });
        await sleep(200);
        await waitFor(APP_READY);
      },
      async reload() {
        await send('Page.reload');
        await sleep(200);
        await waitFor(APP_READY);
      },
      click: (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`),
      /**
       * Activa el micrófono y espera a que la app escuche. Con `waitForNote`
       * espera además una nota y un segundo más para que la lectura se
       * estabilice (la mediana usa varias lecturas).
       */
      async listen({ waitForNote = true } = {}) {
        await evaluate(`document.getElementById('mic-button').click()`);
        await waitFor(`document.getElementById('app').dataset.listening === 'true'`);
        if (waitForNote) {
          await waitFor(`document.getElementById('app').dataset.hasNote === 'true'`, 10000);
          await sleep(1000);
        }
      },
      choose: (selectId, value) =>
        evaluate(`(() => {
          const select = document.getElementById(${JSON.stringify(selectId)});
          select.value = ${JSON.stringify(value)};
          select.dispatchEvent(new Event('change'));
        })()`),
      type: (inputId, value) =>
        evaluate(`(() => {
          const input = document.getElementById(${JSON.stringify(inputId)});
          input.focus();
          input.value = ${JSON.stringify(value)};
          input.dispatchEvent(new Event('input'));
        })()`),
      text: (elementId) =>
        evaluate(`document.getElementById(${JSON.stringify(elementId)}).textContent.replace(/\\s+/g, ' ').trim()`),
      /** Lo que muestra la pantalla, con los espacios fijos convertidos en espacios comunes. */
      read: async () => JSON.parse((await evaluate(READ_SCREEN)).replaceAll('\u00a0', ' ')),
      async screenshot(name) {
        const { result } = await send('Page.captureScreenshot', { format: 'png' });
        const file = path.join(OUT_DIR, name);
        fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
        return file;
      },
    };

    await body(app);

    const relevant = ignoreErrors ? errors.filter((error) => !ignoreErrors.test(error)) : errors;
    report.check(relevant.length === 0, 'sin errores en la consola', relevant.join(' | '));
    socket.close();
  } finally {
    chrome.kill();
    await sleep(500);
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Windows a veces tarda en liberar el perfil; queda en la carpeta temporal.
    }
  }
}
