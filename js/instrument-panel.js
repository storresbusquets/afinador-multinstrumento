// Panel del modo instrumento: selector de instrumento y afinación, botones de
// cuerda y editor de afinación personalizada.

import {
  CUSTOM_TUNING_ID,
  CUSTOM_TUNING_NAME,
  INSTRUMENTS,
  courseLabel,
  courseNumber,
  coursesToStrings,
  getInstrument,
  getTuning,
  toCourses,
  transposeCourse,
} from './instruments.js';
import { midiToNoteName } from './notes.js';

function element(tag, properties = {}, children = []) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

/**
 * @param elements  Nodos del DOM del panel y del editor.
 * @param settings  Preferencias (el panel las modifica directamente).
 * @param handlers.onChange         Cambió algo que hay que guardar o redibujar.
 * @param handlers.onStringPressed  Se tocó una cuerda (índice) o "Auto" (null).
 */
export function createInstrumentPanel(elements, settings, { onChange, onStringPressed }) {
  const {
    instrumentSelect,
    tuningSelect,
    editButton,
    stringsGroup,
    editor,
    editorTitle,
    editorList,
    editorDelete,
  } = elements;

  let courses = [];
  let selectedIndex = null; // null = automático
  let highlightKey = '';
  let draft = [];

  const instrument = () => getInstrument(settings.instrumentId);
  const tuning = () => getTuning(instrument(), settings.tuningId, settings.customTunings);
  const courseWord = () => instrument().courseWord ?? 'Cuerda';

  function renderSelectors() {
    instrumentSelect.replaceChildren(
      ...INSTRUMENTS.map((item) => element('option', { value: item.id, textContent: item.name })),
    );
    instrumentSelect.value = settings.instrumentId;

    const options = instrument().tunings.map((item) => element('option', { value: item.id, textContent: item.name }));
    if (settings.customTunings[settings.instrumentId]) {
      options.push(element('option', { value: CUSTOM_TUNING_ID, textContent: CUSTOM_TUNING_NAME }));
    }
    tuningSelect.replaceChildren(...options);
    tuningSelect.value = tuning().id;
  }

  function renderStrings() {
    courses = toCourses(tuning().strings);
    if (selectedIndex !== null && selectedIndex >= courses.length) selectedIndex = null;

    const auto = element('button', { type: 'button', className: 'string string-auto', textContent: 'Auto' });
    auto.dataset.index = 'auto';
    auto.title = 'Detectar la cuerda automáticamente';

    const buttons = courses.map((course, index) => {
      const number = courseNumber(courses, index);
      const button = element('button', { type: 'button', className: 'string' }, [
        element('span', { className: 'string-number', textContent: String(number) }),
        element('span', { className: 'string-note', textContent: courseLabel(course) }),
      ]);
      button.dataset.index = String(index);
      button.setAttribute('aria-label', `${courseWord()} ${number}: ${course.notes.join(' y ')}`);
      return button;
    });

    stringsGroup.replaceChildren(auto, ...buttons);
    highlightKey = '';
    updatePressed();
  }

  function updatePressed() {
    for (const button of stringsGroup.children) {
      const index = button.dataset.index === 'auto' ? null : Number(button.dataset.index);
      button.setAttribute('aria-pressed', String(index === selectedIndex));
    }
  }

  function refresh() {
    renderSelectors();
    renderStrings();
  }

  instrumentSelect.addEventListener('change', () => {
    settings.instrumentId = instrumentSelect.value;
    settings.tuningId = instrument().tunings[0].id;
    selectedIndex = null;
    refresh();
    onChange();
  });

  tuningSelect.addEventListener('change', () => {
    settings.tuningId = tuningSelect.value;
    selectedIndex = null;
    renderStrings();
    onChange();
  });

  stringsGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-index]');
    if (!button) return;
    // Tocar una cuerda la elige (y la app la hace sonar); tocarla otra vez
    // repite el sonido. "Auto" vuelve a detectar la cuerda sola.
    selectedIndex = button.dataset.index === 'auto' ? null : Number(button.dataset.index);
    updatePressed();
    onStringPressed(selectedIndex);
  });

  // Editor de afinación ---------------------------------------------------

  function renderDraft() {
    editorList.replaceChildren(
      ...draft.map((course, index) => {
        const number = courseNumber(draft, index);
        const down = element('button', { type: 'button', className: 'step', textContent: '−' });
        const up = element('button', { type: 'button', className: 'step', textContent: '+' });
        down.dataset.step = '-1';
        up.dataset.step = '1';
        down.setAttribute('aria-label', `Bajar un semitono la ${courseWord().toLowerCase()} ${number}`);
        up.setAttribute('aria-label', `Subir un semitono la ${courseWord().toLowerCase()} ${number}`);
        const row = element('li', { className: 'editor-row' }, [
          element('span', { className: 'editor-string', textContent: `${courseWord()} ${number}` }),
          down,
          element('span', { className: 'editor-note' }, [
            element('strong', { textContent: courseLabel(course) }),
            element('small', { textContent: course.midis.map(midiToNoteName).join(' · ') }),
          ]),
          up,
        ]);
        row.dataset.index = String(index);
        return row;
      }),
    );
  }

  editorList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-step]');
    if (!button) return;
    const index = Number(button.closest('li').dataset.index);
    draft[index] = transposeCourse(draft[index], Number(button.dataset.step));
    renderDraft();
    editorList.querySelector(`li[data-index="${index}"] button[data-step="${button.dataset.step}"]`)?.focus();
  });

  editButton.addEventListener('click', () => {
    draft = toCourses(tuning().strings);
    editorTitle.textContent = `${instrument().name}: ${tuning().name}`;
    editorDelete.hidden = settings.tuningId !== CUSTOM_TUNING_ID;
    renderDraft();
    editor.returnValue = '';
    editor.showModal();
  });

  editor.addEventListener('close', () => {
    if (editor.returnValue === 'save') {
      settings.customTunings = { ...settings.customTunings, [settings.instrumentId]: coursesToStrings(draft) };
      settings.tuningId = CUSTOM_TUNING_ID;
    } else if (editor.returnValue === 'delete') {
      const { [settings.instrumentId]: _removed, ...rest } = settings.customTunings;
      settings.customTunings = rest;
      settings.tuningId = instrument().tunings[0].id;
    } else {
      return;
    }
    selectedIndex = null;
    refresh();
    onChange();
  });

  // Los navegadores sin <dialog> no pueden editar, pero el resto funciona.
  if (typeof editor.showModal !== 'function') {
    editButton.hidden = true;
  }

  refresh();

  return {
    refresh,
    getCourses: () => courses,
    getSelectedIndex: () => selectedIndex,
    getCourseWord: courseWord,

    /** Resalta las cuerdas detectadas con el color de su estado de afinación. */
    highlight(matches, state) {
      const key = `${matches.join(',')}|${state}`;
      if (key === highlightKey) return;
      highlightKey = key;
      for (const button of stringsGroup.children) {
        const detected = matches.includes(Number(button.dataset.index));
        button.classList.toggle('is-detected', detected);
        button.dataset.state = detected ? state : 'none';
      }
    },
  };
}
