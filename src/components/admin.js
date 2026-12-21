// src/components/admin.js
import { collection, getDocs, doc, getDoc, updateDoc, deleteDoc, query, orderBy } from "firebase/firestore";
import { db, auth } from "../firebase.js";
import { DEFAULT_GAME_CONFIG, gameConfig, saveGameSettings, getTestSettingsForLevel } from "../config/gameConfig.js";
import { getRegisteredLevelNumbers, ensureAllLevelsLoaded, getLevelConfig } from "../levels/registry.js";
import { getWrongPhrases, saveWrongPhrases, initialWrongPhrases } from "../data/wrongPhrases.js";
import { resetUserStatsAndCounters } from "../utils/statsTracker.js";
import {
  computeAdminAnalytics,
  computeFunnelReport,
  renderAnalyticsChart,
  formatUserMetricsSummary
} from "../utils/adminStats.js";
import {
  getLocalAppliedVersion,
  triggerForceAppUpdateForAllUsers,
  performHardPwaRefresh
} from "../utils/appUpdate.js";
import { escapeHtml, escapeAttr, sanitizePlainText } from "../utils/security.js";
import { registerOverlayOpen, closeOverlayByUi, isOverlayOpen } from "../utils/overlayStack.js";

const ADMIN_MODAL_ID = 'admin-modal';
const ADMIN_OVERLAY_KEY = 'admin-modal';
const ADMIN_PROFILE_OVERLAY_KEY = 'admin-user-profile';

let allUsers = [];
let currentActiveTab = 'users';
let currentFunnelDays = 14;
let currentOnCloseCallback = null;
let activeProfileUid = null;

function ensureAdminModalElement() {
  let adminModal = document.getElementById(ADMIN_MODAL_ID);
  if (!adminModal) {
    adminModal = document.createElement('div');
    adminModal.id = ADMIN_MODAL_ID;
    adminModal.style.cssText = [
      'display: none',
      'position: fixed',
      'top: 0',
      'left: 0',
      'width: 100%',
      'height: 100%',
      'background: #f8fafc',
      'color: #1e293b',
      'padding: 15px',
      'box-sizing: border-box',
      'overflow-y: auto',
      'text-align: left',
      'z-index: 2000',
      'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    ].join('; ');
    document.body.appendChild(adminModal);
  }
  return adminModal;
}

function hideAdminModalDom() {
  activeProfileUid = null;
  const modal = document.getElementById(ADMIN_MODAL_ID);
  if (modal) {
    modal.style.display = 'none';
    modal.scrollTop = 0;
  }
  const onClose = currentOnCloseCallback;
  currentOnCloseCallback = null;
  if (typeof onClose === 'function') {
    onClose();
  }
}

function handleProfileBackToList() {
  if (!activeProfileUid && !isOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY)) return;
  activeProfileUid = null;
  renderAdminMainView();
}

export function isAdminModalOpen() {
  const modal = document.getElementById(ADMIN_MODAL_ID);
  const visible = Boolean(modal && modal.style.display !== 'none' && modal.style.display !== '');
  return visible || isOverlayOpen(ADMIN_OVERLAY_KEY) || isOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY);
}

export function closeAdminModal() {
  const hasProfileStep = isOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY);
  const hasAdminStep = isOverlayOpen(ADMIN_OVERLAY_KEY);

  if (!hasProfileStep && !hasAdminStep) {
    hideAdminModalDom();
    return;
  }

  activeProfileUid = null;

  if (hasProfileStep && hasAdminStep) {
    closeOverlayByUi(ADMIN_PROFILE_OVERLAY_KEY, null);
    closeOverlayByUi(ADMIN_OVERLAY_KEY, hideAdminModalDom);
    return;
  }

  if (hasProfileStep) {
    closeOverlayByUi(ADMIN_PROFILE_OVERLAY_KEY, hideAdminModalDom);
    return;
  }

  closeOverlayByUi(ADMIN_OVERLAY_KEY, hideAdminModalDom);
}

export function closeUserProfileToList() {
  activeProfileUid = null;
  if (isOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY)) {
    closeOverlayByUi(ADMIN_PROFILE_OVERLAY_KEY, renderAdminMainView);
  } else {
    renderAdminMainView();
  }
}

export async function openAdminPanel({ onClose } = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    alert("Доступ запрещен. Требуется авторизация.");
    return;
  }

  try {
    const userDocRef = doc(db, "users", currentUser.uid);
    const docSnap = await getDoc(userDocRef);
    if (!docSnap.exists() || !docSnap.data().isAdmin) {
      alert("У вас нет прав администратора для доступа к этой панели.");
      return;
    }
  } catch (err) {
    console.error("Ошибка проверки прав администратора:", err);
    alert("Ошибка проверки прав доступа.");
    return;
  }

  if (typeof onClose === 'function') {
    currentOnCloseCallback = onClose;
  }

  activeProfileUid = null;
  const adminModal = ensureAdminModalElement();
  const wasAlreadyOpen = isOverlayOpen(ADMIN_OVERLAY_KEY);
  adminModal.style.display = 'block';

  if (!wasAlreadyOpen) {
    registerOverlayOpen(ADMIN_OVERLAY_KEY, hideAdminModalDom);
  }

  renderAdminMainView();
}

