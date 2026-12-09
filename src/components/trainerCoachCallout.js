// src/components/trainerCoachCallout.js
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';
import { escapeHtml } from '../utils/security.js';

const HIDE_CALLOUT_STORAGE_KEY = 'rkai_hide_trainer_callout';
const CALLOUT_OVERLAY_KEY = 'trainer-coach-callout';
const CALLOUT_ID = 'trainer-coach-callout-overlay';

let activeOnCloseCallback = null;
let repositionHandler = null;

export function isTrainerCalloutHidden() {
  try {
    return localStorage.getItem(HIDE_CALLOUT_STORAGE_KEY) === 'true';
  } catch (_) {
    return false;
  }
}

export function setTrainerCalloutHidden(hidden) {
  try {
    localStorage.setItem(HIDE_CALLOUT_STORAGE_KEY, hidden ? 'true' : 'false');
  } catch (_) {}
}

function detachRepositionListeners() {
  if (repositionHandler && typeof window !== 'undefined') {
    window.removeEventListener('resize', repositionHandler);
    window.removeEventListener('scroll', repositionHandler, true);
    repositionHandler = null;
  }
}

function positionCalloutAndArrows(overlayEl, bubbleEl, svgEl, leftArrowEl, rightArrowEl) {
  if (!overlayEl || !bubbleEl || !svgEl) return;

  const vw = window.innerWidth || document.documentElement.clientWidth || 390;
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;

  svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  svgEl.setAttribute('width', String(vw));
  svgEl.setAttribute('height', String(vh));

  const wordsBtn = document.getElementById('words-btn');
  const rulesBtn = document.getElementById('rules-btn');

  const wordsRect = wordsBtn
    ? wordsBtn.getBoundingClientRect()
    : { left: 16, right: 86, bottom: 84, width: 70, height: 34 };

  const rulesRect = rulesBtn
    ? rulesBtn.getBoundingClientRect()
    : { left: vw - 102, right: vw - 16, bottom: 84, width: 86, height: 34 };

  const minTop = Math.max(120, Math.max(wordsRect.bottom, rulesRect.bottom) + 56);
  const maxTop = Math.max(minTop, vh - 250);
  const bubbleRect = bubbleEl.getBoundingClientRect();
  const bubbleHeight = bubbleRect.height || 185;
  const idealTop = Math.round((vh - bubbleHeight) * 0.46);
  const clampedTop = Math.max(minTop, Math.min(idealTop, maxTop));

  bubbleEl.style.top = `${clampedTop}px`;

  const updatedBubbleRect = bubbleEl.getBoundingClientRect();

  // Стрелка к кнопке "Слова" (вверху слева)
  const leftTargetX = Math.max(12, Math.min(vw - 12, wordsRect.left + wordsRect.width * 0.5));
  const leftTargetY = Math.max(8, wordsRect.bottom + 4);
  const leftStartX = Math.max(
    24,
    Math.min(updatedBubbleRect.left + updatedBubbleRect.width * 0.28, leftTargetX + 36)
  );
  const leftStartY = updatedBubbleRect.top + 4;
  const leftCtrlX = leftStartX - 18;
  const leftCtrlY = Math.max(leftTargetY + 14, (leftStartY + leftTargetY) * 0.5);

  if (leftArrowEl) {
    leftArrowEl.setAttribute(
      'd',
      `M ${leftStartX.toFixed(1)} ${leftStartY.toFixed(1)} Q ${leftCtrlX.toFixed(1)} ${leftCtrlY.toFixed(1)} ${leftTargetX.toFixed(1)} ${leftTargetY.toFixed(1)}`
    );
  }

  const leftLabelEl = document.getElementById('callout-label-words');
  if (leftLabelEl) {
    const labelLeft = Math.max(8, Math.min(vw - 120, Math.round(leftStartX - 12)));
    const labelTop = Math.max(
      leftTargetY + 6,
      Math.min(updatedBubbleRect.top - 34, Math.round((leftStartY + leftTargetY) * 0.5 - 10))
    );
    leftLabelEl.style.left = `${labelLeft}px`;
    leftLabelEl.style.top = `${labelTop}px`;
  }

  // Стрелка к кнопке "Помощь" / "Правила" (вверху справа)
  const rightTargetX = Math.max(12, Math.min(vw - 12, rulesRect.left + rulesRect.width * 0.5));
  const rightTargetY = Math.max(8, rulesRect.bottom + 4);
  const rightStartX = Math.min(
    vw - 24,
    Math.max(updatedBubbleRect.right - updatedBubbleRect.width * 0.28, rightTargetX - 36)
  );
  const rightStartY = updatedBubbleRect.top + 4;
  const rightCtrlX = rightStartX + 18;
  const rightCtrlY = Math.max(rightTargetY + 14, (rightStartY + rightTargetY) * 0.5);

  if (rightArrowEl) {
    rightArrowEl.setAttribute(
      'd',
      `M ${rightStartX.toFixed(1)} ${rightStartY.toFixed(1)} Q ${rightCtrlX.toFixed(1)} ${rightCtrlY.toFixed(1)} ${rightTargetX.toFixed(1)} ${rightTargetY.toFixed(1)}`
    );
  }

  const rightLabelEl = document.getElementById('callout-label-rules');
  if (rightLabelEl) {
    const labelRight = Math.max(8, Math.min(vw - 8, Math.round(vw - rightStartX - 12)));
    const labelTop = Math.max(
      rightTargetY + 6,
      Math.min(updatedBubbleRect.top - 34, Math.round((rightStartY + rightTargetY) * 0.5 - 10))
    );
    rightLabelEl.style.right = `${labelRight}px`;
    rightLabelEl.style.left = 'auto';
    rightLabelEl.style.top = `${labelTop}px`;
  }
}

