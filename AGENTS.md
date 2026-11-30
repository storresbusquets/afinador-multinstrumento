# Instrucciones para agentes de código

Las especificaciones completas del proyecto están en `PROJECT_CONTEXT.md`. Léelo antes de hacer cambios.

## Reglas del proyecto

- JavaScript puro con módulos ES (`<script type="module">`), sin frameworks, sin bundler y sin dependencias en tiempo de ejecución.
- Nada puede cargarse desde CDNs, fuentes externas ni APIs remotas: la app debe funcionar 100 % offline.
- El audio se procesa solo en el dispositivo. Nunca enviarlo, grabarlo ni guardarlo.
- Trabajar de forma incremental: una etapa a la vez (ver sección 13 de `PROJECT_CONTEXT.md`).
- Priorizar la precisión y estabilidad del detector por encima de la velocidad de actualización.
- No eliminar funcionalidades que ya funcionan sin justificarlo.
- En cada cambio a la app (HTML, CSS, JS, íconos, manifest), subir `VERSION` en `service-worker.js`. Sin eso, las instalaciones existentes no se actualizan.
- Al agregar un archivo nuevo a la app, agregarlo también a `PRECACHE` en `service-worker.js` (`tests/pwa.test.js` lo verifica).
- En `localhost` el Service Worker no se registra; para probar el modo offline en local, usar `?sw` en la URL.

## Estructura del código

- La lógica pura (detección de frecuencia, conversión frecuencia ↔ nota, cents, afinaciones) va en módulos sin acceso al DOM ni a la Web Audio API, para poder probarla en Node.
- El acceso al micrófono y a la Web Audio API queda aislado en `js/audio.js`.
- La interfaz (DOM) queda en `js/app.js` y módulos de UI.

## Pruebas

- Pruebas con el test runner integrado de Node, sin dependencias: `node --test`.
- El detector se prueba con señales sintéticas (senoidales, ondas con armónicos, fundamental débil, ruido, silencio) para las notas de todos los instrumentos soportados, de E2 (82,41 Hz) a E5 (659,26 Hz) como mínimo.
- Antes de dar por terminado un cambio, correr `node --test` y verificar que pasa.

## Diseño (Etapa 3)

Basado en las skills frontend-design (Anthropic), Web Interface Guidelines (Vercel) e Impeccable. Al tocar la interfaz:

- El color vivo (rojo, ámbar, verde) se reserva para el estado de afinación. Para todo lo demás, usar los tokens de `css/styles.css` (ébano, hueso, gris). No agregar colores sueltos.
- Contraste mínimo: 4,5:1 para el texto y 3:1 para bordes de controles e indicadores.
- Tipografía única: Atkinson Hyperlegible Next, guardada en `assets/fonts/` (licencia OFL). No cargar fuentes de otros sitios.
- No unir datos con "·" ni con "—". Usar espacio o elementos separados.
- Números con `Intl.NumberFormat('es')` (coma decimal) y espacio fijo antes de las unidades (`\u00a0` en JavaScript, `&nbsp;` en HTML).
- Los nombres de notas llevan `translate="no"`, para que el traductor del navegador no convierta "Si" o "Sol" en otras palabras.
- Para mover, girar o hacer aparecer algo, animar solo `transform` y `opacity`. Los cambios de color de estado pueden tener una transición corta (150 ms). Nunca `transition: all`. Respetar `prefers-reduced-motion`.
- Comprobar siempre que todo entre sin desplazarse en una pantalla de 375×667 (iPhone SE).
