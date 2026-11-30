// Cuadrante de afinación: arco graduado de −50 a +50 cents con una aguja
// que pivota desde abajo, y las zonas de "cerca" y "afinado" dibujadas
// según la tolerancia de la calibración.

// Geometría en unidades del viewBox (320 × 176).
export const GAUGE = Object.freeze({
  width: 320,
  height: 176,
  pivotX: 160,
  pivotY: 166,
  rangeCents: 50, // cents a cada lado
  maxAngle: 58, // grados a cada lado de la vertical
  tickOuter: 146,
  zoneRadius: 127,
  needleLength: 150,
});

/** Ángulo de la aguja (grados desde la vertical) para una desviación en cents. */
export function centsToAngle(cents) {
  const clamped = Math.max(-GAUGE.rangeCents, Math.min(GAUGE.rangeCents, cents));
  return (clamped / GAUGE.rangeCents) * GAUGE.maxAngle;
}

/** Punto a `radius` del pivote, en la dirección de `cents`. */
export function pointAt(cents, radius) {
  const radians = (centsToAngle(cents) * Math.PI) / 180;
  return {
    x: GAUGE.pivotX + radius * Math.sin(radians),
    y: GAUGE.pivotY - radius * Math.cos(radians),
  };
}

const round = (value) => Math.round(value * 100) / 100;

/** Trazo SVG de un arco entre dos desviaciones (en cents) a un radio dado. */
export function arcPath(fromCents, toCents, radius) {
  const start = pointAt(fromCents, radius);
  const end = pointAt(toCents, radius);
  return `M ${round(start.x)} ${round(start.y)} A ${radius} ${radius} 0 0 1 ${round(end.x)} ${round(end.y)}`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

/**
 * Dibuja el cuadrante dentro de `container` y devuelve sus controles.
 * El estado de color se indica con `container.dataset.state`.
 */
export function createGauge(container) {
  const root = svg('svg', {
    viewBox: `0 0 ${GAUGE.width} ${GAUGE.height}`,
    class: 'gauge-svg',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  // Marcas cada 5 cents; más largas cada 10 y la central más larga aún.
  const ticks = svg('g', { class: 'gauge-ticks' });
  for (let cents = -50; cents <= 50; cents += 5) {
    const length = cents === 0 ? 22 : cents % 10 === 0 ? 13 : 7;
    const outer = pointAt(cents, GAUGE.tickOuter);
    const inner = pointAt(cents, GAUGE.tickOuter - length);
    const tick = svg('line', {
      x1: round(inner.x),
      y1: round(inner.y),
      x2: round(outer.x),
      y2: round(outer.y),
      class: cents === 0 ? 'gauge-tick is-center' : cents % 10 === 0 ? 'gauge-tick is-major' : 'gauge-tick',
    });
    ticks.append(tick);
  }

  const labels = svg('g', { class: 'gauge-labels' });
  for (const [cents, text] of [[-50, '−50'], [50, '+50']]) {
    const point = pointAt(cents, GAUGE.tickOuter + 4);
    const label = svg('text', {
      x: round(point.x + (cents < 0 ? -4 : 4)),
      y: round(point.y - 6),
      'text-anchor': cents < 0 ? 'end' : 'start',
    });
    label.textContent = text;
    labels.append(label);
  }

  const track = svg('path', { class: 'gauge-track', d: arcPath(-50, 50, GAUGE.zoneRadius) });
  const nearZone = svg('path', { class: 'gauge-zone is-near' });
  const inTuneZone = svg('path', { class: 'gauge-zone is-in-tune' });

  const needle = svg('g', { class: 'gauge-needle' });
  needle.append(
    svg('line', {
      x1: GAUGE.pivotX,
      y1: GAUGE.pivotY,
      x2: GAUGE.pivotX,
      y2: GAUGE.pivotY - GAUGE.needleLength,
      class: 'gauge-needle-line',
    }),
    svg('circle', { cx: GAUGE.pivotX, cy: GAUGE.pivotY, r: 8, class: 'gauge-pivot' }),
  );

  root.append(track, nearZone, inTuneZone, ticks, labels, needle);
  container.replaceChildren(root);

  let lastAngle = null;

  return {
    /** Mueve la aguja (sin animación propia: la suaviza quien la llama). */
    setNeedle(cents) {
      const angle = Math.round(centsToAngle(cents) * 100) / 100;
      if (angle === lastAngle) return;
      lastAngle = angle;
      needle.style.transform = `rotate(${angle}deg)`;
    },

    /** Dibuja las zonas: afinado hasta ±tolerance, cerca hasta ±near (cents). */
    setZones(tolerance, near) {
      const inTune = Math.min(tolerance, GAUGE.rangeCents);
      const nearLimit = Math.min(near, GAUGE.rangeCents);
      inTuneZone.setAttribute('d', arcPath(-inTune, inTune, GAUGE.zoneRadius));
      nearZone.setAttribute('d', arcPath(-nearLimit, nearLimit, GAUGE.zoneRadius));
    },
  };
}