function getTabButtonStyle(tabName) {
  const active = currentActiveTab === tabName;
  return [
    'flex: 1 1 calc(50% - 4px)',
    'min-width: 120px',
    'padding: 10px 8px',
    'border-radius: 14px',
    'border: none',
    'font-size: 13px',
    'font-weight: 600',
    'cursor: pointer',
    `background: ${active ? '#38bdf8' : '#cbd5e1'}`,
    `color: ${active ? '#ffffff' : '#475569'}`
  ].join('; ');
}

function renderAdminMainView() {
  activeProfileUid = null;
  const modal = ensureAdminModalElement();
  modal.style.display = 'block';

  modal.innerHTML = `
    <div style="max-width: 480px; margin: 0 auto; background: #ffffff; min-height: 100%; padding: 10px;">
      
      <div style="display: flex; justify-content: flex-end; align-items: center; padding: 10px 0 15px 0;">
        <button type="button" id="admin-exit-red-btn" style="background: #ef4444; color: #ffffff; border: none; padding: 10px 22px; border-radius: 20px; font-size: 15px; font-weight: 700; cursor: pointer;">Выйти</button>
      </div>

      <div style="margin-bottom: 20px;">
        <h1 style="font-size: 26px; font-weight: 700; margin: 0; color: #0f172a;">Админ-панель</h1>
      </div>

      <div style="display: flex; gap: 6px; margin-bottom: 20px; flex-wrap: wrap;">
        <button type="button" class="admin-tab-btn" data-tab="users" style="${getTabButtonStyle('users')}">Пользователи</button>
        <button type="button" class="admin-tab-btn" data-tab="phrases" style="${getTabButtonStyle('phrases')}">Фразы</button>
        <button type="button" class="admin-tab-btn" data-tab="analytics" style="${getTabButtonStyle('analytics')}">Аналитика</button>
        <button type="button" class="admin-tab-btn" data-tab="level-tests" style="${getTabButtonStyle('level-tests')}">Тесты по уровням</button>
        <button type="button" class="admin-tab-btn" data-tab="settings" style="${getTabButtonStyle('settings')}">Настройки</button>
      </div>

      <div id="admin-tab-content"></div>

    </div>
  `;

  const exitBtn = modal.querySelector('#admin-exit-red-btn');
  if (exitBtn) {
    exitBtn.onclick = closeAdminModal;
  }

  modal.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.onclick = (e) => {
      currentActiveTab = e.currentTarget.getAttribute('data-tab');
      renderAdminMainView();
    };
  });

  if (currentActiveTab === 'users') {
    renderUsersTab();
  } else if (currentActiveTab === 'phrases') {
    renderPhrasesTab();
  } else if (currentActiveTab === 'analytics') {
    renderAnalyticsTab();
  } else if (currentActiveTab === 'level-tests') {
    renderLevelTestsTab();
  } else {
    renderSettingsTab();
  }
}

function renderPhrasesTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;

  const phrases = getWrongPhrases();

  let html = `
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 15px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
        <h3 style="font-size: 18px; font-weight: 700; color: #0f172a; margin: 0;">Управление фразами</h3>
        <button type="button" id="reset-phrases-default" style="background: #f59e0b; color: #fff; border: none; padding: 6px 12px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;">Сбросить по умолч.</button>
      </div>
      <p style="font-size: 13px; color: #64748b; margin-bottom: 15px;">Здесь вы можете добавлять или удалять фразы для каждого уровня ошибок.</p>
  `;

  for (let lvl = 1; lvl <= 5; lvl++) {
    const list = phrases[lvl] || [];
    html += `
      <div style="margin-bottom: 20px; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px;">
        <h4 style="font-size: 15px; font-weight: 700; color: #1e293b; margin: 0 0 10px 0;">Уровень ${lvl} (${list.length} выраж.)</h4>
        
        <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;" id="phrase-list-lvl-${lvl}">
    `;

    list.forEach((phrase, index) => {
      html += `
        <div style="display: flex; gap: 8px; align-items: center;">
          <input type="text" data-level="${lvl}" data-index="${index}" class="phrase-input-item" value="${escapeAttr(phrase)}" style="flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 14px;" />
          <button type="button" data-level="${lvl}" data-index="${index}" class="delete-phrase-btn" style="background: #ef4444; color: #fff; border: none; padding: 8px 12px; border-radius: 8px; font-size: 13px; cursor: pointer;">✕</button>
        </div>
      `;
    });

    html += `
        </div>
        <div style="display: flex; gap: 8px;">
          <input type="text" id="new-phrase-lvl-${lvl}" placeholder="Новое выражение..." style="flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #38bdf8; font-size: 14px;" />
          <button type="button" data-level="${lvl}" class="add-phrase-btn" style="background: #22c55e; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">Добавить</button>
        </div>
      </div>
    `;
  }

  html += `</div>`;
  contentContainer.innerHTML = html;

  contentContainer.querySelectorAll('.delete-phrase-btn').forEach(btn => {
    btn.onclick = () => {
      const lvl = btn.getAttribute('data-level');
      const idx = parseInt(btn.getAttribute('data-index'), 10);
      if (!Array.isArray(phrases[lvl]) || idx < 0 || idx >= phrases[lvl].length) return;
      phrases[lvl].splice(idx, 1);
      saveWrongPhrases(phrases);
      renderPhrasesTab();
    };
  });

  contentContainer.querySelectorAll('.add-phrase-btn').forEach(btn => {
    btn.onclick = () => {
      const lvl = btn.getAttribute('data-level');
      const input = document.getElementById(`new-phrase-lvl-${lvl}`);
      const val = sanitizePlainText(input.value, 200).trim();
      if (val) {
        if (!Array.isArray(phrases[lvl])) phrases[lvl] = [];
        phrases[lvl].push(val);
        saveWrongPhrases(phrases);
        renderPhrasesTab();
      }
    };
  });

  contentContainer.querySelectorAll('.phrase-input-item').forEach(input => {
    input.onchange = () => {
      const lvl = input.getAttribute('data-level');
      const idx = parseInt(input.getAttribute('data-index'), 10);
      const val = sanitizePlainText(input.value, 200).trim();
      if (val && Array.isArray(phrases[lvl]) && idx >= 0 && idx < phrases[lvl].length) {
        phrases[lvl][idx] = val;
        saveWrongPhrases(phrases);
      }
    };
  });

  const resetBtn = contentContainer.querySelector('#reset-phrases-default');
  if (resetBtn) {
    resetBtn.onclick = () => {
      if (confirm("Сбросить все фразы к стандартным значениям?")) {
        saveWrongPhrases(initialWrongPhrases);
        renderPhrasesTab();
      }
    };
  }
}

