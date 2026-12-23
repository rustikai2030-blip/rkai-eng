// src/components/tenseMatchLevel.js
import { createDragSwapController } from './dragSwapController.js';
import { renderTenseMatchInstruction } from './tenseMatchInstruction.js';

const PRONOUN_CYCLES = Object.freeze([
  {
    key: 'I',
    label: 'I',
    rows: [
      { id: 'future', ru: 'Я буду работать', en: 'I will work' },
      { id: 'present', ru: 'Я работаю', en: 'I work' },
      { id: 'past', ru: 'Я работал', en: 'I worked' }
    ]
  },
  {
    key: 'You',
    label: 'You',
    rows: [
      { id: 'future', ru: 'Ты будешь работать', en: 'You will work' },
      { id: 'present', ru: 'Ты работаешь', en: 'You work' },
      { id: 'past', ru: 'Ты работал', en: 'You worked' }
    ]
  },
  {
    key: 'We',
    label: 'We',
    rows: [
      { id: 'future', ru: 'Мы будем работать', en: 'We will work' },
      { id: 'present', ru: 'Мы работаем', en: 'We work' },
      { id: 'past', ru: 'Мы работали', en: 'We worked' }
    ]
  },
  {
    key: 'They',
    label: 'They',
    rows: [
      { id: 'future', ru: 'Они будут работать', en: 'They will work' },
      { id: 'present', ru: 'Они работают', en: 'They work' },
      { id: 'past', ru: 'Они работали', en: 'They worked' }
    ]
  },
  {
    key: 'He',
    label: 'He',
    rows: [
      { id: 'future', ru: 'Он будет работать', en: 'He will work' },
      { id: 'present', ru: 'Он работает', en: 'He works' },
      { id: 'past', ru: 'Он работал', en: 'He worked' }
    ]
  },
  {
    key: 'She',
    label: 'She',
    rows: [
      { id: 'future', ru: 'Она будет работать', en: 'She will work' },
      { id: 'present', ru: 'Она работает', en: 'She works' },
      { id: 'past', ru: 'Она работала', en: 'She worked' }
    ]
  },
  {
    key: 'It',
    label: 'It',
    rows: [
      { id: 'future', ru: 'Оно будет работать', en: 'It will work' },
      { id: 'present', ru: 'Оно работает', en: 'It works' },
      { id: 'past', ru: 'Оно работало', en: 'It worked' }
    ]
  }
]);

const TASKS_PER_ROUND = 3;

