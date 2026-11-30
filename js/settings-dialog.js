// Ventana de calibración: frecuencia de referencia (A4), tolerancia y
// sonido de referencia de las cuerdas.

import {
  A4_RANGE,
  DEFAULT_SETTINGS,
  TOLERANCE_RANGE,
  normalizeA4,
  normalizeTolerance,
} from './settings.js';

const hzFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });

/** 441.5 → "441,5"; 440 → "440". */
export function formatHz(value) {
  return hzFormat.format(value);
}

/** Multiplica la tolerancia para obtener el límite del color amarillo. */
export const NEAR_FACTOR = 3;

/**
 * @param elements  Nodos del DOM de la ventana.
 * @param settings  Preferencias (se modifican al guardar).
 * @param onSave    Se llama después de guardar.
 */
export function createSettingsDialog(elements, settings, onSave) {
  const {
    dialog,
    openButton,
    a4Input,
    a4Down,
    a4Up,
    a4Presets,
    toleranceOutput,
    toleranceHint,
    toleranceDown,
    toleranceUp,
    referenceTone,
    resetButton,
  } = elements;

  a4Input.min = String(A4_RANGE.min);
  a4Input.max = String(A4_RANGE.max);
  let draft = null;

  // Muestra el borrador. Lo que el usuario está escribiendo no pasa por aquí
  // (ver el evento "input"), así que siempre se puede reemplazar el campo.
  function render() {
    a4Input.value = formatHz(draft.a4);
    a4Input.setCustomValidity('');
    for (const button of a4Presets.querySelectorAll('button[data-a4]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.a4) === draft.a4));
    }
    a4Down.disabled = draft.a4 <= A4_RANGE.min;
    a4Up.disabled = draft.a4 >= A4_RANGE.max;

    toleranceOutput.textContent = `±${draft.tolerance} cents`;
    toleranceHint.textContent =
      `Verde hasta ±${draft.tolerance} cents; amarillo hasta ±${draft.tolerance * NEAR_FACTOR}.`;
    toleranceDown.disabled = draft.tolerance <= TOLERANCE_RANGE.min;
    toleranceUp.disabled = draft.tolerance >= TOLERANCE_RANGE.max;

    referenceTone.checked = draft.referenceTone;
  }

  function setA4(value) {
    const a4 = normalizeA4(value);
    if (a4 !== null) draft.a4 = a4;
    render();
  }

  function stepA4(direction) {
    // Con decimales, el primer paso lleva al entero más cercano en esa dirección.
    const next = direction > 0 ? Math.floor(draft.a4) + 1 : Math.ceil(draft.a4) - 1;
    setA4(Math.max(A4_RANGE.min, Math.min(A4_RANGE.max, next)));
  }

  a4Down.addEventListener('click', () => stepA4(-1));
  a4Up.addEventListener('click', () => stepA4(1));

  a4Presets.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-a4]');
    if (button) setA4(Number(button.dataset.a4));
  });

  a4Input.addEventListener('input', () => {
    const a4 = normalizeA4(a4Input.value);
    if (a4 === null) {
      a4Input.setCustomValidity(`Entre ${A4_RANGE.min} y ${A4_RANGE.max} Hz`);
    } else {
      draft.a4 = a4;
      a4Input.setCustomValidity('');
      for (const button of a4Presets.querySelectorAll('button[data-a4]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.a4) === a4));
      }
    }
  });

  // Al salir del campo se muestra el valor que realmente quedó.
  a4Input.addEventListener('blur', render);

  // Enter en el campo no debe cerrar la ventana.
  a4Input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      a4Input.blur();
    }
  });

  toleranceDown.addEventListener('click', () => {
    draft.tolerance = normalizeTolerance(draft.tolerance - 1) ?? draft.tolerance;
    render();
  });
  toleranceUp.addEventListener('click', () => {
    draft.tolerance = normalizeTolerance(draft.tolerance + 1) ?? draft.tolerance;
    render();
  });

  referenceTone.addEventListener('change', () => {
    draft.referenceTone = referenceTone.checked;
  });

  resetButton.addEventListener('click', () => {
    draft = {
      a4: DEFAULT_SETTINGS.a4,
      tolerance: DEFAULT_SETTINGS.tolerance,
      referenceTone: DEFAULT_SETTINGS.referenceTone,
    };
    a4Input.blur();
    render();
  });

  openButton.addEventListener('click', () => {
    draft = { a4: settings.a4, tolerance: settings.tolerance, referenceTone: settings.referenceTone };
    render();
    dialog.returnValue = '';
    dialog.showModal();
  });

  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'save') return;
    Object.assign(settings, draft);
    onSave();
  });

  if (typeof dialog.showModal !== 'function') {
    openButton.disabled = true;
  }
}
