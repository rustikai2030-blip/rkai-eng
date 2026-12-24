// src/main.js
import './styles/evolution.css';
import './styles/calm-hud.css';
import './styles/theme-60-30-10.css';
import './components/wordBuilder.css';
import { auth, googleProvider, db } from './firebase.js';
import { signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp, increment } from "firebase/firestore";
import { openAuthModal } from './components/authModal.js';
import {
  registerWithLoginPassword,
  loginWithLoginPassword,
  mapAuthErrorMessage,
  ensureLocalAuthPersistence,
  consumePendingAuthEvent
} from './auth/usernameAuth.js';
import { getCyclicTask, resetTaskPools } from './data/tasks.js';
import {
  getTasksForLevel,
  ensureLevelLoaded,
  getWordBankForLevel,
  isWordBuilderAvailableForLevel
} from './levels/registry.js';
import { getWrongPhrases } from './data/wrongPhrases.js';
import { setupKeyboard } from './components/keyboard.js';
import { setupWordBuilder } from './components/wordBuilder.js';
import { setupTenseMatchLevel } from './components/tenseMatchLevel.js';
import { setupModals } from './components/modals.js';
import { openSimpleHint } from './components/simpleHint.js';
import {
  showHelpBubble,
  showPraiseBubble,
  pickPraisePhrase,
  isPraiseBubbleOpen,
  isFirstVisitBubbleEligible,
  markFirstVisitBubbleSeen,
  hideHelpBubble
} from './components/helpBubble.js';
import { openAdminPanel } from './components/admin.js';
import { renderCategoryFilters, getCategoryButtonsForLevel } from './components/categoryFilters.js';
import { renderTimerStatusBar } from './components/timerStatusBar.js';
import { confirmExitTestMode } from './components/exitTestModal.js';
import { openSettingsModal } from './components/settingsModal.js';
import { openPreviousTaskModal } from './components/previousTaskModal.js';
import { promptLevelUpShare } from './components/levelUpShareModal.js';
import { computeFirstEntryVisibility } from './utils/hicksDisclosure.js';
import { createReadinessTracker } from './utils/testReadiness.js';
import {
  loadReadinessAttempts,
  saveReadinessAttempts,
  clearReadinessAttemptsForLevel,
  clearReadinessStorage
} from './utils/readinessStorage.js';
import {
  recordCompletedTask,
  hasCompletedTasksHistory,
  clearCompletedTasksHistory
} from './utils/previousTaskHistory.js';
import {
  recordDailyProgress,
  recordAnswerAttempt,
  flushPendingDailyStats,
  getLocalCounters,
  saveLocalCounters
} from './utils/statsTracker.js';
import {
  speakEnglishWord,
  speakErrorMessage,
  stopErrorSpeech,
  isEnglishPhraseSpeechEnabled
} from './utils/speechFeedback.js';
import {
  calculateStyleLevel,
  getUnifiedElementLevel,
  gameConfig,
  getTestSettingsForLevel
} from './config/gameConfig.js';
import { applyStyleLevelToBody } from './utils/styleTheme.js';
import { applyDynamicSplashScreen } from './utils/pwaBranding.js';
import {
  initViewportAdaptation,
  syncViewportMetrics,
  applyCustomKeyboardInputGuards,
  setCustomInputValueWithCaret,
  resolveCaretIndexFromPoint,
  ensureCaretVisibleInInput
} from './utils/platformCompat.js';
import { attachCaretDragHandle } from './utils/caretHandle.js';
import {
  checkAndApplyRemoteVersion,
  startRemoteVersionWatcher,
  onUpdateAvailable,
  applyPendingAppUpdate
} from './utils/appUpdate.js';
import {
  shareProjectContent,
  buildProjectShareText,
  buildLevelUpShareText,
  SHARE_APP_URL
} from './utils/share.js';
import { buildGuestResetState } from './utils/sessionReset.js';
import {
  loadSavedCategoriesForLevel,
  saveCategoriesForLevel,
  normalizeCategoriesForLevel
} from './utils/categoryPreferences.js';
import {
  normalizeTranslationInput,
  evaluateTranslationAnswer
} from './utils/answerChecker.js';
import {
  isNetworkOnline,
  subscribeNetworkStatus
} from './utils/networkStatus.js';
import { initExternalAnalytics, trackAnalyticsEvent } from './utils/externalAnalytics.js';
import { initFunnelLifecycle, trackFunnelStep, flushFunnelNow } from './utils/funnelTracker.js';
import { syncIndexingMeta } from './utils/indexingControl.js';
import { escapeHtml, escapeAttr, toSafeNonNegativeInt } from './utils/security.js';
import {
  openAuthPromptModal,
  resetAuthPromptSessionState
} from './utils/authPrompt.js';
import {
  getAnswerInputPlaceholder,
  getAnswerInputAriaLabel
} from './utils/inputHint.js';

const REGISTERED_FLAG_STORAGE_KEY = 'rkai_has_registered_google';
const INPUT_MODE_STORAGE_KEY = 'rkai_answer_input_mode';
const ENTRY_STAGE_STORAGE_KEY = 'rkai_entry_stage';
const MODE_TABS_UNLOCKED_KEY = 'rkai_mode_tabs_unlocked';
const WORDS_TO_LETTERS_THRESHOLD = 5;

function readSavedEntryStage() {
  try {
    return localStorage.getItem(ENTRY_STAGE_STORAGE_KEY) === 'words' ? 'words' : 'tense_match';
  } catch (_) {
    return 'tense_match';
  }
}

function saveEntryStage(stage) {
  try {
    localStorage.setItem(ENTRY_STAGE_STORAGE_KEY, stage === 'words' ? 'words' : 'tense_match');
  } catch (_) {}
}

function readSavedInputMode() {
  try {
    return localStorage.getItem(INPUT_MODE_STORAGE_KEY) === 'letters' ? 'letters' : 'words';
  } catch (_) {
    return 'words';
  }
}

function saveInputMode(mode) {
  try {
    localStorage.setItem(INPUT_MODE_STORAGE_KEY, mode === 'words' ? 'words' : 'letters');
  } catch (_) {}
}

function readModeTabsUnlocked() {
  try {
    return localStorage.getItem(MODE_TABS_UNLOCKED_KEY) === 'true';
  } catch (_) {
    return false;
  }
}

function saveModeTabsUnlocked(unlocked) {
  try {
    localStorage.setItem(MODE_TABS_UNLOCKED_KEY, unlocked ? 'true' : 'false');
  } catch (_) {}
}

function readHasRegisteredBefore() {
  try {
    return localStorage.getItem(REGISTERED_FLAG_STORAGE_KEY) === 'true';
  } catch (_) {
    return false;
  }
}

function markHasRegisteredBefore() {
  try {
    localStorage.setItem(REGISTERED_FLAG_STORAGE_KEY, 'true');
  } catch (_) {}
}

function getAuthActionButtonLabel(user, hasRegisteredBefore) {
  if (user) {
    return 'Выйти';
  }
  return hasRegisteredBefore ? 'Войти' : 'Регистрация';
}

