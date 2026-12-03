// src/components/feedbackModal.js
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const FEEDBACK_MODAL_ID = 'feedback-modal';
const FEEDBACK_STYLE_ID = 'feedback-modal-styles';
const FEEDBACK_OVERLAY_KEY = 'feedback-modal';

export const FEEDBACK_TARGET_EMAIL = 'rustikai2030@gmail.com';
export const FEEDBACK_SECTION_TITLE = 'Ошибки и идеи';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureFeedbackStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(FEEDBACK_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = FEEDBACK_STYLE_ID;
  style.textContent = `
    #${FEEDBACK_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100dvh;
      background: #f8fafc;
      color: #0f172a;
      z-index: 2400;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      padding: max(16px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom)) 16px;
      box-sizing: border-box;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      text-align: left;
    }

    #${FEEDBACK_MODAL_ID}.open {
      display: block;
    }

    .fb-wrapper {
      max-width: 540px;
      margin: 0 auto;
    }

    .fb-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 14px;
      margin-bottom: 16px;
      border-bottom: 1px solid #cbd5e1;
      gap: 10px;
    }

    .fb-title {
      margin: 0;
      font-size: 21px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
    }

    .fb-btn-icon {
      padding: 8px 14px;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
      flex-shrink: 0;
    }

    .fb-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      padding: 18px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-sizing: border-box;
    }

    .fb-note {
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
      color: #475569;
    }

    .fb-field-label {
      display: block;
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 6px;
    }

    .fb-topic-group {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    .fb-topic-btn {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .fb-topic-btn.active {
      background: #e0f2fe;
      border-color: #0284c7;
      color: #0369a1;
    }

    .fb-textarea {
      width: 100%;
      min-height: 130px;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 15px;
      line-height: 1.45;
      font-family: inherit;
      resize: vertical;
      box-sizing: border-box;
    }

    .fb-textarea:focus {
      outline: none;
      border-color: #0284c7;
      box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.15);
    }

    .fb-meta-toggle {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      color: #475569;
      cursor: pointer;
      user-select: none;
    }

    .fb-meta-toggle input {
      width: 18px;
      height: 18px;
      accent-color: #0284c7;
      cursor: pointer;
      flex-shrink: 0;
    }

    .fb-actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 4px;
    }

    .fb-primary-btn {
      width: 100%;
      padding: 13px 16px;
      border: none;
      border-radius: 12px;
      background: #0284c7;
      color: #ffffff;
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 2px 6px rgba(2, 132, 199, 0.25);
    }

    .fb-primary-btn:active {
      background: #0369a1;
    }

    .fb-secondary-btn {
      width: 100%;
      padding: 12px 16px;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      background: #f8fafc;
      color: #0f172a;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }

    .fb-secondary-btn:active {
      background: #e2e8f0;
    }

    .fb-status {
      min-height: 20px;
      font-size: 13px;
      font-weight: 600;
      color: #0369a1;
      line-height: 1.4;
    }

    .fb-status.error {
      color: #dc2626;
    }
  `;
  document.head.appendChild(style);
}

function getFeedbackModalElement() {
  ensureFeedbackStyles();
  let modal = document.getElementById(FEEDBACK_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = FEEDBACK_MODAL_ID;
    document.body.appendChild(modal);
  }
  return modal;
}

function hideFeedbackModalDom() {
  const modal = document.getElementById(FEEDBACK_MODAL_ID);
  if (modal) {
    modal.classList.remove('open');
  }
}

export function isFeedbackModalOpen() {
  const modal = document.getElementById(FEEDBACK_MODAL_ID);
  return Boolean(modal && modal.classList.contains('open')) || isOverlayOpen(FEEDBACK_OVERLAY_KEY);
}

export function closeFeedbackModal() {
  closeOverlayByUi(FEEDBACK_OVERLAY_KEY, hideFeedbackModalDom);
}

function buildDeviceInfoBlock(user) {
  const lines = [];
  if (typeof window !== 'undefined' && window.location?.href) {
    lines.push(`Страница: ${window.location.href}`);
  }
  if (user?.email) {
    lines.push(`Аккаунт: ${user.email}`);
  }
  if (typeof navigator !== 'undefined' && navigator.userAgent) {
    lines.push(`Устройство: ${navigator.userAgent}`);
  }
  return lines.join('\n');
}

function buildMailPayload({ topicLabel, messageText, includeDeviceInfo, user }) {
  const subject = `[Pareto English] ${topicLabel}`;
  const parts = [messageText.trim()];

  if (includeDeviceInfo) {
    const meta = buildDeviceInfoBlock(user);
    if (meta) {
      parts.push(`\n---\n${meta}`);
    }
  }

  return {
    subject,
    body: parts.join('\n')
  };
}

