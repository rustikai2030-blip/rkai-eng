// src/components/onboarding.js
import { openSimpleHint } from './simpleHint.js';
import { shareProjectContent, buildProjectShareText, SHARE_APP_URL } from '../utils/share.js';
import { trackFunnelStep } from '../utils/funnelTracker.js';
import {
  registerOverlayOpen,
  closeOverlayByUi,
  isOverlayOpen
} from '../utils/overlayStack.js';

const HIDE_INTRO_STORAGE_KEY = 'rkai_hide_intro';
const INTRO_OVERLAY_KEY = 'intro-presentation';

let activeIntroOnClose = null;

export const projectPresentationHtml = `
  <div style="font-size: 19px; color: #1e293b; display: flex; flex-direction: column; gap: 18px; line-height: 1.65;">
    <p style="margin: 0;">Сейчас существует множество отличных приложений для изучения английского языка.</p>

    <p style="margin: 0;">Но знаете ли вы, какой у них процент отсева? <b style="color: #0f172a;">Более 95% пользователей</b> бросают занятия в первые один-два месяца.</p>

    <p style="margin: 0;">На это есть серьёзная причина. Именно она не позволяет вам заговорить по-английски, даже если вы учите язык уже не первый год.</p>

    <div style="background: #ffffff; border-left: 4px solid #0284c7; padding: 14px 16px; border-radius: 0 10px 10px 0; border-top: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1;">
      <p style="margin: 0; font-size: 20px; color: #0f172a;"><b>Не стоит начинать обучение, пока вы не разберётесь в этой причине.</b></p>
    </div>

    <p style="margin: 0;">А причина в следующем.<br>В русском языке слова связываются между собой с помощью окончаний.<br>В английском эту роль берёт на себя глагол — практически вся грамматика строится вокруг его различных форм.</p>

    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px 18px;">
      <h3 style="color: #0f172a; font-size: 21px; line-height: 1.35; margin: 0 0 12px 0;">Давайте посчитаем, сколько форм глагола нужно освоить, чтобы знать английский:</h3>
      <p style="margin: 0 0 10px 0;">В английском языке существует 4 группы времён: <b style="color: #0f172a;">Simple, Continuous, Perfect, Perfect Continuous</b>.</p>
      <ul style="margin: 0 0 12px 0; padding-left: 24px; display: flex; flex-direction: column; gap: 8px;">
        <li>В каждой группе — 9 форм (настоящее, прошедшее и будущее время в утверждении, отрицании и вопросе).</li>
        <li>Для каждой из этих ячеек используется 7 основных местоимений.</li>
      </ul>
      <p style="margin: 0 0 10px 0;">Получается <b style="color: #0f172a;">4 × 9 × 7 = 252 варианта</b>.<br>И это только активный залог. Если добавить пассивный залог, количество вариантов удваивается — до <b style="color: #0f172a;">504 форм</b>, которые приходится заучивать ученику, плюс хотя бы 1 000 базовых слов.</p>
      <p style="margin: 0; color: #475569;">Неудивительно, что при таком объёме материала почти все учащиеся быстро бросают занятия.</p>
    </div>

    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px 18px;">
      <h3 style="color: #0f172a; font-size: 21px; line-height: 1.35; margin: 0 0 12px 0;">Мы же пойдём другим путём:</h3>
      <p style="margin: 0 0 10px 0;">Применим <b style="color: #0284c7;">принцип Парето (80/20)</b>:</p>
      <ul style="margin: 0 0 12px 0; padding-left: 24px; display: flex; flex-direction: column; gap: 10px;">
        <li>Полностью отбрасываем пассивный залог, так как в живой речи на него приходится не более 10%. Остаётся <b style="color: #0f172a;">252 варианта</b>.</li>
        <li>Берём только базовую группу времён — <b style="color: #0f172a;">Simple</b> (на неё приходится до 80% повседневной речи), а остальные 3 группы времён временно убираем. Остаётся <b style="color: #0f172a;">63 варианта</b>.</li>
        <li>В группе Simple все местоимения делятся всего на 2 группы (вместо 7). Считаем: <code style="font-size: 17px; padding: 3px 8px; border-radius: 6px; background: #e2e8f0; color: #0f172a;">63 ÷ 7 × 2 = <b>18 вариантов</b></code>.</li>
      </ul>
      <p style="margin: 0 0 10px 0; font-size: 20px; color: #0f172a;"><b>В итоге вместо 504 сложных форм остаётся всего 18, которые покрывают 80% разговорного языка.</b></p>
      <p style="margin: 0; color: #475569;">Звучит невероятно, но мы действительно упрощаем старт обучения в 28 раз.</p>
    </div>

    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px 18px;">
      <h3 style="color: #0f172a; font-size: 21px; line-height: 1.35; margin: 0 0 12px 0;">Почему не нужно учить 1 000 слов на старте</h3>
      <p style="margin: 0 0 10px 0;">При этом нам не нужно на старте учить 1 000 слов.</p>
      <p style="margin: 0 0 10px 0;">Чтобы довести до автоматизма базу (Simple), достаточно 7 обычных местоимений и одного глагола — например, <code style="font-size: 17px; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #0f172a;">work</code> («работать»). Сначала доводим до автоматизма базу, а потом уже можно спокойно добавлять новые слова. Это логично и, главное, интересно.</p>
      <p style="margin: 0;">Когда вы сразу начинаете заучивать большое количество слов, вы пытаетесь решить задачу в обратном порядке. Выученные слова быстро забываются, если не применять их на практике, а применять их сложно, пока построение простых предложений не доведено до максимального автоматизма.</p>
    </div>

    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px 18px;">
      <h3 style="color: #0f172a; font-size: 21px; line-height: 1.35; margin: 0 0 12px 0;">Главный секрет успеха</h3>
      <p style="margin: 0 0 10px 0;">Но эти 18 конструкций нужно не просто выучить, а довести их использование до полного автоматизма. Именно этого мы и добиваемся на наших тренажёрах.</p>
      <p style="margin: 0 0 10px 0;">Английскому языку нужно не столько обучать, сколько тренировать его. Обычная зубрёжка правил бесполезна: вы не сможете свободно говорить, пока не доведёте грамматику до автоматизма — как в родном языке. И помочь в этом могут только регулярные тренировки.</p>
      <p style="margin: 0;">Как только мы отработаем базу до автоматизма, мы добавим ещё пару правил и охватим до 95–96% языка.</p>
    </div>

    <div style="background: #f0f9ff; border: 2px solid #0284c7; padding: 18px; border-radius: 14px; text-align: center; margin-top: 4px;">
      <p style="font-weight: bold; font-size: 20px; line-height: 1.45; color: #0369a1; margin: 0;">Добро пожаловать в Pareto English — эффективный тренажёр английского языка. Обучение полностью бесплатное.</p>
    </div>
  </div>
`;

