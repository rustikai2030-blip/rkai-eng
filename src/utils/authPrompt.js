// src/utils/authPrompt.js
import { escapeHtml } from './security.js';

const AUTH_PROMPT_DISMISSED_KEY = 'rkai_auth_prompt_dismissed';
const AUTH_PROMPT_MODAL_ID = 'rkai-auth-prompt-modal';
const AUTH_PROMPT_STYLE_ID = 'rkai-auth-prompt-styles';
const DEFAULT_TRIGGER_ANSWER_COUNT = 3;

let sessionPromptShown = false;
let activePromptOnClose = null;

function isPromptPermanentlyDismissed() {
  try {
    return localStorage.getItem(AUTH_PROMPT_DISMISSED_KEY) === 'true';
  } catch (_) {
    return false;
  }
}

function setPromptPermanentlyDismissed(dismissed) {
  try {
    if (dismissed) {
      localStorage.setItem(AUTH_PROMPT_DISMISSED_KEY, 'true');
    } else {
      localStorage.removeItem(AUTH_PROMPT_DISMISSED_KEY);
    }
  } catch (_) {}
}

export function resetAuthPromptSessionState() {
  sessionPromptShown = false;
}

export function shouldTriggerAuthPrompt({
  user,
  isTestMode = false,
  answeredCount = 0,
  triggerCount = DEFAULT_TRIGGER_ANSWER_COUNT
} = {}) {
  if (user) return false;
  if (isTestMode) return false;
  if (sessionPromptShown) return false;
  if (isPromptPermanentlyDismissed()) return false;

  const safeAnswered = Math.max(0, Number(answeredCount) || 0);
  const safeThreshold = Math.max(1, Number(triggerCount) || DEFAULT_TRIGGER_ANSWER_COUNT);
  return safeAnswered >= safeThreshold;
}

function ensureAuthPromptStyles() {
  if (document.getElementById(AUTH_PROMPT_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = AUTH_PROMPT_STYLE_ID;
  style.textContent = `
    #${AUTH_PROMPT_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      width: 100%;
      min-height: 100dvh;
      background: rgba(15, 23, 42, 0.45);
      backdrop-filter: blur(3px);
      -webkit-backdrop-filter: blur(3px);
      z-index: 2600;
      padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
      box-sizing: border-box;
      align-items: center;
      justify-content: center;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    #${AUTH_PROMPT_MODAL_ID}.open {
      display: flex;
    }

    .ap-card {
      width: 100%;
      max-width: 420px;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 16px;
      padding: 20px;
      box-sizing: border-box;
      box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16);
      text-align: left;
    }

    .ap-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 10px;
    }

    .ap-title {
      margin: 0;
      font-size: 19px;
      font-weight: 800;
      line-height: 1.3;
      color: #0f172a;
    }

    .ap-close-btn {
      width: 32px;
      height: 32px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #0f172a;
      font-size: 15px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .ap-desc {
      margin: 0 0 14px 0;
      font-size: 14px;
      line-height: 1.5;
      color: #475569;
    }

    .ap-stats-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      color: #0369a1;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 14px;
    }

    .ap-remember-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #475569;
      margin-bottom: 16px;
      cursor: pointer;
      user-select: none;
    }

    .ap-remember-row input {
      width: 17px;
      height: 17px;
      accent-color: #0284c7;
      cursor: pointer;
      flex-shrink: 0;
    }

    .ap-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ap-primary-btn {
      width: 100%;
      padding: 12px 14px;
      border-radius: 10px;
      border: none;
      background: #0284c7;
      color: #ffffff;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      line-height: 1.25;
    }

    .ap-primary-btn:active {
      background: #0369a1;
    }

    .ap-secondary-btn {
      width: 100%;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #0f172a;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      line-height: 1.25;
    }
  `;
  document.head.appendChild(style);
}

function getOrCreateModalElement() {
  ensureAuthPromptStyles();
  let el = document.getElementById(AUTH_PROMPT_MODAL_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = AUTH_PROMPT_MODAL_ID;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'ap-modal-title');
    document.body.appendChild(el);
  }
  return el;
}

export function closeAuthPromptModal() {
  const modal = document.getElementById(AUTH_PROMPT_MODAL_ID);
  if (!modal) return;

  const checkbox = modal.querySelector('#ap-dont-show-again');
  if (checkbox && checkbox.checked) {
    setPromptPermanentlyDismissed(true);
  }

  modal.classList.remove('open');
  const cb = activePromptOnClose;
  activePromptOnClose = null;
  if (typeof cb === 'function') {
    cb();
  }
}

export function openAuthPromptModal({
  hasRegisteredBefore = false,
  correctCount = 0,
  answeredCount = 0,
  onConfirmAuth,
  onClose
} = {}) {
  sessionPromptShown = true;
  activePromptOnClose = typeof onClose === 'function' ? onClose : null;

  const modal = getOrCreateModalElement();
  const actionTitle = hasRegisteredBefore
    ? 'Войдите, чтобы сохранить прогресс'
    : 'Сохраните свои результаты';
  const primaryButtonText = hasRegisteredBefore
    ? 'Войти через Google'
    : 'Зарегистрироваться через Google';

  const safeCorrect = Math.max(0, Number(correctCount) || 0);
  const safeAnswered = Math.max(0, Number(answeredCount) || 0);

  modal.innerHTML = `
    <div class="ap-card">
      <div class="ap-header">
        <h3 id="ap-modal-title" class="ap-title">${escapeHtml(actionTitle)}</h3>
        <button type="button" id="ap-close-btn" class="ap-close-btn" aria-label="Закрыть">✕</button>
      </div>

      <div class="ap-stats-pill">
        <span>Отвечено вопросов: ${escapeHtml(safeAnswered)}</span>
        <span>·</span>
        <span>Верных: ${escapeHtml(safeCorrect)}</span>
      </div>

      <p class="ap-desc">
        Вы уже начали тренировку в гостевом режиме. Подключите аккаунт Google, чтобы не потерять прогресс, уровень и статистику при перезаходе или на другом устройстве.
      </p>

      <label class="ap-remember-row">
        <input type="checkbox" id="ap-dont-show-again" />
        <span>Больше не показывать это предложение</span>
      </label>

      <div class="ap-actions">
        <button type="button" id="ap-confirm-btn" class="ap-primary-btn">${escapeHtml(primaryButtonText)}</button>
        <button type="button" id="ap-continue-guest-btn" class="ap-secondary-btn">Продолжить без входа</button>
      </div>
    </div>
  `;

  modal.classList.add('open');

  const closeBtn = modal.querySelector('#ap-close-btn');
  const continueGuestBtn = modal.querySelector('#ap-continue-guest-btn');
  const confirmBtn = modal.querySelector('#ap-confirm-btn');

  if (closeBtn) {
    closeBtn.onclick = () => closeAuthPromptModal();
  }
  if (continueGuestBtn) {
    continueGuestBtn.onclick = () => closeAuthPromptModal();
  }
  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      const checkbox = modal.querySelector('#ap-dont-show-again');
      if (checkbox && checkbox.checked) {
        setPromptPermanentlyDismissed(true);
      }
      modal.classList.remove('open');
      activePromptOnClose = null;
      if (typeof onConfirmAuth === 'function') {
        await onConfirmAuth();
      }
    };
  }
}