function hideTrainerCoachCalloutDom() {
  detachRepositionListeners();

  const overlayEl = document.getElementById(CALLOUT_ID);
  const checkboxEl = document.getElementById('dont-show-callout-checkbox');
  if (checkboxEl) {
    setTrainerCalloutHidden(checkboxEl.checked);
  }

  if (overlayEl) {
    overlayEl.style.display = 'none';
  }

  const cb = activeOnCloseCallback;
  activeOnCloseCallback = null;
  if (typeof cb === 'function') {
    cb();
  }
}

export function closeTrainerCoachCallout() {
  closeOverlayByUi(CALLOUT_OVERLAY_KEY, hideTrainerCoachCalloutDom);
}

export function showTrainerCoachCallout({
  targetLevel = 2,
  onClose = null,
  force = false
} = {}) {
  if (!force && isTrainerCalloutHidden()) {
    if (typeof onClose === 'function') onClose();
    return;
  }

  const safeTargetLevel = Math.max(2, Number(targetLevel) || 2);
  let overlayEl = document.getElementById(CALLOUT_ID);
  const wasAlreadyOpen =
    Boolean(overlayEl && overlayEl.style.display === 'block') ||
    isOverlayOpen(CALLOUT_OVERLAY_KEY);

  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.id = CALLOUT_ID;
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.style.cssText = [
      'display: none;',
      'position: fixed;',
      'inset: 0;',
      'width: 100%;',
      'height: 100dvh;',
      'background: rgba(9, 13, 22, 0.72);',
      'backdrop-filter: blur(2px);',
      '-webkit-backdrop-filter: blur(2px);',
      'z-index: 2300;',
      'box-sizing: border-box;',
      'font-family: system-ui, -apple-system, sans-serif;'
    ].join(' ');

    overlayEl.innerHTML = `
      <svg id="callout-arrows-svg" style="position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1;">
        <defs>
          <marker id="callout-arrow-head" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#38bdf8"></path>
          </marker>
        </defs>
        <path id="callout-arrow-words" d="" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" marker-end="url(#callout-arrow-head)"></path>
        <path id="callout-arrow-rules" d="" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" marker-end="url(#callout-arrow-head)"></path>
      </svg>

      <div id="callout-label-words" style="position: fixed; z-index: 2; pointer-events: none; background: #0f172a; color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.55); border-radius: 999px; padding: 3px 10px; font-size: 13px; font-weight: 700; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45); white-space: nowrap;">
        вот Слова
      </div>

      <div id="callout-label-rules" style="position: fixed; z-index: 2; pointer-events: none; background: #0f172a; color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.55); border-radius: 999px; padding: 3px 10px; font-size: 13px; font-weight: 700; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45); white-space: nowrap;">
        вот Правила
      </div>

      <div id="trainer-coach-callout-bubble" style="
        position: fixed;
        left: 50%;
        top: 34%;
        transform: translateX(-50%);
        width: min(420px, calc(100vw - 28px));
        z-index: 3;
        background: #161b26;
        color: #f8fafc;
        border: 1.5px solid #38bdf8;
        border-radius: 18px;
        padding: 18px 18px 16px;
        box-sizing: border-box;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.65);
        text-align: center;
      ">
        <p id="trainer-coach-callout-text" style="
          margin: 0 0 16px 0;
          font-size: clamp(16px, 2.5dvh, 19px);
          font-weight: 700;
          line-height: 1.45;
          color: #ffffff;
        "></p>

        <div style="display: flex; justify-content: center; margin-bottom: 14px;">
          <button type="button" id="trainer-coach-callout-close-btn" style="
            padding: 9px 24px;
            border-radius: 10px;
            border: none;
            background: #0284c7;
            color: #ffffff;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(2, 132, 199, 0.35);
          ">Закрыть</button>
        </div>

        <label style="
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-size: 14px;
          color: #cbd5e1;
          cursor: pointer;
          user-select: none;
          padding-top: 10px;
          border-top: 1px solid rgba(148, 163, 184, 0.2);
        ">
          <input type="checkbox" id="dont-show-callout-checkbox" style="width: 17px; height: 17px; accent-color: #38bdf8; cursor: pointer;" />
          <span>Не показывать при следующем входе</span>
        </label>
      </div>
    `;

    document.body.appendChild(overlayEl);
  }

  activeOnCloseCallback = typeof onClose === 'function' ? onClose : null;

  const textEl = document.getElementById('trainer-coach-callout-text');
  if (textEl) {
    textEl.innerHTML = escapeHtml(
      safeTargetLevel === 2
        ? 'Тренеруйтесь и сдавайте тест на второй уровень'
        : `Тренеруйтесь и сдавайте тест на ${safeTargetLevel} уровень`
    );
  }

  const checkboxEl = document.getElementById('dont-show-callout-checkbox');
  if (checkboxEl) {
    checkboxEl.checked = isTrainerCalloutHidden();
    checkboxEl.onchange = () => {
      setTrainerCalloutHidden(checkboxEl.checked);
    };
  }

  const closeBtn = document.getElementById('trainer-coach-callout-close-btn');
  if (closeBtn) {
    closeBtn.onclick = () => {
      closeTrainerCoachCallout();
    };
  }

  overlayEl.onclick = (e) => {
    if (e.target === overlayEl) {
      closeTrainerCoachCallout();
    }
  };

  overlayEl.style.display = 'block';

  const bubbleEl = document.getElementById('trainer-coach-callout-bubble');
  const svgEl = document.getElementById('callout-arrows-svg');
  const leftArrowEl = document.getElementById('callout-arrow-words');
  const rightArrowEl = document.getElementById('callout-arrow-rules');

  detachRepositionListeners();
  repositionHandler = () => {
    if (overlayEl && overlayEl.style.display !== 'none') {
      positionCalloutAndArrows(overlayEl, bubbleEl, svgEl, leftArrowEl, rightArrowEl);
    }
  };

  window.addEventListener('resize', repositionHandler);
  window.addEventListener('scroll', repositionHandler, true);

  requestAnimationFrame(() => {
    positionCalloutAndArrows(overlayEl, bubbleEl, svgEl, leftArrowEl, rightArrowEl);
  });

  if (!wasAlreadyOpen) {
    registerOverlayOpen(CALLOUT_OVERLAY_KEY, hideTrainerCoachCalloutDom);
  }
}