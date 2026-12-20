// src/components/simpleHint.js

import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const HINT_MODAL_ID = 'simple-hint-modal';
const HINT_STYLE_ID = 'simple-hint-styles';
const OVERLAY_KEY = 'simple-hint';

const COLUMNS_DATA = {
  question: {
    id: 'question',
    label: 'Вопрос',
    html: `
      <div class="sh-tense">Будущее время</div>
      <div class="sh-row">
        <span class="sh-aux">Will</span><span class="sh-brace sh-brace-l"></span>
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work?</div><div class="sh-ru">буду работать?</div></div>
      </div>
      <div class="sh-tense">Настоящее время</div>
      <div class="sh-row">
        <span class="sh-aux">Do</span><span class="sh-brace sh-brace-l"></span>
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work?</div><div class="sh-ru">работаю? / работают?</div></div>
      </div>
      <div class="sh-row">
        <span class="sh-aux">Does</span><span class="sh-brace sh-brace-l"></span>
        <div class="sh-pronouns"><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work?</div><div class="sh-ru">работает?</div></div>
      </div>
      <div class="sh-tense">Прошедшее время</div>
      <div class="sh-row">
        <span class="sh-aux">Did</span><span class="sh-brace sh-brace-l"></span>
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work?</div><div class="sh-ru">работал(а/и)?</div></div>
      </div>
    `
  },
  statement: {
    id: 'statement',
    label: 'Утверждение',
    html: `
      <div class="sh-tense">Будущее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en"><b>will</b> work</div><div class="sh-ru">буду работать</div></div>
      </div>
      <div class="sh-tense">Настоящее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work</div><div class="sh-ru">работаю / работают</div></div>
      </div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work<b>s</b></div><div class="sh-ru">работает</div></div>
      </div>
      <div class="sh-tense">Прошедшее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en">work<b>ed</b></div><div class="sh-ru">работал / работала / работали</div></div>
      </div>
    `
  },
  negative: {
    id: 'negative',
    label: 'Отрицание',
    html: `
      <div class="sh-tense">Будущее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en"><b>won't</b> work</div><div class="sh-ru">не буду работать</div></div>
      </div>
      <div class="sh-tense">Настоящее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en"><b>don't</b> work</div><div class="sh-ru">не работаю / не работают</div></div>
      </div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en"><b>doesn't</b> work</div><div class="sh-ru">не работает</div></div>
      </div>
      <div class="sh-tense">Прошедшее время</div>
      <div class="sh-row">
        <div class="sh-pronouns"><span>I</span><span>You</span><span>We</span><span>They</span><span>He</span><span>She</span><span>It</span></div>
        <span class="sh-brace"></span>
        <div><div class="sh-en"><b>didn't</b> work</div><div class="sh-ru">не работал(а/и)</div></div>
      </div>
    `
  }
};

function getHintConfigForLevel(level = 1) {
  const safeLevel = Math.max(1, Number(level) || 1);

  if (safeLevel === 1) {
    return {
      columns: [COLUMNS_DATA.statement],
      defaultIndex: 0
    };
  }

  if (safeLevel === 2) {
    return {
      columns: [COLUMNS_DATA.statement, COLUMNS_DATA.negative],
      defaultIndex: 1
    };
  }

  return {
    columns: [COLUMNS_DATA.question, COLUMNS_DATA.statement, COLUMNS_DATA.negative],
    defaultIndex: 0
  };
}

