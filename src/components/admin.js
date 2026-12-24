// src/components/admin.js
import { collection, getDocs, doc, getDoc, updateDoc, deleteDoc, query, orderBy, where } from "firebase/firestore";
import { db, auth } from "../firebase.js";
import { DEFAULT_GAME_CONFIG, gameConfig, saveGameSettings, getTestSettingsForLevel } from "../config/gameConfig.js";
import { getRegisteredLevelNumbers, ensureAllLevelsLoaded, getLevelConfig } from "../levels/registry.js";
import { getWrongPhrases, saveWrongPhrases, initialWrongPhrases } from "../data/wrongPhrases.js";
import { resetUserStatsAndCounters } from "../utils/statsTracker.js";
import {
  computeAdminAnalytics,
  computeFunnelReport,
  getCutoffDateKey,
  normalizePeriodKey,
  renderAnalyticsChart,
  formatUserMetricsSummary
} from "../utils/adminStats.js";
import { getFunnelDiagnostics, flushFunnelNow } from "../utils/funnelTracker.js";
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
const FUNNEL_PERIODS = ['1h', '1d', '7d', '14d', '30d'];

let allUsers = [];
let currentActiveTab = 'users';
let currentFunnelPeriod = '14d';
let currentFunnelSource = 'all';
let currentOnCloseCallback = null;
let activeProfileUid = null;
let isClearingFunnel = false;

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

  modal.querySelector('#admin-exit-red-btn').onclick = closeAdminModal;
  modal.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.onclick = (e) => {
      currentActiveTab = e.currentTarget.getAttribute('data-tab');
      renderAdminMainView();
    };
  });

  if (currentActiveTab === 'users') renderUsersTab();
  else if (currentActiveTab === 'phrases') renderPhrasesTab();
  else if (currentActiveTab === 'analytics') renderAnalyticsTab();
  else if (currentActiveTab === 'level-tests') renderLevelTestsTab();
  else renderSettingsTab();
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
  `;
  for (let lvl = 1; lvl <= 5; lvl++) {
    const list = phrases[lvl] || [];
    html += `<div style="margin-bottom: 20px; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px;">
      <h4 style="font-size: 15px; font-weight: 700; color: #1e293b; margin: 0 0 10px 0;">Уровень ${lvl} (${list.length} выраж.)</h4>
      <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;">`;
    list.forEach((phrase, index) => {
      html += `<div style="display: flex; gap: 8px; align-items: center;">
        <input type="text" data-level="${lvl}" data-index="${index}" class="phrase-input-item" value="${escapeAttr(phrase)}" style="flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 14px;" />
        <button type="button" data-level="${lvl}" data-index="${index}" class="delete-phrase-btn" style="background: #ef4444; color: #fff; border: none; padding: 8px 12px; border-radius: 8px; font-size: 13px; cursor: pointer;">✕</button>
      </div>`;
    });
    html += `</div><div style="display: flex; gap: 8px;">
      <input type="text" id="new-phrase-lvl-${lvl}" placeholder="Новое выражение..." style="flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #38bdf8; font-size: 14px;" />
      <button type="button" data-level="${lvl}" class="add-phrase-btn" style="background: #22c55e; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">Добавить</button>
    </div></div>`;
  }
  html += `</div>`;
  contentContainer.innerHTML = html;

  contentContainer.querySelectorAll('.delete-phrase-btn').forEach(btn => {
    btn.onclick = () => {
      const lvl = btn.getAttribute('data-level');
      const idx = parseInt(btn.getAttribute('data-index'), 10);
      phrases[lvl]?.splice(idx, 1);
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
        phrases[lvl] = phrases[lvl] || [];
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
      if (val && phrases[lvl]?.[idx] !== undefined) {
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
  contentContainer.innerHTML = `<p style="text-align: center; color: #64748b; padding: 20px 0;">Загрузка списка уровней...</p>`;
  try { await ensureAllLevelsLoaded(); } catch (_) {}
  if (!document.getElementById('admin-tab-content') || currentActiveTab !== 'level-tests') return;

  const levelNumbers = getRegisteredLevelNumbers();
  const cardsHtml = levelNumbers.map((lvl) => {
    const levelCfg = getLevelConfig(lvl);
    const testCfg = getTestSettingsForLevel(lvl, gameConfig);
    return `<div class="level-test-card" data-level="${lvl}" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 14px; margin-bottom: 12px;">
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 10px;">${escapeHtml(levelCfg?.title || `Уровень ${lvl}`)}</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
        <input type="number" id="lvl-test-q-${lvl}" value="${escapeAttr(testCfg.questionCount)}" min="1" max="200" style="padding: 10px; border-radius: 10px; border: 2px solid #cbd5e1;" />
        <input type="number" id="lvl-test-t-${lvl}" value="${escapeAttr(testCfg.timeSeconds)}" min="10" max="3600" style="padding: 10px; border-radius: 10px; border: 2px solid #cbd5e1;" />
      </div>
    </div>`;
  }).join('');

  contentContainer.innerHTML = `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px;">${cardsHtml}<button type="button" id="save-level-tests-btn" style="width: 100%; background: #22c55e; color: #fff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer;">Сохранить настройки уровней</button></div>`;

  contentContainer.querySelector('#save-level-tests-btn').onclick = async () => {
    const nextLevelMap = {};
    for (const lvl of levelNumbers) {
      const qVal = parseInt(document.getElementById(`lvl-test-q-${lvl}`)?.value, 10);
      const tVal = parseInt(document.getElementById(`lvl-test-t-${lvl}`)?.value, 10);
      nextLevelMap[String(lvl)] = { questionCount: qVal, timeSeconds: tVal };
    }
    await saveGameSettings({ levelTestSettings: nextLevelMap });
    alert("Настройки тестов по уровням успешно сохранены!");
  };
}

async function renderSettingsTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;
  const activeVer = getLocalAppliedVersion();
  const baseStyleVal = Number.isFinite(Number(gameConfig.baseStyleLevel))
    ? Number(gameConfig.baseStyleLevel)
    : DEFAULT_GAME_CONFIG.baseStyleLevel;
  const stepStyleVal = Number.isFinite(Number(gameConfig.stepPerStyleLevel))
    ? Number(gameConfig.stepPerStyleLevel)
    : DEFAULT_GAME_CONFIG.stepPerStyleLevel;

  contentContainer.innerHTML = `
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 16px;">
      <h3 style="font-size: 18px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">Обновление PWA (v${escapeHtml(activeVer)})</h3>
      <button type="button" id="force-update-all-btn" style="width: 100%; background: #0284c7; color: #fff; border: none; padding: 13px; border-radius: 25px; font-size: 15px; font-weight: 700; cursor: pointer;">🔄 Обновить приложение у всех пользователей</button>
    </div>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px;">
      <div style="margin-bottom: 12px;">
        <label for="setting-base-style-input" style="display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px;">Стартовый уровень стиля</label>
        <input type="number" id="setting-base-style-input" min="0" value="${escapeAttr(baseStyleVal)}" style="width: 100%; padding: 10px; border-radius: 10px; border: 1px solid #cbd5e1; box-sizing: border-box;" />
      </div>
      <div style="margin-bottom: 16px;">
        <label for="setting-step-style-input" style="display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px;">Через сколько заданий менять цвет стиля</label>
        <input type="number" id="setting-step-style-input" min="1" value="${escapeAttr(stepStyleVal)}" style="width: 100%; padding: 10px; border-radius: 10px; border: 1px solid #cbd5e1; box-sizing: border-box;" />
      </div>
      <button type="button" id="save-settings-btn" style="width: 100%; background: #22c55e; color: #fff; border: none; padding: 14px; border-radius: 25px; font-size: 16px; font-weight: 700; cursor: pointer;">Сохранить настройки</button>
    </div>
  `;

  contentContainer.querySelector('#force-update-all-btn').onclick = async () => {
    if (!confirm("Выпустить новое принудительное обновление?")) return;
    const nextVersion = await triggerForceAppUpdateForAllUsers();
    await performHardPwaRefresh(nextVersion);
  };
  contentContainer.querySelector('#save-settings-btn').onclick = async () => {
    const baseStyleValInput = parseInt(document.getElementById('setting-base-style-input').value, 10);
    const stepStyleValInput = parseInt(document.getElementById('setting-step-style-input').value, 10);
    const safeStepStyle = Number.isFinite(stepStyleValInput) && stepStyleValInput >= 1
      ? stepStyleValInput
      : DEFAULT_GAME_CONFIG.stepPerStyleLevel;

    await saveGameSettings({
      baseStyleLevel: baseStyleValInput,
      stepPerStyleLevel: safeStepStyle
    });
    alert("Настройки сохранены!");
  };
}

async function renderUsersTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;
  contentContainer.innerHTML = `<input type="text" id="admin-user-search" placeholder="Поиск по Email или UID..." style="width: 100%; padding: 14px 18px; border-radius: 12px; border: 2px solid #0f172a; margin-bottom: 16px; box-sizing: border-box;" /><div id="admin-users-container">Загрузка...</div>`;
  contentContainer.querySelector('#admin-user-search').addEventListener('input', (e) => filterAndRenderUsers(e.target.value));
  const snap = await getDocs(query(collection(db, "users"), orderBy("lastLogin", "desc")));
  allUsers = [];
  snap.forEach((d) => allUsers.push({ id: d.id, ...d.data() }));
  filterAndRenderUsers('');
}

function filterAndRenderUsers(searchTerm) {
  const container = document.getElementById('admin-users-container');
  if (!container) return;
  const term = String(searchTerm || '').toLowerCase().trim();
  const filtered = allUsers.filter(u => (u.email && String(u.email).toLowerCase().includes(term)) || (u.uid && String(u.uid).toLowerCase().includes(term)));
  container.innerHTML = filtered.map((user) => {
    const m = formatUserMetricsSummary(user);
    const uidVal = String(user.uid || user.id || '');
    return `<div class="user-card-item" data-uid="${escapeAttr(uidVal)}" style="border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #fff; margin-bottom: 10px; cursor: pointer;">
      <div style="font-weight: 700;">${escapeHtml(user.email || 'Без email')}</div>
      <div style="font-size: 12px; color: #64748b;">Ур. ${escapeHtml(m.level)} · Верно: ${escapeHtml(m.correct)} (${escapeHtml(m.accuracyPercent)}%)</div>
    </div>`;
  }).join('') || '<p>Пользователи не найдены.</p>';
  container.querySelectorAll('.user-card-item').forEach(card => card.onclick = () => openUserProfileView(card.getAttribute('data-uid')));
}

async function openUserProfileView(uid, { isRefresh = false } = {}) {
  const modal = ensureAdminModalElement();
  activeProfileUid = uid;
  if (!isRefresh && isOverlayOpen(ADMIN_OVERLAY_KEY)) registerOverlayOpen(ADMIN_PROFILE_OVERLAY_KEY, handleProfileBackToList);
  modal.innerHTML = `<div style="max-width:480px;margin:0 auto;background:#fff;padding:12px;"><button type="button" id="back-to-users-list" style="background:#22c55e;color:#fff;border:none;padding:10px 20px;border-radius:20px;font-weight:700;cursor:pointer;margin-bottom:14px;">← Назад</button><div id="user-details-card">Загрузка...</div></div>`;
  modal.querySelector('#back-to-users-list').onclick = closeUserProfileToList;
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const userData = snap.data();
  const isAdmin = !!userData.isAdmin;
  const m = formatUserMetricsSummary(userData);
  document.getElementById('user-details-card').innerHTML = `
    <div style="font-weight:700;margin-bottom:8px;">${escapeHtml(userData.email || uid)}</div>
    <div style="font-size:13px;margin-bottom:12px;">Ур. ${escapeHtml(m.level)} · Верно: ${escapeHtml(m.correct)} · Ошибок: ${escapeHtml(m.incorrect)}</div>
    <button type="button" id="toggle-admin-role-btn" style="width:100%;background:#22c55e;color:#fff;border:none;padding:12px;border-radius:20px;font-weight:700;margin-bottom:8px;cursor:pointer;">${isAdmin ? 'Снять права админа' : 'Назначить админом'}</button>
    <button type="button" id="reset-user-counter-btn" style="width:100%;background:#f59e0b;color:#fff;border:none;padding:12px;border-radius:20px;font-weight:700;margin-bottom:8px;cursor:pointer;">Обнулить счётчик</button>
    <button type="button" id="delete-user-data-btn" style="width:100%;background:#fff;color:#ef4444;border:2px solid #fca5a5;padding:12px;border-radius:20px;font-weight:700;cursor:pointer;">🗑 Удалить данные</button>
  `;
  document.getElementById('toggle-admin-role-btn').onclick = async () => { await updateDoc(ref, { isAdmin: !isAdmin }); openUserProfileView(uid, { isRefresh: true }); };
  document.getElementById('reset-user-counter-btn').onclick = async () => { await updateDoc(ref, { totalCorrect: 0, totalIncorrect: 0, currentLessonLevel: 1, totalTimeSpent: 0, errorStats: {} }); await resetUserStatsAndCounters(uid); openUserProfileView(uid, { isRefresh: true }); };
  document.getElementById('delete-user-data-btn').onclick = async () => { await resetUserStatsAndCounters(uid); await deleteDoc(ref); closeUserProfileToList(); };
}

async function clearFunnelDocs({ allHistory = false } = {}) {
  if (isClearingFunnel) return;

  const periodText = allHistory ? 'ВСЮ историю funnelDaily' : `воронку за период (${currentFunnelPeriod})`;
  if (!confirm(`Удалить ${periodText}? Действие необратимо.`)) return;
  if (allHistory && !confirm("Подтвердите повторно: удалить ВСЕ документы коллекции funnelDaily?")) return;

  isClearingFunnel = true;
  renderAnalyticsTab();

  try {
    const snap = allHistory
      ? await getDocs(collection(db, "funnelDaily"))
      : await getDocs(query(collection(db, "funnelDaily"), where("date", ">=", getCutoffDateKey(currentFunnelPeriod))));

    let deletedCount = 0;
    const deletions = [];
    snap.forEach((docSnap) => {
      deletedCount++;
      deletions.push(deleteDoc(docSnap.ref));
    });
    await Promise.all(deletions);

    currentFunnelSource = 'all';
    alert(`Удалено документов воронки: ${deletedCount}.`);
  } catch (err) {
    console.error("Ошибка очистки funnelDaily:", err);
    alert(`Не удалось очистить воронку: ${err?.message || err}`);
  } finally {
    isClearingFunnel = false;
    renderAnalyticsTab();
  }
}

function renderFunnelCardHtml(funnel, diag, funnelReadError = null) {
  const biggest = funnel.biggestDropoff;
  const biggestHtml = biggest
    ? `<div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 13px; color: #991b1b;">
        <b>Главный отвал:</b> ${escapeHtml(biggest.label)} — потеряно <b>${escapeHtml(biggest.droppedCount)}</b> чел. (${escapeHtml(biggest.dropoffPct)}%)
      </div>`
    : `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 13px; color: #64748b;">
        Недостаточно данных для выявления главного отвала.
      </div>`;

  const hourlyNoteHtml = funnel.isHourlyFunnelApproximate
    ? `<div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 8px 12px; margin-bottom: 12px; font-size: 12px; color: #1e40af;">
        Для воронки за <b>1ч</b> показаны данные за текущий день (почасовой срез в funnelDaily ещё не ведётся).
      </div>`
    : '';

  const readErrHtml = funnelReadError
    ? `<div style="background: #fef2f2; border: 1px solid #fca5a5; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 12px; color: #991b1b;">
        <b>Ошибка чтения funnelDaily:</b> ${escapeHtml(funnelReadError)}
      </div>`
    : '';

  const fallbackNoteHtml = funnel.sourceFallbackApplied
    ? `<div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 8px 12px; margin-bottom: 12px; font-size: 12px; color: #1e40af;">
        Выбранный источник не встречался за период (${escapeHtml(funnel.periodLabel)}) — показаны общие данные.
      </div>`
    : '';

  const diagHtml = (diag.lastError || diag.pendingDeltasCount > 0 || !diag.trackingActive)
    ? `<div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 12px; color: #92400e; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
        <div>
          <b>Телеметрия:</b> в очереди ${escapeHtml(diag.pendingDeltasCount)} событий
          ${!diag.trackingActive ? ' · сбор выключен на этом хосте' : ''}
          ${diag.lastError ? ` · ошибка: ${escapeHtml(diag.lastError)}` : ''}
        </div>
        <button type="button" id="flush-funnel-now-btn" style="padding: 5px 10px; border-radius: 8px; border: none; background: #d97706; color: #fff; font-weight: 700; cursor: pointer; flex-shrink: 0;">Отправить</button>
      </div>`
    : '';

  const sourceOptionsHtml = [
    `<option value="all" ${funnel.selectedSource === 'all' ? 'selected' : ''}>Все источники</option>`,
    ...funnel.sources.map((s) => `<option value="${escapeAttr(s.source)}" ${funnel.selectedSource === s.source ? 'selected' : ''}>${escapeHtml(s.source)} (${escapeHtml(s.opens)} вх.)</option>`)
  ].join('');

  const rowsHtml = funnel.funnelRows.map((row) => {
    const barWidth = Math.max(0, Math.min(100, row.fromStartPct));
    const dropLabel = row.droppedCount > 0 ? `-${row.droppedCount} (${row.dropoffPct}%)` : '—';
    const anomalyBadge = row.hasAnomaly
      ? `<span style="margin-left:6px;padding:1px 6px;border-radius:6px;background:#fef3c7;color:#92400e;font-size:10px;font-weight:700;">аномалия</span>`
      : '';
    return `
      <div style="border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 6px;">
          <span style="font-weight: 700; color: #0f172a;">${escapeHtml(row.label)}${anomalyBadge}</span>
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

  const sourcesHtml = funnel.sources.length > 0
    ? funnel.sources.map((src) => `
        <div style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #f8fafc; font-size: 12px;">
          <div style="display: flex; justify-content: space-between; font-weight: 700; color: #0f172a;">
            <span>${escapeHtml(src.source)}</span>
            <span>${escapeHtml(src.opens)} вх. → ${escapeHtml(src.authSuccess)} рег. (${escapeHtml(src.conversionPct)}%)</span>
          </div>
          <div style="color: #64748b; margin-top: 3px;">
            Ответы: ${escapeHtml(src.firstSubmit)} · Окно рег.: ${escapeHtml(src.modalOpened)}
            ${src.biggestDropoff ? ` · Отвал: ${escapeHtml(src.biggestDropoff.label)} (-${escapeHtml(src.biggestDropoff.droppedCount)})` : ''}
          </div>
        </div>
      `).join('')
    : `<div style="font-size: 12px; color: #94a3b8;">Пока нет данных по источникам</div>`;

  const campaignsHtml = funnel.campaigns.length > 0
    ? `<div style="margin-top: 12px;">
        <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">Кампании (UTM)</div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${funnel.campaigns.map((c) => `
            <div style="display: flex; justify-content: space-between; font-size: 12px; padding: 6px 10px; background: #f8fafc; border-radius: 8px;">
              <span>${escapeHtml(c.label)}</span>
              <b>${escapeHtml(c.opens)} вх. · ${escapeHtml(c.authSuccess)} рег. (${escapeHtml(c.conversionPct)}%)</b>
            </div>
          `).join('')}
        </div>
      </div>`
    : '';

  const exitsHtml = funnel.exits.length > 0
    ? funnel.exits.slice(0, 6).map((item) => `
        <div style="display: flex; justify-content: space-between; font-size: 13px; padding: 6px 10px; background: #f8fafc; border-radius: 8px;">
          <span>${escapeHtml(item.label)}</span>
          <b>${escapeHtml(item.count)}</b>
        </div>
      `).join('')
    : `<div style="font-size: 12px; color: #94a3b8;">Пока нет данных о точках выхода</div>`;

  const signalsHtml = funnel.signals.length > 0
    ? `<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px;">
        ${funnel.signals.map((s) => `<span style="background: #f1f5f9; color: #334155; padding: 4px 8px; border-radius: 8px; font-size: 12px; font-weight: 600;">${escapeHtml(s.label)}: ${escapeHtml(s.count)}</span>`).join('')}
      </div>`
    : '';

  const periodLabels = { '1h': '1ч', '1d': '1д', '7d': '7д', '14d': '14д', '30d': '30д' };

  return `
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
        <div style="font-size: 15px; font-weight: 800; color: #0f172a;">Воронка рекламы и отвалов</div>
        <div style="display: flex; gap: 4px; flex-wrap: wrap;">
          ${FUNNEL_PERIODS.map((p) => `
            <button type="button" class="funnel-period-btn" data-period="${p}" style="padding: 4px 8px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 12px; font-weight: 700; cursor: pointer; background: ${currentFunnelPeriod === p ? '#0284c7' : '#f8fafc'}; color: ${currentFunnelPeriod === p ? '#fff' : '#334155'};">${periodLabels[p]}</button>
          `).join('')}
        </div>
      </div>

      <div style="margin-bottom: 12px;">
        <select id="funnel-source-select" style="width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 13px; background: #f8fafc;">
          ${sourceOptionsHtml}
        </select>
      </div>

      ${hourlyNoteHtml}
      ${readErrHtml}
      ${fallbackNoteHtml}
      ${diagHtml}

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; text-align: center;">
        <div style="background: #f8fafc; border-radius: 10px; padding: 8px;">
          <div style="font-size: 18px; font-weight: 800; color: #0f172a;">${escapeHtml(funnel.opens)}</div>
          <div style="font-size: 11px; color: #64748b;">Заходов</div>
        </div>
        <div style="background: #f8fafc; border-radius: 10px; padding: 8px;">
          <div style="font-size: 18px; font-weight: 800; color: #16a34a;">${escapeHtml(funnel.authSuccessCount)}</div>
          <div style="font-size: 11px; color: #64748b;">Рег./входов</div>
        </div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px;">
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

      ${campaignsHtml}
      ${signalsHtml}

      <div style="display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap;">
        <button type="button" id="clear-funnel-period-btn" ${isClearingFunnel ? 'disabled' : ''} style="flex: 1; min-width: 140px; padding: 9px 12px; border-radius: 10px; border: 1px solid #fca5a5; background: #fef2f2; color: #b91c1c; font-size: 12px; font-weight: 700; cursor: pointer;">
          ${isClearingFunnel ? 'Очистка...' : `Очистить за ${periodLabels[currentFunnelPeriod]}`}
        </button>
        <button type="button" id="clear-funnel-all-btn" ${isClearingFunnel ? 'disabled' : ''} style="flex: 1; min-width: 140px; padding: 9px 12px; border-radius: 10px; border: none; background: #ef4444; color: #fff; font-size: 12px; font-weight: 700; cursor: pointer;">
          ${isClearingFunnel ? 'Очистка...' : 'Очистить всю воронку'}
        </button>
      </div>
    </div>
  `;
}

async function fetchFunnelDocsForPeriod(period) {
  const cutoffKey = getCutoffDateKey(period);
  try {
    const q = query(collection(db, "funnelDaily"), where("date", ">=", cutoffKey));
    const snap = await getDocs(q);
    const docs = [];
    snap.forEach((docSnap) => docs.push({ id: docSnap.id, ...docSnap.data() }));
    return { docs, error: null };
  } catch (_) {
    const snap = await getDocs(collection(db, "funnelDaily"));
    const docs = [];
    snap.forEach((docSnap) => docs.push({ id: docSnap.id, ...docSnap.data() }));
    return { docs, error: null };
  }
}

async function renderAnalyticsTab() {
  const contentContainer = document.getElementById('admin-tab-content');
  if (!contentContainer) return;
  contentContainer.innerHTML = `<p style="text-align: center; color: #64748b; padding: 20px 0;">Расчёт аналитики...</p>`;

  try {
    let funnelReadError = null;
    const [usersSnap, funnelResult] = await Promise.all([
      getDocs(collection(db, "users")),
      fetchFunnelDocsForPeriod(currentFunnelPeriod).catch((err) => {
        funnelReadError = String(err?.code || err?.message || err || 'read_failed');
        return { docs: [], error: funnelReadError };
      })
    ]);

    const usersList = [];
    usersSnap.forEach((docSnap) => usersList.push({ id: docSnap.id, ...docSnap.data() }));

    const funnelDocs = funnelResult?.docs || [];
    const summary = computeAdminAnalytics(usersList, 12);
    const funnel = computeFunnelReport(funnelDocs, currentFunnelPeriod, currentFunnelSource);
    currentFunnelSource = funnel.selectedSource;
    const diag = getFunnelDiagnostics();

    const activePeriodLabel = currentFunnelPeriod === '1h'
      ? `За 1ч (${summary.active1hCount} акт. / ${summary.reg1hCount} рег.)`
      : currentFunnelPeriod === '1d'
        ? `За 1д (${summary.activeToday} акт. / ${summary.regToday} рег.)`
        : `За 7д (${summary.active7dCount} акт.)`;

    contentContainer.innerHTML = `
      ${renderFunnelCardHtml(funnel, diag, funnelReadError)}
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;"><div style="font-size: 22px; font-weight: 800;">${escapeHtml(summary.totalUsers)}</div><div style="font-size: 12px; color: #64748b;">Всего пользователей</div></div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;"><div style="font-size: 22px; font-weight: 800; color: #16a34a;">${escapeHtml(currentFunnelPeriod === '1h' ? summary.active1hCount : currentFunnelPeriod === '1d' ? summary.activeToday : summary.active7dCount)}</div><div style="font-size: 12px; color: #64748b;">${escapeHtml(activePeriodLabel)}</div></div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;"><div style="font-size: 22px; font-weight: 800; color: #0284c7;">${escapeHtml(summary.accuracyPercent)}%</div><div style="font-size: 12px; color: #64748b;">Точность ответов</div></div>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; text-align: center;"><div style="font-size: 20px; font-weight: 800;">${escapeHtml(summary.totalTimeFormatted)}</div><div style="font-size: 12px; color: #64748b;">Суммарное время</div></div>
      </div>
      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
          <div style="font-size: 14px; font-weight: 700;">Динамика за 12 дней</div>
          <div style="display: flex; gap: 10px; font-size: 11px; color: #475569;">
            <span><span style="color:#22c55e;">●</span> Активность</span>
            <span><span style="color:#38bdf8;">●</span> Регистрации</span>
          </div>
        </div>
        <canvas id="analytics-chart" style="width: 100%; height: 210px; display: block;"></canvas>
      </div>
    `;

    contentContainer.querySelectorAll('.funnel-period-btn').forEach((btn) => {
      btn.onclick = () => {
        const nextPeriod = normalizePeriodKey(btn.getAttribute('data-period'));
        if (FUNNEL_PERIODS.includes(nextPeriod) && nextPeriod !== currentFunnelPeriod) {
          currentFunnelPeriod = nextPeriod;
          renderAnalyticsTab();
        }
      };
    });

    const sourceSelect = contentContainer.querySelector('#funnel-source-select');
    if (sourceSelect) {
      sourceSelect.onchange = (e) => {
        currentFunnelSource = e.target.value || 'all';
        renderAnalyticsTab();
      };
    }

    const flushBtn = contentContainer.querySelector('#flush-funnel-now-btn');
    if (flushBtn) {
      flushBtn.onclick = async () => {
        await flushFunnelNow();
        renderAnalyticsTab();
      };
    }

    const clearPeriodBtn = contentContainer.querySelector('#clear-funnel-period-btn');
    if (clearPeriodBtn) {
      clearPeriodBtn.onclick = () => clearFunnelDocs({ allHistory: false });
    }

    const clearAllBtn = contentContainer.querySelector('#clear-funnel-all-btn');
    if (clearAllBtn) {
      clearAllBtn.onclick = () => clearFunnelDocs({ allHistory: true });
    }

    renderAnalyticsChart(document.getElementById('analytics-chart'), summary.series);
  } catch (err) {
    console.error("Ошибка загрузки аналитики:", err);
    contentContainer.innerHTML = `<p style="color: #ef4444; text-align: center;">Ошибка загрузки аналитики: ${escapeHtml(err?.message || err)}</p>`;
  }
}