async function copyToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Переходим к запасному способу через textarea
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function openFeedbackModal({ user = null } = {}) {
  const wasAlreadyOpen = isFeedbackModalOpen();
  const modal = getFeedbackModalElement();

  let selectedTopic = 'Ошибка';

  modal.innerHTML = `
    <div class="fb-wrapper">
      <div class="fb-header">
        <h2 class="fb-title">✉️ ${escapeHtml(FEEDBACK_SECTION_TITLE)}</h2>
        <button type="button" id="fb-close-btn" class="fb-btn-icon">✕ Закрыть</button>
      </div>

      <div class="fb-card">
        <p class="fb-note">
          Нашли ошибку или хотите предложить новую функцию? Напишите автору напрямую на
          <strong>${escapeHtml(FEEDBACK_TARGET_EMAIL)}</strong>.
        </p>

        <div>
          <span class="fb-field-label">Тип обращения</span>
          <div class="fb-topic-group">
            <button type="button" class="fb-topic-btn active" data-topic="Ошибка">🐞 Ошибка</button>
            <button type="button" class="fb-topic-btn" data-topic="Идея / функция">💡 Идея</button>
          </div>
        </div>

        <div>
          <label for="fb-message-input" class="fb-field-label">Сообщение</label>
          <textarea
            id="fb-message-input"
            class="fb-textarea"
            placeholder="Опишите, что произошло или какую функцию вы бы хотели добавить..."
          ></textarea>
        </div>

        <label class="fb-meta-toggle">
          <input type="checkbox" id="fb-include-meta" checked />
          <span>Прикрепить технические данные (адрес страницы, устройство)</span>
        </label>

        <div class="fb-actions">
          <button type="button" id="fb-send-btn" class="fb-primary-btn">
            Открыть почту и отправить
          </button>
          <button type="button" id="fb-copy-btn" class="fb-secondary-btn">
            Скопировать текст и адрес
          </button>
        </div>

        <div id="fb-status-msg" class="fb-status" role="status" aria-live="polite"></div>
      </div>
    </div>
  `;

  const closeBtn = modal.querySelector('#fb-close-btn');
  const topicButtons = modal.querySelectorAll('.fb-topic-btn');
  const messageInput = modal.querySelector('#fb-message-input');
  const includeMetaCheckbox = modal.querySelector('#fb-include-meta');
  const sendBtn = modal.querySelector('#fb-send-btn');
  const copyBtn = modal.querySelector('#fb-copy-btn');
  const statusEl = modal.querySelector('#fb-status-msg');

  const setStatus = (msg, isError = false) => {
    statusEl.textContent = msg;
    statusEl.classList.toggle('error', Boolean(isError));
  };

  closeBtn.onclick = () => closeFeedbackModal();

  topicButtons.forEach((btn) => {
    btn.onclick = () => {
      selectedTopic = btn.getAttribute('data-topic') || 'Ошибка';
      topicButtons.forEach((b) => b.classList.toggle('active', b === btn));
      setStatus('');
    };
  });

  sendBtn.onclick = () => {
    const text = messageInput.value.trim();
    if (!text) {
      setStatus('Сначала напишите сообщение.', true);
      messageInput.focus();
      return;
    }

    const { subject, body } = buildMailPayload({
      topicLabel: selectedTopic,
      messageText: text,
      includeDeviceInfo: Boolean(includeMetaCheckbox?.checked),
      user
    });

    const mailtoUrl =
      `mailto:${encodeURIComponent(FEEDBACK_TARGET_EMAIL)}` +
      `?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`;

    setStatus('Открываем почтовый клиент...');
    window.location.href = mailtoUrl;
  };

  copyBtn.onclick = async () => {
    const text = messageInput.value.trim();
    if (!text) {
      setStatus('Сначала напишите сообщение.', true);
      messageInput.focus();
      return;
    }

    const { subject, body } = buildMailPayload({
      topicLabel: selectedTopic,
      messageText: text,
      includeDeviceInfo: Boolean(includeMetaCheckbox?.checked),
      user
    });

    const fullCopyText = `Кому: ${FEEDBACK_TARGET_EMAIL}\nТема: ${subject}\n\n${body}`;
    const copied = await copyToClipboard(fullCopyText);
    if (copied) {
      setStatus(`Текст и адрес ${FEEDBACK_TARGET_EMAIL} скопированы в буфер обмена.`);
    } else {
      setStatus(`Не удалось скопировать автоматически. Адрес: ${FEEDBACK_TARGET_EMAIL}`, true);
    }
  };

  modal.classList.add('open');
  modal.scrollTop = 0;

  if (!wasAlreadyOpen) {
    registerOverlayOpen(FEEDBACK_OVERLAY_KEY, hideFeedbackModalDom);
  }
}