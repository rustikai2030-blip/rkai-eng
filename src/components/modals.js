// src/components/modals.js
import { getDictionaryForLevel, ensureLevelLoaded } from '../levels/registry.js';
import { helpGuideHtml, showProjectPresentation } from './onboarding.js';
import { openSimpleHint } from './simpleHint.js';
import { speakEnglishWord, stopErrorSpeech } from '../utils/speechFeedback.js';
import { escapeHtml, escapeAttr } from '../utils/security.js';
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const MAIN_MODAL_OVERLAY_KEY = 'main-modal';
let activeLessonLevel = 1;

function renderDictionaryWordRow(wordItem) {
  const safeEnAttr = escapeAttr(wordItem?.en || '');
  const safeEnHtml = escapeHtml(wordItem?.en || '');
  const safeRuHtml = escapeHtml(wordItem?.ru || '');
  const safeNoteHtml = wordItem?.note
    ? `<span style="font-size: 12px; font-weight: 600; color: #0369a1; background: #f0f9ff; border: 1px solid #bae6fd; padding: 2px 8px; border-radius: 999px; white-space: nowrap;">${escapeHtml(wordItem.note)}</span>`
    : '';

  return `
    <div
      class="dict-word-row"
      data-en="${safeEnAttr}"
      role="button"
      tabindex="0"
      style="
        background: #ffffff;
        padding: 13px 16px;
        border-radius: 10px;
        border: 1px solid #cbd5e1;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px 12px;
        cursor: pointer;
        transition: border-color 0.2s ease, background-color 0.2s ease;
      "
    >
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0;">
        <span style="font-size: 16px; opacity: 0.8;">🔊</span>
        <span style="color: #0284c7; font-size: 20px; font-weight: 800;">${safeEnHtml}</span>
        ${safeNoteHtml}
      </div>
      <span style="color: #475569; font-size: 17px; font-weight: 600; text-align: right; margin-left: auto;">${safeRuHtml}</span>
    </div>
  `;
}

function renderDictionarySectionDivider(labelText = 'Ранее изученные слова') {
  return `
    <div style="margin: 8px 0 4px;">
      <div style="border-top: 2px solid #cbd5e1; margin-bottom: 8px;"></div>
      <div style="font-size: 12px; font-weight: 700; color: #64748b; letter-spacing: 0.04em; text-transform: uppercase;">
        ${escapeHtml(labelText)}
      </div>
    </div>
  `;
}

function hideMainModalDom() {
  stopErrorSpeech();
  const modal = document.getElementById('modal');
  if (modal) {
    modal.style.display = 'none';
  }
}

