// src/components/howToLearnModal.js
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const HOW_TO_LEARN_MODAL_ID = 'how-to-learn-modal';
const HOW_TO_LEARN_STYLE_ID = 'how-to-learn-modal-styles';
const HOW_TO_LEARN_OVERLAY_KEY = 'how-to-learn-modal';

export const HOW_TO_LEARN_SECTION_TITLE = 'Как обучаться?';

export const HOW_TO_LEARN_SECTIONS = Object.freeze([
  {
    title: 'О тренажёре',
    paragraphs: [
      '«Pareto English» — удобный тренажёр английского языка как для начинающих, так и для тех, кто годами не может сдвинуться с места. Полностью бесплатно и без рекламы.',
      'Интерфейс специально адаптирован под экраны мобильных телефонов. Для корректного отображения и установки приложения на устройство лучше открывать сайт через браузер Google Chrome.'
    ]
  },
  {
    title: 'Суть методики',
    paragraphs: [
      'Тренажёр устроен просто и понятно. Обычно у изучающих язык нет проблем с переводом отдельных слов — главная сложность у большинства в построении самих предложений.',
      'Поэтому в начале тренировки используется минимальный набор слов, чтобы не перегружать мозг. Когда базовые формы глаголов начнут получаться уверенно, словарный запас будет расти постепенно.'
    ]
  },
  {
    title: 'Словарь, правила и порядок заданий',
    paragraphs: [
      'Перевод всех слов всегда под рукой в словаре, а правила форм глаголов можно открыть в любой момент.',
      'Задания перемешиваются специальным алгоритмом: он снижает частые повторы и помогает равномерно прорабатывать все доступные варианты.'
    ]
  },
  {
    title: 'Как заниматься до автоматизма',
    paragraphs: [
      'Главное — регулярность. Занимайтесь понемногу, но постоянно, пока работа с глаголами не дойдёт до автоматизма. Цель — не вспоминать каждый раз правило, а выдавать готовый ответ сразу, как на родном языке.'
    ]
  },
  {
    title: 'Проверка ответов и ввод текста',
    paragraphs: [
      'В тренажёре специально нет подсказок, чтобы вы сами учились замечать и исправлять ошибки. Если совсем не получается подобрать ответ, просто посмотрите перевод в обычном переводчике.',
      'При проверке ответа лишние пробелы и регистр букв игнорируются — за исключением местоимения «I», которое всегда пишется с заглавной буквы.',
      'Для простоты в тренажёре используются сокращённые формы глаголов (don’t, won’t и др.), но при вводе засчитываются и полные формы (do not, will not и др.).'
    ]
  }
]);

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureHowToLearnStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(HOW_TO_LEARN_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = HOW_TO_LEARN_STYLE_ID;
  style.textContent = `
    #${HOW_TO_LEARN_MODAL_ID} {
      display: none;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100dvh;
      background: #f8fafc;
      color: #0f172a;
      z-index: 2350;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      padding: max(16px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom)) 16px;
      box-sizing: border-box;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      text-align: left;
    }

    #${HOW_TO_LEARN_MODAL_ID}.open {
      display: block;
    }

    .htl-wrapper {
      max-width: 560px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .htl-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 14px;
      margin-bottom: 2px;
      border-bottom: 1px solid #cbd5e1;
      gap: 10px;
    }

    .htl-title {
      margin: 0;
      font-size: 21px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
    }

    .htl-btn-icon {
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

    .htl-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      padding: 16px 18px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
      display: flex;
      flex-direction: column;
      gap: 10px;
      font-size: 15.5px;
      line-height: 1.58;
      color: #1e293b;
    }

    .htl-section-title {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      color: #0284c7;
      line-height: 1.3;
    }

    .htl-card p {
      margin: 0;
    }
  `;
  document.head.appendChild(style);
}

function getHowToLearnModalElement() {
  ensureHowToLearnStyles();
  let modal = document.getElementById(HOW_TO_LEARN_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = HOW_TO_LEARN_MODAL_ID;
    document.body.appendChild(modal);
  }
  return modal;
}

function hideHowToLearnModalDom() {
  const modal = document.getElementById(HOW_TO_LEARN_MODAL_ID);
  if (modal) {
    modal.classList.remove('open');
  }
}

export function isHowToLearnModalOpen() {
  const modal = document.getElementById(HOW_TO_LEARN_MODAL_ID);
  return Boolean(modal && modal.classList.contains('open')) || isOverlayOpen(HOW_TO_LEARN_OVERLAY_KEY);
}

export function closeHowToLearnModal() {
  closeOverlayByUi(HOW_TO_LEARN_OVERLAY_KEY, hideHowToLearnModalDom);
}

export function openHowToLearnModal() {
  const wasAlreadyOpen = isHowToLearnModalOpen();
  const modal = getHowToLearnModalElement();

  const sectionsHtml = HOW_TO_LEARN_SECTIONS.map((section) => {
    const paragraphsHtml = section.paragraphs
      .map((para) => `<p>${escapeHtml(para)}</p>`)
      .join('');

    return `
      <section class="htl-card">
        <h3 class="htl-section-title">${escapeHtml(section.title)}</h3>
        ${paragraphsHtml}
      </section>
    `;
  }).join('');

  modal.innerHTML = `
    <div class="htl-wrapper">
      <div class="htl-header">
        <h2 class="htl-title">📘 ${escapeHtml(HOW_TO_LEARN_SECTION_TITLE)}</h2>
        <button type="button" id="htl-close-btn" class="htl-btn-icon">✕ Закрыть</button>
      </div>
      ${sectionsHtml}
    </div>
  `;

  const closeBtn = modal.querySelector('#htl-close-btn');
  if (closeBtn) {
    closeBtn.onclick = () => closeHowToLearnModal();
  }

  modal.classList.add('open');
  modal.scrollTop = 0;

  if (!wasAlreadyOpen) {
    registerOverlayOpen(HOW_TO_LEARN_OVERLAY_KEY, hideHowToLearnModalDom);
  }
}