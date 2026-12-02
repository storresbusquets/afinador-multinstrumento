// Modo instrumento: bajo de 5 cuerdas, charango (3er orden en octavas),
// guitarra con cuerda elegida, cambio de afinación, editor, pantalla chica y
// tamaños de las áreas táctiles.

import { BASS, PLUCKED, freq, sleep, startServer, withChrome, writeWav } from './harness.mjs';

const centsValue = (text) => Number(text.replace('−', '-').replace(' cents', ''));

/** Comprueba altura mínima de lo tocable, separación entre cuerdas y el selector de modo. */
async function checkTargets(app, report, minHeight) {
  const targets = JSON.parse(
    await app.evaluate(`JSON.stringify((() => {
      const visible = [...document.querySelectorAll('button, select')]
        .filter((el) => el.offsetParent !== null && !el.closest('dialog'));
      const small = visible
        .map((el) => [el.id || el.className || el.textContent.trim(), Math.round(el.getBoundingClientRect().height)])
        .filter(([, height]) => height < ${minHeight});
      const strings = [...document.querySelectorAll('#strings .string')].map((el) => el.getBoundingClientRect());
      const gaps = strings.slice(1).map((rect, i) => Math.round(rect.left - strings[i].right));
      const pill = getComputedStyle(document.querySelector('.mode-switch'), '::before').transform;
      return { count: visible.length, small, minGap: gaps.length ? Math.min(...gaps) : null, pill };
    })())`),
  );
  report.check(
    targets.small.length === 0,
    `áreas táctiles de al menos ${minHeight} px (${targets.count} controles)`,
    JSON.stringify(targets.small),
  );
  report.check(targets.minGap === null || targets.minGap >= 8, 'al menos 8 px entre cuerdas', `${targets.minGap} px`);
  report.check(targets.pill !== 'none', 'el fondo del selector de modo está bajo "Instrumento"', targets.pill);
}

