// src/components/authModal.js
import { escapeHtml, escapeAttr } from '../utils/security.js';
import { readRememberedLogin } from '../auth/usernameAuth.js';
import { trackFunnelStep } from '../utils/funnelTracker.js';

const AUTH_MODAL_ID = 'rkai-auth-modal';
const AUTH_STYLE_ID = 'rkai-auth-modal-styles';

function ensureStyles() {
  if (document.getElementById(AUTH_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = AUTH_STYLE_ID;
  style.textContent = `
    #${AUTH_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 2700;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(3px);
      align-items: center;
      justify-content: center;
      padding: max(14px, env(safe-area-inset-top)) 14px max(14px, env(safe-area-inset-bottom));
      box-sizing: border-box;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #${AUTH_MODAL_ID}.open { display: flex; }
    .am-card {
      width: 100%;
      max-width: 400px;
      background: #ffffff;
      color: #0f172a;
      border-radius: 16px;
      padding: 20px;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
      box-sizing: border-box;
      text-align: left;
    }
    .am-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
    .am-title { margin: 0; font-size: 19px; font-weight: 800; }
    .am-close { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 999px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; }
    .am-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #e2e8f0; padding: 4px; border-radius: 10px; margin-bottom: 14px; }
    .am-tab { border: none; background: transparent; padding: 8px; border-radius: 8px; font-weight: 700; cursor: pointer; color: #475569; }
    .am-tab.active { background: #0284c7; color: #fff; }
    .am-field { margin-bottom: 12px; }
    .am-label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 5px; color: #334155; }
    .am-input { width: 100%; padding: 11px 12px; border: 1.5px solid #cbd5e1; border-radius: 10px; font-size: 15px; box-sizing: border-box; }
    .am-check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #475569; margin-bottom: 14px; cursor: pointer; }
    .am-error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 10px; padding: 9px 12px; font-size: 13px; margin-bottom: 12px; display: none; }
    .am-btn { width: 100%; padding: 12px; border-radius: 10px; font-size: 15px; font-weight: 700; cursor: pointer; border: none; }
    .am-btn-primary { background: #0284c7; color: #fff; margin-bottom: 8px; }
    .am-btn-google { background: #f8fafc; color: #0f172a; border: 1.5px solid #cbd5e1; }
    .am-hint { font-size: 12px; color: #64748b; margin-top: 4px; }
  `;
  document.head.appendChild(style);
}

export function closeAuthModal({ cancelled = false } = {}) {
  const modal = document.getElementById(AUTH_MODAL_ID);
  if (modal && modal.classList.contains('open')) {
    modal.classList.remove('open');
    if (cancelled) {
      trackFunnelStep('auth_modal_cancelled', { oncePerSession: false });
    }
  }
}

export function openAuthModal({
  initialMode = 'login',
  onSubmitCredentials,
  onGoogleAuth
} = {}) {
  ensureStyles();
  let modal = document.getElementById(AUTH_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = AUTH_MODAL_ID;
    document.body.appendChild(modal);
  }

  let mode = initialMode === 'register' ? 'register' : 'login';
  const rememberedLogin = readRememberedLogin();

  trackFunnelStep('auth_modal_opened', {
    oncePerSession: false,
    meta: { dedupeSuffix: mode }
  });

  const render = () => {
    modal.innerHTML = `
      <div class="am-card" role="dialog" aria-modal="true">
        <div class="am-top">
          <h3 class="am-title">${mode === 'register' ? 'Регистрация' : 'Вход в аккаунт'}</h3>
          <button type="button" class="am-close" id="am-close-btn" aria-label="Закрыть">✕</button>
        </div>

        <div class="am-tabs">
          <button type="button" class="am-tab ${mode === 'login' ? 'active' : ''}" data-mode="login">Вход</button>
          <button type="button" class="am-tab ${mode === 'register' ? 'active' : ''}" data-mode="register">Регистрация</button>
        </div>

        <div class="am-error" id="am-error-box"></div>

        <form id="am-form">
          <div class="am-field">
            <label class="am-label" for="am-login">Логин</label>
            <input class="am-input" id="am-login" type="text" autocomplete="username" value="${escapeAttr(rememberedLogin)}" placeholder="например, rusti_2026" required />
            <div class="am-hint">3–24 символа: латиница, цифры, точка, _ или -</div>
          </div>

          <div class="am-field">
            <label class="am-label" for="am-password">Пароль</label>
            <input class="am-input" id="am-password" type="password" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" placeholder="Минимум 6 символов" required />
          </div>

          <label class="am-check">
            <input type="checkbox" id="am-remember" checked />
            <span>Запомнить логин на этом устройстве</span>
          </label>

          <button type="submit" class="am-btn am-btn-primary" id="am-submit-btn">
            ${mode === 'register' ? 'Создать аккаунт' : 'Войти'}
          </button>
        </form>

        <button type="button" class="am-btn am-btn-google" id="am-google-btn">
          Продолжить через Google
        </button>
      </div>
    `;

    modal.classList.add('open');

    modal.querySelector('#am-close-btn').onclick = () => closeAuthModal({ cancelled: true });
    modal.querySelectorAll('.am-tab').forEach((tab) => {
      tab.onclick = () => {
        mode = tab.getAttribute('data-mode');
        render();
      };
    });

    const errorBox = modal.querySelector('#am-error-box');
    const showError = (msg) => {
      errorBox.textContent = String(msg || 'Ошибка авторизации');
      errorBox.style.display = 'block';
    };

    modal.querySelector('#am-form').onsubmit = async (e) => {
      e.preventDefault();
      errorBox.style.display = 'none';
      const submitBtn = modal.querySelector('#am-submit-btn');
      const loginVal = modal.querySelector('#am-login').value;
      const passwordVal = modal.querySelector('#am-password').value;
      const rememberLogin = modal.querySelector('#am-remember').checked;

      trackFunnelStep('auth_method_selected', {
        oncePerSession: false,
        meta: { method: mode === 'register' ? 'password_register' : 'password_login' }
      });

      submitBtn.disabled = true;
      try {
        if (typeof onSubmitCredentials === 'function') {
          await onSubmitCredentials({
            mode,
            login: loginVal,
            password: passwordVal,
            rememberLogin
          });
        }
        trackFunnelStep('auth_success', {
          oncePerSession: true,
          meta: { method: mode === 'register' ? 'password_register' : 'password_login' }
        });
        closeAuthModal({ cancelled: false });
      } catch (err) {
        trackFunnelStep('auth_submit_error', {
          oncePerSession: false,
          meta: { method: mode === 'register' ? 'password_register' : 'password_login' }
        });
        showError(escapeHtml(err?.message || 'Ошибка авторизации'));
      } finally {
        submitBtn.disabled = false;
      }
    };

    modal.querySelector('#am-google-btn').onclick = async () => {
      errorBox.style.display = 'none';
      const googleBtn = modal.querySelector('#am-google-btn');

      trackFunnelStep('auth_method_selected', {
        oncePerSession: false,
        meta: { method: 'google' }
      });

      googleBtn.disabled = true;
      try {
        if (typeof onGoogleAuth === 'function') {
          await onGoogleAuth();
        }
        trackFunnelStep('auth_success', {
          oncePerSession: true,
          meta: { method: 'google' }
        });
        closeAuthModal({ cancelled: false });
      } catch (err) {
        trackFunnelStep('auth_submit_error', {
          oncePerSession: false,
          meta: { method: 'google' }
        });
        showError(escapeHtml(err?.message || 'Ошибка входа через Google'));
      } finally {
        googleBtn.disabled = false;
      }
    };
  };

  render();
}