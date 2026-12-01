# Afinador Universal

> **Nombre de la app:** Argentuner (antes «Afinador Universal»).

## Documento de contexto y especificaciones del proyecto

**Tipo de proyecto:** Aplicación web progresiva (PWA)  
**Objetivo principal:** Crear un afinador musical universal, gratuito, liviano y completamente funcional sin conexión a internet.  
**Plataformas objetivo:** Android e iOS, mediante navegadores compatibles.

---

## 1. Descripción general

Afinador Universal es un proyecto personal cuyo propósito es desarrollar una aplicación web para afinar distintos instrumentos musicales utilizando el micrófono del teléfono celular.

La aplicación debe funcionar de manera independiente, sin publicidad, suscripciones, registros de usuario, servicios externos ni procesamiento de audio en servidores.

Una vez instalada y configurada, debe poder utilizarse sin conexión a internet, como cualquier aplicación convencional del teléfono.

El proyecto se desarrollará con tecnologías web estándar y se utilizará Codex como asistente de programación.

## 2. Objetivos principales

- Detectar la frecuencia de los sonidos captados por el micrófono.
- Identificar la nota musical correspondiente.
- Mostrar si la nota está baja, alta o correctamente afinada.
- Permitir seleccionar diferentes instrumentos y sus afinaciones.
- Ofrecer un modo cromático universal.
- Funcionar sin conexión a internet.
- Poder instalarse en la pantalla de inicio del celular.
- Mantener un consumo reducido de recursos.
- Tener una interfaz sencilla, rápida e intuitiva.

## 3. Instrumentos contemplados

La primera versión debe contemplar cuatro instrumentos:

### Guitarra de seis cuerdas

Afinación estándar, de sexta a primera cuerda:

- E2 (Mi)
- A2 (La)
- D3 (Re)
- G3 (Sol)
- B3 (Si)
- E4 (Mi)

Afinaciones alternativas previstas:
- Drop D.
- DADGAD.
- Otras afinaciones personalizadas en futuras versiones.

### Violín

Afinación estándar, de cuarta a primera cuerda:

- G3 (Sol)
- D4 (Re)
- A4 (La)
- E5 (Mi)

### Ukelele

Afinación estándar con afinación reentrante:

- G4 (Sol)
- C4 (Do)
- E4 (Mi)
- A4 (La)

También se contempla la posibilidad de incorporar afinación Low G.

### Charango

Afinación tradicional de cinco órdenes dobles:

- G4 (Sol)
- C5 (Do)
- E5 (Mi)
- A4 (La)
- E5 (Mi)

Se deberá contemplar que los órdenes dobles pueden tener configuraciones de octavas diferentes. La afinación del charango deberá poder personalizarse para adaptarse a distintas variantes regionales y configuraciones del instrumento.

**Importante:** Las afinaciones se expresan como referencia inicial. El sistema deberá permitir modificar notas y octavas sin necesidad de cambiar el código fuente.

## 4. Modalidades de funcionamiento

### 4.1. Afinador cromático

Debe detectar cualquier nota musical dentro del rango de frecuencias que pueda captar el micrófono.

No debe limitarse a las notas correspondientes al instrumento seleccionado.

Debe mostrar:

- Nombre de la nota.
- Octava.
- Frecuencia detectada en Hz.
- Diferencia respecto de la frecuencia objetivo, expresada en cents.
- Indicador visual de afinación.

### 4.2. Afinador por instrumento

Permite seleccionar un instrumento y visualizar sus cuerdas u órdenes.

El usuario podrá seleccionar una cuerda específica o simplemente tocarla para que el sistema identifique automáticamente la nota correspondiente.

El afinador debe comparar la frecuencia detectada con la frecuencia objetivo de la cuerda seleccionada.

## 5. Detección y análisis del sonido

Esta es la parte técnica más importante del proyecto.

Se utilizará la Web Audio API para acceder al micrófono y procesar el sonido directamente en el dispositivo.

El algoritmo de detección deberá ser adecuado para instrumentos musicales y evitar errores producidos por armónicos.

Se recomienda investigar e implementar alguno de los siguientes métodos:

- YIN.
- Autocorrelación.
- McLeod Pitch Method, como alternativa futura.

