// src/components/helpBubble.js

const BUBBLE_ID = 'pareto-help-bubble';
const STYLE_ID = 'pareto-help-bubble-styles';
const FIRST_HINT_STORAGE_KEY = 'rkai_first_visit_hint_seen';
const FIRST_PRAISE_STORAGE_KEY = 'rkai_first_visit_praise_seen';
const GRACE_PERIOD_MS = 350;
const AUTO_HIDE_PRAISE_MS = 2400;

const PRAISE_PHRASES = [
  'Хорошо!',
  'Замечательно!',
  'Отлично!',
  'Так держать!',
  'Точно в цель!'
];

let activeBubbleEl = null;
let activeAnchorEl = null;
let openedAtMs = 0;
let autoHideTimeoutId = null;
let listenersAttached = false;
let repositionRafId = null;

const memorySeen = {
  hint: false,
  praise: false
};

function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getStorageKey(kind) {
  return kind === 'praise' ? FIRST_PRAISE_STORAGE_KEY : FIRST_HINT_STORAGE_KEY;
}

/**
 * Возвращает true, если облачко указанного типа (hint | praise)
 * ещё не показывалось при первом входе.
 */
export function isFirstVisitBubbleEligible(kind = 'hint') {
  const normalizedKind = kind === 'praise' ? 'praise' : 'hint';
  if (memorySeen[normalizedKind]) return false;
  try {
    return localStorage.getItem(getStorageKey(normalizedKind)) !== 'true';
  } catch (_) {
    return true;
  }
}

/**
 * Фиксирует, что облачко указанного типа (hint | praise) уже показано.
 */
export function markFirstVisitBubbleSeen(kind = 'hint') {
  const normalizedKind = kind === 'praise' ? 'praise' : 'hint';
  memorySeen[normalizedKind] = true;
  try {
    localStorage.setItem(getStorageKey(normalizedKind), 'true');
  } catch (_) {}
}

export function pickPraisePhrase() {
  return PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
}

function ensureBubbleStyles() {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${BUBBLE_ID} {
      --bubble-arrow-x: 50%;
      --bubble-accent: #0284c7;
      display: none;
      position: fixed;
      z-index: 2600;
      width: min(300px, calc(100vw - 20px));
      max-width: calc(100vw - 20px);
      padding: 10px 12px;
      border-radius: 12px;
      background: #ffffff;
      color: #0f172a;
      border: 1.5px solid var(--bubble-accent);
      box-shadow: 0 14px 32px rgba(15, 23, 42, 0.28);
      box-sizing: border-box;
      text-align: left;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      touch-action: manipulation;
      overflow: visible;
    }

    #${BUBBLE_ID}.is-praise {
      --bubble-accent: #16a34a;
      width: min(260px, calc(100vw - 20px));
    }

    #${BUBBLE_ID}.is-open {
      display: block;
      animation: pareto-help-bubble-in 0.16s ease-out;
    }

    #${BUBBLE_ID} * {
      box-sizing: border-box;
    }

    #${BUBBLE_ID} .help-bubble__arrow {
      position: absolute;
      left: var(--bubble-arrow-x);
      width: 12px;
      height: 12px;
      background: #ffffff;
      border-left: 1.5px solid var(--bubble-accent);
      border-top: 1.5px solid var(--bubble-accent);
      transform: translateX(-50%) rotate(45deg);
      pointer-events: none;
    }

    #${BUBBLE_ID}.is-below .help-bubble__arrow {
      top: -7px;
    }

    #${BUBBLE_ID}.is-above .help-bubble__arrow {
      bottom: -7px;
      transform: translateX(-50%) rotate(225deg);
    }

    #${BUBBLE_ID} .help-bubble__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }

    #${BUBBLE_ID} .help-bubble__badge {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: var(--bubble-accent);
    }

    #${BUBBLE_ID} .help-bubble__close {
      width: 24px;
      height: 24px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      font-size: 13px;
      font-weight: 700;
      line-height: 1;
      padding: 0;
      cursor: pointer;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    #${BUBBLE_ID} .help-bubble__answer {
      font-size: 15px;
      font-weight: 800;
      line-height: 1.25;
      color: #15803d;
      margin-bottom: 4px;
      overflow-wrap: anywhere;
    }

    #${BUBBLE_ID} .help-bubble__praise {
      font-size: 16px;
      font-weight: 800;
      line-height: 1.25;
      color: #15803d;
      margin: 2px 0 4px;
    }

    #${BUBBLE_ID} .help-bubble__hint {
      font-size: 12px;
      line-height: 1.35;
      color: #334155;
      margin: 0 0 8px;
      overflow-wrap: anywhere;
    }

    #${BUBBLE_ID}.is-praise .help-bubble__hint {
      margin-bottom: 0;
    }

    #${BUBBLE_ID} .help-bubble__action {
      width: 100%;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid #0284c7;
      background: #0284c7;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    @keyframes pareto-help-bubble-in {
      from {
        opacity: 0;
        transform: translateY(-4px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      #${BUBBLE_ID}.is-open {
        animation: none;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Ищет кнопку «Помощь» по известным селекторам с безопасным фолбэком
 * на контейнер статус-бара или шапку приложения.
 */
export function resolveHelpAnchorElement() {
  const selectors = [
    '#rules-btn',
    '[data-action="open-hint"]',
    '[data-open-hint]',
    '#help-btn',
    '#hint-btn',
    '#simple-hint-btn',
    'button[aria-label*="Помощь" i]',
    'button[aria-label*="Подсказ" i]',
    '.help-btn',
    '.hint-btn',
    '#timer-status-bar-container',
    '.app-header'
  ];

  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && el.isConnected) {
      return el;
    }
  }
  return null;
}

