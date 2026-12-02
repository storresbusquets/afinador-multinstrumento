// Calibración (A4 y margen) y nota de referencia de cada cuerda.

import { PLUCKED, centsBetween, freq, sleep, startServer, withChrome, writeWav } from './harness.mjs';

// Registra la frecuencia de cada oscilador que arranca: así se sabe qué
// nota de referencia sonó sin necesidad de oírla.
const TONE_HOOK = `
  window.__tones = [];
  const originalStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    if (this.context instanceof AudioContext) window.__tones.push(Math.round(this.frequency.value * 100) / 100);
    return originalStart.apply(this, args);
  };`;

const tones = async (app) => JSON.parse(await app.evaluate('JSON.stringify(window.__tones)'));

/** Guardar o cancelar la ventana: se cierra en un evento posterior. */
async function closeDialog(app, value) {
  await app.click(`#settings-dialog button[value="${value}"]`);
  await sleep(250);
}

export default async function calibration(report) {
  const server = await startServer();
  const la440 = writeWav('la4-exacto.wav', 440, PLUCKED);
  try {
    // A. El sonido de referencia tiene la altura correcta: se genera en
    //    memoria (OfflineAudioContext) y se mide con el propio detector YIN.
    await withChrome({ report, wav: la440 }, async (app) => {
      await app.open(server.url);
      const measured = JSON.parse(
        await app.evaluate(`(async () => {
          const { scheduleTone } = await import('./js/tone.js');
          const { createYinDetector } = await import('./js/pitch/yin.js');
          const detect = createYinDetector(48000, 8192);
          const cases = { Si0: [30.8677], Mi2: [82.4069], 'Mi4+Mi5': [329.6276, 659.2551], 'La4 a 432': [432], Mi5: [659.2551] };
          const out = {};
          for (const [label, frequencies] of Object.entries(cases)) {
            const context = new OfflineAudioContext(1, 48000, 48000);
            scheduleTone(context, context.destination, frequencies, 0, 1);
            const rendered = await context.startRendering();
            out[label] = detect(rendered.getChannelData(0).slice(2400, 2400 + 8192))?.frequency ?? null;
          }
          return JSON.stringify(out);
        })()`),
      );
      const expected = { Si0: 30.8677, Mi2: 82.4069, 'Mi4+Mi5': 329.6276, 'La4 a 432': 432, Mi5: 659.2551 };
      for (const [label, f] of Object.entries(expected)) {
        const got = measured[label];
        report.check(
          got && Math.abs(centsBetween(got, f)) < 1,
          `la nota de referencia ${label} suena a ${f} Hz`,
          got ? `${got.toFixed(3)} Hz (${centsBetween(got, f).toFixed(2)} cents)` : 'nada',
        );
      }
    });

    // B. Calibración con el micrófono escuchando un La exacto de 440 Hz.
    await withChrome({ report, wav: la440 }, async (app) => {
      await app.open(server.url);
      await app.listen();
      let r = await app.read();
      report.check(
        r.nota === 'La4' && r.cents === '0 cents' && r.calibracion === 'Calibración: La4 = 440 Hz, margen ±5 cents',
        'con La4 = 440 Hz: La4 a 0 cents',
        `${r.nota} ${r.cents} | ${r.calibracion}`,
      );

      await app.click('#calibration-button');
      await sleep(300);
      await app.click('#a4-presets [data-a4="442"]');
      await app.screenshot('calibracion-ventana.png');
      await closeDialog(app, 'save');
      await sleep(1500);
      r = await app.read();
      report.check(
        r.cents === '−8 cents' && r.color === 'near' && r.calibracion.includes('La4 = 442 Hz'),
        'con La4 = 442 Hz: el mismo La queda a −8 cents (amarillo)',
        `${r.cents} ${r.color} | ${r.calibracion}`,
      );

      await app.click('#calibration-button');
      for (let i = 0; i < 5; i++) await app.click('#tolerance-up');
      const hint = await app.text('tolerance-hint');
      report.check(hint === 'Verde hasta ±10 cents; amarillo hasta ±30.', 'el margen sube a ±10 y explica los colores', hint);
      await closeDialog(app, 'save');
      await sleep(800);
      r = await app.read();
      report.check(
        r.color === 'in-tune' && r.estado === 'Afinada' && r.calibracion.endsWith('±10 cents'),
        'con margen ±10, −8 cents cuenta como afinada',
        `${r.color} "${r.estado}" | ${r.calibracion}`,
      );

      await app.reload();
      r = await app.read();
      report.check(r.calibracion === 'Calibración: La4 = 442 Hz, margen ±10 cents', 'tras recargar conserva La4 y margen', r.calibracion);
      await app.listen();

      await app.click('#calibration-button');
      const shown = await app.evaluate(
        `JSON.stringify([document.getElementById('a4-input').value, document.querySelector('#a4-presets [aria-pressed="true"]')?.dataset.a4])`,
      );
      report.check(shown === '["442","442"]', 'la ventana muestra 442 y marca el atajo 442', shown);

      await app.type('a4-input', '441,5');
      await closeDialog(app, 'cancel');
      r = await app.read();
      report.check(r.calibracion.includes('La4 = 442 Hz'), 'Cancelar no guarda cambios', r.calibracion);

      await app.click('#calibration-button');
      await app.type('a4-input', '441,5');
      await closeDialog(app, 'save');
      r = await app.read();
      report.check(r.calibracion.includes('La4 = 441,5 Hz'), 'acepta un valor escrito con coma decimal', r.calibracion);

      await app.click('#calibration-button');
      await app.type('a4-input', '600');
      report.check(await app.evaluate(`!document.getElementById('a4-input').checkValidity()`), '600 Hz se marca como inválido');
      await closeDialog(app, 'save');
      r = await app.read();
      report.check(r.calibracion.includes('La4 = 441,5 Hz'), 'un valor inválido no reemplaza al anterior', r.calibracion);

      await app.click('#calibration-button');
      await app.click('#a4-up');
      const stepped = await app.evaluate(`document.getElementById('a4-input').value`);
      report.check(stepped === '442', '+ desde 441,5 lleva a 442', stepped);

      await app.click('#settings-reset');
      await closeDialog(app, 'save');
      await sleep(800);
      r = await app.read();
      report.check(
        r.calibracion === 'Calibración: La4 = 440 Hz, margen ±5 cents' && r.cents === '0 cents',
        'Restablecer vuelve a 440 Hz y ±5 cents',
        `${r.calibracion} ${r.cents}`,
      );
    });

    // C. Nota de referencia al tocar una cuerda.
    await withChrome({ report, wav: la440, initScript: TONE_HOOK }, async (app) => {
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'guitar');

      // Sin micrófono.
      await app.click('#strings [data-index="0"]');
      await sleep(300);
      let r = await app.read();
      report.check((await tones(app)).join() === '82.41', 'la 6ª cuerda suena a 82,41 Hz', (await tones(app)).join());
      report.check(
        r.nota === 'Mi2' && r.detalle === 'Cuerda 6 E2' && r.estado === 'Nota de referencia',
        'muestra la nota de referencia',
        `${r.nota} "${r.detalle}" "${r.estado}"`,
      );
      await sleep(2600);
      r = await app.read();
      report.check(r.estado === 'Activa el micrófono y toca una cuerda', 'al terminar vuelve al estado normal', r.estado);

      // Con micrófono: mientras suena no escucha; después sí.
      await app.listen();
      await app.click('#strings [data-index="5"]');
      await sleep(1000);
      r = await app.read();
      await app.screenshot('calibracion-referencia.png');
      report.check(
        r.estado === 'Nota de referencia' && r.nota === 'Mi4' && r.cents === '— cents',
        'con el micrófono activo no analiza mientras suena',
        `${r.nota} ${r.cents} "${r.estado}"`,
      );
      await sleep(2500);
      r = await app.read();
      report.check(
        r.estado !== 'Nota de referencia' && r.detalle.startsWith('Cuerda 1') && r.cents === '+500 cents',
        'después vuelve a escuchar (La4 contra la 1ª, Mi4: +500 cents)',
        `${r.detalle} ${r.cents} "${r.estado}"`,
      );

      const before = (await tones(app)).length;
      await app.click('#strings [data-index="5"]');
      await sleep(200);
      report.check((await tones(app)).length === before + 1, 'tocar otra vez la misma cuerda repite el sonido');

      await app.click('#strings [data-index="auto"]');
      await sleep(1500);
      r = await app.read();
      report.check(
        r.estado !== 'Nota de referencia' && r.detalle.startsWith('Cuerda 1'),
        '"Auto" corta la nota de referencia y vuelve a escuchar',
        `"${r.estado}" ${r.detalle}`,
      );

      // Charango: el 3er orden suena en sus dos octavas.
      await app.choose('instrument-select', 'charango');
      await app.click('#strings [data-index="2"]');
      await sleep(200);
      const charango = await tones(app);
      report.check(charango.slice(-2).join() === '329.63,659.26', 'el 3er orden del charango suena Mi4 y Mi5 juntos', charango.slice(-2).join());
      r = await app.read();
      report.check(r.detalle === 'Orden 3 E4 y E5', 'y lo indica en pantalla', r.detalle);

      // Respeta la calibración.
      await app.click('#calibration-button');
      await app.click('#a4-presets [data-a4="432"]');
      await closeDialog(app, 'save');
      await app.click('#strings [data-index="3"]');
      await sleep(200);
      const calibrated = (await tones(app)).at(-1);
      report.check(
        calibrated === Math.round(freq(69, { a4: 432 }) * 100) / 100,
        'con La4 = 432 Hz el La4 suena a 432 Hz',
        String(calibrated),
      );

      // Desactivar el sonido.
      await app.click('#calibration-button');
      await app.click('#reference-tone');
      await closeDialog(app, 'save');
      const count = (await tones(app)).length;
      await app.click('#strings [data-index="0"]');
      await sleep(300);
      r = await app.read();
      report.check(
        (await tones(app)).length === count && r.estado !== 'Nota de referencia',
        'con el sonido desactivado, elegir una cuerda no suena',
        `"${r.estado}"`,
      );
    });
  } finally {
    await server.stop();
  }
}
