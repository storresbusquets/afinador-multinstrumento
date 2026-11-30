// Transformada rápida de Fourier (FFT) radix-2, iterativa y en el lugar.
// La usa el detector YIN para calcular correlaciones en O(N log N) en vez
// de O(N²). Módulo puro, sin dependencias.

/**
 * Crea una FFT para un tamaño fijo (potencia de 2). Las tablas se calculan
 * una sola vez.
 */
export function createFft(size) {
  if (!Number.isInteger(size) || size < 2 || (size & (size - 1)) !== 0) {
    throw new Error(`El tamaño de la FFT debe ser una potencia de 2 (se recibió ${size}).`);
  }

  const half = size / 2;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let i = 0; i < half; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size);
    sin[i] = Math.sin((2 * Math.PI * i) / size);
  }

  const bits = Math.log2(size);
  const reversed = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    reversed[i] = r;
  }

  function transform(re, im, inverse) {
    for (let i = 0; i < size; i++) {
      const j = reversed[i];
      if (j > i) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    const sign = inverse ? 1 : -1;
    for (let length = 2; length <= size; length *= 2) {
      const halfLength = length / 2;
      const step = size / length;
      for (let start = 0; start < size; start += length) {
        for (let k = 0; k < halfLength; k++) {
          const wr = cos[k * step];
          const wi = sign * sin[k * step];
          const a = start + k;
          const b = a + halfLength;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
    if (inverse) {
      for (let i = 0; i < size; i++) {
        re[i] /= size;
        im[i] /= size;
      }
    }
  }

  return {
    size,
    /** Transformada directa, en el lugar. */
    forward: (re, im) => transform(re, im, false),
    /** Transformada inversa (normalizada), en el lugar. */
    inverse: (re, im) => transform(re, im, true),
  };
}
