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

Basado en las skills frontend-design (Anthropic), Web Interface Guidelines (Vercel), Impeccable, interface-design, las de Emil Kowalski, taste-skill y UI/UX Pro Max. Al tocar la interfaz:

- Paleta: Twilight Indigo (#1d3461) y un azul noche más oscuro de fondo, Steel Azure (#1f487e) para lo elegido, Cerulean (#247ba0) para el botón principal y Strawberry Red (#fb3640) para "lejos" y "detener". Rojo, ámbar y verde indican el estado de afinación. Usar siempre los tokens de `css/styles.css`; no agregar colores sueltos.
- Cerulean no alcanza 4,5:1 con texto chico ni 3:1 como borde sobre la superficie: para selección y foco usar `--accent-soft`; para textos en rojo, `--off-text`.
- Contraste mínimo: 4,5:1 para el texto y 3:1 para bordes de controles e indicadores.
- Tipografía única: Atkinson Hyperlegible Next, guardada en `assets/fonts/` (licencia OFL). No cargar fuentes de otros sitios.
- No unir datos con "·" ni con "—". Usar espacio o elementos separados.
- Números con `Intl.NumberFormat('es')` (coma decimal) y espacio fijo antes de las unidades (`\u00a0` en JavaScript, `&nbsp;` en HTML).
- Los nombres de notas llevan `translate="no"`, para que el traductor del navegador no convierta "Si" o "Sol" en otras palabras.
- Para mover, girar o hacer aparecer algo, animar solo `transform` y `opacity`. Los cambios de color de estado pueden tener una transición corta (150 ms). Nunca `transition: all`. Respetar `prefers-reduced-motion`.
- Comprobar siempre que todo entre sin desplazarse en una pantalla de 375×667 (iPhone SE).
- Usar las escalas de `css/styles.css`: espaciado `--space-*` (múltiplos de 4 px) y tipografía `--text-*` (escala 1,25). Ningún texto por debajo de 13 px.
- Áreas táctiles de al menos 44 px de alto (40 px en pantallas bajas) y 8 px de separación entre controles vecinos.
- Todo botón responde al presionarlo con `scale(0.97)` (0.98 en el botón principal), 160 ms, curva `--ease-out`. Los efectos de "hover" van dentro de `@media (hover: hover) and (pointer: fine)`.
- Profundidad solo con bordes y cambios de superficie: sin sombras proyectadas.
- La aguja del cuadrante no lleva transición CSS: se gira desde JavaScript en cada cuadro.