export default async function instruments(report) {
  const server = await startServer();
  const bass = writeWav('si0-mas5.wav', freq(23, { cents: 5 }), BASS);
  try {
    // 1. Bajo de 5 cuerdas: Si0 a +5 cents.
    await withChrome({ report, wav: bass }, async (app) => {
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'bass');
      await app.choose('tuning-select', 'standard-5');
      await app.listen();
      const r = await app.read();
      report.check(r.nota === 'Si0' && r.cents === '+5 cents', 'bajo de 5 cuerdas: Si0 a +5 cents', `${r.nota} ${r.cents}`);
      report.check(r.detalle === 'Cuerda 5 B0' && r.detectadas.join() === '0', 'marca la 5ª cuerda', `${r.detalle} [${r.detectadas}]`);
      report.check(r.cuerdas.join(' ') === 'Auto 5Si0 4Mi1 3La1 2Re2 1Sol2', 'cuerdas del bajo de 5', r.cuerdas.join(' '));
      await app.screenshot('instrumento-bajo.png');
    });

    // 2. Charango: Mi4 (3er orden, cuerda grave) a −10 cents.
    await withChrome({ report, wav: writeWav('mi4-menos10.wav', freq(64, { cents: -10 }), PLUCKED) }, async (app) => {
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'charango');
      await app.listen();
      const r = await app.read();
      report.check(r.cuerdas.join(' ') === 'Auto 5Sol4 4Do5 3Mi4/5 2La4 1Mi5', 'órdenes del charango', r.cuerdas.join(' '));
      report.check(
        r.nota === 'Mi4' && r.cents === '−10 cents' && r.detectadas.join() === '2',
        'charango Mi4: 3er orden a −10 cents',
        `${r.nota} ${r.cents} ${r.detalle} [${r.detectadas}]`,
      );
    });

    // 3. Charango: Mi5 a +3 cents → 3er y 1er orden, afinado.
    await withChrome({ report, wav: writeWav('mi5-mas3.wav', freq(76, { cents: 3 }), PLUCKED) }, async (app) => {
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'charango');
      await app.listen();
      let r = await app.read();
      report.check(
        r.nota === 'Mi5' && r.detalle === 'Orden 3 y 1 E5' && r.detectadas.join() === '2,4' && r.color === 'in-tune',
        'charango Mi5: marca el 3er y el 1er orden, afinado',
        `${r.nota} ${r.cents} ${r.detalle} [${r.detectadas}] ${r.color}`,
      );
      await app.screenshot('instrumento-charango.png');

      const heights = JSON.parse(
        await app.evaluate(
          `JSON.stringify(['instrument-select', 'tuning-select', 'edit-tuning'].map((id) => document.getElementById(id).getBoundingClientRect().height))`,
        ),
      );
      report.check(new Set(heights).size === 1 && heights[0] === 44, 'desplegables y "Editar" miden lo mismo (44 px)', heights.join(', '));
      await checkTargets(app, report, 44);

      // Con el 3er orden elegido, compara con su cuerda aguda (tras la nota de referencia).
      await app.click('#strings [data-index="2"]');
      await sleep(3500);
      r = await app.read();
      report.check(
        r.elegida === '2' && r.detectadas.join() === '2' && r.detalle === 'Orden 3 E5',
        'el 3er orden elegido acepta su octava aguda',
        `${r.detalle} [${r.detectadas}]`,
      );
    });

    // 4. Guitarra: se toca un Re2.
    await withChrome({ report, wav: writeWav('re2.wav', freq(38), PLUCKED) }, async (app) => {
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'guitar');
      await app.listen({ waitForNote: false });
      await app.click('#strings [data-index="0"]');
      await sleep(3800); // la nota de referencia suena ~2,25 s antes de volver a escuchar
      let r = await app.read();
      report.check(
        r.nota === 'Mi2' && Math.abs(centsValue(r.cents) + 200) <= 1 && r.estado === 'Muy baja: sube la afinación' && r.color === 'off',
        'guitarra con la 6ª elegida y un Re2: −200 cents, "Muy baja"',
        `${r.nota} ${r.cents} "${r.estado}"`,
      );

      await app.choose('tuning-select', 'drop-d');
      await sleep(800);
      r = await app.read();
      report.check(
        r.nota === 'Re2' && r.cents === '0 cents' && r.color === 'in-tune' && r.elegida === 'auto',
        'Drop D: Re2 afinado',
        `${r.nota} ${r.cents} ${r.color}`,
      );

      // Editor: estándar con la 6ª bajada dos semitonos.
      await app.choose('tuning-select', 'standard');
      await app.click('#edit-tuning');
      await sleep(300);
      await app.screenshot('instrumento-editor.png');
      await app.click('#editor-strings li[data-index="0"] button[data-step="-1"]');
      await app.click('#editor-strings li[data-index="0"] button[data-step="-1"]');
      const label = await app.evaluate(`document.querySelector('#editor-strings li[data-index="0"] strong').textContent`);
      report.check(label === 'Re2', 'el editor baja la 6ª a Re2', label);
      await app.click('#tuning-editor button[value="save"]');
      await sleep(800);
      r = await app.read();
      report.check(
        r.afinacion === 'custom' && r.cuerdas[1] === '6Re2' && r.nota === 'Re2' && r.color === 'in-tune',
        'guarda la afinación "Personalizada" y afina con ella',
        `${r.afinacion} ${r.cuerdas.join(' ')} ${r.nota} ${r.color}`,
      );

      await app.reload();
      r = await app.read();
      report.check(
        r.modo === 'instrument' && r.instrumento === 'guitar' && r.afinacion === 'custom' && r.cuerdas[1] === '6Re2',
        'tras recargar conserva modo, instrumento y afinación personalizada',
        `${r.modo} ${r.instrumento} ${r.afinacion}`,
      );

      await app.click('#edit-tuning');
      await sleep(300);
      report.check(await app.evaluate(`!document.getElementById('editor-delete').hidden`), 'el editor ofrece "Eliminar" en la personalizada');
      await app.click('#editor-delete');
      await sleep(300);
      r = await app.read();
      const hasCustom = await app.evaluate(`[...document.querySelectorAll('#tuning-select option')].some((o) => o.value === 'custom')`);
      report.check(
        r.afinacion === 'standard' && !hasCustom && r.cuerdas[1] === '6Mi2',
        'al eliminarla vuelve a la estándar',
        `${r.afinacion} ${r.cuerdas[1]}`,
      );

      // Volver al modo cromático.
      await app.click('#mic-button');
      await app.click('[data-mode="chromatic"]');
      await app.listen();
      r = await app.read();
      const panelHidden = await app.evaluate(`document.getElementById('instrument-panel').hidden`);
      report.check(
        r.modo === 'chromatic' && r.nota === 'Re2' && r.detalle === 'D2' && panelHidden,
        'modo cromático: Re2 y panel de instrumento oculto',
        `${r.nota} ${r.detalle}`,
      );
    });

    // 5. Pantalla chica (iPhone SE) con un Si0 de bajo sonando cerca de la guitarra.
    await withChrome({ report, wav: bass }, async (app) => {
      await app.setViewport(375, 667);
      await app.open(server.url);
      await app.click('[data-mode="instrument"]');
      await app.choose('instrument-select', 'guitar');
      await app.choose('tuning-select', 'standard');
      await app.listen();
      const overflow = await app.evaluate('document.documentElement.scrollHeight - innerHeight');
      report.check(overflow <= 0, 'iPhone SE (375×667): todo entra sin desplazarse', `sobran ${overflow} px`);
      const r = await app.read();
      report.check(
        r.estado === 'No corresponde a ninguna cuerda' && r.detectadas.length === 0 && r.nota === 'Si0',
        'guitarra en Auto con un Si0 de bajo: no lo asigna a ninguna cuerda',
        `${r.nota} "${r.estado}" [${r.detectadas}]`,
      );
      const statusColor = await app.evaluate(`getComputedStyle(document.getElementById('status')).color`);
      const mutedColor = await app.evaluate(`(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--muted)';
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      })()`);
      report.check(statusColor === mutedColor, 'ese aviso se muestra en gris, no en verde', statusColor);
      await app.screenshot('instrumento-iphone-se.png');
      await checkTargets(app, report, 40);
    });
  } finally {
    await server.stop();
  }
}