function getViewportBounds() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (vv) {
    return {
      left: vv.offsetLeft,
      top: vv.offsetTop,
      right: vv.offsetLeft + vv.width,
      bottom: vv.offsetTop + vv.height,
      width: vv.width,
      height: vv.height
    };
  }
  return {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
    width: window.innerWidth,
    height: window.innerHeight
  };
}

function positionBubble() {
  if (!activeBubbleEl || !activeAnchorEl || !activeAnchorEl.isConnected) {
    hideHelpBubble();
    return;
  }

  const vp = getViewportBounds();
  const margin = 10;
  const gap = 10;

  const isPraise = activeBubbleEl.classList.contains('is-praise');
  const maxWidth = Math.max(200, Math.min(isPraise ? 260 : 310, vp.width - margin * 2));
  activeBubbleEl.style.width = `${Math.round(maxWidth)}px`;
  activeBubbleEl.style.maxWidth = `${Math.round(vp.width - margin * 2)}px`;

  const anchorRect = activeAnchorEl.getBoundingClientRect();
  const bubbleRect = activeBubbleEl.getBoundingClientRect();

  let placeAbove = false;
  let top = anchorRect.bottom + gap;
  if (
    top + bubbleRect.height > vp.bottom - margin &&
    anchorRect.top - gap - bubbleRect.height >= vp.top + margin
  ) {
    placeAbove = true;
    top = anchorRect.top - bubbleRect.height - gap;
  }

  top = Math.max(
    vp.top + margin,
    Math.min(top, vp.bottom - bubbleRect.height - margin)
  );

  const anchorCenterX = anchorRect.left + anchorRect.width / 2;
  let left = anchorCenterX - bubbleRect.width / 2;
  left = Math.max(
    vp.left + margin,
    Math.min(left, vp.right - bubbleRect.width - margin)
  );

  const arrowOffset = Math.max(
    18,
    Math.min(anchorCenterX - left, bubbleRect.width - 18)
  );

  activeBubbleEl.style.left = `${Math.round(left)}px`;
  activeBubbleEl.style.top = `${Math.round(top)}px`;
  activeBubbleEl.style.setProperty('--bubble-arrow-x', `${Math.round(arrowOffset)}px`);
  activeBubbleEl.classList.toggle('is-above', placeAbove);
  activeBubbleEl.classList.toggle('is-below', !placeAbove);
}

function scheduleReposition() {
  if (repositionRafId) return;
  repositionRafId = requestAnimationFrame(() => {
    repositionRafId = null;
    positionBubble();
  });
}

function handleDocumentPointerDown(event) {
  if (!activeBubbleEl) return;
  if (Date.now() - openedAtMs < GRACE_PERIOD_MS) return;

  const target = event.target;
  if (activeBubbleEl.contains(target)) return;
  if (activeAnchorEl && activeAnchorEl.contains(target)) return;

  hideHelpBubble();
}

function handleDocumentKeyDown(event) {
  if (event.key === 'Escape' && activeBubbleEl) {
    hideHelpBubble();
  }
}

function attachGlobalListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  document.addEventListener('pointerdown', handleDocumentPointerDown, true);
  document.addEventListener('keydown', handleDocumentKeyDown);
  window.addEventListener('resize', scheduleReposition, { passive: true });
  window.addEventListener('scroll', scheduleReposition, { passive: true, capture: true });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleReposition, { passive: true });
    window.visualViewport.addEventListener('scroll', scheduleReposition, { passive: true });
  }
}

function detachGlobalListeners() {
  if (!listenersAttached) return;
  listenersAttached = false;

  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  document.removeEventListener('keydown', handleDocumentKeyDown);
  window.removeEventListener('resize', scheduleReposition);
  window.removeEventListener('scroll', scheduleReposition, true);

  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', scheduleReposition);
    window.visualViewport.removeEventListener('scroll', scheduleReposition);
  }
}

