# Afinador Universal

Afinador musical gratuito, liviano y que funciona sin conexión, pensado para usarse desde el navegador del celular (Android e iOS) e instalarse como aplicación (PWA).

Sin publicidad, sin registro, sin suscripciones y sin servidores: el audio del micrófono se procesa íntegramente en el dispositivo y nunca se envía a ningún lado.

> **Estado:** afinador cromático funcionando, instalable y sin conexión. Pruébalo en https://storresbusquets.github.io/afinador-multinstrumento/

## Instalar en el celular

Abre la dirección anterior una vez con conexión y luego:

- **Android (Chrome):** menú ⋮ → *Instalar aplicación* (o *Agregar a la pantalla principal*).
- **iPhone (Safari):** botón *Compartir* → *Agregar a inicio*.

Desde entonces funciona sin internet. Cuando se publica una versión nueva, la app muestra un aviso con el botón *Actualizar*.

## Funcionalidades previstas

- **Modo cromático:** detecta cualquier nota y muestra nombre, octava, frecuencia en Hz y desviación en cents.
- **Modo por instrumento:** guitarra (estándar, Drop D, DADGAD), violín, ukelele (estándar y Low G) y charango, con afinaciones editables.
- **Calibración:** referencia A4 configurable (440 Hz por defecto; 432, 442 o valores personalizados) y tolerancia ajustable en cents.
- **Indicador de aguja** con respuesta suave: rojo (lejos), amarillo (cerca), verde (afinado).
- **Offline e instalable:** una vez cargada, funciona sin internet.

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

## Privacidad

- El micrófono se activa solo cuando el usuario lo pide.
- No se graba ni se guarda audio.
- No hay analíticas, publicidad ni servicios de terceros.
- Las preferencias (calibración, instrumento) se guardan solo en el dispositivo.

## Documentación del proyecto

Las especificaciones completas están en [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

## Licencia

[MIT](LICENSE)