Se priorizará la precisión y estabilidad de la lectura por encima de la velocidad de actualización.

### Requisitos técnicos del detector

- Captura de audio mediante el micrófono.
- Procesamiento local, sin transmitir audio a internet.
- Filtrado de ruido cuando resulte conveniente.
- Detección de frecuencia fundamental.
- Rechazo de lecturas inestables.
- Suavizado de las mediciones.
- Evitar saltos repentinos entre notas.
- Capacidad para reconocer sonidos graves y agudos.
- Tratamiento de silencios y sonidos ambientales.
- Detección de señal insuficiente.

El sistema deberá evitar interpretar un armónico como si fuera la frecuencia fundamental.

## 6. Interfaz de usuario

La interfaz deberá ser moderna, minimalista y funcional.

Se propone una estética oscura, con buena legibilidad y contraste, inspirada en los afinadores musicales profesionales.

### Pantalla principal

Debe incluir:

1. Nombre de la aplicación.
2. Selector de instrumento.
3. Selector de modalidad cromática o por instrumento.
4. Indicador principal de nota detectada.
5. Frecuencia detectada en Hz.
6. Indicador gráfico de afinación.
7. Diferencia en cents respecto de la nota objetivo.
8. Botón para activar o detener el micrófono.
9. Selector de cuerda, cuando corresponda.
10. Referencia de calibración.

### Indicador de afinación

Se propone un indicador central con una aguja móvil.

- Izquierda: nota demasiado baja.
- Centro: nota afinada.
- Derecha: nota demasiado alta.

Colores sugeridos:

- Rojo: desviación importante.
- Amarillo: cerca de la afinación.
- Verde: afinación correcta.

El indicador deberá tener una respuesta visual fluida, sin movimientos erráticos.

### Experiencia de uso

La aplicación debe ser cómoda para utilizar mientras se sostiene un instrumento.

Se priorizará:

- Botones grandes.
- Información claramente visible.
- Pocos elementos innecesarios.
- Buena adaptación a pantallas pequeñas.
- Funcionamiento en orientación vertical.
- Posibilidad de utilizar pantalla completa.

## 7. Tecnologías

Se utilizarán tecnologías web estándar, evitando dependencias innecesarias.

| Tecnología | Utilización |
|---|---|
| HTML5 | Estructura |
| CSS3 | Estilos e interfaz |
| JavaScript | Lógica de aplicación |
| Web Audio API | Captura y análisis de audio |
| PWA | Instalación como aplicación |
| Service Worker | Funcionamiento offline |
| Web App Manifest | Identidad e instalación |

Se recomienda comenzar con JavaScript puro, sin frameworks pesados.

No incorporar bibliotecas externas salvo que exista una justificación técnica clara.

El proyecto debe ser sencillo de mantener y modificar.

## 8. Funcionamiento sin conexión

El funcionamiento offline es un requisito fundamental, no una característica opcional.

La aplicación deberá poder instalarse como PWA y almacenar localmente todos sus recursos.

El Service Worker deberá permitir:

- Guardar los archivos HTML.
- Guardar los archivos CSS.
- Guardar los archivos JavaScript.
- Guardar iconos y recursos gráficos.
- Recuperar los recursos sin conexión.
- Actualizar la aplicación cuando exista una nueva versión.

Una vez instalada y cargada correctamente, no debe necesitar conexión a internet.

La aplicación no debe depender de CDNs, fuentes externas, APIs remotas ni servicios de terceros para funcionar.

## 9. Privacidad y permisos

El acceso al micrófono deberá solicitarse únicamente cuando el usuario decida activar el afinador.

El audio debe procesarse íntegramente en el dispositivo.

No se debe:

- Grabar audio permanentemente.
- Enviar audio a servidores.
- Guardar grabaciones.
- Compartir información del usuario.
- Incorporar analíticas externas.
- Incorporar publicidad.
- Solicitar permisos innecesarios.

Debe existir una indicación clara cuando el micrófono está activo.

## 10. Calibración

La frecuencia de referencia inicial será A4 = 440 Hz.

Se deberá permitir modificar la frecuencia de referencia, por ejemplo:

- 432 Hz.
- 440 Hz.
- 442 Hz.
- Valores personalizados.

La configuración elegida deberá guardarse localmente en el dispositivo.

