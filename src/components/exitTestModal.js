// src/components/exitTestModal.js
import { escapeHtml } from '../utils/security.js';
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const EXIT_TEST_OVERLAY_KEY = 'exit-test-modal';
const EXIT_TEST_MODAL_ID = 'exit-test-modal';

function hideExitTestModalDom() {
  const modal = document.getElementById(EXIT_TEST_MODAL_ID);
  if (modal) {
    modal.style.display = 'none';
  }
}

function ensureExitTestModalElement() {
  let modal = document.getElementById(EXIT_TEST_MODAL_ID);
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = EXIT_TEST_MODAL_ID;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'exit-test-title');
  modal.style.cssText = [
    'display: none;',
    'position: fixed;',
    'inset: 0;',
    'width: 100%;',
    'height: 100dvh;',
    'background: rgba(15, 23, 42, 0.45);',
    'backdrop-filter: blur(3px);',
    '-webkit-backdrop-filter: blur(3px);',
    'padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 16px);',
    'box-sizing: border-box;',
    'display: none;',
    'align-items: center;',
    'justify-content: center;',
    'z-index: 1200;',
    'font-family: system-ui, -apple-system, sans-serif;'
  ].join(' ');

  modal.innerHTML = `
    <div
      style="
        width: 100%;
        max-width: 420px;
        background: #ffffff;
        color: #0f172a;
        border: 1px solid #cbd5e1;
        border-radius: 14px;
        padding: 20px;
        box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16);
        box-sizing: border-box;
        text-align: left;
      "
    >
      <h3 id="exit-test-title" style="margin: 0 0 8px; font-size: 20px; font-weight: 800; color: #0f172a;">
        Прекратить тестирование?
      </h3>
      <p id="exit-test-subtitle" style="margin: 0 0 18px; font-size: 14px; line-height: 1.45; color: #475569;">
        Прогресс текущей попытки не сохранится, вы вернётесь к тренировке текущего уровня.
      </p>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <button
          type="button"
          id="exit-test-confirm-btn"
          style="
            width: 100%;
            padding: 12px 14px;
            border-radius: 10px;
            border: 1px solid #dc2626;
            background: #dc2626;
            color: #ffffff;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
          "
        >
          Выйти из теста
        </button>
        <button
          type="button"
          id="exit-test-cancel-btn"
          style="
            width: 100%;
            padding: 11px 14px;
            border-radius: 10px;
            border: 1px solid #cbd5e1;
            background: #f8fafc;
            color: #0f172a;
            font-size: 15px;
            font-weight: 600;
            cursor: pointer;
          "
        >
          Продолжить тест
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  return modal;
}

export function confirmExitTestMode({
  answeredCount = 0,
  totalCount = 0,
  correctCount = 0
} = {}) {
  const modal = ensureExitTestModalElement();
  const subtitleEl = modal.querySelector('#exit-test-subtitle');
  const confirmBtn = modal.querySelector('#exit-test-confirm-btn');
  const cancelBtn = modal.querySelector('#exit-test-cancel-btn');

  if (subtitleEl) {
    const progressText = totalCount > 0
      ? `Отвечено: ${Math.max(0, Number(answeredCount) || 0)} из ${Math.max(0, Number(totalCount) || 0)} (верно: ${Math.max(0, Number(correctCount) || 0)}). `
      : '';
    subtitleEl.innerHTML = `${escapeHtml(progressText)}Прогресс текущей попытки не сохранится, вы вернётесь к тренировке текущего уровня.`;
  }

  return new Promise((resolve) => {
    let settled = false;

    const finalize = (confirmed) => {
      if (settled) return;
      settled = true;
      cleanup();
      closeOverlayByUi(EXIT_TEST_OVERLAY_KEY, hideExitTestModalDom);
      resolve(Boolean(confirmed));
    };

    const handleBackdropClick = (event) => {
      if (event.target === modal) {
        finalize(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finalize(false);
      }
    };

    const cleanup = () => {
      modal.removeEventListener('click', handleBackdropClick);
      document.removeEventListener('keydown', handleKeyDown);
      if (confirmBtn) confirmBtn.onclick = null;
      if (cancelBtn) cancelBtn.onclick = null;
    };

    if (confirmBtn) {
      confirmBtn.onclick = () => finalize(true);
    }
    if (cancelBtn) {
      cancelBtn.onclick = () => finalize(false);
    }

    modal.addEventListener('click', handleBackdropClick);
    document.addEventListener('keydown', handleKeyDown);

    const wasAlreadyOpen = modal.style.display === 'flex' || isOverlayOpen(EXIT_TEST_OVERLAY_KEY);
    modal.style.display = 'flex';

    if (!wasAlreadyOpen) {
      registerOverlayOpen(EXIT_TEST_OVERLAY_KEY, () => {
        hideExitTestModalDom();
        if (!settled) {
          settled = true;
          cleanup();
          resolve(false);
        }
      });
    }
  });
}