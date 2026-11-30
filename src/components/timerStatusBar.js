// src/components/timerStatusBar.js

export function renderTimerStatusBar({
  containerId,
  formattedTime,
  showTimer,
  showSoundToggle,
  isSoundEnabled,
  showSettingsButton,
  showPreviousTaskButton = false,
  hasPreviousTask = false,
  onToggleSound,
  onOpenSettings,
  onOpenPreviousTask
}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const isPrevInteractive = showPreviousTaskButton && hasPreviousTask;

  container.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--ui-gap); gap: 8px;">
      <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
        <button id="words-btn" style="padding: clamp(6px, 1.1dvh, 9px) 12px; font-size: 14px; font-weight: 600; cursor: pointer;">Слова</button>
        <button
          type="button"
          id="prev-task-btn"
          ${isPrevInteractive ? '' : 'disabled'}
          title="Посмотреть предыдущее задание"
          aria-label="Посмотреть предыдущее задание"
          style="
            padding: clamp(6px, 1.1dvh, 9px) 10px;
            font-size: 13px;
            font-weight: 700;
            cursor: ${isPrevInteractive ? 'pointer' : 'default'};
            opacity: ${hasPreviousTask ? '1' : '0.45'};
            visibility: ${showPreviousTaskButton ? 'visible' : 'hidden'};
            border-radius: 6px;
            white-space: nowrap;
          "
        >
          ↩ Пред.
        </button>
      </div>

      <div style="display: flex; align-items: center; justify-content: center; gap: 10px;">
        <button
          type="button"
          id="sound-toggle-btn"
          style="
            background: none;
            border: none;
            cursor: pointer;
            font-size: 16px;
            padding: 2px;
            line-height: 1;
            visibility: ${showSoundToggle ? 'visible' : 'hidden'};
          "
          title="Вкл/Выкл звук"
          aria-label="Вкл/Выкл звук"
        >
          ${isSoundEnabled ? '🔊' : '🔇'}
        </button>

        <div
          id="timer-display"
          style="
            font-size: 14px;
            font-weight: bold;
            min-width: 42px;
            text-align: center;
            visibility: ${showTimer ? 'visible' : 'hidden'};
          "
        >
          ${formattedTime}
        </div>

        <button
          type="button"
          id="settings-btn"
          style="
            background: none;
            border: none;
            cursor: pointer;
            font-size: 16px;
            padding: 2px;
            line-height: 1;
            visibility: ${showSettingsButton ? 'visible' : 'hidden'};
          "
          title="Настройки"
          aria-label="Настройки"
        >
          ⚙️
        </button>
      </div>

      <button id="rules-btn" style="padding: clamp(6px, 1.1dvh, 9px) 12px; font-size: 14px; font-weight: 600; cursor: pointer; flex-shrink: 0;">Правила</button>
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
}