export const helpGuideHtml = `
  <div style="font-size: 18px; color: #1e293b; display: flex; flex-direction: column; gap: 16px; line-height: 1.6;">
    <button id="open-simple-scheme-btn" style="width: 100%; padding: 14px 18px; background: #0284c7; color: #ffffff; border: none; border-radius: 12px; font-size: 17px; font-weight: 700; cursor: pointer;">
      Открыть схему форм Simple
    </button>

    <div style="background: #ffffff; padding: 16px 18px; border-radius: 14px; border: 1px solid #cbd5e1;">
      <h3 style="color: #0f172a; font-size: 20px; margin: 0 0 10px 0;">Как устроен тренажёр</h3>
      <p style="margin: 0 0 10px 0;">Задания идут циклами: <b style="color: #0f172a;">7 переводов с русского на английский</b> (набор на встроенной клавиатуре) и <b style="color: #0f172a;">3 с английского на русский</b> (выбор варианта).</p>
      <p style="margin: 0;">Клавиша <code style="font-size: 16px; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #0f172a;">⇧</code> ставит заглавную букву (по умолчанию активна в начале строки), <code style="font-size: 16px; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #0f172a;">⌫</code> удаляет символ (при удержании — непрерывно), <code style="font-size: 16px; padding: 2px 7px; border-radius: 6px; background: #e2e8f0; color: #0f172a;">✓</code> проверяет ответ.</p>
    </div>

    <div style="background: #ffffff; padding: 16px 18px; border-radius: 14px; border: 1px solid #cbd5e1;">
      <h3 style="color: #0f172a; font-size: 20px; margin: 0 0 10px 0;">Уровни, фильтры и тест</h3>
      <p style="margin: 0 0 10px 0;">По мере прогресса открываются отрицания и вопросы, а также появляются кнопки фильтров категорий — можно тренировать нужный тип отдельно.</p>
      <p style="margin: 0;">Когда откроется кнопка перехода на следующий уровень, нажмите её для запуска теста на время. Для перехода нужно набрать не менее 90% правильных ответов.</p>
    </div>

    <div style="background: #ffffff; padding: 16px 18px; border-radius: 14px; border: 1px solid #cbd5e1;">
      <h3 style="color: #0f172a; font-size: 20px; margin: 0 0 10px 0;">Сохранение прогресса и PWA</h3>
      <p style="margin: 0 0 10px 0;">Войдите через Google, чтобы сохранять прогресс и статистику в облаке. Без входа тренировка работает в гостевом режиме.</p>
      <p style="margin: 0;">Сайт можно установить на экран смартфона как приложение через кнопку установки или меню браузера.</p>
    </div>

    <button id="reopen-intro-btn" style="width: 100%; padding: 14px 18px; background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 17px; font-weight: 700; cursor: pointer;">
      Показать презентацию «О проекте "Pareto English"»
    </button>
  </div>
`;

