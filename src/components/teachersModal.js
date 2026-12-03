// src/components/teachersModal.js
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const TEACHERS_MODAL_ID = 'teachers-modal';
const TEACHERS_STYLE_ID = 'teachers-modal-styles';
const TEACHERS_OVERLAY_KEY = 'teachers-modal';

export const TEACHERS_SECTION_TITLE = 'Для преподавателей';

export const TEACHERS_INFO_PARAGRAPHS = Object.freeze([
  'Уважаемые преподаватели!',
  'На занятиях по английскому языку часто не хватает учебного времени, чтобы довести базовые формы глаголов до уверенного автоматизма — на уроке хочется больше говорить, разбирать живые ситуации и работать со смыслами. Этот тренажёр берёт на себя рутинную тренировку базы и становится для вас и ваших учеников практичным помощником между занятиями.',
  'Вы можете задавать ученикам посильную норму наработки в тренажёре и легко проверять её выполнение: ученик может прислать вам скриншот раздела «Статистика», где отображается его аккаунт, выполненные задания и затраченное время.',
  'Если вам не хватает каких-то сценариев, слов или функций для работы со студентами, напишите нам в разделе ошибок и рекомендаций — мы будем рады учесть ваши пожелания при развитии тренажёра.'
]);

function ensureTeachersStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(TEACHERS_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = TEACHERS_STYLE_ID;
  style.textContent = `
    #${TEACHERS_MODAL_ID} {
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

    #${TEACHERS_MODAL_ID}.open {
      display: block;
    }

    .tc-wrapper {
      max-width: 560px;
      margin: 0 auto;
    }

    .tc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 14px;
      margin-bottom: 16px;
      border-bottom: 1px solid #cbd5e1;
      gap: 10px;
    }

    .tc-title {
      margin: 0;
      font-size: 21px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
    }

    .tc-btn-icon {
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

    .tc-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      padding: 18px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
      display: flex;
      flex-direction: column;
      gap: 14px;
      font-size: 16px;
      line-height: 1.6;
      color: #1e293b;
    }

    .tc-card p {
      margin: 0;
    }

    .tc-greeting {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
    }

    .tc-callout {
      background: #f0f9ff;
      border-left: 4px solid #0284c7;
      border-radius: 0 10px 10px 0;
      padding: 12px 14px;
      color: #0f172a;
    }
  `;
  document.head.appendChild(style);
}

function getTeachersModalElement() {
  ensureTeachersStyles();
  let modal = document.getElementById(TEACHERS_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = TEACHERS_MODAL_ID;
    document.body.appendChild(modal);
  }
  return modal;
}

function hideTeachersModalDom() {
  const modal = document.getElementById(TEACHERS_MODAL_ID);
  if (modal) {
    modal.classList.remove('open');
  }
}

export function isTeachersModalOpen() {
  const modal = document.getElementById(TEACHERS_MODAL_ID);
  return Boolean(modal && modal.classList.contains('open')) || isOverlayOpen(TEACHERS_OVERLAY_KEY);
}

export function closeTeachersModal() {
  closeOverlayByUi(TEACHERS_OVERLAY_KEY, hideTeachersModalDom);
}

export function openTeachersModal() {
  const wasAlreadyOpen = isTeachersModalOpen();
  const modal = getTeachersModalElement();

  const [greeting, assistantPara, controlPara, feedbackPara] = TEACHERS_INFO_PARAGRAPHS;

  modal.innerHTML = `
    <div class="tc-wrapper">
      <div class="tc-header">
        <h2 class="tc-title">🎓 ${TEACHERS_SECTION_TITLE}</h2>
        <button type="button" id="tc-close-btn" class="tc-btn-icon">✕ Закрыть</button>
      </div>

      <div class="tc-card">
        <p class="tc-greeting">${greeting}</p>
        <p>${assistantPara}</p>
        <div class="tc-callout">
          <p>${controlPara}</p>
        </div>
        <p>${feedbackPara}</p>
      </div>
    </div>
  `;

  const closeBtn = modal.querySelector('#tc-close-btn');
  if (closeBtn) {
    closeBtn.onclick = () => closeTeachersModal();
  }

  modal.classList.add('open');
  modal.scrollTop = 0;

  if (!wasAlreadyOpen) {
    registerOverlayOpen(TEACHERS_OVERLAY_KEY, hideTeachersModalDom);
  }
}