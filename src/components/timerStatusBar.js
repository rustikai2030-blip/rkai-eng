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

  const readinessPercent = readiness ? clampReadinessPercent(readiness.percent) : 0;
  const readinessStatus = readiness ? readiness.status : 'collecting';
  const readinessHint = readiness ? readiness.hint : '';
  const readinessTitle = readiness
    ? `${readiness.label} (${readiness.hint}, ср. темп: ${readiness.avgActiveSeconds}с; паузы отвлечения исключены)`
    : 'Индикатор готовности к тесту';

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 4px; margin-bottom: var(--ui-gap); width: 100%; min-width: 0; box-sizing: border-box;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%; min-width: 0; box-sizing: border-box;">
        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          <button id="words-btn" style="padding: clamp(6px, 1.1dvh, 9px) 10px; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap;">Слова</button>
          ${showPreviousTaskButton ? `
            <button
              type="button"
              id="prev-task-btn"
              ${isPrevInteractive ? '' : 'disabled'}
              title="Посмотреть предыдущее задание"
              aria-label="Посмотреть предыдущее задание"
              style="
                padding: clamp(6px, 1.1dvh, 9px) 8px;
                font-size: 15px;
                font-weight: 700;
                line-height: 1;
                cursor: ${isPrevInteractive ? 'pointer' : 'default'};
                opacity: ${hasPreviousTask ? '1' : '0.45'};
                border-radius: 6px;
                white-space: nowrap;
              "
            >
              ↩
            </button>
          ` : ''}
        </div>

        <div style="display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; flex: 1 1 auto;">
          ${showSoundToggle ? `
            <button
              type="button"
              id="sound-toggle-btn"
              style="
                background: none;
                border: none;
                cursor: pointer;
                font-size: 15px;
                padding: 2px;
                line-height: 1;
              "
              title="Вкл/Выкл звук"
              aria-label="Вкл/Выкл звук"
            >
              ${isSoundEnabled ? '🔊' : '🔇'}
            </button>
          ` : ''}

          ${showTimer ? `
            <div
              id="timer-display"
              style="
                font-size: 13px;
                font-weight: bold;
                min-width: 36px;
                text-align: center;
              "
            >
              ${formattedTime}
            </div>
          ` : ''}

          ${showSettingsButton ? `
            <button
              type="button"
              id="settings-btn"
              style="
                background: none;
                border: none;
                cursor: pointer;
                font-size: 15px;
                padding: 2px;
                line-height: 1;
              "
              title="Настройки"
              aria-label="Настройки"
            >
              ⚙️
            </button>
          ` : ''}
        </div>

        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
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
          <button id="rules-btn" style="padding: clamp(6px, 1.1dvh, 9px) 10px; font-size: 14px; font-weight: 600; cursor: pointer; flex-shrink: 0; white-space: nowrap;">Правила</button>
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