document.addEventListener('DOMContentLoaded', () => {
  const app = document.querySelector('#app');
  syncIndexingMeta();
  initViewportAdaptation();
  applyDynamicSplashScreen().catch(() => {});
  initExternalAnalytics();

  let lastFunnelStep = 'landing_open';
  const recordStep = (step, options = {}) => {
    lastFunnelStep = step;
    trackFunnelStep(step, options);
  };
  initFunnelLifecycle(() => lastFunnelStep);

  const readinessTracker = createReadinessTracker({
    windowSize: gameConfig.readinessWindowSize,
    passThresholdRatio: gameConfig.testPassThreshold,
    pauseThresholdMs: gameConfig.readinessPauseThresholdSeconds * 1000,
    initialAttempts: loadReadinessAttempts(null, 1)
  });

  function syncReadinessForContext(user = currentUser, level = currentLevel) {
    readinessTracker.setPauseThresholdMs(
      (gameConfig.readinessPauseThresholdSeconds || 25) * 1000
    );
    const savedAttempts = loadReadinessAttempts(user, level);
    readinessTracker.loadAttempts(savedAttempts);
    saveReadinessAttempts(user, level, readinessTracker.getAttempts());
  }

  function persistCurrentReadiness(user = currentUser, level = currentLevel) {
    return saveReadinessAttempts(user, level, readinessTracker.getAttempts());
  }

  function resetReadinessForLevel(user = currentUser, level = currentLevel) {
    readinessTracker.reset();
    clearReadinessAttemptsForLevel(user, level);
  }

  function syncReadinessThresholdFromConfig() {
    readinessTracker.setPauseThresholdMs(
      (gameConfig.readinessPauseThresholdSeconds || 25) * 1000
    );
    persistCurrentReadiness();
  }

  let sessionCorrectAnswers = 0;
  let sessionIncorrectAnswers = 0;
  let guestCorrectTranslationsCount = 0;
  let correctlyTranslatedPhrasesCount = 0;
  let hasPromptedRegistrationAfterTest = false;

  let wordsCorrectCountForPrompt = 0;
  let hasPromptedLettersUpgrade = false;
  let isLettersUpgradeModalOpen = false;
  let modeTabsUnlocked = readModeTabsUnlocked();

  const initialCounters = getLocalCounters(null);
  let totalCorrectAnswers = initialCounters.correct;
  let totalIncorrectAnswers = initialCounters.incorrect;

  let pendingCategoryErrors = {};
  let pendingDirectionErrors = { ruEn: 0, enRu: 0 };
  let unsyncedAnswersCount = 0;
  const CLOUD_SYNC_BATCH_SIZE = 10;

  let entryStage = readSavedEntryStage();
  let tensePronounCursor = 0;
  let activeTenseMatch = null;

  let sessionIndex = 0;
  let currentLevel = 1;
  let activeCategories = loadSavedCategoriesForLevel(null, 1, ['statement']);
  let consecutiveErrors = 0;
  let taskErrorCount = 0;
  let hasShownHelpBubbleForTask = false;
  let hasShownFirstCorrectPraise = false;
  let currentTask = null;
  let isEnglishToRussian = false;
  let preferredInputMode = readSavedInputMode();
  let wordBuilderTokens = [];
  let activeWordBuilder = null;
  let currentInput = "";
  let lastFeedback = "";
  let lastFeedbackColor = "";
  let isAdvancingAfterSpeech = false;
  let advanceTimeoutId = null;
  let activeCaretHandle = null;

  let secondsElapsed = 0;
  let lastSyncedSeconds = 0;
  let timerInterval = null;
  let currentUser = null;
  let hasRegisteredBefore = readHasRegisteredBefore();
  let isAuthActionInProgress = false;
  let isAdminUser = false;
  let userUnsubscribe = null;
  let deferredPrompt = null;
  let lastTrackedAuthUid = null;

  let availableUpdateVersion = null;
  let isOnline = isNetworkOnline();

  const initialTestSettings = getTestSettingsForLevel(1, gameConfig);
  let isTestMode = false;
  let isExitTestDialogOpen = false;
  let testQuestionsAnswered = 0;
  let testCorrectCount = 0;
  let activeTestQuestionCount = initialTestSettings.questionCount;
  let testSecondsLeft = initialTestSettings.timeSeconds;
  let testTimerInterval = null;

  let isSoundEnabled = localStorage.getItem('rkai_sound_enabled') !== 'false';
  let isEnglishPhraseSpeechActive = isEnglishPhraseSpeechEnabled();

  const MAX_INPUT_LENGTH = 35;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  }

  function unlockModeTabs() {
    if (!modeTabsUnlocked) {
      modeTabsUnlocked = true;
      saveModeTabsUnlocked(true);
    }
  }

  function openLettersUpgradeModal() {
    if (isLettersUpgradeModalOpen) return;
    isLettersUpgradeModalOpen = true;

    const existing = document.getElementById('letters-upgrade-modal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'letters-upgrade-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'letters-upgrade-title');
    backdrop.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2000',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px',
      'background:rgba(15,23,42,0.58)',
      'backdrop-filter:blur(3px)'
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:100%',
      'max-width:420px',
      'padding:22px 20px',
      'border-radius:16px',
      'background:var(--bg,#fff)',
      'color:var(--text-h,#0f172a)',
      'border:1px solid var(--border-30,rgba(148,163,184,0.35))',
      'box-shadow:0 20px 50px rgba(0,0,0,0.28)',
      'text-align:left',
      'display:flex',
      'flex-direction:column',
      'gap:12px'
    ].join(';');

    card.innerHTML = `
      <div style="display:inline-flex;align-self:flex-start;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:800;color:#0284c7;background:rgba(2,132,199,0.12);">
        ${WORDS_TO_LETTERS_THRESHOLD} правильных ответов подряд
      </div>
      <h2 id="letters-upgrade-title" style="margin:0;font-size:20px;line-height:1.25;">
        Готовы к продвинутому уровню?
      </h2>
      <p style="margin:0;font-size:15px;line-height:1.5;opacity:0.9;">
        Вы уже уверенно собираете фразы из готовых слов — фундамент заложен. На продвинутом этапе ответы печатаются <strong>полностью по буквам</strong>: так быстрее включается мышечная память и формируется живая речь без подсказок.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.45;opacity:0.75;">
        В любом случае сверху появятся вкладки <strong>«Слова»</strong> и <strong>«Буквы»</strong> — вы сможете переключаться между ними в любой момент.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
        <button type="button" id="letters-upgrade-accept" style="min-height:46px;padding:10px 14px;border-radius:11px;border:none;background:var(--accent,#0284c7);color:#fff;font-size:15px;font-weight:700;cursor:pointer;">
          Перейти на «Буквы»
        </button>
        <button type="button" id="letters-upgrade-stay" style="min-height:44px;padding:10px 14px;border-radius:11px;border:1.5px solid var(--border-30,rgba(148,163,184,0.45));background:transparent;color:inherit;font-size:15px;font-weight:700;cursor:pointer;">
          Остаться в «Словах»
        </button>
      </div>
    `;

    backdrop.appendChild(card);
    document.body.appendChild(backdrop);

    const cleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
      isLettersUpgradeModalOpen = false;
      backdrop.remove();
    };

    const chooseStay = () => {
      unlockModeTabs();
      cleanup();
      renderTrainer();
    };

    const chooseLetters = () => {
      unlockModeTabs();
      preferredInputMode = 'letters';
      saveInputMode('letters');
      recordStep('letters_mode_opened', { oncePerSession: true });
      clearAnswerBuffers();
      lastFeedback = '';
      cleanup();
      renderTrainer();
      const inputEl = document.getElementById('answer-display');
      syncInputWithoutAutoCaret(inputEl);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        chooseStay();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        chooseStay();
      }
    });

    card.querySelector('#letters-upgrade-accept')?.addEventListener('click', chooseLetters);
    card.querySelector('#letters-upgrade-stay')?.addEventListener('click', chooseStay);
  }

  function maybePromptLettersUpgradeAfterWordBuilderCorrect() {
    if (
      isTestMode ||
      isEnglishToRussian ||
      entryStage !== 'words' ||
      getEffectiveInputMode(currentLevel) !== 'words' ||
      !isWordBuilderAvailableForLevel(currentLevel) ||
      hasPromptedLettersUpgrade
    ) {
      return;
    }

    if (wordsCorrectCountForPrompt >= WORDS_TO_LETTERS_THRESHOLD) {
      hasPromptedLettersUpgrade = true;
      openLettersUpgradeModal();
    }
  }

  function switchToWordsStage() {
    if (activeTenseMatch && typeof activeTenseMatch.getPronounIndex === 'function') {
      tensePronounCursor = activeTenseMatch.getPronounIndex();
    }
    entryStage = 'words';
    saveEntryStage('words');
    recordStep('first_interaction', { oncePerSession: true });
    recordStep('words_stage_opened', { oncePerSession: true });
    if (isWordBuilderAvailableForLevel(currentLevel)) {
      preferredInputMode = 'words';
      saveInputMode('words');
    }
    renderTrainer();
  }

  function getActiveLevelTestConfig(lvl = currentLevel) {
    return getTestSettingsForLevel(lvl, gameConfig);
  }

  function getEffectiveInputMode(lvl = currentLevel) {
    if (preferredInputMode === 'words' && isWordBuilderAvailableForLevel(lvl)) {
      return 'words';
    }
    return 'letters';
  }

  function destroyActiveCaretHandle() {
    if (activeCaretHandle && typeof activeCaretHandle.destroy === 'function') {
      activeCaretHandle.destroy();
    }
    activeCaretHandle = null;
  }

  function destroyActiveWordBuilder() {
    if (activeWordBuilder && typeof activeWordBuilder.destroy === 'function') {
      activeWordBuilder.destroy();
    }
    activeWordBuilder = null;
  }

  function destroyActiveTenseMatch() {
    if (activeTenseMatch) {
      if (typeof activeTenseMatch.getPronounIndex === 'function') {
        tensePronounCursor = activeTenseMatch.getPronounIndex();
      }
      if (typeof activeTenseMatch.destroy === 'function') {
        activeTenseMatch.destroy();
      }
    }
    activeTenseMatch = null;
  }

  function clearAnswerBuffers() {
    currentInput = "";
    wordBuilderTokens = [];
  }

  function resetViewportPosition() {
    syncViewportMetrics();
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch (_) {
      window.scrollTo(0, 0);
    }
    if (document.scrollingElement) {
      document.scrollingElement.scrollTop = 0;
      document.scrollingElement.scrollLeft = 0;
    }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (app) {
      app.scrollTop = 0;
      app.scrollLeft = 0;
    }
  }

  function syncInputWithoutAutoCaret(inputEl, fallbackCaret = null) {
    const activeInputMode = getEffectiveInputMode(currentLevel);
    if (!inputEl || isEnglishToRussian || activeInputMode !== 'letters' || isAdvancingAfterSpeech) return;
    applyCustomKeyboardInputGuards(inputEl);
    const caretPos = typeof fallbackCaret === 'number'
      ? Math.max(0, Math.min(fallbackCaret, inputEl.value.length))
      : inputEl.value.length;

    try {
      inputEl.selectionStart = inputEl.selectionEnd = caretPos;
    } catch (_) {}
    ensureCaretVisibleInInput(inputEl, caretPos);
    resetViewportPosition();
  }

  function clearPendingAdvance() {
    if (advanceTimeoutId) {
      clearTimeout(advanceTimeoutId);
      advanceTimeoutId = null;
    }
    isAdvancingAfterSpeech = false;
  }

  function stopTestTimerIfRunning() {
    if (testTimerInterval) {
      clearInterval(testTimerInterval);
      testTimerInterval = null;
    }
  }

  function getAvailableCategoriesForLevel(lvl) {
    return getCategoryButtonsForLevel(lvl).map((item) => item.id);
  }

  function applyCategoriesForLevel(lvl, user = currentUser, preferredCategories = null) {
    const available = getAvailableCategoriesForLevel(lvl);
    const resolved = Array.isArray(preferredCategories)
      ? normalizeCategoriesForLevel(preferredCategories, available)
      : loadSavedCategoriesForLevel(user, lvl, available);

    activeCategories = saveCategoriesForLevel(user, lvl, resolved, available);
    resetTaskPools();
    return activeCategories;
  }

  function syncCategoriesWithLevel(lvl, user = currentUser) {
    return applyCategoriesForLevel(lvl, user, null);
  }

  function resetAllLevelsAndCountersForLogout() {
    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    stopTestTimerIfRunning();
    clearCompletedTasksHistory();
    readinessTracker.reset();
    clearReadinessStorage(null);
    resetAuthPromptSessionState();

    const guestTestSettings = getTestSettingsForLevel(1, gameConfig);
    const resetState = buildGuestResetState({
      defaultTestSeconds: guestTestSettings.timeSeconds,
      resetGuestStorage: true
    });

    currentUser = resetState.currentUser;
    isAdminUser = resetState.isAdminUser;
    lastTrackedAuthUid = null;
    currentLevel = resetState.currentLevel;
    sessionCorrectAnswers = resetState.sessionCorrectAnswers;
    sessionIncorrectAnswers = resetState.sessionIncorrectAnswers;
    guestCorrectTranslationsCount = 0;
    correctlyTranslatedPhrasesCount = 0;
    hasPromptedRegistrationAfterTest = false;
    wordsCorrectCountForPrompt = 0;
    hasPromptedLettersUpgrade = false;
    modeTabsUnlocked = false;
    saveModeTabsUnlocked(false);
    hasShownFirstCorrectPraise = false;

    totalCorrectAnswers = resetState.totalCorrectAnswers;
    totalIncorrectAnswers = resetState.totalIncorrectAnswers;
    pendingCategoryErrors = {};
    pendingDirectionErrors = { ruEn: 0, enRu: 0 };
    unsyncedAnswersCount = 0;
    sessionIndex = resetState.sessionIndex;
    consecutiveErrors = resetState.consecutiveErrors;
    clearAnswerBuffers();
    lastFeedback = resetState.lastFeedback;
    lastFeedbackColor = resetState.lastFeedbackColor;
    secondsElapsed = resetState.secondsElapsed;
    lastSyncedSeconds = resetState.lastSyncedSeconds;
    isTestMode = resetState.isTestMode;
    isExitTestDialogOpen = false;
    testQuestionsAnswered = resetState.testQuestionsAnswered;
    testCorrectCount = resetState.testCorrectCount;
    activeTestQuestionCount = guestTestSettings.questionCount;
    testSecondsLeft = resetState.testSecondsLeft;
    activeCategories = applyCategoriesForLevel(currentLevel, null, resetState.activeCategories);

    syncReadinessForContext(null, currentLevel);
    updateStyleLevel();
    pickNewTask();
  }

  function recordAuthFunnelEvents({ authType, method }) {
    const signalStep = authType === 'registration' ? 'registration_success' : 'login_success';
    recordStep('auth_success', { oncePerSession: true, meta: { method, authType } });
    recordStep(signalStep, { oncePerSession: false, meta: { method, authType } });
    trackAnalyticsEvent(authType === 'registration' ? 'sign_up' : 'login', { method });
  }

  async function handleGoogleAuthAction() {
    if (isAuthActionInProgress) return;
    isAuthActionInProgress = true;
    renderTrainer();

    try {
      await ensureLocalAuthPersistence();
      const credential = await signInWithPopup(auth, googleProvider);
      if (credential && credential.user) {
        let isNewRegistration = false;
        try {
          const userSnap = await getDoc(doc(db, "users", credential.user.uid));
          isNewRegistration = !userSnap.exists();
        } catch (_) {
          isNewRegistration = false;
        }
        hasRegisteredBefore = true;
        markHasRegisteredBefore();
        lastTrackedAuthUid = credential.user.uid;
        recordAuthFunnelEvents({
          authType: isNewRegistration ? 'registration' : 'login',
          method: 'google'
        });
      }
    } catch (error) {
      if (error?.code !== 'auth/popup-closed-by-user' && error?.code !== 'auth/cancelled-popup-request') {
        alert("Ошибка входа через Google: " + (error?.message || error));
      }
      throw error;
    } finally {
      isAuthActionInProgress = false;
      renderTrainer();
    }
  }

  function openAuthDialog(initialMode = 'login') {
    openAuthModal({
      initialMode,
      onGoogleAuth: handleGoogleAuthAction,
      onSubmitCredentials: async ({ mode, login, password, rememberLogin }) => {
        if (isAuthActionInProgress) return;
        isAuthActionInProgress = true;
        renderTrainer();

        try {
          let authedUser = null;
          if (mode === 'register') {
            authedUser = await registerWithLoginPassword({ login, password, rememberLogin });
          } else {
            authedUser = await loginWithLoginPassword({ login, password, rememberLogin });
          }
          const pendingEvent = consumePendingAuthEvent() || (mode === 'register' ? 'registration' : 'login');
          hasRegisteredBefore = true;
          markHasRegisteredBefore();
          if (authedUser?.uid) {
            lastTrackedAuthUid = authedUser.uid;
          }
          recordAuthFunnelEvents({
            authType: pendingEvent,
            method: mode === 'register' ? 'password_register' : 'password_login'
          });
        } catch (error) {
          throw new Error(mapAuthErrorMessage(error));
        } finally {
          isAuthActionInProgress = false;
          renderTrainer();
        }
      }
    });
  }

  async function handleLogoutAction() {
    if (isAuthActionInProgress) return;
    isAuthActionInProgress = true;
    renderTrainer();

    try {
      await syncUserProgressToCloud(true);
      if (userUnsubscribe) {
        userUnsubscribe();
        userUnsubscribe = null;
      }
      resetAllLevelsAndCountersForLogout();
      await signOut(auth);
    } catch (error) {
      alert("Ошибка выхода: " + (error?.message || error));
    } finally {
      isAuthActionInProgress = false;
      renderTrainer();
    }
  }

  function maybePromptRegistrationAfterTestAttempt({
    passed = false,
    earnedCorrect = 0,
    totalQ = 0,
    unlockedLevel = currentLevel
  } = {}) {
    if (currentUser || hasPromptedRegistrationAfterTest) {
      return;
    }

    hasPromptedRegistrationAfterTest = true;
    recordStep('auth_prompt_shown', { oncePerSession: true });

    openAuthPromptModal({
      hasRegisteredBefore,
      correctCount: earnedCorrect,
      answeredCount: totalQ,
      testPassed: passed,
      unlockedLevel,
      onConfirmAuth: () => openAuthDialog(hasRegisteredBefore ? 'login' : 'register'),
      onClose: () => {
        const inputEl = document.getElementById('answer-display');
        syncInputWithoutAutoCaret(inputEl);
      }
    });
  }

  function handleToggleCategory(cat) {
    if (isTestMode) return;
    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    recordStep('first_interaction', { oncePerSession: true });
    const available = getAvailableCategoriesForLevel(currentLevel);
    if (!available.includes(cat)) return;

    const currentValid = normalizeCategoriesForLevel(activeCategories, available);
    let nextCategories;

    if (currentValid.includes(cat)) {
      const filtered = currentValid.filter(c => c !== cat);
      nextCategories = filtered.length > 0 ? filtered : [...available];
    } else {
      nextCategories = [...currentValid, cat];
    }

    activeCategories = saveCategoriesForLevel(currentUser, currentLevel, nextCategories, available);
    resetTaskPools();
    clearAnswerBuffers();
    lastFeedback = "";
    pickNewTask();
    renderTrainer();
  }

  const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
  const audioCtx = AudioCtxClass ? new AudioCtxClass() : null;

  function playSound(type) {
    if (!isSoundEnabled || !audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } else if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, audioCtx.currentTime);
      osc.frequency.setValueAtTime(100, audioCtx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.2);
    }
  }

  function speakCorrectAnswerAndWait(spokenText, onDone) {
    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (advanceTimeoutId) {
        clearTimeout(advanceTimeoutId);
        advanceTimeoutId = null;
      }
      if (typeof onDone === 'function') {
        onDone();
      }
    };

    if (!isEnglishPhraseSpeechActive || !spokenText || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      finishOnce();
      return;
    }

    const estimatedMs = Math.min(3500, Math.max(1400, spokenText.length * 95 + 600));
    advanceTimeoutId = setTimeout(finishOnce, estimatedMs);

    speakEnglishWord(spokenText, {
      rate: 0.92,
      pitch: 1.0,
      onEnd: () => {
        setTimeout(finishOnce, 180);
      }
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        await reg.update();
      } catch (_) {}
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'SW_UPDATED') {
        checkAndApplyRemoteVersion(true);
      }
    });
  }

  window.addEventListener('error', (event) => {
    const isAssetError = event?.target && (event.target.tagName === 'SCRIPT' || event.target.tagName === 'LINK');
    if (isAssetError) {
      checkAndApplyRemoteVersion(true);
    }
  }, true);

  subscribeNetworkStatus((online) => {
    if (isOnline === online) return;
    isOnline = online;

    const prevInput = document.getElementById('answer-display');
    const savedCaret = prevInput ? prevInput.selectionStart : null;

    renderTrainer();

    const nextInput = document.getElementById('answer-display');
    syncInputWithoutAutoCaret(nextInput, savedCaret);

    if (online) {
      checkAndApplyRemoteVersion(true);
      syncUserProgressToCloud(true);
      flushFunnelNow();
    }
  });

  onUpdateAvailable((ver) => {
    const nextVer = ver || null;
    if (availableUpdateVersion === nextVer) return;
    const wasBannerShown = Boolean(availableUpdateVersion);
    availableUpdateVersion = nextVer;

    const prevInput = document.getElementById('answer-display');
    const savedCaret = prevInput ? prevInput.selectionStart : null;

    renderTrainer();

    if (wasBannerShown && !nextVer) {
      resetViewportPosition();
      requestAnimationFrame(() => {
        resetViewportPosition();
        const nextInput = document.getElementById('answer-display');
        syncInputWithoutAutoCaret(nextInput, savedCaret);
      });
      return;
    }

    const nextInput = document.getElementById('answer-display');
    syncInputWithoutAutoCaret(nextInput, savedCaret);
  });

  checkAndApplyRemoteVersion(true);
  startRemoteVersionWatcher();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    renderTrainer();
  });

  window.addEventListener('beforeunload', () => {
    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    destroyActiveCaretHandle();
    destroyActiveWordBuilder();
    destroyActiveTenseMatch();
    persistCurrentReadiness();
    syncUserProgressToCloud(true);
    flushFunnelNow();
  });

  window.addEventListener('blur', () => {
    readinessTracker.handleAwayStart(Date.now());
  });

  window.addEventListener('focus', () => {
    readinessTracker.handleAwayEnd(Date.now());
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      hideHelpBubble();
      readinessTracker.handleAwayStart(Date.now());
      clearPendingAdvance();
      stopErrorSpeech();
      if (activeCaretHandle) {
        activeCaretHandle.deactivate();
      }
      persistCurrentReadiness();
      syncUserProgressToCloud(true);
    } else if (document.visibilityState === 'visible') {
      readinessTracker.handleAwayEnd(Date.now());
      resetViewportPosition();
      if ('serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        } catch (_) {}
      }
      checkAndApplyRemoteVersion(true);
    }
  });

  function updateStyleLevel() {
    const styleLevel = calculateStyleLevel(totalCorrectAnswers);
    applyStyleLevelToBody(styleLevel);
    return styleLevel;
  }

  function getWrongPhrase(errorsCount) {
    const phrases = getWrongPhrases();
    const lvl = Math.min(Math.max(errorsCount, 1), 5);
    const list = phrases[lvl] || phrases[1];
    return list[Math.floor(Math.random() * list.length)];
  }

  function getExpectedAnswerForCurrentTask() {
    if (!currentTask) return '';
    return isEnglishToRussian
      ? (currentTask.correct || currentTask.ru || '')
      : (currentTask.en || '');
  }

  function triggerFirstCorrectPraiseIfNeeded() {
    if (isTestMode || hasShownFirstCorrectPraise || !isFirstVisitBubbleEligible('praise')) return;
    hasShownFirstCorrectPraise = true;
    markFirstVisitBubbleSeen('praise');
    showPraiseBubble({
      praiseText: pickPraisePhrase(),
      subText: 'Отличное начало — двигаемся дальше.'
    });
  }

  function triggerFirstErrorHintIfNeeded() {
    if (isTestMode || hasShownHelpBubbleForTask || !isFirstVisitBubbleEligible('hint')) return;
    hasShownHelpBubbleForTask = true;
    markFirstVisitBubbleSeen('hint');
    const expectedAnswer = getExpectedAnswerForCurrentTask();
    showHelpBubble({
      correctAnswer: expectedAnswer,
      hintText: 'Все нужные варианты и правила уже здесь — загляните в подсказку.',
      onOpenFullHint: () => openSimpleHint(currentLevel)
    });
  }

  function recordCurrentTaskError() {
    const cat = currentTask?.category || 'unknown';
    pendingCategoryErrors[cat] = (pendingCategoryErrors[cat] || 0) + 1;

    if (isEnglishToRussian) {
      pendingDirectionErrors.enRu = (pendingDirectionErrors.enRu || 0) + 1;
    } else {
      pendingDirectionErrors.ruEn = (pendingDirectionErrors.ruEn || 0) + 1;
    }
  }

  function buildErrorIncrementPayload() {
    const payload = {};
    Object.entries(pendingCategoryErrors).forEach(([cat, cnt]) => {
      if (cnt > 0) {
        payload[`errorStats.byCategory.${cat}`] = increment(cnt);
      }
    });
    if (pendingDirectionErrors.ruEn > 0) {
      payload['errorStats.byDirection.ruEn'] = increment(pendingDirectionErrors.ruEn);
    }
    if (pendingDirectionErrors.enRu > 0) {
      payload['errorStats.byDirection.enRu'] = increment(pendingDirectionErrors.enRu);
    }
    return payload;
  }

  function clearPendingErrorCounters() {
    pendingCategoryErrors = {};
    pendingDirectionErrors = { ruEn: 0, enRu: 0 };
  }

  function saveAcceptedTaskToSessionHistory(acceptedAnswerText) {
    if (!currentTask) return;

    const questionText = isEnglishToRussian ? currentTask.en : currentTask.ru;
    const expectedAnswer = getExpectedAnswerForCurrentTask();

    recordCompletedTask({
      questionText,
      direction: isEnglishToRussian ? 'en-ru' : 'ru-en',
      acceptedAnswer: acceptedAnswerText,
      expectedAnswer,
      level: currentLevel,
      category: currentTask.category || 'statement',
      isTestMode
    });
  }

  async function syncUserProgressToCloud(forceCloud = false) {
    updateStyleLevel();
    saveLocalCounters(currentUser, {
      correct: totalCorrectAnswers,
      incorrect: totalIncorrectAnswers
    });

    const deltaSeconds = secondsElapsed - lastSyncedSeconds;
    if (deltaSeconds > 0) {
      lastSyncedSeconds = secondsElapsed;
      await recordDailyProgress({
        user: currentUser,
        tasksDelta: 0,
        secondsDelta: deltaSeconds,
        flushNow: false
      });
    }

    if (!currentUser || !isNetworkOnline()) return;

    const hasPendingData =
      unsyncedAnswersCount > 0 ||
      deltaSeconds > 0 ||
      Object.keys(pendingCategoryErrors).length > 0 ||
      pendingDirectionErrors.ruEn > 0 ||
      pendingDirectionErrors.enRu > 0;

    if (!forceCloud && unsyncedAnswersCount < CLOUD_SYNC_BATCH_SIZE) {
      return;
    }

    if (!forceCloud && !hasPendingData) {
      return;
    }

    try {
      const userRef = doc(db, "users", currentUser.uid);
      const errorIncrements = buildErrorIncrementPayload();

      const updatePayload = {
        uid: currentUser.uid,
        email: currentUser.email || "anonymous",
        displayName: String(currentUser.displayName || "").slice(0, 120),
        photoURL: String(currentUser.photoURL || "").slice(0, 500),
        totalCorrect: toSafeNonNegativeInt(totalCorrectAnswers, 0),
        totalIncorrect: toSafeNonNegativeInt(totalIncorrectAnswers, 0),
        currentLessonLevel: Math.max(1, toSafeNonNegativeInt(currentLevel, 1)),
        lastActive: serverTimestamp(),
        ...errorIncrements
      };

      if (deltaSeconds > 0) {
        updatePayload.totalTimeSpent = increment(toSafeNonNegativeInt(deltaSeconds, 0));
      }

      await setDoc(userRef, updatePayload, { merge: true });
      await flushPendingDailyStats(currentUser);

      clearPendingErrorCounters();
      unsyncedAnswersCount = 0;
    } catch (error) {
      console.error("Ошибка сохранения данных:", error);
    }
  }

  async function initUserProfile(user) {
    if (!user) return { isNewUser: false };
    try {
      const userRef = doc(db, "users", user.uid);
      const docSnap = await getDoc(userRef);

      if (!docSnap.exists()) {
        const localCounters = getLocalCounters(user);
        totalCorrectAnswers = toSafeNonNegativeInt(localCounters.correct, 0);
        totalIncorrectAnswers = toSafeNonNegativeInt(localCounters.incorrect, 0);
        await ensureLevelLoaded(1, { preloadDictionaryHistory: true });
        currentLevel = 1;
        syncCategoriesWithLevel(1, user);
        syncReadinessForContext(user, currentLevel);
        pickNewTask();
        await setDoc(userRef, {
          uid: user.uid,
          email: user.email || "anonymous",
          displayName: String(user.displayName || "").slice(0, 120),
          photoURL: String(user.photoURL || "").slice(0, 500),
          isAdmin: false,
          currentLessonLevel: 1,
          totalCorrect: totalCorrectAnswers,
          totalIncorrect: totalIncorrectAnswers,
          visitCount: 1,
          totalTimeSpent: 0,
          createdAt: serverTimestamp(),
          lastLogin: serverTimestamp(),
          lastActive: serverTimestamp()
        });
        return { isNewUser: true };
      } else {
        const data = docSnap.data();
        const localCounters = getLocalCounters(user);
        totalCorrectAnswers = Math.max(
          toSafeNonNegativeInt(data.totalCorrect, 0),
          toSafeNonNegativeInt(localCounters.correct, 0)
        );
        totalIncorrectAnswers = Math.max(
          toSafeNonNegativeInt(data.totalIncorrect, 0),
          toSafeNonNegativeInt(localCounters.incorrect, 0)
        );
        saveLocalCounters(user, {
          correct: totalCorrectAnswers,
          incorrect: totalIncorrectAnswers
        });

        currentLevel = Math.max(1, toSafeNonNegativeInt(data.currentLessonLevel, 1));
        await ensureLevelLoaded(currentLevel, { preloadDictionaryHistory: true });
        syncCategoriesWithLevel(currentLevel, user);
        syncReadinessForContext(user, currentLevel);
        pickNewTask();

        updateStyleLevel();
        const extraFields = {
          lastLogin: serverTimestamp(),
          lastActive: serverTimestamp(),
          visitCount: increment(1),
          totalCorrect: totalCorrectAnswers,
          totalIncorrect: totalIncorrectAnswers
        };
        if (!data.createdAt) {
          extraFields.createdAt = data.lastLogin || serverTimestamp();
        }
        await setDoc(userRef, extraFields, { merge: true });
        return { isNewUser: false };
      }
    } catch (error) {
      console.error("Ошибка инициализации профиля:", error);
      return { isNewUser: false };
    }
  }

  onAuthStateChanged(auth, async (user) => {
    if (userUnsubscribe) {
      userUnsubscribe();
      userUnsubscribe = null;
    }

    if (user) {
      currentUser = user;
      hasRegisteredBefore = true;
      markHasRegisteredBefore();
      const { isNewUser } = await initUserProfile(user);

      const pendingEvent = consumePendingAuthEvent();
      if (lastTrackedAuthUid !== user.uid) {
        lastTrackedAuthUid = user.uid;
        const providerId = user.providerData?.[0]?.providerId || 'password';
        recordAuthFunnelEvents({
          authType: pendingEvent || (isNewUser ? 'registration' : 'login'),
          method: providerId.includes('google') ? 'google' : 'password'
        });
      }

      const userRef = doc(db, "users", user.uid);
      userUnsubscribe = onSnapshot(userRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const newAdminStatus = !!data.isAdmin;
          if (isAdminUser !== newAdminStatus) {
            isAdminUser = newAdminStatus;
            renderTrainer();
          }
        }
      });
    } else {
      resetAllLevelsAndCountersForLogout();
    }
    renderTrainer();
  });

  function getCurrentTasksForLevel(lvl) {
    return getTasksForLevel(lvl);
  }

  function pickNewTask() {
    if (!isPraiseBubbleOpen()) {
      hideHelpBubble();
    }
    taskErrorCount = 0;
    hasShownHelpBubbleForTask = false;
    readinessTracker.setPauseThresholdMs(
      (gameConfig.readinessPauseThresholdSeconds || 25) * 1000
    );
    const tasks = getCurrentTasksForLevel(currentLevel);
    const categoriesToUse = isTestMode ? getAvailableCategoriesForLevel(currentLevel) : activeCategories;
    const result = getCyclicTask(sessionIndex, tasks, categoriesToUse);
    currentTask = result.task;
    isEnglishToRussian = result.isEnglishToRussian;
    readinessTracker.beginQuestion(Date.now());
    recordStep('first_task_shown', { oncePerSession: true });
  }

  function formatTime(totalSeconds) {
    const safeSec = toSafeNonNegativeInt(totalSeconds, 0);
    const mins = Math.floor(safeSec / 60);
    const secs = safeSec % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      secondsElapsed++;
      const timerEl = document.getElementById('timer-display');
      const elementLevel = getUnifiedElementLevel(gameConfig);
      if (timerEl && elementLevel >= 3 && !isTestMode) {
        timerEl.textContent = `${formatTime(secondsElapsed)}`;
      }
    }, 1000);
  }

  function startTestMode() {
    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    stopTestTimerIfRunning();

    entryStage = 'words';
    saveEntryStage('words');

    const levelTestCfg = getActiveLevelTestConfig(currentLevel);
    isTestMode = true;
    isExitTestDialogOpen = false;
    sessionIndex = 0;
    clearAnswerBuffers();
    lastFeedback = "";
    lastFeedbackColor = "";
    testQuestionsAnswered = 0;
    testCorrectCount = 0;
    activeTestQuestionCount = levelTestCfg.questionCount;
    testSecondsLeft = levelTestCfg.timeSeconds;
    resetTaskPools();
    pickNewTask();
    renderTrainer();

    recordStep('test_started', { oncePerSession: false });
    trackAnalyticsEvent('test_start', {
      level: currentLevel,
      question_count: activeTestQuestionCount,
      time_seconds: levelTestCfg.timeSeconds
    });

    testTimerInterval = setInterval(() => {
      testSecondsLeft--;
      const testTimerEl = document.getElementById('test-timer-display');
      if (testTimerEl) {
        testTimerEl.textContent = `Осталось времени: ${formatTime(testSecondsLeft)}`;
      }

      if (testSecondsLeft <= 0) {
        finishTest(false);
      }
    }, 1000);
  }

  async function cancelTestMode() {
    if (!isTestMode || isExitTestDialogOpen) return;
    isExitTestDialogOpen = true;

    const answeredSnap = testQuestionsAnswered;
    const totalSnap = activeTestQuestionCount;
    const correctSnap = testCorrectCount;
    const remainingSecSnap = testSecondsLeft;

    let confirmed = false;
    try {
      confirmed = await confirmExitTestMode({
        answeredCount: answeredSnap,
        totalCount: totalSnap,
        correctCount: correctSnap
      });
    } finally {
      isExitTestDialogOpen = false;
    }

    if (!confirmed || !isTestMode) {
      const inputEl = document.getElementById('answer-display');
      syncInputWithoutAutoCaret(inputEl);
      return;
    }

    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    stopTestTimerIfRunning();

    const fallbackTestCfg = getActiveLevelTestConfig(currentLevel);
    isTestMode = false;
    sessionIndex = 0;
    clearAnswerBuffers();
    testQuestionsAnswered = 0;
    testCorrectCount = 0;
    activeTestQuestionCount = fallbackTestCfg.questionCount;
    testSecondsLeft = fallbackTestCfg.timeSeconds;
    lastFeedback = "Тестирование прервано";
    lastFeedbackColor = "#ca8a04";

    recordStep('test_aborted', { oncePerSession: false });
    trackAnalyticsEvent('test_abort', {
      level: currentLevel,
      answered_count: answeredSnap,
      total_count: totalSnap,
      correct_count: correctSnap,
      seconds_left: Math.max(0, remainingSecSnap)
    });

    resetTaskPools();
    pickNewTask();
    renderTrainer();
    resetViewportPosition();
  }

  async function finishTest(passed) {
    hideHelpBubble();
    clearPendingAdvance();
    stopErrorSpeech();
    stopTestTimerIfRunning();

    const totalQ = activeTestQuestionCount;
    const requiredCorrect = Math.ceil(totalQ * gameConfig.testPassThreshold);
    const earnedCorrect = testCorrectCount;
    const isPassed = Boolean(passed && earnedCorrect >= requiredCorrect);

    isTestMode = false;
    isExitTestDialogOpen = false;
    sessionIndex = 0;
    clearAnswerBuffers();

    if (isPassed) {
      const previousLevel = currentLevel;
      const unlockedLevel = currentLevel + 1;
      resetReadinessForLevel(currentUser, previousLevel);
      resetReadinessForLevel(currentUser, unlockedLevel);
      await ensureLevelLoaded(unlockedLevel, { preloadDictionaryHistory: true });
      currentLevel = unlockedLevel;
      syncCategoriesWithLevel(currentLevel, currentUser);
      await syncUserProgressToCloud(true);

      recordStep('test_passed', { oncePerSession: false });
      trackAnalyticsEvent('level_up', {
        from_level: previousLevel,
        to_level: unlockedLevel,
        correct_count: earnedCorrect,
        total_count: totalQ
      });

      pickNewTask();
      renderTrainer();

      const wantsShare = await promptLevelUpShare({
        unlockedLevel,
        correctCount: earnedCorrect,
        totalCount: totalQ
      });

      if (wantsShare) {
        await shareProjectContent({
          title: `Уровень ${unlockedLevel} в Pareto English`,
          text: buildLevelUpShareText(unlockedLevel),
          url: SHARE_APP_URL
        });
      }

      maybePromptRegistrationAfterTestAttempt({
        passed: true,
        earnedCorrect,
        totalQ,
        unlockedLevel
      });
      return;
    }

    trackAnalyticsEvent('test_fail', {
      level: currentLevel,
      correct_count: earnedCorrect,
      total_count: totalQ,
      required_correct: requiredCorrect
    });

    await syncUserProgressToCloud(true);
    alert(`Время вышло или недостаточно правильных ответов (${earnedCorrect}/${totalQ}, нужно >= ${requiredCorrect}). Вы остаетесь на текущем уровне, тренируйтесь дальше!`);
    resetTaskPools();
    pickNewTask();
    renderTrainer();

    maybePromptRegistrationAfterTestAttempt({
      passed: false,
      earnedCorrect,
      totalQ,
      unlockedLevel: currentLevel
    });
  }

  function finalizeCorrectPhraseProgress() {
    correctlyTranslatedPhrasesCount++;
    if (!currentUser && !isTestMode) {
      guestCorrectTranslationsCount++;
    }
    maybePromptLettersUpgradeAfterWordBuilderCorrect();
  }

  async function submitRuEnAnswer(rawAnswer) {
    if (isAdvancingAfterSpeech || !currentTask) return;
    const normalizedInput = normalizeTranslationInput(rawAnswer);

    if (!normalizedInput) {
      lastFeedback = "Сначала введите перевод";
      lastFeedbackColor = "#ca8a04";
      renderTrainer();
      return;
    }

    const checkResult = evaluateTranslationAnswer(normalizedInput, currentTask.en);
    await handleAnswerResult(
      checkResult.isCorrect,
      checkResult.isCorrect ? normalizedInput : "",
      checkResult.hint,
      normalizedInput
    );
  }

  async function handleAnswerResult(
    isCorrect,
    spokenEnglishText = "",
    customErrorHint = "",
    acceptedAnswerText = ""
  ) {
    if (isAdvancingAfterSpeech) return;

    recordStep('first_interaction', { oncePerSession: true });
    recordStep('first_answer_submit', { oncePerSession: true });
    if (isCorrect) {
      recordStep('first_correct_answer', { oncePerSession: true });
    }

    if (!isTestMode) {
      readinessTracker.setPauseThresholdMs(
        (gameConfig.readinessPauseThresholdSeconds || 25) * 1000
      );
      readinessTracker.recordAttempt(isCorrect, Date.now());
      persistCurrentReadiness();
    }

    const elementLevel = getUnifiedElementLevel(gameConfig);
    unsyncedAnswersCount++;

    if (isTestMode) {
      testQuestionsAnswered++;
      if (isCorrect) {
        stopErrorSpeech();
        testCorrectCount++;
        sessionCorrectAnswers++;
        saveAcceptedTaskToSessionHistory(
          acceptedAnswerText || getExpectedAnswerForCurrentTask()
        );
        const updatedCounters = await recordAnswerAttempt({
          user: currentUser,
          isCorrect: true,
          countTowardCompletedTasks: true,
          flushNow: false
        });
        totalCorrectAnswers = updatedCounters.correct;
        totalIncorrectAnswers = updatedCounters.incorrect;
        await syncUserProgressToCloud(false);
        if (elementLevel >= 5) playSound('success');
      } else {
        sessionIncorrectAnswers++;
        recordCurrentTaskError();
        const updatedCounters = await recordAnswerAttempt({
          user: currentUser,
          isCorrect: false,
          countTowardCompletedTasks: false,
          flushNow: false
        });
        totalCorrectAnswers = updatedCounters.correct;
        totalIncorrectAnswers = updatedCounters.incorrect;
        await syncUserProgressToCloud(false);
        if (elementLevel >= 5) playSound('error');
      }

      const totalQ = activeTestQuestionCount;
      const requiredCorrect = Math.ceil(totalQ * gameConfig.testPassThreshold);

      if (testQuestionsAnswered >= totalQ) {
        if (testCorrectCount >= requiredCorrect) {
          await finishTest(true);
        } else {
          await finishTest(false);
        }
        return;
      }
      sessionIndex++;
      clearAnswerBuffers();
      pickNewTask();
      renderTrainer();
      return;
    }

    if (isCorrect) {
      hideHelpBubble();
      stopErrorSpeech();
      sessionCorrectAnswers++;
      if (!isEnglishToRussian && entryStage === 'words' && getEffectiveInputMode(currentLevel) === 'words') {
        wordsCorrectCountForPrompt = Math.min(WORDS_TO_LETTERS_THRESHOLD, wordsCorrectCountForPrompt + 1);
      }
      saveAcceptedTaskToSessionHistory(
        acceptedAnswerText || getExpectedAnswerForCurrentTask()
      );
    } else {
      sessionIncorrectAnswers++;
      taskErrorCount++;
      recordCurrentTaskError();
    }

    const updatedCounters = await recordAnswerAttempt({
      user: currentUser,
      isCorrect,
      countTowardCompletedTasks: isCorrect,
      flushNow: false
    });
    totalCorrectAnswers = updatedCounters.correct;
    totalIncorrectAnswers = updatedCounters.incorrect;

    if (isCorrect) {
      consecutiveErrors = 0;

      if (elementLevel >= 1) {
        lastFeedback = "Правильно";
        lastFeedbackColor = "#16a34a";
      }

      const shouldSpeakEnglish =
        isEnglishPhraseSpeechActive &&
        elementLevel >= 5 &&
        !isEnglishToRussian &&
        Boolean(spokenEnglishText);

      if (shouldSpeakEnglish) {
        isAdvancingAfterSpeech = true;
        renderTrainer();
        triggerFirstCorrectPraiseIfNeeded();

        if (elementLevel >= 6) {
          const inputEl = document.getElementById('answer-display');
          if (inputEl) {
            inputEl.classList.add('success-flash');
          }
        }

        await syncUserProgressToCloud(false);

        speakCorrectAnswerAndWait(spokenEnglishText, () => {
          isAdvancingAfterSpeech = false;
          sessionIndex++;
          clearAnswerBuffers();
          pickNewTask();
          renderTrainer();
          finalizeCorrectPhraseProgress();
        });
        return;
      }

      if (elementLevel >= 5) {
        playSound('success');
      }

      if (elementLevel >= 6 && !isEnglishToRussian) {
        const inputEl = document.getElementById('answer-display');
        if (inputEl) {
          inputEl.classList.add('success-flash');
        }

        sessionIndex++;
        clearAnswerBuffers();

        setTimeout(() => {
          pickNewTask();
          renderTrainer();
          finalizeCorrectPhraseProgress();
        }, 300);

        await syncUserProgressToCloud(false);
        triggerFirstCorrectPraiseIfNeeded();
        return;
      }

      sessionIndex++;
      clearAnswerBuffers();
      pickNewTask();
      await syncUserProgressToCloud(false);
      renderTrainer();
      triggerFirstCorrectPraiseIfNeeded();
      finalizeCorrectPhraseProgress();
    } else {
      consecutiveErrors++;

      if (elementLevel >= 5) {
        playSound('error');
      }

      if (elementLevel >= 1 || customErrorHint) {
        const phrase = customErrorHint || getWrongPhrase(consecutiveErrors);
        lastFeedback = phrase;
        lastFeedbackColor = "#dc2626";

        if (!customErrorHint && consecutiveErrors > 1) {
          speakErrorMessage(phrase, { enabled: isSoundEnabled });
        }
      }

      if (elementLevel >= 6 && !isEnglishToRussian) {
        const inputEl = document.getElementById('answer-display');
        if (inputEl) {
          inputEl.classList.add('shake-effect');
          setTimeout(() => {
            inputEl.classList.remove('shake-effect');
          }, 400);
        }
      }

      await syncUserProgressToCloud(false);
      renderTrainer();

      if (taskErrorCount === 1) {
        triggerFirstErrorHintIfNeeded();
      }
    }
  }

  function renderTrainer() {
    destroyActiveCaretHandle();
    destroyActiveWordBuilder();
    destroyActiveTenseMatch();

    if (!currentTask) {
      pickNewTask();
    }

    syncReadinessThresholdFromConfig();
    syncViewportMetrics();
    updateStyleLevel();

    const isTenseMatchActive = entryStage === 'tense_match' && !isTestMode;
    const canUseWordBuilder = isWordBuilderAvailableForLevel(currentLevel);
    const activeInputMode = getEffectiveInputMode(currentLevel);
    const showModeTabs = canUseWordBuilder && modeTabsUnlocked && !isTestMode;
    const showWordsGoalCounter =
      canUseWordBuilder &&
      !isTestMode &&
      !isEnglishToRussian &&
      entryStage === 'words' &&
      activeInputMode === 'words' &&
      !hasPromptedLettersUpgrade;
    const clampedWordsProgress = Math.min(WORDS_TO_LETTERS_THRESHOLD, Math.max(0, wordsCorrectCountForPrompt));
    const wordsProgressPercent = Math.round((clampedWordsProgress / WORDS_TO_LETTERS_THRESHOLD) * 100);

    if (!canUseWordBuilder && wordBuilderTokens.length > 0) {
      wordBuilderTokens = [];
    }

    const elementLevel = getUnifiedElementLevel(gameConfig);
    const levelTestCfg = getActiveLevelTestConfig(currentLevel);
    const displayTestTotalQ = isTestMode ? activeTestQuestionCount : levelTestCfg.questionCount;
    const availableCategoryCount = getAvailableCategoriesForLevel(currentLevel).length;
    const sessionAnsweredCount = sessionCorrectAnswers + sessionIncorrectAnswers;

    const visibility = computeFirstEntryVisibility({
      elementLevel,
      maxElementLevel: gameConfig.maxElementLevel,
      isTestMode,
      currentLevel,
      availableCategoryCount,
      sessionAnsweredCount,
      totalCorrectAnswers,
      hasUpdateBanner: Boolean(availableUpdateVersion)
    });

    const readinessData = visibility.showReadiness ? readinessTracker.getReadiness() : null;

    const userLabelHtml = currentUser
      ? escapeHtml(currentUser.displayName || currentUser.email || 'Пользователь')
      : 'Гость';
    const authButtonLabel = escapeHtml(getAuthActionButtonLabel(currentUser, hasRegisteredBefore));
    const safeFeedbackColor = lastFeedbackColor === '#16a34a' || lastFeedbackColor === '#dc2626' || lastFeedbackColor === '#ca8a04'
      ? lastFeedbackColor
      : 'inherit';

    const answerPlaceholder = getAnswerInputPlaceholder({
      isEnglishToRussian,
      isTestMode,
      correctAnswersCount: Math.max(totalCorrectAnswers, sessionCorrectAnswers)
    });
    const answerAriaLabel = getAnswerInputAriaLabel({
      sourcePhrase: isEnglishToRussian ? currentTask?.en : currentTask?.ru,
      isEnglishToRussian
    });

    app.innerHTML = `
      <div class="app-header">
        ${visibility.showSoftUpdateBanner ? `
          <div id="soft-update-banner" style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 10px; margin-bottom: var(--ui-gap); border-radius: 8px; background: var(--surface-60-elevated); border: 1px solid var(--border-30); font-size: 12px;">
            <span style="font-weight: 600; text-align: left; line-height: 1.25;">Доступна версия v${escapeHtml(availableUpdateVersion)}</span>
            <button type="button" id="apply-soft-update-btn" style="padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; cursor: pointer; background: var(--accent, var(--accent-10)); color: #fff; border: none; flex-shrink: 0;">Обновить</button>
          </div>
        ` : ''}

        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px; margin-bottom: var(--ui-gap); gap: 6px;">
          <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
            <span style="font-weight: 800; color: var(--text-30-strong); background: var(--surface-60-elevated); padding: 2px 7px; border-radius: 6px; border: 1px solid var(--border-30); white-space: nowrap; font-size: 12px;">Pareto English</span>
            <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${userLabelHtml} · Ур. ${escapeHtml(currentLevel)}
            </span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
            ${!isOnline ? `
              <span id="network-status-badge" title="Нет подключения к интернету. Прогресс сохраняется локально." style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #ca8a04; background: #fefce8; border: 1px solid #fde047; white-space: nowrap;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #ca8a04; display: inline-block;"></span>
                Офлайн
              </span>
            ` : ''}
            ${visibility.showShareButton ? `
              <button id="share-top-btn" title="Поделиться" aria-label="Поделиться" style="background: none; border: none; cursor: pointer; font-size: 14px; color: inherit; padding: 2px; line-height: 1;">📤</button>
            ` : ''}
            ${currentUser ? `
              <button id="logout-btn" ${isAuthActionInProgress ? 'disabled' : ''} style="background: none; border: none; text-decoration: underline; cursor: pointer; font-size: 13px; color: inherit; padding: 2px; white-space: nowrap;">${authButtonLabel}</button>
            ` : `
              <button id="login-trigger-btn" ${isAuthActionInProgress ? 'disabled' : ''} style="background: none; border: none; text-decoration: underline; cursor: pointer; font-size: 13px; color: inherit; padding: 2px; white-space: nowrap;">${authButtonLabel}</button>
            `}
          </div>
        </div>

        <div id="timer-status-bar-container"></div>

        ${!isTenseMatchActive && visibility.showTestButton ? `
          <div style="margin-bottom: var(--ui-gap);">
            <button id="start-test-btn" style="width: 100%; padding: clamp(7px, 1.2dvh, 10px); font-weight: 600; font-size: clamp(13px, 2dvh, 15px); cursor: pointer; border-radius: 8px;">Перейти на ${escapeHtml(currentLevel + 1)} уровень (тест)</button>
          </div>
        ` : ''}

        ${!isTenseMatchActive ? `<div id="category-filters-container"></div>` : ''}

        ${isTestMode ? `
          <div style="margin-bottom: var(--ui-gap); background: var(--surface-60-elevated); padding: 8px 10px; border: 1px solid var(--border-30); border-radius: 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="text-align: left; min-width: 0;">
              <div style="font-weight: bold; font-size: 13px;">РЕЖИМ ТЕСТИРОВАНИЯ (${escapeHtml(testQuestionsAnswered)}/${escapeHtml(displayTestTotalQ)})</div>
              <div id="test-timer-display" style="font-size: 14px; color: #dc2626; font-weight: bold;">Осталось времени: ${escapeHtml(formatTime(testSecondsLeft))}</div>
            </div>
            <button type="button" id="exit-test-btn" class="exit-test-btn" style="padding: 7px 12px; font-size: 13px;">
              Выйти из теста
            </button>
          </div>
        ` : ''}

        ${deferredPrompt && hasPromptedLettersUpgrade && !isTestMode ? `
          <div style="margin-bottom: var(--ui-gap);">
            <button id="install-pwa-btn" style="width: 100%; padding: 8px; font-size: 14px; font-weight: bold; cursor: pointer; border-radius: 8px;">📲 Установить приложение</button>
          </div>
        ` : ''}

        ${isAdminUser ? `
          <div style="margin-bottom: var(--ui-gap); text-align: center;">
            <button id="admin-panel-btn" style="padding: 5px 12px; font-size: 12px; font-weight: bold; cursor: pointer; border-radius: 6px;">📊 Админ-панель</button>
          </div>
        ` : ''}
      </div>

      <div class="app-main">
        ${isTenseMatchActive ? `
          <div id="tense-match-root"></div>
        ` : !isEnglishToRussian ? `
          <div>
            <div style="display: flex; justify-content: center; align-items: center; gap: 20px; margin-bottom: var(--ui-gap);">
              ${visibility.showCounters ? `<div style="font-size: var(--counter-font-size); font-weight: bold; color: #16a34a;">${escapeHtml(sessionCorrectAnswers)}</div>` : ''}
              <p style="font-size: var(--task-font-size); font-weight: bold; margin: 0; line-height: 1.15;">${escapeHtml(currentTask?.ru || '')}</p>
              ${visibility.showCounters ? `<div style="font-size: var(--counter-font-size); font-weight: bold; color: #dc2626;">${escapeHtml(sessionIncorrectAnswers)}</div>` : ''}
            </div>

            ${showModeTabs ? `
              <div class="mode-switch-bar" role="tablist" aria-label="Режим ввода ответа">
                <button type="button" id="mode-words-btn" class="mode-switch-btn ${activeInputMode === 'words' ? 'is-active' : ''}">Слова</button>
                <button type="button" id="mode-letters-btn" class="mode-switch-btn ${activeInputMode === 'letters' ? 'is-active' : ''}">Буквы</button>
              </div>
            ` : ''}

            ${showWordsGoalCounter ? `
              <div class="word-builder-progress" aria-label="Прогресс до открытия PRO-режима">
                <div class="word-builder-progress__top">
                  <span>До открытия PRO-режима</span>
                  <span class="word-builder-progress__count">${escapeHtml(clampedWordsProgress)} / ${escapeHtml(WORDS_TO_LETTERS_THRESHOLD)}</span>
                </div>
                <div class="word-builder-progress__track">
                  <div class="word-builder-progress__fill" style="width: ${escapeHtml(wordsProgressPercent)}%;"></div>
                </div>
              </div>
            ` : ''}

            ${activeInputMode === 'letters' ? `
              <input type="text" id="answer-display" inputmode="none" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${escapeAttr(answerPlaceholder)}" aria-label="${escapeAttr(answerAriaLabel)}" value="${escapeAttr(currentInput)}" />
            ` : `
              <div id="word-builder"></div>
            `}

            ${visibility.showFeedback || lastFeedback ? `
              <div id="feedback-msg" style="min-height: 22px; font-size: clamp(13px, 2dvh, 15px); font-weight: bold; color: ${safeFeedbackColor}; line-height: 1.15; margin-top: clamp(4px, 0.8dvh, 8px);">${escapeHtml(lastFeedback)}</div>
            ` : ''}
          </div>
        ` : `
          <div>
            <div style="display: flex; justify-content: center; align-items: center; gap: 20px; margin-bottom: var(--ui-gap);">
              ${visibility.showCounters ? `<div style="font-size: var(--counter-font-size); font-weight: bold; color: #16a34a;">${escapeHtml(sessionCorrectAnswers)}</div>` : ''}
              <p style="font-size: var(--task-font-size); font-weight: bold; margin: 0; line-height: 1.15;">${escapeHtml(currentTask?.en || '')}</p>
              ${visibility.showCounters ? `<div style="font-size: var(--counter-font-size); font-weight: bold; color: #dc2626;">${escapeHtml(sessionIncorrectAnswers)}</div>` : ''}
            </div>

            ${visibility.showFeedback ? `
              <div id="feedback-msg" style="min-height: 22px; font-size: clamp(13px, 2dvh, 15px); font-weight: bold; margin-bottom: var(--ui-gap); color: ${safeFeedbackColor}; line-height: 1.15;">${escapeHtml(lastFeedback)}</div>
            ` : ''}
            <div id="options-container" style="display: flex; flex-direction: column; gap: clamp(6px, 1dvh, 10px);">
              ${(Array.isArray(currentTask?.options) ? currentTask.options : []).map(opt => `
                <button class="option-btn" style="font-weight: 600; cursor: pointer; text-align: center; border-radius: 8px;">${escapeHtml(opt)}</button>
              `).join('')}
            </div>
          </div>
        `}
      </div>

      <div class="app-footer">
        <div id="keyboard"></div>
      </div>
    `;

    renderTimerStatusBar({
      containerId: 'timer-status-bar-container',
      formattedTime: formatTime(secondsElapsed),
      showTimer: visibility.showTimer,
      showSoundToggle: visibility.showSoundToggle,
      isSoundEnabled,
      showSettingsButton: visibility.showSettingsButton,
      showWordsButton: !isTenseMatchActive,
      showPreviousTaskButton: !isTenseMatchActive && visibility.showPreviousTaskButton,
      hasPreviousTask: hasCompletedTasksHistory(),
      isTestMode,
      readiness: readinessData,
      showReadiness: visibility.showReadiness,
      onToggleSound: () => {
        isSoundEnabled = !isSoundEnabled;
        localStorage.setItem('rkai_sound_enabled', isSoundEnabled);
        if (!isSoundEnabled) {
          stopErrorSpeech();
        }
        renderTrainer();
      },
      onOpenSettings: () => {
        hideHelpBubble();
        clearPendingAdvance();
        stopErrorSpeech();
        recordStep('first_interaction', { oncePerSession: true });
        openSettingsModal({
          user: currentUser,
          currentLevel,
          onBeforeOpen: () => syncUserProgressToCloud(true),
          onToggleEnglishSpeech: (enabled) => {
            isEnglishPhraseSpeechActive = Boolean(enabled);
          },
          onRequestAuth: () => {
            recordStep('auth_entry_clicked', { oncePerSession: false, meta: { dedupeSuffix: 'settings' } });
            openAuthDialog(hasRegisteredBefore ? 'login' : 'register');
          }
        });
      },
      onOpenPreviousTask: () => {
        if (!hasCompletedTasksHistory()) return;
        hideHelpBubble();
        clearPendingAdvance();
        stopErrorSpeech();
        recordStep('first_interaction', { oncePerSession: true });
        openPreviousTaskModal({
          onClose: () => {
            const inputEl = document.getElementById('answer-display');
            syncInputWithoutAutoCaret(inputEl);
          }
        });
      },
      onExitTest: cancelTestMode
    });

    if (!isTenseMatchActive) {
      renderCategoryFilters({
        containerId: 'category-filters-container',
        currentLevel,
        activeCategories,
        isTestMode,
        visible: visibility.showCategoryFilters,
        onToggleCategory: handleToggleCategory
      });
    }

    const kbContainer = document.getElementById('keyboard');

    if (isTenseMatchActive) {
      if (kbContainer) kbContainer.innerHTML = '';
      activeTenseMatch = setupTenseMatchLevel({
        containerId: 'tense-match-root',
        initialPronounIndex: tensePronounCursor,
        onPlaySuccessSound: () => {
          recordStep('first_interaction', { oncePerSession: true });
          if (isSoundEnabled) playSound('success');
        },
        onSpeakPhrase: (phrase) => {
          if (isEnglishPhraseSpeechActive && phrase) {
            speakEnglishWord(phrase, { rate: 0.92, pitch: 1.0 });
          }
        },
        onRoundComplete: ({ nextPronounIndex }) => {
          tensePronounCursor = nextPronounIndex;
        },
        onGoToWords: switchToWordsStage,
        onOpenHelp: () => {
          recordStep('first_interaction', { oncePerSession: true });
          openSimpleHint(currentLevel);
        }
      });
    } else if (!isEnglishToRussian) {
      const modeLettersBtn = document.getElementById('mode-letters-btn');
      const modeWordsBtn = document.getElementById('mode-words-btn');

      if (modeLettersBtn) {
        modeLettersBtn.onclick = () => {
          if (preferredInputMode === 'letters' && activeInputMode === 'letters') return;
          unlockModeTabs();
          preferredInputMode = 'letters';
          saveInputMode('letters');
          recordStep('first_interaction', { oncePerSession: true });
          recordStep('letters_mode_opened', { oncePerSession: true });
          clearAnswerBuffers();
          lastFeedback = '';
          renderTrainer();
        };
      }

      if (modeWordsBtn) {
        modeWordsBtn.onclick = () => {
          if (!canUseWordBuilder) return;
          if (preferredInputMode === 'words' && activeInputMode === 'words') return;
          unlockModeTabs();
          preferredInputMode = 'words';
          saveInputMode('words');
          recordStep('first_interaction', { oncePerSession: true });
          recordStep('words_stage_opened', { oncePerSession: true });
          clearAnswerBuffers();
          lastFeedback = '';
          renderTrainer();
        };
      }

      if (activeInputMode === 'words') {
        if (kbContainer) {
          kbContainer.innerHTML = '';
        }
        activeWordBuilder = setupWordBuilder({
          containerId: 'word-builder',
          wordBank: getWordBankForLevel(currentLevel),
          tokens: wordBuilderTokens,
          disabled: isAdvancingAfterSpeech,
          onChange: (nextTokens, sentence) => {
            recordStep('first_interaction', { oncePerSession: true });
            wordBuilderTokens = nextTokens;
            currentInput = sentence;
          },
          onSubmit: async (nextTokens, sentence) => {
            wordBuilderTokens = nextTokens;
            currentInput = sentence;
            await submitRuEnAnswer(sentence);
          }
        });
      } else {
        const inputEl = document.getElementById('answer-display');
        let refreshShift = () => {};

        if (inputEl) {
          applyCustomKeyboardInputGuards(inputEl);

          activeCaretHandle = attachCaretDragHandle(inputEl, {
            isEnabled: () => !isEnglishToRussian && activeInputMode === 'letters' && !isAdvancingAfterSpeech && inputEl.isConnected
          });

          if (!isAdvancingAfterSpeech) {
            setCustomInputValueWithCaret(inputEl, currentInput, currentInput.length);
            syncInputWithoutAutoCaret(inputEl, currentInput.length);
          }

          const placeCaretAtClientX = (clientX) => {
            if (isAdvancingAfterSpeech || typeof clientX !== 'number') return;
            recordStep('first_interaction', { oncePerSession: true });
            currentInput = inputEl.value;
            const targetCaret = resolveCaretIndexFromPoint(inputEl, clientX);
            setCustomInputValueWithCaret(inputEl, currentInput, targetCaret);
            ensureCaretVisibleInInput(inputEl, targetCaret);
            if (activeCaretHandle) {
              activeCaretHandle.activateByTouch(targetCaret);
            }
            resetViewportPosition();
            refreshShift();
          };

          inputEl.addEventListener('click', (e) => {
            if (isAdvancingAfterSpeech) return;
            if (typeof e.clientX === 'number') {
              placeCaretAtClientX(e.clientX);
            }
          });

          inputEl.addEventListener('keydown', (e) => {
            if (e.key !== 'Tab' && e.key !== 'Enter') {
              e.preventDefault();
            }
          });
        }

        const kbApi = setupKeyboard({
          level: currentLevel,
          getInputState: () => {
            if (!inputEl) {
              return { value: currentInput, selectionStart: currentInput.length, selectionEnd: currentInput.length };
            }
            const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
            const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
            return {
              value: inputEl.value,
              selectionStart: start,
              selectionEnd: end
            };
          },
          onInput: (char) => {
            if (isAdvancingAfterSpeech || !inputEl) return;
            recordStep('first_interaction', { oncePerSession: true });
            const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
            const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
            const val = inputEl.value;

            if (val.length < MAX_INPUT_LENGTH) {
              const nextVal = val.substring(0, start) + char + val.substring(end);
              const nextCaret = start + 1;
              currentInput = nextVal;
              setCustomInputValueWithCaret(inputEl, nextVal, nextCaret);
              ensureCaretVisibleInInput(inputEl, nextCaret);
              if (activeCaretHandle) {
                activeCaretHandle.update(nextCaret, false);
              }
            }
          },
          onBackspace: () => {
            if (isAdvancingAfterSpeech || !inputEl) return;
            recordStep('first_interaction', { oncePerSession: true });
            const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
            const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
            const val = inputEl.value;

            if (start !== end) {
              const nextVal = val.substring(0, start) + val.substring(end);
              currentInput = nextVal;
              setCustomInputValueWithCaret(inputEl, nextVal, start);
              ensureCaretVisibleInInput(inputEl, start);
              if (activeCaretHandle) {
                activeCaretHandle.update(start, false);
              }
            } else if (start > 0) {
              const nextVal = val.substring(0, start - 1) + val.substring(start);
              const nextCaret = start - 1;
              currentInput = nextVal;
              setCustomInputValueWithCaret(inputEl, nextVal, nextCaret);
              ensureCaretVisibleInInput(inputEl, nextCaret);
              if (activeCaretHandle) {
                activeCaretHandle.update(nextCaret, false);
              }
            } else {
              currentInput = val;
              setCustomInputValueWithCaret(inputEl, val, 0);
              ensureCaretVisibleInInput(inputEl, 0);
              if (activeCaretHandle) {
                activeCaretHandle.update(0, false);
              }
            }
          },
          onSpace: () => {
            if (isAdvancingAfterSpeech || !inputEl) return;
            recordStep('first_interaction', { oncePerSession: true });
            const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
            const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
            const val = inputEl.value;

            if (val.length < MAX_INPUT_LENGTH) {
              const nextVal = val.substring(0, start) + " " + val.substring(end);
              const nextCaret = start + 1;
              currentInput = nextVal;
              setCustomInputValueWithCaret(inputEl, nextVal, nextCaret);
              ensureCaretVisibleInInput(inputEl, nextCaret);
              if (activeCaretHandle) {
                activeCaretHandle.update(nextCaret, false);
              }
            }
          },
          onOk: async () => {
            if (isAdvancingAfterSpeech) return;
            if (inputEl) currentInput = inputEl.value;
            await submitRuEnAnswer(currentInput);
          }
        });

        if (kbApi && typeof kbApi.refreshShiftState === 'function') {
          refreshShift = kbApi.refreshShiftState;
          refreshShift();
        }
      }
    } else {
      setupOptions();
    }

    setupModals({ currentLevel });
    if (!isTestMode) startTimer();

    const exitTestBtn = document.getElementById('exit-test-btn');
    if (exitTestBtn) {
      exitTestBtn.onclick = cancelTestMode;
    }

    const applySoftUpdateBtn = document.getElementById('apply-soft-update-btn');
    if (applySoftUpdateBtn) {
      applySoftUpdateBtn.onclick = async () => {
        const versionToApply = availableUpdateVersion;
        availableUpdateVersion = null;
        hideHelpBubble();
        clearPendingAdvance();
        stopErrorSpeech();
        renderTrainer();
        resetViewportPosition();
        await syncUserProgressToCloud(true);
        await applyPendingAppUpdate(versionToApply);
      };
    }

    const shareTopBtn = document.getElementById('share-top-btn');
    if (shareTopBtn) {
      shareTopBtn.onclick = () => {
        shareProjectContent({
          title: "Pareto English — самый эффективный тренажёр английского",
          text: buildProjectShareText(),
          url: SHARE_APP_URL
        });
      };
    }

    const startTestBtn = document.getElementById('start-test-btn');
    if (startTestBtn) {
      startTestBtn.onclick = () => {
        recordStep('first_interaction', { oncePerSession: true });
        const lvlTestCfg = getActiveLevelTestConfig(currentLevel);
        const testMins = Math.floor(lvlTestCfg.timeSeconds / 60);
        const testSecs = lvlTestCfg.timeSeconds % 60;
        const timeStr = `${testMins > 0 ? testMins + ' мин. ' : ''}${testSecs > 0 ? testSecs + ' сек.' : ''}`;

        if (confirm(`Вы переходите в режим тестирования на уровень ${currentLevel + 1}. Вам нужно ответить на ${lvlTestCfg.questionCount} вопросов за ${timeStr} (по схеме 7 рус-анг / 3 англ-рус). Начать?`)) {
          startTestMode();
        }
      };
    }

    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) {
      installBtn.onclick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          console.log('Пользователь установил PWA');
        }
        deferredPrompt = null;
        renderTrainer();
      };
    }

    const adminBtn = document.getElementById('admin-panel-btn');
    if (adminBtn) {
      adminBtn.onclick = () => {
        hideHelpBubble();
        clearPendingAdvance();
        stopErrorSpeech();
        openAdminPanel({
          onClose: () => {
            const inputEl = document.getElementById('answer-display');
            syncInputWithoutAutoCaret(inputEl);
          }
        });
      };
    }

    const loginTriggerBtn = document.getElementById('login-trigger-btn');
    if (loginTriggerBtn) {
      loginTriggerBtn.onclick = () => {
        recordStep('first_interaction', { oncePerSession: true });
        recordStep('auth_entry_clicked', { oncePerSession: false, meta: { dedupeSuffix: 'header' } });
        openAuthDialog(hasRegisteredBefore ? 'login' : 'register');
      };
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.onclick = handleLogoutAction;
    }
  }

  function setupOptions() {
    const optionButtons = document.querySelectorAll('.option-btn');
    optionButtons.forEach(btn => {
      btn.addEventListener('click', async () => {
        if (isAdvancingAfterSpeech) return;
        const chosenText = btn.textContent.trim();
        const isCorrect = chosenText === currentTask.correct;
        await handleAnswerResult(isCorrect, "", "", chosenText);
      });
    });
  }
});