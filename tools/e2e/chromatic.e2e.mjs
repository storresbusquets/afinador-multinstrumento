// Modo cromático: notas conocidas por el micrófono falso, silencio y detener.

import { PLUCKED, freq, sleep, startServer, withChrome, writeWav } from './harness.mjs';

const CASES = [
  {
    label: 'Mi2 a −12 cents (fundamental débil)',
    file: 'mi2-menos12.wav',
    frequency: freq(40, { cents: -12 }),
    harmonics: [0.4, 1, 0.6, 0.4, 0.3, 0.2],
    expected: { nota: 'Mi2', detalle: 'E2', cents: '−12 cents', color: 'near', estado: 'Baja: sube la afinación' },
  },
  {
    label: 'La4 a +8 cents',
    file: 'la4-mas8.wav',
    frequency: freq(69, { cents: 8 }),
    harmonics: [1, 0.6, 0.4, 0.25],
    expected: { nota: 'La4', detalle: 'A4', cents: '+8 cents', color: 'near', estado: 'Alta: baja la afinación' },
  },
  {
    label: 'Sol3 a +2 cents',
    file: 'sol3-mas2.wav',
    frequency: freq(55, { cents: 2 }),
    harmonics: PLUCKED,
    expected: { nota: 'Sol3', detalle: 'G3', cents: '+2 cents', color: 'in-tune', estado: 'Afinada' },
  },
];

export default async function chromatic(report) {
  const server = await startServer();
  try {
    for (const [index, testCase] of CASES.entries()) {
      const wav = writeWav(testCase.file, testCase.frequency, testCase.harmonics);
      await withChrome({ report, wav }, async (app) => {
        await app.open(server.url);
        if (index === 0) await app.screenshot('cromatico-inicio.png');
        await app.listen();

        // Cuatro lecturas seguidas: la nota debe mantenerse estable. Los cents
        // admiten ±1 por redondeo (una lectura de −11,5 puede mostrarse como
        // −11 o −12).
        const samples = [];
        for (let i = 0; i < 4; i++) {
          samples.push(await app.read());
          await sleep(300);
        }
        const centsValue = (text) => Number(text.replace('−', '-').replace(' cents', ''));
        const stable = samples.every((sample) =>
          Object.entries(testCase.expected).every(([key, value]) =>
            key === 'cents' ? Math.abs(centsValue(sample.cents) - centsValue(value)) <= 1 : sample[key] === value,
          ),
        );
        report.check(
          stable,
          testCase.label,
          samples.map((s) => `${s.nota} ${s.cents} ${s.color} "${s.estado}"`).join(' | '),
        );
        if (index === 0) await app.screenshot('cromatico-mi2.png');

        await app.click('#mic-button');
        await sleep(300);
        const stopped = await app.read();
        report.check(
          stopped.boton === 'Activar micrófono' && stopped.escuchando === 'false' && stopped.nota === '–',
          'al detener vuelve al estado inicial',
          `${stopped.boton} | ${stopped.nota}`,
        );
      });
    }

    // Silencio: no debe inventar una nota.
    await withChrome({ report, wav: writeWav('silencio.wav', 0, []) }, async (app) => {
      await app.open(server.url);
      await app.listen({ waitForNote: false });
      await sleep(2000);
      const reading = await app.read();
      report.check(
        reading.nota === '–' && reading.estado === 'Toca una cuerda',
        'en silencio no muestra ninguna nota',
        `${reading.nota} "${reading.estado}"`,
      );
    });
  } finally {
    await server.stop();
  }
}
