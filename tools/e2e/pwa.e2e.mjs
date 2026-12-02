// PWA: instalación del Service Worker, manifest, uso con el servidor
// apagado y aviso de versión nueva.

import fs from 'node:fs';
import path from 'node:path';
import { PLUCKED, ROOT, freq, sleep, startServer, withChrome, writeWav } from './harness.mjs';

// Versión y archivos esperados, leídos del propio Service Worker.
const serviceWorker = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const VERSION = /const VERSION = '([^']+)'/.exec(serviceWorker)[1];
const PRECACHE_COUNT = [.../const PRECACHE = \[([\s\S]*?)\];/.exec(serviceWorker)[1].matchAll(/'[^']+'/g)].length;
const NEXT_VERSION = `${VERSION}-prueba`;
const TITLE = /<title>([^<]+)<\/title>/.exec(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'))[1];

export default async function pwa(report) {
  let publishNewVersion = false;
  const server = await startServer({
    transform: (published, body) =>
      published === '/service-worker.js' && publishNewVersion
        ? Buffer.from(body.toString().replace(/const VERSION = '[^']+'/, `const VERSION = '${NEXT_VERSION}'`))
        : body,
  });
  // En localhost el Service Worker solo se registra con ?sw (ver js/pwa.js).
  const url = `${server.url}?sw`;
  const wav = writeWav('la4-mas8.wav', freq(69, { cents: 8 }), PLUCKED);

  try {
    await withChrome({ report, wav, ignoreErrors: /ERR_CONNECTION_REFUSED|Failed to fetch/ }, async (app) => {
      // 1. Primera visita con conexión.
      await app.open(url);
      await app.evaluate('navigator.serviceWorker.ready.then(() => true)');
      await sleep(1000);
      const first = JSON.parse(
        await app.evaluate(`(async () => {
          const keys = await caches.keys();
          const entries = keys.length ? (await (await caches.open(keys[0])).keys()).length : 0;
          return JSON.stringify({ keys, entries, controlled: Boolean(navigator.serviceWorker.controller),
            banner: !document.getElementById('update-banner').hidden });
        })()`),
      );
      report.check(first.keys.join() === `afinador-${VERSION}`, `Service Worker ${VERSION} instalado con su caché`, first.keys.join());
      report.check(first.entries === PRECACHE_COUNT, `guarda los ${PRECACHE_COUNT} archivos de la app`, String(first.entries));
      report.check(first.controlled, 'controla la página desde la primera visita');
      report.check(!first.banner, 'sin aviso de actualización en la primera visita');

      const { result: manifest } = await app.send('Page.getAppManifest');
      report.check(manifest.errors.length === 0, 'manifest sin errores', JSON.stringify(manifest.errors));
      const { result: installability } = await app.send('Page.getInstallabilityErrors');
      report.check(
        installability.installabilityErrors.length === 0,
        'Chrome la considera instalable',
        JSON.stringify(installability.installabilityErrors),
      );

      // 2. Sin conexión: el servidor se apaga del todo.
      await server.stop();
      let serverDown = false;
      try {
        await fetch(server.url);
      } catch {
        serverDown = true;
      }
      report.check(serverDown, 'servidor apagado');
      await app.reload();
      const title = await app.evaluate('document.title');
      report.check(title === TITLE, 'la app abre sin conexión', title);
      await app.listen();
      const offline = await app.read();
      report.check(offline.nota === 'La4' && offline.cents === '+8 cents', 'afina sin conexión', `${offline.nota} ${offline.cents}`);
      await app.click('#mic-button');

      // 3. Se publica una versión nueva.
      publishNewVersion = true;
      await server.start();
      await app.evaluate('window.__sinRecargar = true; navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true)');
      await sleep(2500);
      report.check(await app.evaluate(`!document.getElementById('update-banner').hidden`), 'aparece el aviso de versión nueva');
      report.check(await app.evaluate('window.__sinRecargar === true'), 'no recarga sola (no interrumpe una afinación)');
      await app.screenshot('pwa-aviso.png');

      await app.click('#update-button');
      await sleep(3000);
      const after = JSON.parse(
        await app.evaluate(`(async () => JSON.stringify({
          reloaded: window.__sinRecargar !== true,
          keys: await caches.keys(),
          banner: !document.getElementById('update-banner').hidden,
        }))()`),
      );
      report.check(after.reloaded, 'al tocar "Actualizar" se recarga');
      report.check(after.keys.join() === `afinador-${NEXT_VERSION}`, 'borra la caché vieja y queda la nueva', after.keys.join());
      report.check(!after.banner, 'el aviso desaparece tras actualizar');
    });
  } finally {
    await server.stop().catch(() => {});
  }
}