async function renderLevelTestsTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;

  contentContainer.innerHTML = `
    <p style="text-align: center; color: #64748b; padding: 20px 0;">Загрузка списка уровней...</p>
  `;

  try {
    await ensureAllLevelsLoaded();
  } catch (_) {}

  if (!document.getElementById('admin-tab-content') || currentActiveTab !== 'level-tests') {
    return;
  }

  const levelNumbers = getRegisteredLevelNumbers();

  const cardsHtml = levelNumbers.map((lvl) => {
    const levelCfg = getLevelConfig(lvl);
    const levelTitle = levelCfg?.title || `Уровень ${lvl}`;
    const testCfg = getTestSettingsForLevel(lvl, gameConfig);

    return `
      <div class="level-test-card" data-level="${lvl}" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 14px; margin-bottom: 12px; box-sizing: border-box;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
          <div style="font-size: 16px; font-weight: 700; color: #0f172a;">${escapeHtml(levelTitle)}</div>
          <button type="button" class="reset-level-test-btn" data-level="${lvl}" style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; padding: 5px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;">
            По общим (${escapeHtml(gameConfig.testQuestionCount)} / ${escapeHtml(gameConfig.testTimeSeconds)}с)
          </button>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
          <div>
            <label for="lvl-test-q-${lvl}" style="display: block; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 6px;">
              Вопросов в тесте:
            </label>
            <input
              type="number"
              id="lvl-test-q-${lvl}"
              class="lvl-test-q-input"
              data-level="${lvl}"
              value="${escapeAttr(testCfg.questionCount)}"
              min="1"
              max="200"
              style="width: 100%; padding: 10px 12px; border-radius: 10px; border: 2px solid #cbd5e1; font-size: 15px; box-sizing: border-box; outline: none;"
            />
          </div>

          <div>
            <label for="lvl-test-t-${lvl}" style="display: block; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 6px;">
              Время теста (сек):
            </label>
            <input
              type="number"
              id="lvl-test-t-${lvl}"
              class="lvl-test-t-input"
              data-level="${lvl}"
              value="${escapeAttr(testCfg.timeSeconds)}"
              min="10"
              max="3600"
              style="width: 100%; padding: 10px 12px; border-radius: 10px; border: 2px solid #cbd5e1; font-size: 15px; box-sizing: border-box; outline: none;"
            />
          </div>
        </div>
      </div>
    `;
  }).join('');

  contentContainer.innerHTML = `
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px;">
      <h3 style="font-size: 18px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">Тесты по уровням</h3>
      <p style="font-size: 13px; color: #475569; margin: 0 0 14px 0; line-height: 1.45;">
        Настройте количество вопросов и время прохождения теста для каждого уровня отдельно. Общие значения по умолчанию сейчас: <b>${escapeHtml(gameConfig.testQuestionCount)} вопр.</b> и <b>${escapeHtml(gameConfig.testTimeSeconds)} сек.</b>
      </p>

      <div id="level-tests-list">
        ${cardsHtml}
      </div>

      <button type="button" id="save-level-tests-btn" style="width: 100%; background: #22c55e; color: #ffffff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer; margin-top: 6px;">
        Сохранить настройки уровней
      </button>
    </div>
  `;

  contentContainer.querySelectorAll('.reset-level-test-btn').forEach((btn) => {
    btn.onclick = () => {
      const lvl = btn.getAttribute('data-level');
      const qInput = document.getElementById(`lvl-test-q-${lvl}`);
      const tInput = document.getElementById(`lvl-test-t-${lvl}`);
      if (qInput) qInput.value = String(gameConfig.testQuestionCount);
      if (tInput) tInput.value = String(gameConfig.testTimeSeconds);
    };
  });

  const saveBtn = contentContainer.querySelector('#save-level-tests-btn');
  if (saveBtn) {
    saveBtn.onclick = async () => {
      const nextLevelMap = {};

      for (const lvl of levelNumbers) {
        const qInput = document.getElementById(`lvl-test-q-${lvl}`);
        const tInput = document.getElementById(`lvl-test-t-${lvl}`);
        const qVal = parseInt(qInput?.value, 10);
        const tVal = parseInt(tInput?.value, 10);

        if (isNaN(qVal) || qVal < 1 || qVal > 200) {
          alert(`Уровень ${lvl}: укажите корректное количество вопросов (от 1 до 200).`);
          return;
        }
        if (isNaN(tVal) || tVal < 10 || tVal > 3600) {
          alert(`Уровень ${lvl}: укажите корректное время теста в секундах (от 10 до 3600).`);
          return;
        }

        nextLevelMap[String(lvl)] = {
          questionCount: qVal,
          timeSeconds: tVal
        };
      }

      try {
        await saveGameSettings({
          levelTestSettings: nextLevelMap
        });
        alert("Настройки тестов по уровням успешно сохранены!");
      } catch (err) {
        alert("Ошибка сохранения: " + (err?.message || err));
      }
    };
  }
}

