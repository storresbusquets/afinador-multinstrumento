// Corre las pruebas en el navegador.
//
//   node tools/e2e/run.mjs                 todas
//   node tools/e2e/run.mjs pwa cromatico   solo algunas
//
// Necesita Google Chrome instalado (o su ruta en la variable CHROME_PATH).
// Los audios de prueba y las capturas quedan en la carpeta temporal del
// sistema, en "argentuner-e2e".

import { OUT_DIR, createReporter, findChrome } from './harness.mjs';
import calibration from './calibration.e2e.mjs';
import chromatic from './chromatic.e2e.mjs';
import instruments from './instruments.e2e.mjs';
import pwa from './pwa.e2e.mjs';

const SUITES = {
  cromatico: ['Modo cromático', chromatic],
  instrumentos: ['Modo instrumento', instruments],
  calibracion: ['Calibración y nota de referencia', calibration],
  pwa: ['PWA y uso sin conexión', pwa],
};

const requested = process.argv.slice(2);
const unknown = requested.filter((name) => !SUITES[name]);
if (unknown.length) {
  console.error(`Pruebas desconocidas: ${unknown.join(', ')}. Opciones: ${Object.keys(SUITES).join(', ')}.`);
  process.exit(2);
}

try {
  findChrome();
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const report = createReporter();
for (const name of requested.length ? requested : Object.keys(SUITES)) {
  const [title, suite] = SUITES[name];
  console.log(`\n${title}`);
  try {
    await suite(report);
  } catch (error) {
    report.check(false, `la prueba "${name}" se interrumpió`, error.stack ?? String(error));
  }
}

console.log(`\nCapturas y audios de prueba: ${OUT_DIR}`);
if (report.failures) {
  console.log(`${report.failures} comprobación(es) fallaron.`);
  process.exit(1);
}
console.log('Todo correcto.');