También se deberá permitir ajustar la tolerancia de afinación expresada en cents.

## 11. Compatibilidad

La aplicación deberá priorizar:

- Android con Chrome.
- iPhone con Safari.

Se deberán contemplar las diferencias de permisos de micrófono y funcionamiento PWA entre ambos sistemas.

El acceso al micrófono requiere un contexto seguro HTTPS, incluso cuando la aplicación funciona offline después de su instalación.

La aplicación no debe asumir que todos los navegadores implementan las mismas características.

## 12. Estructura inicial del proyecto

Se propone una estructura sencilla:

```text
afinador-universal/
│
├── index.html
├── manifest.json
├── service-worker.js
│
├── css/
│   └── styles.css
│
├── js/
│   ├── app.js
│   ├── audio.js
│   ├── tuner.js
│   ├── instruments.js
│   └── settings.js
│
├── assets/
│   ├── icons/
│   └── images/
│
└── README.md
```

Los archivos podrán reorganizarse si existe una razón técnica para hacerlo, pero se debe evitar una arquitectura innecesariamente compleja.

## 13. Etapas de desarrollo

### Etapa 1: Prototipo funcional

Construir un afinador cromático básico.

Debe permitir:
- Activar el micrófono.
- Detectar una frecuencia.
- Identificar una nota.
- Mostrar la desviación en cents.
- Indicar si la nota está baja, alta o afinada.

La prioridad es conseguir una detección confiable.

### Etapa 2: Incorporación de instrumentos

Incorporar los cuatro instrumentos iniciales.

Implementar:
- Selección de instrumento.
- Selección de cuerda.
- Afinaciones preestablecidas.
- Comparación automática con las notas esperadas.

### Etapa 3: Diseño definitivo

Desarrollar la interfaz visual.

Optimizar:
- Legibilidad.
- Indicador gráfico.
- Velocidad de respuesta.
- Adaptación al celular.
- Facilidad de uso.

### Etapa 4: PWA y funcionamiento offline

Implementar:
- Manifest.
- Service Worker.
- Instalación.
- Caché.
- Actualizaciones.
- Pruebas sin conexión.

### Etapa 5: Pruebas y mejoras

Probar con instrumentos reales.

Prestar especial atención a:
- Cuerdas graves.
- Cuerdas agudas.
- Instrumentos de diferente volumen.
- Ambientes con ruido.
- Armónicos.
- Instrumentos con órdenes dobles.
- Diferentes micrófonos de celulares.

## 14. Criterios de calidad

El proyecto se considerará satisfactorio cuando:

- Detecte correctamente las notas musicales.
- Muestre frecuencias estables.
- Permita afinar los cuatro instrumentos.
- Funcione sin conexión.
- Pueda instalarse en el celular.
- No dependa de servicios externos.
- No tenga publicidad ni suscripciones.
- No transmita audio ni información personal.
- Tenga una interfaz rápida e intuitiva.

La precisión real deberá evaluarse mediante pruebas con instrumentos afinados y referencias de frecuencia conocidas.

## 15. Pautas para Codex

Durante el desarrollo se deberán respetar las siguientes instrucciones:

1. Trabajar de manera incremental.
2. No intentar construir todas las funcionalidades simultáneamente.
3. Priorizar el funcionamiento del detector de frecuencias.
4. Mantener el código limpio y modular.
5. Evitar dependencias innecesarias.
6. Explicar los cambios importantes.
7. No eliminar funcionalidades que ya funcionan sin justificación.
8. Probar cada etapa antes de avanzar.
9. Mantener la compatibilidad con navegadores móviles.
10. Verificar siempre el funcionamiento offline.

Antes de incorporar una nueva funcionalidad, evaluar su impacto en el rendimiento, la simplicidad y la autonomía de la aplicación.

## 16. Filosofía del proyecto

Afinador Universal debe ser una herramienta personal, gratuita, independiente y duradera.

No se busca crear un producto comercial ni una plataforma compleja.

Se busca resolver una necesidad concreta: disponer de un afinador confiable para distintos instrumentos musicales, siempre disponible en el teléfono y sin publicidad, pagos recurrentes ni dependencia de internet.

**La prioridad es la precisión, la simplicidad, la privacidad y la autonomía.**
