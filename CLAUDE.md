# Argentuner: contexto para Claude Code

Reglas de código, diseño y pruebas (compartidas con Codex):

@AGENTS.md

Especificación original del proyecto: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## Estado (actualizado el 2026-12-02)

- **Publicado** en https://storresbusquets.github.io/argentuner/ (GitHub Pages desde la rama `main`). Versión 0.8.0 (`VERSION` en `service-worker.js`).
- **Repositorio:** `storresbusquets/argentuner`. Se llamaba `afinador-multinstrumento`; la dirección vieja da 404. No volver a renombrarlo: cambiaría la dirección de la app instalada.
- **Etapas del PROJECT_CONTEXT.md:** 1 a 4 completas (detector, instrumentos, diseño, PWA sin conexión), más calibración y nota de referencia. Probado por el usuario en su iPhone.
- **Pendiente:** Etapa 5, pruebas con instrumentos reales, que el usuario hace usándolo.

## Riesgos sin verificar con instrumentos reales

Empezar por aquí si el usuario reporta problemas:

1. Cuerdas graves del bajo (Si0 30,9 Hz, Mi1 41,2 Hz): los micrófonos de celular captan poco por debajo de 100 Hz.
2. Umbral de volumen `minLevel` en `js/tuner.js` (0,004 RMS): elegido sin micrófono real. Si con sonidos suaves no detecta, bajarlo o hacerlo ajustable.
3. Nota de referencia en iPhone con el micrófono activo: iOS podría mandar el sonido al auricular de llamadas.
4. Ruido ambiente y órdenes dobles del charango tocados juntos.

## Decisiones tomadas (no revertir sin consultar)

- JavaScript puro con módulos ES, sin frameworks ni dependencias; todo funciona sin conexión.
- Detector YIN con la función de diferencia calculada por FFT (`js/pitch/`); bloques de ~170 ms (8192 muestras) para que el Si0 del bajo sea estable.
- Charango: el 3er orden lleva Mi4 y Mi5 (octavas); cualquiera de las dos cuenta como afinada.
- 11 instrumentos: guitarra, bajo (4 y 5 cuerdas), ukelele, charango, violín, viola, violonchelo, contrabajo, mandolina, banjo y cuatro venezolano.
- Tocar el botón de una cuerda la elige y hace sonar su nota; mientras suena no se analiza el micrófono.
- Nombre «Argentuner» (antes «Afinador Universal»).
- Diseño: paleta azul oscura y sobria elegida por el usuario tras probar varias (ébano y luego azules más claros le gustaron menos); logo de la aguja verde entre marcas grises; tipografía Atkinson Hyperlegible Next.

## Cómo trabaja el usuario

- Escribe en español; los textos de la app van en español neutro.
- Para cambios visuales prefiere ver capturas antes de publicar, y prueba cada versión en su celular.
- Publicar (commit y push a `main`) solo cuando lo pide explícitamente («súbelo»).

## Publicar una versión

1. Subir `VERSION` en `service-worker.js` (y `version` en `package.json`).
2. `node --test` y, si cambió la interfaz, el audio o el Service Worker, `node tools/e2e/run.mjs`.
3. Commit y push a `main`. GitHub Pages publica en uno o dos minutos y la app instalada muestra el aviso «Actualizar».
