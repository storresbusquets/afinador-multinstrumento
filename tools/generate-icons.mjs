// Genera los íconos PNG de la app a partir de assets/icons/icon.svg.
//
//   node tools/generate-icons.mjs
//
// Los PNG llevan el fondo de borde a borde (sin esquinas redondeadas): el
// sistema operativo recorta el ícono a su forma (redondeado en iOS, círculo
// u otras formas en Android). El dibujo debe quedar dentro del círculo
// central del 80 % para que ninguna forma lo corte. Necesita Google Chrome
// (o su ruta en la variable CHROME_PATH).
//
// Después de regenerarlos, subir VERSION en service-worker.js.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, findChrome } from './e2e/harness.mjs';

const SIZES = [180, 192, 512];
const iconsDir = path.join(ROOT, 'assets', 'icons');
const source = fs.readFileSync(path.join(iconsDir, 'icon.svg'), 'utf8');

// Fondo de borde a borde: se quita el redondeo del primer rectángulo.
const fullBleed = source.replace(/(<rect\b[^>]*?)\s+rx="[^"]*"/, '$1');

const chrome = findChrome();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'atn-icons-'));
try {
  for (const size of SIZES) {
    const svg = fullBleed.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
    const page = path.join(work, `icon-${size}.html`);
    fs.writeFileSync(page, `<!doctype html><html><body style="margin:0">${svg}</body></html>`);
    const output = path.join(iconsDir, `icon-${size}.png`);
    const result = spawnSync(chrome, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--user-data-dir=${path.join(work, 'perfil')}`,
      `--window-size=${size},${size}`,
      `--screenshot=${output}`,
      `file://${page.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '/$1:')}`,
    ]);
    if (result.status !== 0 || !fs.existsSync(output)) {
      throw new Error(`No se pudo generar icon-${size}.png: ${result.stderr?.toString() ?? ''}`);
    }
    const header = fs.readFileSync(output).subarray(16, 24);
    console.log(`icon-${size}.png  ${header.readUInt32BE(0)}×${header.readUInt32BE(4)}`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
