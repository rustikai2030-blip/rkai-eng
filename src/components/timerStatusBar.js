// src/components/timerStatusBar.js

function clampReadinessPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function renderTimerStatusBar({
  containerId,
  formattedTime,
  showTimer,
  showSoundToggle,
  isSoundEnabled,
  showSettingsButton,
  showWordsButton = true,
  showPreviousTaskButton = false,
  hasPreviousTask = false,
  isTestMode = false,
  readiness = null,
  showReadiness = false,
  onToggleSound,
  onOpenSettings,
  onOpenPreviousTask,
  onExitTest
}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const isPrevInteractive = showPreviousTaskButton && hasPreviousTask;
  const hasSecondaryControls = Boolean(showSoundToggle || showTimer || showSettingsButton);

  const readinessPercent = readiness ? clampReadinessPercent(readiness.percent) : 0;
  const readinessStatus = readiness ? readiness.status : 'collecting';
  const readinessHint = readiness ? readiness.hint : '';
  const readinessTitle = readiness
    ? `${readiness.label} (${readiness.hint}, ср. темп: ${readiness.avgActiveSeconds}с; паузы отвлечения исключены)`
    : 'Индикатор готовности к тесту';

  container.innerHTML = `
    <div class="status-bar-stack">
      <div class="status-bar-row">
        <div class="status-bar-group">
          ${showWordsButton ? `
            <button id="words-btn" type="button" class="hud-action-btn">Слова</button>
          ` : ''}
          ${showPreviousTaskButton ? `
            <button
              type="button"
              id="prev-task-btn"
              class="hud-icon-btn"
              ${isPrevInteractive ? '' : 'disabled'}
              title="Посмотреть предыдущее задание"
              aria-label="Посмотреть предыдущее задание"
            >
              ↩
            </button>
          ` : ''}
        </div>

        ${hasSecondaryControls ? `
          <div class="status-bar-center">
            ${showSoundToggle ? `
              <button
                type="button"
                id="sound-toggle-btn"
                class="hud-icon-btn hud-icon-btn--ghost"
                title="Вкл/Выкл звук"
                aria-label="Вкл/Выкл звук"
              >
                ${isSoundEnabled ? '🔊' : '🔇'}
              </button>
            ` : ''}

            ${showTimer ? `
              <div id="timer-display" class="hud-timer">${formattedTime}</div>
            ` : ''}

            ${showSettingsButton ? `
              <button
                type="button"
                id="settings-btn"
                class="hud-icon-btn hud-icon-btn--ghost"
                title="Настройки"
                aria-label="Настройки"
              >
                ⚙️
              </button>
            ` : ''}
          </div>
        ` : ''}

        <div class="status-bar-group">
          ${isTestMode ? `
            <button
              type="button"
              id="exit-test-topbar-btn"
              class="exit-test-btn exit-test-btn--compact"
              title="Выйти из режима тестирования"
              aria-label="Выйти из теста"
            >
              Выйти
            </button>
          ` : ''}
          <button id="rules-btn" type="button" class="hud-action-btn">Помощь</button>
        </div>
      </div>

      ${showReadiness ? `
        <div
          id="test-readiness-indicator"
          class="readiness-box readiness-${readinessStatus}"
          style="--rd-progress: ${readinessPercent}%;"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow="${readinessPercent}"
          aria-label="Готовность к тесту"
          title="${readinessTitle}"
        >
          <div class="readiness-progress-bar" aria-hidden="true">
            <div class="readiness-progress-fill"></div>
          </div>
          <div class="readiness-content">
            <span class="readiness-label">Готовность к тесту: <strong>${readinessPercent}%</strong></span>
            <span class="readiness-hint">${readinessHint}</span>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const prevTaskBtn = container.querySelector('#prev-task-btn');
  if (prevTaskBtn && isPrevInteractive && typeof onOpenPreviousTask === 'function') {
    prevTaskBtn.onclick = onOpenPreviousTask;
  }

  const soundBtn = container.querySelector('#sound-toggle-btn');
  if (soundBtn && typeof onToggleSound === 'function') {
    soundBtn.onclick = onToggleSound;
  }

  const settingsBtn = container.querySelector('#settings-btn');
  if (settingsBtn && typeof onOpenSettings === 'function') {
    settingsBtn.onclick = onOpenSettings;
  }

  const exitTestBtn = container.querySelector('#exit-test-topbar-btn');
  if (exitTestBtn && typeof onExitTest === 'function') {
    exitTestBtn.onclick = onExitTest;
  }
}