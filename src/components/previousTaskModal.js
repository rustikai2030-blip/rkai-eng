// src/components/previousTaskModal.js

import { registerOverlayOpen, closeOverlayByUi, isOverlayOpen } from '../utils/overlayStack.js';
import { getCompletedTasksHistory } from '../utils/previousTaskHistory.js';

const PREV_TASK_MODAL_ID = 'previous-task-modal';
const PREV_TASK_STYLE_ID = 'previous-task-modal-styles';
const PREV_TASK_OVERLAY_KEY = 'previous-task-modal';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensurePreviousTaskStyles() {
  if (document.getElementById(PREV_TASK_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = PREV_TASK_STYLE_ID;
  style.textContent = `
    #${PREV_TASK_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 2350;
      background: rgba(15, 23, 42, 0.72);
      backdrop-filter: blur(3px);
      padding: 14px;
      box-sizing: border-box;
      overflow-y: auto;
    }
    #${PREV_TASK_MODAL_ID}.is-open {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #${PREV_TASK_MODAL_ID} .pt-card {
      width: 100%;
      max-width: 500px;
      max-height: 86dvh;
      background: var(--bg, #ffffff);
      color: var(--text-h, #0f172a);
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 16px;
      box-shadow: var(--shadow, 0 20px 40px rgba(0, 0, 0, 0.3));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      text-align: left;
    }
    #${PREV_TASK_MODAL_ID} .pt-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--border, #e2e8f0);
    }
    #${PREV_TASK_MODAL_ID} .pt-title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: var(--text-h, #0f172a);
    }
    #${PREV_TASK_MODAL_ID} .pt-close-btn {
      background: var(--code-bg, #f1f5f9);
      color: var(--text-h, #0f172a);
      border: 1px solid var(--border, #cbd5e1);
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      flex-shrink: 0;
    }
    #${PREV_TASK_MODAL_ID} .pt-body {
      padding: 16px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    #${PREV_TASK_MODAL_ID} .pt-item {
      border: 1px solid var(--border, #e2e8f0);
      background: var(--code-bg, rgba(148, 163, 184, 0.08));
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #${PREV_TASK_MODAL_ID} .pt-item--latest {
      border-color: var(--accent, #0284c7);
      background: var(--accent-bg, rgba(2, 132, 199, 0.08));
    }
    #${PREV_TASK_MODAL_ID} .pt-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--text, #64748b);
      font-weight: 600;
    }
    #${PREV_TASK_MODAL_ID} .pt-badge {
      background: var(--accent-bg, rgba(2, 132, 199, 0.14));
      color: var(--accent, #0284c7);
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }
    #${PREV_TASK_MODAL_ID} .pt-row {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    #${PREV_TASK_MODAL_ID} .pt-label {
      font-size: 12px;
      color: var(--text, #64748b);
    }
    #${PREV_TASK_MODAL_ID} .pt-question {
      font-size: 16px;
      font-weight: 700;
      color: var(--text-h, #0f172a);
      word-break: break-word;
    }
    #${PREV_TASK_MODAL_ID} .pt-accepted {
      font-size: 15px;
      font-weight: 700;
      color: #16a34a;
      word-break: break-word;
    }
    #${PREV_TASK_MODAL_ID} .pt-expected {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-h, #0f172a);
      word-break: break-word;
    }
    #${PREV_TASK_MODAL_ID} .pt-empty {
      padding: 24px 12px;
      text-align: center;
      font-size: 15px;
      color: var(--text, #64748b);
    }
    @media (max-width: 480px) {
      #${PREV_TASK_MODAL_ID} {
        padding: 10px;
      }
      #${PREV_TASK_MODAL_ID} .pt-card {
        max-height: 90dvh;
        border-radius: 14px;
      }
      #${PREV_TASK_MODAL_ID} .pt-body {
        padding: 12px;
      }
    }
  `;
  document.head.appendChild(style);
}

function getPreviousTaskModalElement() {
  ensurePreviousTaskStyles();
  let modal = document.getElementById(PREV_TASK_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = PREV_TASK_MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'pt-modal-title');
    document.body.appendChild(modal);
  }
  return modal;
}

function hidePreviousTaskModalDom() {
  const modal = document.getElementById(PREV_TASK_MODAL_ID);
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.style.display = 'none';
}

export function isPreviousTaskModalOpen() {
  const modal = document.getElementById(PREV_TASK_MODAL_ID);
  return Boolean(modal && modal.classList.contains('is-open'));
}

export function closePreviousTaskModal() {
  if (!isPreviousTaskModalOpen() && !isOverlayOpen(PREV_TASK_OVERLAY_KEY)) {
    hidePreviousTaskModalDom();
    return;
  }
  closeOverlayByUi(PREV_TASK_OVERLAY_KEY, hidePreviousTaskModalDom);
}

function renderTaskCardHtml(item, isLatest) {
  const directionLabel = item.direction === 'en-ru' ? 'Англ → Рус' : 'Рус → Англ';
  const showExpectedDiff =
    item.expectedAnswer &&
    item.expectedAnswer.toLowerCase() !== item.acceptedAnswer.toLowerCase();

  return `
    <div class="pt-item ${isLatest ? 'pt-item--latest' : ''}">
      <div class="pt-meta">
        <span class="pt-badge">${isLatest ? 'Предыдущее задание' : 'Ранее в сессии'}</span>
        <span>${directionLabel} · Ур. ${escapeHtml(item.level)}</span>
      </div>

      <div class="pt-row">
        <span class="pt-label">Вопрос</span>
        <span class="pt-question">${escapeHtml(item.questionText)}</span>
      </div>

      <div class="pt-row">
        <span class="pt-label">Принятый вариант ответа</span>
        <span class="pt-accepted">${escapeHtml(item.acceptedAnswer)}</span>
      </div>

      ${showExpectedDiff ? `
        <div class="pt-row">
          <span class="pt-label">Эталонный вариант</span>
          <span class="pt-expected">${escapeHtml(item.expectedAnswer)}</span>
        </div>
      ` : ''}
    </div>
  `;
}

export function openPreviousTaskModal({ onClose } = {}) {
  const modal = getPreviousTaskModalElement();
  const wasAlreadyOpen = isPreviousTaskModalOpen();
  const historyList = getCompletedTasksHistory({ newestFirst: true });

  const contentHtml = historyList.length > 0
    ? historyList.map((item, idx) => renderTaskCardHtml(item, idx === 0)).join('')
    : `<div class="pt-empty">В текущей сессии ещё нет принятых заданий.</div>`;

  modal.innerHTML = `
    <div class="pt-card" onclick="event.stopPropagation()">
      <div class="pt-header">
        <h2 id="pt-modal-title" class="pt-title">Предыдущее задание</h2>
        <button type="button" id="pt-close-btn" class="pt-close-btn">✕ Закрыть</button>
      </div>
      <div class="pt-body">
        ${contentHtml}
      </div>
    </div>
  `;

  modal.style.display = 'flex';
  modal.classList.add('is-open');

  const handleClose = () => {
    hidePreviousTaskModalDom();
    if (typeof onClose === 'function') {
      onClose();
    }
  };

  const closeBtn = modal.querySelector('#pt-close-btn');
  if (closeBtn) {
    closeBtn.onclick = () => {
      closeOverlayByUi(PREV_TASK_OVERLAY_KEY, handleClose);
    };
  }

  modal.onclick = (e) => {
    if (e.target === modal) {
      closeOverlayByUi(PREV_TASK_OVERLAY_KEY, handleClose);
    }
  };

  if (!wasAlreadyOpen) {
    registerOverlayOpen(PREV_TASK_OVERLAY_KEY, handleClose);
  }
}