function ensureHintStyles() {
  if (document.getElementById(HINT_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = HINT_STYLE_ID;
  style.textContent = `
    #${HINT_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100dvh;
      max-height: 100dvh;
      z-index: 2500;
      background: #f8fafc;
      color: #0f172a;
      flex-direction: column;
      overflow: hidden;
      padding-top: env(safe-area-inset-top, 0px);
      padding-bottom: env(safe-area-inset-bottom, 0px);
      box-sizing: border-box;
      font-family: system-ui, -apple-system, sans-serif;
    }

    #${HINT_MODAL_ID}.open {
      display: flex;
    }

    #${HINT_MODAL_ID} * {
      box-sizing: border-box;
    }

    .sh-floating-close {
      position: fixed;
      top: calc(env(safe-area-inset-top, 0px) + 8px);
      right: 10px;
      z-index: 2600;
      width: 34px;
      height: 34px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 16px;
      font-weight: 700;
      line-height: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
    }

    .sh-tabs {
      display: grid;
      gap: 6px;
      padding: 8px 50px 8px 10px;
      background: #ffffff;
      border-bottom: 1px solid #cbd5e1;
      flex-shrink: 0;
    }

    .sh-tabs button {
      padding: clamp(6px, 0.9dvh, 9px) 4px;
      font-size: clamp(12px, 1.8dvh, 14px);
      font-weight: 700;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      cursor: pointer;
      white-space: nowrap;
    }

    .sh-tabs button.active {
      background: #0284c7;
      color: #ffffff;
      border-color: #0284c7;
    }

    .sh-scroll-area {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
    }

    .sh-scroll-area::-webkit-scrollbar {
      display: none;
    }

    .sh-col {
      flex: 0 0 100%;
      width: 100%;
      height: 100%;
      overflow: hidden;
      scroll-snap-align: start;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 4px 10px 6px;
    }

    .sh-tense {
      padding: clamp(4px, 0.6dvh, 7px) 10px;
      font-size: clamp(12px, 1.85dvh, 15px);
      font-weight: 800;
      background: #e2e8f0;
      color: #0f172a;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      line-height: 1.15;
      flex-shrink: 0;
    }

    .sh-row {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: clamp(2px, 0.45dvh, 6px) 4px;
      border-bottom: 1px dashed #cbd5e1;
    }

    .sh-row:last-child {
      border-bottom: none;
    }

    .sh-pronouns {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-size: clamp(12px, 1.85dvh, 15px);
      font-weight: 700;
      line-height: 1.18;
      color: #334155;
    }

    .sh-brace {
      align-self: stretch;
      max-height: 92%;
      width: 10px;
      flex-shrink: 0;
      background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 100' preserveAspectRatio='none'%3E%3Cpath d='M2 2 C8 2, 7 10, 7 22 L7 42 C7 47, 10 50, 13 50 C10 50, 7 53, 7 58 L7 78 C7 90, 8 98, 2 98' fill='none' stroke='%230284c7' stroke-width='2.4'/%3E%3C/svg%3E") no-repeat center / 100% 100%;
    }

    .sh-brace-l {
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 100' preserveAspectRatio='none'%3E%3Cpath d='M12 2 C6 2, 7 10, 7 22 L7 42 C7 47, 4 50, 1 50 C4 50, 7 53, 7 58 L7 78 C7 90, 6 98, 12 98' fill='none' stroke='%230284c7' stroke-width='2.4'/%3E%3C/svg%3E");
    }

    .sh-aux {
      font-size: clamp(14px, 2.2dvh, 18px);
      font-weight: 800;
      color: #0284c7;
      line-height: 1.1;
    }

    .sh-en {
      font-size: clamp(15px, 2.35dvh, 19px);
      font-weight: 800;
      color: #0f172a;
      line-height: 1.15;
    }

    .sh-en b {
      color: #0284c7;
    }

    .sh-ru {
      font-size: clamp(11px, 1.7dvh, 14px);
      color: #64748b;
      margin-top: 2px;
      line-height: 1.15;
    }
  `;
  document.head.appendChild(style);
}

function getSimpleHintModalElement() {
  ensureHintStyles();

  let modal = document.getElementById(HINT_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = HINT_MODAL_ID;
    document.body.appendChild(modal);
  }
  return modal;
}

function hideSimpleHintDom() {
  const modal = document.getElementById(HINT_MODAL_ID);
  if (modal) {
    modal.classList.remove('open');
  }
}

function renderHintContent(modal, { columns, defaultIndex }) {
  modal.innerHTML = `
    <button type="button" class="sh-floating-close" id="sh-close-btn" aria-label="Закрыть подсказку">✕</button>

    <div class="sh-tabs" id="sh-tabs" style="grid-template-columns: repeat(${columns.length}, 1fr);">
      ${columns.map((col, idx) => `
        <button type="button" data-col="${idx}" class="${idx === defaultIndex ? 'active' : ''}">
          ${col.label}
        </button>
      `).join('')}
    </div>

    <div class="sh-scroll-area" id="sh-scroll">
      ${columns.map(col => `
        <div class="sh-col" data-col-id="${col.id}">
          ${col.html}
        </div>
      `).join('')}
    </div>
  `;

  const closeBtn = modal.querySelector('#sh-close-btn');
  const scrollArea = modal.querySelector('#sh-scroll');
  const tabButtons = modal.querySelectorAll('#sh-tabs button');

  function setActiveTab(index) {
    tabButtons.forEach((btn, idx) => {
      btn.classList.toggle('active', idx === index);
    });
  }

  closeBtn.addEventListener('click', () => {
    closeSimpleHint();
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const colIndex = Number(btn.getAttribute('data-col'));
      scrollArea.scrollTo({
        left: colIndex * scrollArea.clientWidth,
        behavior: 'smooth'
      });
      setActiveTab(colIndex);
    });
  });

  scrollArea.addEventListener('scroll', () => {
    if (!scrollArea.clientWidth) return;
    const index = Math.round(scrollArea.scrollLeft / scrollArea.clientWidth);
    setActiveTab(index);
  });

  return { scrollArea, tabButtons, setActiveTab };
}

export function openSimpleHint(level = 1) {
  const modal = getSimpleHintModalElement();
  const alreadyOpen = isSimpleHintOpen();
  const { columns, defaultIndex } = getHintConfigForLevel(level);
  const { scrollArea, setActiveTab } = renderHintContent(modal, { columns, defaultIndex });

  modal.classList.add('open');

  if (!alreadyOpen) {
    registerOverlayOpen(OVERLAY_KEY, hideSimpleHintDom);
  }

  requestAnimationFrame(() => {
    scrollArea.scrollLeft = defaultIndex * scrollArea.clientWidth;
    setActiveTab(defaultIndex);
  });
}

export function closeSimpleHint() {
  closeOverlayByUi(OVERLAY_KEY, hideSimpleHintDom);
}

export function isSimpleHintOpen() {
  const modal = document.getElementById(HINT_MODAL_ID);
  return Boolean(modal && modal.classList.contains('open')) || isOverlayOpen(OVERLAY_KEY);
}