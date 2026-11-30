import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAUGE, arcPath, centsToAngle, pointAt } from '../js/gauge.js';

const close = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `esperado ${expected}, obtenido ${actual}`);

test('la aguja es proporcional a los cents y se detiene en ±50', () => {
  close(centsToAngle(0), 0);
  close(centsToAngle(50), GAUGE.maxAngle);
  close(centsToAngle(-25), -GAUGE.maxAngle / 2);
  close(centsToAngle(-500), -GAUGE.maxAngle);
  close(centsToAngle(2900), GAUGE.maxAngle);
});

test('los puntos del arco quedan dentro del dibujo', () => {
  for (const cents of [-50, -25, 0, 25, 50]) {
    for (const radius of [GAUGE.zoneRadius, GAUGE.tickOuter, GAUGE.needleLength]) {
      const { x, y } = pointAt(cents, radius);
      assert.ok(x >= 0 && x <= GAUGE.width && y >= 0 && y <= GAUGE.height, `${cents} cents, radio ${radius}: (${x}, ${y})`);
    }
  }
  const top = pointAt(0, GAUGE.tickOuter);
  close(top.x, GAUGE.pivotX);
  close(top.y, GAUGE.pivotY - GAUGE.tickOuter);
});

test('el arco es simétrico', () => {
  const left = pointAt(-30, 100);
  const right = pointAt(30, 100);
  close(left.x + right.x, 2 * GAUGE.pivotX);
  close(left.y, right.y);
});

test('trazo SVG del arco', () => {
  assert.match(arcPath(-5, 5, 127), /^M [\d.]+ [\d.]+ A 127 127 0 0 1 [\d.]+ [\d.]+$/);
});
