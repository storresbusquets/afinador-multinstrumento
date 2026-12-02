# Argentuner

Afinador musical gratuito, liviano y que funciona sin conexión, pensado para usarse desde el navegador del celular (Android e iOS) e instalarse como aplicación (PWA).

Sin publicidad, sin registro, sin suscripciones y sin servidores: el audio del micrófono se procesa íntegramente en el dispositivo y nunca se envía a ningún lado.

> **Estado:** afinador cromático y por instrumento funcionando, instalable y sin conexión. Pruébalo en https://storresbusquets.github.io/afinador-multinstrumento/

## Instalar en el celular

Abre la dirección anterior una vez con conexión y luego:

- **Android (Chrome):** menú ⋮ → *Instalar aplicación* (o *Agregar a la pantalla principal*).
- **iPhone (Safari):** botón *Compartir* → *Agregar a inicio*.

Desde entonces funciona sin internet. Cuando se publica una versión nueva, la app muestra un aviso con el botón *Actualizar*.

## Funcionalidades

- **Modo cromático:** detecta cualquier nota (de Si0 a Mi6) y muestra nombre, octava, frecuencia en Hz y desviación en cents.
- **Modo por instrumento:** detecta automáticamente qué cuerda se está tocando, o compara con la cuerda elegida.
- **Nota de referencia:** al tocar el botón de una cuerda suena su nota (en el charango, el 3er orden suena en sus dos octavas). Mientras suena, el afinador no escucha el micrófono. Se puede desactivar.
- **Indicador de aguja** con respuesta suave: rojo (lejos), amarillo (cerca), verde (afinado).
- **Calibración:** referencia A4 configurable (440 Hz por defecto; atajos 415, 432, 442 y 443, o cualquier valor entre 400 y 480 Hz con decimales) y tolerancia de afinado de ±1 a ±20 cents.
- **Afinaciones editables:** cualquier afinación se puede modificar cuerda por cuerda y se guarda en el dispositivo como «Personalizada».
- **Offline e instalable:** una vez cargada, funciona sin internet.

### Instrumentos y afinaciones incluidas

| Instrumento | Afinaciones |
|---|---|
| Guitarra | Estándar (E A D G B E), Drop D, DADGAD, Medio tono abajo, Open G |
| Bajo | 4 cuerdas (E A D G), Drop D, 5 cuerdas (B E A D G) |
| Ukelele | Estándar (G C E A), Low G, Barítono |
| Charango | Tradicional (G C E A E, con el 3er orden en octavas: Mi4 y Mi5) |
| Violín | G D A E |
| Viola | C G D A |
| Violonchelo | C G D A |
| Contrabajo | Orquestal (E A D G), Solista (F# B E A) |
| Mandolina | G D A E |
| Banjo (5 cuerdas) | Open G (g D G B D) |
| Cuatro venezolano | A D F# B |

## Tecnologías

HTML, CSS y JavaScript sin frameworks ni dependencias externas. Usa la Web Audio API para capturar y analizar el audio, y un Service Worker con Web App Manifest para el funcionamiento offline.

## Ejecutar en local

El micrófono solo está disponible en contextos seguros (HTTPS o `localhost`). Para probar en la computadora basta con un servidor estático:

```sh
python -m http.server 8000
# luego abrir http://localhost:8000
```

Para probar en el celular hace falta HTTPS; la forma más simple es usar la versión publicada en GitHub Pages.

En `localhost` el Service Worker queda desactivado para no ver archivos viejos de la caché mientras se programa. Para probar el modo offline en local, abre `http://localhost:8000/?sw`.

**Al publicar cambios** hay que subir `VERSION` en [service-worker.js](service-worker.js); si no, quienes tienen la app instalada seguirán con la versión anterior.

## Pruebas

La lógica de detección se prueba con señales sintéticas usando el test runner integrado de Node (versión 20 o superior), sin dependencias:

```sh
node --test
```

### Pruebas en el navegador

Abren la app en Google Chrome sin ventana, con archivos de audio que hacen de micrófono, y comprueban lo que se ve en pantalla: modo cromático, modo instrumento, calibración, nota de referencia, tamaños táctiles en un iPhone SE y funcionamiento sin conexión. Necesitan Node 22 o superior y Chrome instalado (si no lo encuentra, indicar su ruta en la variable `CHROME_PATH`):

```sh
node tools/e2e/run.mjs                     # todas (unos 4 minutos)
node tools/e2e/run.mjs cromatico pwa       # solo algunas: cromatico, instrumentos, calibracion, pwa
```

Las capturas quedan en la carpeta temporal del sistema, en `argentuner-e2e`.

### Íconos

Los PNG de `assets/icons/` se generan a partir de `assets/icons/icon.svg`. Si cambia el logo:

```sh
node tools/generate-icons.mjs
```

y después subir `VERSION` en `service-worker.js`.

## Privacidad

- El micrófono se activa solo cuando el usuario lo pide.
- No se graba ni se guarda audio.
- No hay analíticas, publicidad ni servicios de terceros.
- Las preferencias (calibración, instrumento) se guardan solo en el dispositivo.

## Documentación del proyecto

Las especificaciones completas están en [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## Licencia

[MIT](LICENSE). La tipografía Atkinson Hyperlegible Next se distribuye bajo la [SIL Open Font License 1.1](assets/fonts/OFL.txt).