export function bindHelpGuideActions(onRequestCloseParentModal) {
  const schemeBtn = document.getElementById('open-simple-scheme-btn');
  if (schemeBtn) {
    schemeBtn.onclick = () => {
      if (typeof onRequestCloseParentModal === 'function') {
        onRequestCloseParentModal();
      }
      openSimpleHint(1);
    };
  }
}

export function isIntroHidden() {
  try {
    return localStorage.getItem(HIDE_INTRO_STORAGE_KEY) === 'true';
  } catch (_) {
    return false;
  }
}

export function setIntroHidden(hidden) {
  try {
    localStorage.setItem(HIDE_INTRO_STORAGE_KEY, hidden ? 'true' : 'false');
  } catch (_) {}
}

function hideIntroModalDom() {
  const introModal = document.getElementById('intro-presentation-modal');
  const checkbox = document.getElementById('dont-show-intro-checkbox');
  if (checkbox) {
    setIntroHidden(checkbox.checked);
  }
  if (introModal) {
    introModal.style.display = 'none';
  }
  const onCloseCallback = activeIntroOnClose;
  activeIntroOnClose = null;
  if (typeof onCloseCallback === 'function') {
    onCloseCallback();
  }
}

export function closeProjectPresentation() {
  closeOverlayByUi(INTRO_OVERLAY_KEY, hideIntroModalDom);
}

export function showProjectPresentation({ onClose } = {}) {
  trackFunnelStep('intro_opened', { oncePerSession: true });

  let introModal = document.getElementById('intro-presentation-modal');
  const wasAlreadyOpen =
    Boolean(introModal && introModal.style.display === 'flex') ||
    isOverlayOpen(INTRO_OVERLAY_KEY);

  if (!introModal) {
    introModal = document.createElement('div');
    introModal.id = 'intro-presentation-modal';
    introModal.style.cssText = [
      'display: none;',
      'position: fixed;',
      'inset: 0;',
      'width: 100%;',
      'height: 100dvh;',
      'background: #f8fafc;',
      'color: #0f172a;',
      'box-sizing: border-box;',
      'z-index: 2500;',
      'flex-direction: column;',
      'font-family: system-ui, -apple-system, sans-serif;'
    ].join(' ');

    introModal.innerHTML = `
      <div style="max-width: 680px; width: 100%; height: 100%; margin: 0 auto; display: flex; flex-direction: column; padding: max(18px, env(safe-area-inset-top)) 20px max(18px, env(safe-area-inset-bottom)); box-sizing: border-box;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 14px; border-bottom: 1px solid #cbd5e1; flex-shrink: 0;">
          <h2 id="intro-modal-title" style="margin: 0; font-size: 22px; font-weight: 700; color: #0f172a; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">О проекте "Pareto English"</h2>
          <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
            <button id="intro-share-btn" title="Поделиться" aria-label="Поделиться" style="background: none; border: none; cursor: pointer; font-size: 16px; color: inherit; padding: 4px 6px; line-height: 1;">📤</button>
            <button id="intro-close-top-btn" style="padding: 9px 15px; background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 16px; font-weight: 600; cursor: pointer;">✕</button>
          </div>
        </div>

        <div id="intro-modal-body" style="flex: 1 1 auto; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 18px 2px; text-align: left;">
          ${projectPresentationHtml}
        </div>

        <div style="flex-shrink: 0; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; flex-direction: column; gap: 10px; background: #f8fafc;">
          <label style="display: flex; align-items: center; gap: 10px; font-size: 17px; color: #1e293b; cursor: pointer; user-select: none;">
            <input type="checkbox" id="dont-show-intro-checkbox" style="width: 20px; height: 20px; accent-color: #0284c7; cursor: pointer;" />
            <span>Не показывать при следующем входе</span>
          </label>
        </div>
      </div>
    `;

    document.body.appendChild(introModal);
  }

  activeIntroOnClose = typeof onClose === 'function' ? onClose : null;

  const checkbox = document.getElementById('dont-show-intro-checkbox');
  if (checkbox) {
    checkbox.checked = isIntroHidden();
    checkbox.onchange = () => {
      setIntroHidden(checkbox.checked);
    };
  }

  const closeIntroByButton = () => {
    closeOverlayByUi(INTRO_OVERLAY_KEY, hideIntroModalDom);
  };

  const closeTopBtn = document.getElementById('intro-close-top-btn');
  const shareBtn = document.getElementById('intro-share-btn');

  if (closeTopBtn) closeTopBtn.onclick = closeIntroByButton;
  if (shareBtn) {
    shareBtn.onclick = () => {
      shareProjectContent({
        title: "Pareto English — Тренажёр английского языка",
        text: buildProjectShareText(),
        url: SHARE_APP_URL
      });
    };
  }

  introModal.style.display = 'flex';
  const bodyEl = document.getElementById('intro-modal-body');
  if (bodyEl) bodyEl.scrollTop = 0;

  if (!wasAlreadyOpen) {
    registerOverlayOpen(INTRO_OVERLAY_KEY, hideIntroModalDom);
  }
}