export function setupModals({ currentLevel = 1 } = {}) {
  activeLessonLevel = Math.max(1, Number(currentLevel) || 1);

  if (!document.getElementById('modal')) {
    const modalDiv = document.createElement('div');
    modalDiv.id = 'modal';
    modalDiv.style.cssText = [
      'display: none;',
      'position: fixed;',
      'inset: 0;',
      'width: 100%;',
      'height: 100dvh;',
      'background: #f8fafc;',
      'color: #0f172a;',
      'padding: calc(env(safe-area-inset-top, 0px) + 12px) 14px calc(env(safe-area-inset-bottom, 0px) + 16px);',
      'box-sizing: border-box;',
      'overflow-y: auto;',
      '-webkit-overflow-scrolling: touch;',
      'text-align: left;',
      'z-index: 1000;',
      'font-family: system-ui, -apple-system, sans-serif;'
    ].join(' ');

    modalDiv.innerHTML = `
      <div style="max-width: 680px; margin: 0 auto;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid #cbd5e1; gap: 12px;">
          <h2 id="modal-title" style="margin: 0; font-size: 22px; font-weight: 800; color: #0f172a;">Словарь</h2>
          <button
            id="close-modal"
            aria-label="Закрыть"
            style="
              width: 34px;
              height: 34px;
              border-radius: 999px;
              border: 1px solid #cbd5e1;
              background: #ffffff;
              color: #0f172a;
              font-size: 16px;
              font-weight: 700;
              line-height: 1;
              display: flex;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              flex-shrink: 0;
            "
          >✕</button>
        </div>
        <div id="modal-content" style="display: flex; flex-direction: column; gap: 10px; line-height: 1.4;"></div>
      </div>
    `;
    document.body.appendChild(modalDiv);
  }

  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modal-title');
  const modalContent = document.getElementById('modal-content');

  function openModal(titleText, contentHtml) {
    const wasAlreadyOpen = modal.style.display === 'block' || isOverlayOpen(MAIN_MODAL_OVERLAY_KEY);
    modalTitle.textContent = String(titleText ?? '');
    modalContent.innerHTML = contentHtml;
    modal.style.display = 'block';
    modal.scrollTop = 0;

    if (!wasAlreadyOpen) {
      registerOverlayOpen(MAIN_MODAL_OVERLAY_KEY, hideMainModalDom);
    }
  }

  const wordsBtn = document.getElementById('words-btn');
  if (wordsBtn) {
    wordsBtn.onclick = async () => {
      const targetLevel = activeLessonLevel;
      openModal(
        `Словарь · Ур. ${targetLevel}`,
        `<div style="font-size: 14px; color: #64748b; padding: 8px 0;">Загрузка словаря...</div>`
      );

      await ensureLevelLoaded(targetLevel, { preloadDictionaryHistory: true });

      const { newWords, previousWords } = getDictionaryForLevel(targetLevel);

      const previousSectionHtml = previousWords.length > 0
        ? `${renderDictionarySectionDivider()}${previousWords.map(w => renderDictionaryWordRow(w)).join('')}`
        : '';

      const html = `
        <div style="font-size: 13px; color: #475569; margin-bottom: 2px;">
          Нажмите на слово, чтобы прослушать произношение
        </div>
        ${newWords.map(w => renderDictionaryWordRow(w)).join('')}
        ${previousSectionHtml}
      `;

      openModal(`Словарь · Ур. ${targetLevel}`, html);

      const wordRows = modalContent.querySelectorAll('.dict-word-row');
      wordRows.forEach((row) => {
        const triggerSpeak = () => {
          const wordToSpeak = row.getAttribute('data-en');

          wordRows.forEach((r) => {
            r.style.borderColor = '#cbd5e1';
            r.style.backgroundColor = '#ffffff';
          });

          row.style.borderColor = '#0284c7';
          row.style.backgroundColor = '#f0f9ff';

          speakEnglishWord(wordToSpeak, {
            onEnd: () => {
              row.style.borderColor = '#cbd5e1';
              row.style.backgroundColor = '#ffffff';
            }
          });
        };

        row.addEventListener('click', triggerSpeak);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerSpeak();
          }
        });
      });
    };
  }

  const rulesBtn = document.getElementById('rules-btn');
  if (rulesBtn) {
    rulesBtn.textContent = "Помощь";
    rulesBtn.onclick = () => {
      openSimpleHint(activeLessonLevel);
    };
  }

  const closeModal = document.getElementById('close-modal');
  if (closeModal) {
    closeModal.onclick = () => {
      closeOverlayByUi(MAIN_MODAL_OVERLAY_KEY, hideMainModalDom);
    };
  }
}

export function openHelpGuideModal() {
  setupModals({ currentLevel: activeLessonLevel });
  const modal = document.getElementById('modal');
  const modalTitle = document.getElementById('modal-title');
  const modalContent = document.getElementById('modal-content');
  const wasAlreadyOpen = modal.style.display === 'block' || isOverlayOpen(MAIN_MODAL_OVERLAY_KEY);

  modalTitle.textContent = "Помощь";
  modalContent.innerHTML = helpGuideHtml;
  modal.style.display = 'block';
  modal.scrollTop = 0;

  if (!wasAlreadyOpen) {
    registerOverlayOpen(MAIN_MODAL_OVERLAY_KEY, hideMainModalDom);
  }

  const reopenIntroBtn = document.getElementById('reopen-intro-btn');
  if (reopenIntroBtn) {
    reopenIntroBtn.onclick = () => {
      modal.style.display = 'block';
      if (!isOverlayOpen(MAIN_MODAL_OVERLAY_KEY)) {
        registerOverlayOpen(MAIN_MODAL_OVERLAY_KEY, hideMainModalDom);
      }
      showProjectPresentation();
    };
  }
}