async function renderSettingsTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;

  const activeVer = getLocalAppliedVersion();
  const baseStyleVal = Number.isFinite(Number(gameConfig.baseStyleLevel))
    ? Number(gameConfig.baseStyleLevel)
    : DEFAULT_GAME_CONFIG.baseStyleLevel;

  contentContainer.innerHTML = `
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 16px;">
      <h3 style="font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 0; margin-bottom: 8px;">Обновление PWA на устройствах</h3>
      <p style="font-size: 13px; color: #475569; margin: 0 0 12px 0; line-height: 1.45;">
        Текущая версия сборки на этом устройстве: <b>v${escapeHtml(activeVer)}</b>.<br>
        Нажмите кнопку после публикации нового релиза, чтобы сбросить кэши и принудительно обновить файлы у пользователей.
      </p>
      <button type="button" id="force-update-all-btn" style="width: 100%; background: #0284c7; color: #ffffff; border: none; padding: 13px; border-radius: 25px; font-size: 15px; font-weight: 700; cursor: pointer;">
        🔄 Обновить приложение у всех пользователей
      </button>
    </div>

    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px;">
      <h3 style="font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 0; margin-bottom: 10px;">Игровые настройки</h3>

      <div style="margin-bottom: 15px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Стартовый уровень стиля (по умолчанию 10):</label>
        <input type="number" id="setting-base-style-input" value="${escapeAttr(baseStyleVal)}" min="0" max="100" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>
      
      <div style="margin-bottom: 15px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Шаг ответов для смены уровня стиля:</label>
        <input type="number" id="setting-style-step-input" value="${escapeAttr(gameConfig.stepPerStyleLevel)}" min="1" max="100" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>

      <div style="margin-bottom: 15px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Шаг ответов для появления элементов интерфейса:</label>
        <input type="number" id="setting-element-step-input" value="${escapeAttr(gameConfig.stepPerElementLevel)}" min="1" max="100" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>

      <div style="margin-bottom: 15px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Количество вопросов в тесте (по умолчанию):</label>
        <input type="number" id="setting-test-q-count" value="${escapeAttr(gameConfig.testQuestionCount)}" min="1" max="200" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>

      <div style="margin-bottom: 15px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Время теста по умолчанию (в секундах):</label>
        <input type="number" id="setting-test-time" value="${escapeAttr(gameConfig.testTimeSeconds)}" min="10" max="3600" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>

      <div style="margin-bottom: 20px;">
        <label style="display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 8px;">Порог отсечения пауз для готовности (в секундах):</label>
        <input type="number" id="setting-pause-threshold-sec" value="${escapeAttr(gameConfig.readinessPauseThresholdSeconds)}" min="5" max="600" style="width: 100%; padding: 12px 15px; border-radius: 12px; border: 2px solid #cbd5e1; font-size: 16px; box-sizing: border-box; outline: none;" />
      </div>

      <button type="button" id="save-settings-btn" style="width: 100%; background: #22c55e; color: #ffffff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer;">Сохранить настройки</button>
    </div>
  `;

  const forceUpdateBtn = contentContainer.querySelector('#force-update-all-btn');
  if (forceUpdateBtn) {
    forceUpdateBtn.onclick = async () => {
      if (!confirm("Выпустить новое принудительное обновление для всех пользователей и очистить кэш?")) {
        return;
      }
      try {
        const nextVersion = await triggerForceAppUpdateForAllUsers();
        alert(`Выпущена версия v${nextVersion}. Сейчас устройство обновит кэш и перезагрузится.`);
        await performHardPwaRefresh(nextVersion);
      } catch (err) {
        alert("Ошибка запуска обновления: " + (err?.message || err));
      }
    };
  }

  const saveSettingsBtn = contentContainer.querySelector('#save-settings-btn');
  if (saveSettingsBtn) {
    saveSettingsBtn.onclick = async () => {
      const baseStyleValInput = parseInt(document.getElementById('setting-base-style-input').value, 10);
      const styleVal = parseInt(document.getElementById('setting-style-step-input').value, 10);
      const elementVal = parseInt(document.getElementById('setting-element-step-input').value, 10);
      const testQCountVal = parseInt(document.getElementById('setting-test-q-count').value, 10);
      const testTimeVal = parseInt(document.getElementById('setting-test-time').value, 10);
      const pauseThresholdVal = parseInt(document.getElementById('setting-pause-threshold-sec').value, 10);

      if (
        isNaN(baseStyleValInput) || baseStyleValInput < 0 || baseStyleValInput > 100 ||
        isNaN(styleVal) || styleVal < 1 ||
        isNaN(elementVal) || elementVal < 1 ||
        isNaN(testQCountVal) || testQCountVal < 1 ||
        isNaN(testTimeVal) || testTimeVal < 10 ||
        isNaN(pauseThresholdVal) || pauseThresholdVal < 5
      ) {
        alert("Введите корректные числовые значения (стартовый уровень стиля — 0..100, порог паузы — от 5 сек).");
        return;
      }

      try {
        await saveGameSettings({
          baseStyleLevel: baseStyleValInput,
          stepPerStyleLevel: styleVal,
          stepPerElementLevel: elementVal,
          testQuestionCount: testQCountVal,
          testTimeSeconds: testTimeVal,
          readinessPauseThresholdSeconds: pauseThresholdVal
        });

        alert("Настройки успешно сохранены!");
      } catch (err) {
        alert("Ошибка сохранения: " + (err?.message || err));
      }
    };
  }
}