const COMPLETION_COPY = Object.freeze({
  badge: `Раунд завершён (${TASKS_PER_ROUND}/${TASKS_PER_ROUND})`,
  title: 'Отлично! Выберите следующий шаг',
  subtitle: 'Можно закрепить 3 времени Simple на следующих местоимениях или перейти к сборке фраз из слов.'
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffleDistinct(items, expectedOrder) {
  const arr = [...items];
  if (arr.length < 2) return arr;

  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const isSameAsExpected = arr.every((item, idx) => item.id === expectedOrder[idx]);
    if (!isSameAsExpected) {
      return arr;
    }
  }

  return [arr[1], arr[2], arr[0]];
}

export function setupTenseMatchLevel({
  containerId = 'tense-match-root',
  initialPronounIndex = 0,
  onPlaySuccessSound = null,
  onSpeakPhrase = null,
  onRoundComplete = null,
  onGoToWords = null,
  onOpenHelp = null
}) {
  const container = document.getElementById(containerId);
  if (!container) {
    return { destroy: () => {} };
  }

  let pronounCursor = Math.abs(Number(initialPronounIndex) || 0) % PRONOUN_CYCLES.length;
  let roundTaskNumber = 1; // 1..3
  let selectedRightIndex = null;
  let isSolved = false;
  let isRoundFinished = false;
  let rightTiles = [];
  let currentCycle = PRONOUN_CYCLES[pronounCursor];
  let dragController = null;

  function destroyDragController() {
    if (dragController) {
      dragController.destroy();
      dragController = null;
    }
  }

  function buildTaskForCurrentCursor() {
    currentCycle = PRONOUN_CYCLES[pronounCursor];
    const expectedOrder = currentCycle.rows.map((r) => r.id);
    const pool = currentCycle.rows.map((r) => ({ id: r.id, en: r.en }));
    rightTiles = shuffleDistinct(pool, expectedOrder);
    selectedRightIndex = null;
    isSolved = false;
  }

  function checkSolvedState() {
    const solved = currentCycle.rows.every((row, idx) => rightTiles[idx]?.id === row.id);
    if (solved && !isSolved) {
      isSolved = true;
      selectedRightIndex = null;
      if (typeof onPlaySuccessSound === 'function') {
        onPlaySuccessSound();
      }
      if (typeof onSpeakPhrase === 'function') {
        onSpeakPhrase(currentCycle.rows[1]?.en || currentCycle.rows[0]?.en || '');
      }
    }
  }

  function runFlipSwapAnimation(fromIndex, toIndex, rectsBefore = null) {
    const gridEl = container.querySelector('.tense-match-grid');
    if (!gridEl) return;

    const tiles = Array.from(gridEl.querySelectorAll('[data-right-index]'));
    const fromEl = tiles[fromIndex];
    const toEl = tiles[toIndex];
    if (!fromEl || !toEl) return;

    const rectFromAfter = fromEl.getBoundingClientRect();
    const rectToAfter = toEl.getBoundingClientRect();

    const rectFromBefore = rectsBefore?.get(fromIndex) || rectToAfter;
    const rectToBefore = rectsBefore?.get(toIndex) || rectFromAfter;

    const deltaFromY = rectFromBefore.top - rectFromAfter.top;
    const deltaToY = rectToBefore.top - rectToAfter.top;

    [
      { el: fromEl, dy: deltaFromY },
      { el: toEl, dy: deltaToY }
    ].forEach(({ el, dy }) => {
      if (!dy) return;
      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${dy}px, 0)`;
      el.style.zIndex = '2';

      requestAnimationFrame(() => {
        el.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
        setTimeout(() => {
          el.style.transition = '';
          el.style.transform = '';
          el.style.zIndex = '';
        }, 280);
      });
    });
  }

  function swapTiles(fromIndex, toIndex, rectsBefore = null) {
    if (isSolved || isRoundFinished) return;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= rightTiles.length ||
      toIndex >= rightTiles.length
    ) {
      return;
    }

    const temp = rightTiles[fromIndex];
    rightTiles[fromIndex] = rightTiles[toIndex];
    rightTiles[toIndex] = temp;
    selectedRightIndex = null;

    checkSolvedState();
    render();
    runFlipSwapAnimation(fromIndex, toIndex, rectsBefore);
  }

  function advanceToNextTask() {
    pronounCursor = (pronounCursor + 1) % PRONOUN_CYCLES.length;
    if (roundTaskNumber >= TASKS_PER_ROUND) {
      isRoundFinished = true;
      if (typeof onRoundComplete === 'function') {
        onRoundComplete({ completedTasks: TASKS_PER_ROUND, nextPronounIndex: pronounCursor });
      }
      render();
      return;
    }
    roundTaskNumber += 1;
    buildTaskForCurrentCursor();
    render();
  }

  function startAnotherRound() {
    isRoundFinished = false;
    roundTaskNumber = 1;
    buildTaskForCurrentCursor();
    render();
  }

  function handleRightTileTap(index) {
    if (isSolved || isRoundFinished) return;

    if (selectedRightIndex === null) {
      selectedRightIndex = index;
      render();
      return;
    }

    if (selectedRightIndex === index) {
      selectedRightIndex = null;
      render();
      return;
    }

    const gridEl = container.querySelector('.tense-match-grid');
    const rectsBefore = new Map();
    if (gridEl) {
      gridEl.querySelectorAll('[data-right-index]').forEach((el) => {
        const idx = Number(el.getAttribute('data-right-index'));
        rectsBefore.set(idx, el.getBoundingClientRect());
      });
    }

    swapTiles(selectedRightIndex, index, rectsBefore);
  }

  function render() {
    destroyDragController();

    if (isRoundFinished) {
      container.innerHTML = `
        <div class="tense-match-panel tense-match-panel--complete">
          <div class="tense-match-complete-badge">${escapeHtml(COMPLETION_COPY.badge)}</div>
          <h2 class="tense-match-complete-title">${escapeHtml(COMPLETION_COPY.title)}</h2>
          <p class="tense-match-complete-sub">
            ${escapeHtml(COMPLETION_COPY.subtitle)}
          </p>
          <div class="tense-match-complete-actions">
            <button type="button" id="tense-go-words-btn" class="tense-match-btn tense-match-btn--primary">
              Перейти к словам
            </button>
            <button type="button" id="tense-next-round-btn" class="tense-match-btn tense-match-btn--secondary">
              Еще раунд
            </button>
          </div>
        </div>
      `;

      const wordsBtn = container.querySelector('#tense-go-words-btn');
      if (wordsBtn) {
        wordsBtn.addEventListener('click', () => {
          if (typeof onGoToWords === 'function') {
            onGoToWords();
          }
        });
      }

      const nextRoundBtn = container.querySelector('#tense-next-round-btn');
      if (nextRoundBtn) {
        nextRoundBtn.addEventListener('click', startAnotherRound);
      }
      return;
    }

    const rowsHtml = currentCycle.rows.map((row, idx) => {
      const tile = rightTiles[idx];
      const isSelected = selectedRightIndex === idx;
      const isRowMatched = tile && tile.id === row.id;
      const rightStateClass = isSolved
        ? 'is-solved'
        : isSelected
          ? 'is-selected'
          : isRowMatched
            ? 'is-matched-hint'
            : '';

      return `
        <div class="tense-match-row">
          <div class="tense-tile tense-tile--ru ${isSolved ? 'is-solved' : ''}">
            ${escapeHtml(row.ru)}
          </div>
          <button
            type="button"
            class="tense-tile tense-tile--en tense-tile--draggable ${rightStateClass}"
            data-right-index="${idx}"
            ${isSolved ? 'disabled' : ''}
            aria-pressed="${isSelected ? 'true' : 'false'}"
            aria-label="Перетащите вариант ${escapeHtml(tile?.en || '')} в нужную строку"
          >
            <span class="tense-tile__grip" aria-hidden="true">⋮⋮</span>
            <span class="tense-tile__text">${escapeHtml(tile?.en || '')}</span>
          </button>
        </div>
      `;
    }).join('');

    const instructionHtml = !isSolved
      ? renderTenseMatchInstruction(escapeHtml)
      : '';

    container.innerHTML = `
      <div class="tense-match-panel ${isSolved ? 'is-solved' : ''}">
        <div class="tense-match-meta">
          <span class="tense-match-pronoun">Местоимение: <strong>${escapeHtml(currentCycle.label)}</strong></span>
          <span class="tense-match-progress">Задание ${roundTaskNumber} / ${TASKS_PER_ROUND}</span>
        </div>

        ${instructionHtml}

        <div class="tense-match-grid" role="group" aria-label="Сопоставление времён Simple">
          ${rowsHtml}
        </div>

        <div class="tense-match-footer">
          ${isSolved ? `
            <div class="tense-match-status is-ok">Собрано верно — Simple (Future / Present / Past)</div>
            <button type="button" id="tense-next-btn" class="tense-match-btn tense-match-btn--primary">
              Дальше
            </button>
          ` : `
            <div class="tense-match-status">
              ${selectedRightIndex === null
                ? 'Удерживайте и перетащите английскую фразу в нужную строку (или выберите две по очереди)'
                : 'Перетащите фразу или нажмите на вторую для обмена'}
            </div>
            <button type="button" id="tense-skip-to-words-btn" class="tense-match-link-btn">
              Открыть подсказку
            </button>
          `}
        </div>
      </div>
    `;

    const gridEl = container.querySelector('.tense-match-grid');
    if (gridEl && !isSolved) {
      dragController = createDragSwapController({
        container: gridEl,
        itemSelector: '[data-right-index]',
        getIndex: (el) => Number(el.getAttribute('data-right-index')),
        canDrag: () => !isSolved && !isRoundFinished,
        onSwap: swapTiles,
        onTap: handleRightTileTap
      });
    }

    const nextBtn = container.querySelector('#tense-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', advanceToNextTask);
    }

    const helpBtn = container.querySelector('#tense-skip-to-words-btn');
    if (helpBtn) {
      helpBtn.addEventListener('click', () => {
        if (typeof onOpenHelp === 'function') {
          onOpenHelp();
        }
      });
    }
  }

  buildTaskForCurrentCursor();
  render();

  return {
    getPronounIndex() {
      return pronounCursor;
    },
    resetToWordsStage() {
      isRoundFinished = false;
      roundTaskNumber = 1;
      selectedRightIndex = null;
      isSolved = false;
    },
    destroy() {
      destroyDragController();
      container.innerHTML = '';
    }
  };
}