function clearAutoHideTimer() {
  if (autoHideTimeoutId) {
    clearTimeout(autoHideTimeoutId);
    autoHideTimeoutId = null;
  }
}

function ensureBubbleDom() {
  ensureBubbleStyles();

  let el = document.getElementById(BUBBLE_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = BUBBLE_ID;
    el.className = 'help-bubble';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  activeBubbleEl = el;
  return el;
}

/**
 * Показывает облачко подсказки от кнопки «Помощь» с правильным ответом.
 */
export function showHelpBubble({
  correctAnswer,
  hintText = 'Все нужные варианты и правила уже здесь — загляните в подсказку.',
  anchorEl = null,
  onOpenFullHint = null
}) {
  const cleanAnswer = String(correctAnswer || '').trim();
  if (!cleanAnswer) return;

  const anchor = anchorEl && anchorEl.isConnected ? anchorEl : resolveHelpAnchorElement();
  if (!anchor) return;

  clearAutoHideTimer();
  activeAnchorEl = anchor;
  const bubble = ensureBubbleDom();
  bubble.classList.remove('is-praise');
  bubble.dataset.variant = 'hint';

  bubble.innerHTML = `
    <div class="help-bubble__arrow" aria-hidden="true"></div>
    <div class="help-bubble__header">
      <span class="help-bubble__badge">Помощь</span>
      <button type="button" class="help-bubble__close" aria-label="Закрыть подсказку">✕</button>
    </div>
    <div class="help-bubble__answer">${escapeText(cleanAnswer)}</div>
    <p class="help-bubble__hint">${escapeText(hintText)}</p>
    ${typeof onOpenFullHint === 'function' ? `
      <button type="button" class="help-bubble__action">Открыть справочник</button>
    ` : ''}
  `;

  const closeBtn = bubble.querySelector('.help-bubble__close');
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideHelpBubble();
    });
  }

  const actionBtn = bubble.querySelector('.help-bubble__action');
  if (actionBtn && typeof onOpenFullHint === 'function') {
    actionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideHelpBubble();
      onOpenFullHint();
    });
  }

  bubble.classList.add('is-open');
  openedAtMs = Date.now();
  attachGlobalListeners();

  positionBubble();
  requestAnimationFrame(() => {
    positionBubble();
  });
}

/**
 * Показывает короткое облачко похвалы от кнопки «Помощь» при первом верном ответе.
 */
export function showPraiseBubble({
  praiseText = 'Замечательно!',
  subText = 'Отличное начало — двигаемся дальше.',
  anchorEl = null,
  autoHideMs = AUTO_HIDE_PRAISE_MS
}) {
  const cleanPraise = String(praiseText || '').trim();
  if (!cleanPraise) return;

  const anchor = anchorEl && anchorEl.isConnected ? anchorEl : resolveHelpAnchorElement();
  if (!anchor) return;

  clearAutoHideTimer();
  activeAnchorEl = anchor;
  const bubble = ensureBubbleDom();
  bubble.classList.add('is-praise');
  bubble.dataset.variant = 'praise';

  bubble.innerHTML = `
    <div class="help-bubble__arrow" aria-hidden="true"></div>
    <div class="help-bubble__header">
      <span class="help-bubble__badge">Помощь</span>
      <button type="button" class="help-bubble__close" aria-label="Закрыть подсказку">✕</button>
    </div>
    <div class="help-bubble__praise">${escapeText(cleanPraise)}</div>
    ${subText ? `<p class="help-bubble__hint">${escapeText(subText)}</p>` : ''}
  `;

  const closeBtn = bubble.querySelector('.help-bubble__close');
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideHelpBubble();
    });
  }

  bubble.classList.add('is-open');
  openedAtMs = Date.now();
  attachGlobalListeners();

  if (autoHideMs > 0) {
    autoHideTimeoutId = setTimeout(() => {
      hideHelpBubble();
    }, autoHideMs);
  }

  positionBubble();
  requestAnimationFrame(() => {
    positionBubble();
  });
}

export function isPraiseBubbleOpen() {
  const el = activeBubbleEl || document.getElementById(BUBBLE_ID);
  return Boolean(el && el.isConnected && el.classList.contains('is-open') && el.dataset.variant === 'praise');
}

export function hideHelpBubble() {
  clearAutoHideTimer();

  if (repositionRafId) {
    cancelAnimationFrame(repositionRafId);
    repositionRafId = null;
  }

  const el = activeBubbleEl || document.getElementById(BUBBLE_ID);
  if (el) {
    delete el.dataset.variant;
    el.classList.remove('is-open', 'is-above', 'is-below', 'is-praise');
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }

  activeBubbleEl = null;
  activeAnchorEl = null;
  detachGlobalListeners();
}