async function renderUsersTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;

  contentContainer.innerHTML = `
    <div style="margin-bottom: 20px;">
      <input type="text" id="admin-user-search" placeholder="Поиск по Email или UID..." style="width: 100%; padding: 14px 18px; border-radius: 12px; border: 2px solid #0f172a; font-size: 15px; box-sizing: border-box; outline: none;" />
    </div>
    <div id="admin-users-container">
      <p style="text-align: center; color: #64748b;">Загрузка списка пользователей...</p>
    </div>
  `;

  const searchInput = contentContainer.querySelector('#admin-user-search');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      filterAndRenderUsers(e.target.value);
    });
  }

  try {
    const usersQuery = query(collection(db, "users"), orderBy("lastLogin", "desc"));
    const querySnapshot = await getDocs(usersQuery);

    allUsers = [];
    querySnapshot.forEach((docSnap) => {
      allUsers.push({ id: docSnap.id, ...docSnap.data() });
    });

    filterAndRenderUsers('');
  } catch (error) {
    console.error("Ошибка при загрузке пользователей:", error);
    const container = document.getElementById('admin-users-container');
    if (container) {
      container.innerHTML = `<p style="color: #ef4444; text-align: center;">Ошибка загрузки: ${escapeHtml(error?.message || error)}</p>`;
    }
  }
}

function filterAndRenderUsers(searchTerm) {
  const container = document.getElementById('admin-users-container');
  if (!container) return;

  const term = String(searchTerm || '').toLowerCase().trim();
  const filtered = allUsers.filter(u =>
    (u.email && String(u.email).toLowerCase().includes(term)) ||
    (u.uid && String(u.uid).toLowerCase().includes(term))
  );

  let html = `<h3 style="font-size: 18px; font-weight: 700; color: #1e293b; margin-bottom: 12px;">Список пользователей (${filtered.length})</h3>`;

  if (filtered.length === 0) {
    html += `<p style="color: #94a3b8; text-align: center; margin-top: 20px;">Пользователи не найдены.</p>`;
    container.innerHTML = html;
    return;
  }

  html += `<div style="display: flex; flex-direction: column; gap: 10px;">`;

  filtered.forEach((user) => {
    const m = formatUserMetricsSummary(user);
    const statusText = user.isAdmin ? 'Администратор' : 'Активен';
    const uidVal = String(user.uid || user.id || '');

    html += `
      <div class="user-card-item" data-uid="${escapeAttr(uidVal)}" style="border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #ffffff; cursor: pointer; transition: all 0.2s ease;">
        <div style="font-weight: 700; font-size: 16px; color: #0f172a; word-break: break-all;">${escapeHtml(user.email || 'Без email')}</div>
        <div style="font-size: 12px; color: #94a3b8; margin: 4px 0;">UID: ${escapeHtml(uidVal)}</div>
        <div style="font-size: 13px; color: #0284c7; font-weight: 600; margin: 4px 0;">
          Ур. ${escapeHtml(m.level)} · Верно: ${escapeHtml(m.correct)} (${escapeHtml(m.accuracyPercent)}%) · Время: ${escapeHtml(m.timeFormatted)}
        </div>
        <div style="font-size: 12px; color: #64748b;">Активность: ${escapeHtml(m.lastActiveFormatted)} | ${escapeHtml(statusText)}</div>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;

  container.querySelectorAll('.user-card-item').forEach(card => {
    card.addEventListener('click', () => {
      const uid = card.getAttribute('data-uid');
      if (uid) openUserProfileView(uid);
    });
  });
}

async function openUserProfileView(uid, { isRefresh = false } = {}) {
  const modal = ensureAdminModalElement();
  activeProfileUid = uid;
  modal.scrollTop = 0;

  if (!isRefresh && isOverlayOpen(ADMIN_OVERLAY_KEY)) {
    registerOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY, handleProfileBackToList);
  }

  modal.innerHTML = `
    <div style="max-width: 480px; margin: 0 auto; background: #ffffff; min-height: 100%; padding: 10px;">
      
      <div style="display: flex; justify-content: flex-end; align-items: center; padding: 10px 0 15px 0;">
        <button type="button" id="admin-exit-red-btn-2" style="background: #ef4444; color: #ffffff; border: none; padding: 10px 22px; border-radius: 20px; font-size: 15px; font-weight: 700; cursor: pointer;">Выйти</button>
      </div>

      <div style="margin: 10px 0 20px 0;">
        <button type="button" id="back-to-users-list" style="background: #22c55e; color: #ffffff; border: none; padding: 12px 24px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer;">← Назад к списку</button>
      </div>

      <div style="margin-bottom: 20px;">
        <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 5px 0; color: #0f172a;">Профиль:</h2>
        <div style="font-size: 15px; color: #334155; word-break: break-all; font-weight: 600;">${escapeHtml(uid)}</div>
      </div>

      <div id="user-details-card" style="background: #f8fafc; border-radius: 16px; border: 1px solid #f1f5f9; padding: 18px; margin-bottom: 20px;">
        <p style="text-align: center; color: #64748b;">Загрузка профиля...</p>
      </div>

      <div style="margin-top: 20px;">
        <h4 style="font-size: 14px; color: #64748b; margin-bottom: 8px;">Данные Firestore (JSON):</h4>
        <pre id="json-debug-view" style="background: #f1f5f9; padding: 14px; border-radius: 12px; font-size: 12px; color: #334155; overflow-x: auto; white-space: pre-wrap; font-family: monospace;"></pre>
      </div>

    </div>
  `;

  const exitBtn2 = modal.querySelector('#admin-exit-red-btn-2');
  if (exitBtn2) {
    exitBtn2.onclick = closeAdminModal;
  }

  const backBtn = modal.querySelector('#back-to-users-list');
  if (backBtn) {
    backBtn.onclick = closeUserProfileToList;
  }

  try {
    const userDocRef = doc(db, "users", uid);
    const docSnap = await getDoc(userDocRef);

    if (activeProfileUid !== uid) return;

    if (!docSnap.exists()) {
      document.getElementById('user-details-card').innerHTML = `<p style="color: #ef4444;">Пользователь не найден.</p>`;
      return;
    }

    const userData = docSnap.data();
    const isAdmin = !!userData.isAdmin;
    const m = formatUserMetricsSummary(userData);

    const catErrorsHtml = m.categoryErrors.length > 0
      ? m.categoryErrors.map(c => `<span style="display: inline-block; background: #fee2e2; color: #991b1b; padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 600;">${escapeHtml(c.label)}: ${escapeHtml(c.count)}</span>`).join(' ')
      : `<span style="font-size: 12px; color: #64748b;">Нет зафиксированных ошибок по категориям</span>`;

    document.getElementById('user-details-card').innerHTML = `
      <div style="font-size: 16px; font-weight: 600; color: #1e293b; margin-bottom: 12px;">
        Статус: <span style="color: ${isAdmin ? '#16a34a' : '#475569'};">${isAdmin ? 'Администратор' : 'Обычный пользователь'}</span>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; font-size: 13px; color: #334155;">
        <div><b>Уровень:</b> ${escapeHtml(m.level)}</div>
        <div><b>Точность:</b> ${escapeHtml(m.accuracyPercent)}%</div>
        <div><b>Верно:</b> ${escapeHtml(m.correct)}</div>
        <div><b>Ошибок:</b> ${escapeHtml(m.incorrect)}</div>
        <div><b>Время:</b> ${escapeHtml(m.timeFormatted)}</div>
        <div><b>Регистрация:</b> ${escapeHtml(m.regDateFormatted)}</div>
      </div>

      <div style="margin-bottom: 16px; padding-top: 10px; border-top: 1px solid #e2e8f0;">
        <div style="font-size: 12px; font-weight: 700; color: #475569; margin-bottom: 6px;">Ошибки по типам заданий:</div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">${catErrorsHtml}</div>
        <div style="font-size: 12px; color: #64748b;">Направления ошибок: Рус→Англ (${escapeHtml(m.ruEnErrors)}), Англ→Рус (${escapeHtml(m.enRuErrors)})</div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 12px;">
        <button type="button" id="toggle-admin-role-btn" style="background: #22c55e; color: #ffffff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer; width: 100%;">
          ${isAdmin ? 'Снять права админа' : 'Назначить админом'}
        </button>

        <button type="button" id="reset-user-counter-btn" style="background: #f59e0b; color: #ffffff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer; width: 100%;">
          Обнулить счётчик заданий
        </button>

        <button type="button" id="delete-user-data-btn" style="background: #ffffff; color: #ef4444; border: 2px solid #fca5a5; padding: 12px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer; width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;">
          🗑 Удалить данные
        </button>
      </div>
    `;

    document.getElementById('json-debug-view').textContent = JSON.stringify({ id: uid, ...userData }, null, 2);

    document.getElementById('toggle-admin-role-btn').onclick = async () => {
      try {
        await updateDoc(userDocRef, { isAdmin: !isAdmin });
        alert(isAdmin ? "Права администратора сняты." : "Пользователь назначен администратором!");
        openUserProfileView(uid, { isRefresh: true });
      } catch (err) {
        alert("Ошибка изменения роли: " + (err?.message || err));
      }
    };

    document.getElementById('reset-user-counter-btn').onclick = async () => {
      if (confirm("Вы действительно хотите обнулить счётчик пройденных заданий и сбросить уровень?")) {
        try {
          await updateDoc(userDocRef, {
            totalCorrect: 0,
            totalIncorrect: 0,
            currentLessonLevel: 1,
            totalTimeSpent: 0,
            errorStats: {}
          });
          await resetUserStatsAndCounters(uid);
          alert("Прогресс и статистика сброшены!");
          openUserProfileView(uid, { isRefresh: true });
        } catch (err) {
          alert("Ошибка обнуления: " + (err?.message || err));
        }
      }
    };

    document.getElementById('delete-user-data-btn').onclick = async () => {
      if (confirm("Вы уверены, что хотите полностью удалить этого пользователя из базы?")) {
        try {
          await resetUserStatsAndCounters(uid);
          await deleteDoc(userDocRef);
          alert("Пользователь успешно удален.");
          closeUserProfileToList();
        } catch (err) {
          alert("Ошибка удаления: " + (err?.message || err));
        }
      }
    };

  } catch (error) {
    console.error("Ошибка загрузки профиля:", error);
  }
}

function renderFunnelCardHtml(funnel) {
  const biggest = funnel.biggestDropoff;
  const biggestHtml = biggest
    ? `<div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 13px; color: #991b1b;">
        <b>Главный отвал:</b> ${escapeHtml(biggest.label)} — потеряно <b>${escapeHtml(biggest.droppedCount)}</b> чел. (${escapeHtml(biggest.dropoffPct)}%)
      </div>`
    : `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 13px; color: #64748b;">
        Недостаточно данных для выявления главного отвала.
      </div>`;

  const rowsHtml = funnel.funnelRows.map((row) => {
    const barWidth = Math.max(0, Math.min(100, row.fromStartPct));
    const dropLabel = row.droppedCount > 0 ? `-${row.droppedCount} (${row.dropoffPct}%)` : '—';
    return `
      <div style="border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 6px;">
          <span style="font-weight: 700; color: #0f172a;">${escapeHtml(row.label)}</span>
          <span style="font-weight: 700; color: #0284c7; white-space: nowrap;">${escapeHtml(row.count)} (${escapeHtml(row.fromStartPct)}%)</span>
        </div>
        <div style="height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-bottom: 6px;">
          <div style="height: 100%; width: ${barWidth}%; background: #0284c7; border-radius: 999px;"></div>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 11px; color: #64748b;">
          <span>Переход с пред. шага: ${escapeHtml(row.stepConversionPct)}%</span>
          <span style="color: ${row.droppedCount > 0 ? '#dc2626' : '#64748b'};">Отвал: ${escapeHtml(dropLabel)}</span>
        </div>
      </div>
    `;
  }).join('');

  const exitsHtml = funnel.exits.length > 0
    ? funnel.exits.slice(0, 5).map((item) => `
        <div style="display: flex; justify-content: space-between; font-size: 13px; padding: 6px 10px; background: #f8fafc; border-radius: 8px;">
          <span>${escapeHtml(item.label)}</span>
          <b>${escapeHtml(item.count)}</b>
        </div>
      `).join('')
    : `<div style="font-size: 12px; color: #94a3b8;">Пока нет данных о точках выхода</div>`;

  const sourcesHtml = funnel.sources.length > 0
    ? funnel.sources.map((src) => `
        <div style="display: flex; justify-content: space-between; font-size: 13px; padding: 6px 10px; background: #f8fafc; border-radius: 8px;">
          <span>${escapeHtml(src.source)}</span>
          <b>${escapeHtml(src.opens)} вх. · ${escapeHtml(src.authSuccess)} рег. (${escapeHtml(src.conversionPct)}%)</b>
        </div>
      `).join('')
    : `<div style="font-size: 12px; color: #94a3b8;">Пока нет данных по источникам</div>`;

  const signalsHtml = funnel.signals.length > 0
    ? `<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px;">
        ${funnel.signals.map((s) => `<span style="background: #f1f5f9; color: #334155; padding: 4px 8px; border-radius: 8px; font-size: 12px; font-weight: 600;">${escapeHtml(s.label)}: ${escapeHtml(s.count)}</span>`).join('')}
      </div>`
    : '';

  return `
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
        <div style="font-size: 15px; font-weight: 800; color: #0f172a;">Воронка регистрации и отвалов</div>
        <div style="display: flex; gap: 4px;">
          ${[7, 14, 30].map((d) => `
            <button type="button" class="funnel-days-btn" data-days="${d}" style="padding: 4px 9px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 12px; font-weight: 700; cursor: pointer; background: ${currentFunnelDays === d ? '#0284c7' : '#f8fafc'}; color: ${currentFunnelDays === d ? '#fff' : '#334155'};">${d}д</button>
          `).join('')}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; text-align: center;">
        <div style="background: #f8fafc; border-radius: 10px; padding: 8px;">
          <div style="font-size: 18px; font-weight: 800; color: #0f172a;">${escapeHtml(funnel.opens)}</div>
          <div style="font-size: 11px; color: #64748b;">Заходов</div>
        </div>
        <div style="background: #f8fafc; border-radius: 10px; padding: 8px;">
          <div style="font-size: 18px; font-weight: 800; color: #16a34a;">${escapeHtml(funnel.authSuccessCount)}</div>
          <div style="font-size: 11px; color: #64748b;">Рег./входов</div>
        </div>
        <div style="background: #f8fafc; border-radius: 10px; padding: 8px;">
          <div style="font-size: 18px; font-weight: 800; color: #0284c7;">${escapeHtml(funnel.overallConversionPct)}%</div>
          <div style="font-size: 11px; color: #64748b;">Конверсия</div>
        </div>
      </div>

      ${biggestHtml}

      <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px;">
        ${rowsHtml}
      </div>

      <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">Последний шаг перед уходом</div>
      <div style="display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px;">
        ${exitsHtml}
      </div>

      <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">Источники (PWA opens: ${escapeHtml(funnel.pwaStandaloneOpens)})</div>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        ${sourcesHtml}
      </div>

      ${signalsHtml}
    </div>
  `;
}

async function renderAnalyticsTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;

  contentContainer.innerHTML = `
    <p style="text-align: center; color: #64748b; padding: 20px 0;">Расчёт аналитики...</p>
  `;

  try {
    const [usersSnap, funnelSnap] = await Promise.all([
      getDocs(collection(db, "users")),
      getDocs(collection(db, "funnelDaily")).catch(() => null)
    ]);

    const usersList = [];
    usersSnap.forEach((docSnap) => {
      usersList.push({ id: docSnap.id, ...docSnap.data() });
    });

    const funnelDocs = [];
    if (funnelSnap) {
      funnelSnap.forEach((docSnap) => {
        funnelDocs.push({ id: docSnap.id, ...docSnap.data() });
      });
    }

    const summary = computeAdminAnalytics(usersList, 12);
    const funnel = computeFunnelReport(funnelDocs, currentFunnelDays);

    const levelsHtml = summary.levelsDistribution.length > 0
      ? summary.levelsDistribution.map(item => `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 14px;">
            <span style="font-weight: 600; color: #1e293b;">Уровень ${escapeHtml(item.level)}</span>
            <span style="font-weight: 700; color: #0284c7;">${escapeHtml(item.count)} чел.</span>
          </div>
        `).join('')
      : `<div style="font-size: 13px; color: #94a3b8;">Нет данных по уровням</div>`;

    const errorCatsHtml = summary.topErrorCategories.length > 0
      ? summary.topErrorCategories.map(item => `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; font-size: 14px;">
            <span style="font-weight: 600; color: #881337;">${escapeHtml(item.label)}</span>
            <span style="font-weight: 700; color: #e11d48;">${escapeHtml(item.count)} ошибок</span>
          </div>
        `).join('')
      : `<div style="font-size: 13px; color: #94a3b8;">Ошибок по категориям пока не зафиксировано</div>`;

    contentContainer.innerHTML = `
      ${renderFunnelCardHtml(funnel)}

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
          <div style="font-size: 22px; font-weight: 800; color: #0f172a;">${escapeHtml(summary.totalUsers)}</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Всего пользователей</div>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
          <div style="font-size: 22px; font-weight: 800; color: #16a34a;">${escapeHtml(summary.active7dCount)}</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Активных за 7 дней</div>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
          <div style="font-size: 22px; font-weight: 800; color: #0284c7;">${escapeHtml(summary.accuracyPercent)}%</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Точность ответов</div>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;">
          <div style="font-size: 20px; font-weight: 800; color: #0f172a;">${escapeHtml(summary.totalTimeFormatted)}</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Суммарное время</div>
        </div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px;">
        <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 10px;">Динамика за 12 дней</div>
        <div style="display: flex; gap: 16px; justify-content: center; margin-bottom: 12px; font-size: 12px; font-weight: 600;">
          <div style="display: flex; align-items: center; gap: 6px; color: #334155;">
            <span style="display: inline-block; width: 12px; height: 12px; border-radius: 3px; background: #22c55e;"></span> Активные (DAU)
          </div>
          <div style="display: flex; align-items: center; gap: 6px; color: #334155;">
            <span style="display: inline-block; width: 12px; height: 12px; border-radius: 3px; background: #38bdf8;"></span> Новые пользователи
          </div>
        </div>
        <canvas id="analytics-chart" style="width: 100%; height: 210px; display: block;"></canvas>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px;">
        <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 10px;">Распределение по уровням</div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${levelsHtml}
        </div>
      </div>

      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px;">
        <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 10px;">Ошибки по типам заданий</div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${errorCatsHtml}
        </div>
      </div>
    `;

    contentContainer.querySelectorAll('.funnel-days-btn').forEach((btn) => {
      btn.onclick = () => {
        const nextDays = parseInt(btn.getAttribute('data-days'), 10);
        if ([7, 14, 30].includes(nextDays) && nextDays !== currentFunnelDays) {
          currentFunnelDays = nextDays;
          renderAnalyticsTab();
        }
      };
    });

    const canvas = document.getElementById('analytics-chart');
    renderAnalyticsChart(canvas, summary.series);
  } catch (err) {
    console.error("Ошибка загрузки аналитики:", err);
    contentContainer.innerHTML = `<p style="color: #ef4444; text-align: center;">Ошибка загрузки аналитики: ${escapeHtml(err?.message || err)}</p>`;
  }
}