// src/components/splashSlides.js
import { trackFunnelStep } from '../utils/funnelTracker.js';
import { renderSimpleMatrixHtml } from './simpleMatrixTable.js';

const SPLASH_OVERLAY_ID = 'pareto-splash-overlay';
const AUTO_ADVANCE_MS = 6500;
const SWIPE_THRESHOLD_PX = 42;

const SPLASH_SLIDES = Object.freeze([
  {
    id: 'pain-logic',
    badge: 'Главная фишка · Логика речи',
    title: 'Годы учёбы — и ступор в речи',
    body: 'Слова и правила есть, но в голове всё собирается по-русски. Тренажёр переучивает мозг мыслить по законам английского — без зубрёжки.',
    kind: 'text',
    isLast: false
  },
  {
    id: 'simple-matrix',
    badge: 'Карта базы · Simple (9 ячеек)',
    title: 'Один глагол work — вся сетка',
    body: '7 местоимений и 9 ячеек Simple. Начинаем со среднего столбца — «Утверждения» в 3 временах, чтобы закрепить каркас до автоматизма.',
    kind: 'matrix',
    isLast: false
  },
  {
    id: 'lesson-cta',
    badge: 'Практика · Связка с уроком',
    title: 'Усиливает учителя, а не заменяет',
    body: 'Доведите базу до автоматизма здесь, чтобы приходить на занятия с готовым фундаментом.',
    ctaLabel: 'Начать тренировку',
    kind: 'cta',
    isLast: true
  }
]);

function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSlideContent(slide) {
  const matrixBlock = slide.kind === 'matrix'
    ? renderSimpleMatrixHtml({ verb: 'work', highlightLabel: 'Начинаем здесь' })
    : '';

  const ctaBlock = slide.isLast
    ? `
      <div class="splash-cta-wrap">
        <button type="button" class="splash-cta-btn" id="splash-start-btn">${escapeText(slide.ctaLabel)}</button>
      </div>
    `
    : '';

  return `
    <span class="splash-step-badge">${escapeText(slide.badge)}</span>
    <h1 class="splash-title">${escapeText(slide.title)}</h1>
    <p class="splash-body">${escapeText(slide.body)}</p>
    ${matrixBlock}
    ${ctaBlock}
  `;
}

/**
 * Показывает полноэкранную заставку из 3 слайдов с автопереключением
 * и свайпами вверх/вниз и влево/вправо.
 * @param {Object} [options]
 * @param {Function} [options.onComplete] - Вызывается после закрытия заставки или нажатия CTA.
 * @param {number} [options.autoAdvanceMs] - Интервал автопереключения между слайдами.
 * @returns {{ goTo: Function, destroy: Function }}
 */
export function showSplashSlides({ onComplete, autoAdvanceMs = AUTO_ADVANCE_MS } = {}) {
  if (typeof document === 'undefined') {
    if (typeof onComplete === 'function') onComplete();
    return { goTo: () => {}, destroy: () => {} };
  }

  const existing = document.getElementById(SPLASH_OVERLAY_ID);
  if (existing) {
    existing.remove();
  }

  trackFunnelStep('splash_shown', { oncePerSession: true });

  let currentIndex = 0;
  let isCompleted = false;
  let isDragging = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let deltaX = 0;
  let deltaY = 0;
  let autoTimerId = null;
  let leaveTimerId = null;

  const overlay = document.createElement('section');
  overlay.id = SPLASH_OVERLAY_ID;
  overlay.className = 'splash-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Введение в тренажёр Pareto English');

  overlay.innerHTML = `
    <header class="splash-topbar">
      <span class="splash-brand">Pareto English</span>
      <button type="button" class="splash-skip-btn" id="splash-skip-btn">Пропустить</button>
    </header>

    <div class="splash-viewport" id="splash-viewport">
      <div class="splash-track" id="splash-track">
        ${SPLASH_SLIDES.map((slide, idx) => `
          <article
            class="splash-slide ${slide.kind === 'matrix' ? 'splash-slide--matrix' : ''}"
            data-slide-index="${idx}"
            aria-label="${escapeText(slide.badge)}"
          >
            ${renderSlideContent(slide)}
          </article>
        `).join('')}
      </div>
    </div>

    <footer class="splash-footer">
      <div class="splash-dots" role="tablist" aria-label="Навигация по слайдам">
        ${SPLASH_SLIDES.map((slide, idx) => `
          <button
            type="button"
            class="splash-dot"
            role="tab"
            data-dot-index="${idx}"
            aria-selected="${idx === 0 ? 'true' : 'false'}"
            aria-label="${escapeText(slide.badge)}"
          ></button>
        `).join('')}
      </div>
      <p class="splash-hint" id="splash-hint">Свайпните влево/вправо или вверх/вниз</p>
    </footer>
  `;

  document.body.appendChild(overlay);

  const trackEl = overlay.querySelector('#splash-track');
  const viewportEl = overlay.querySelector('#splash-viewport');
  const dots = Array.from(overlay.querySelectorAll('.splash-dot'));
  const skipBtn = overlay.querySelector('#splash-skip-btn');
  const startBtn = overlay.querySelector('#splash-start-btn');
  const hintEl = overlay.querySelector('#splash-hint');

  function stopAutoAdvance() {
    if (autoTimerId !== null) {
      window.clearTimeout(autoTimerId);
      autoTimerId = null;
    }
  }

  function scheduleAutoAdvance() {
    stopAutoAdvance();
    if (isCompleted || currentIndex >= SPLASH_SLIDES.length - 1) return;

    autoTimerId = window.setTimeout(() => {
      if (isCompleted || isDragging) return;
      goTo(currentIndex + 1, { fromAuto: true });
    }, autoAdvanceMs);
  }

  function syncSlideUi(dragOffsetPx = 0) {
    if (!trackEl) return;
    const width = viewportEl ? viewportEl.clientWidth : overlay.clientWidth;
    const baseOffset = -currentIndex * width;
    trackEl.style.transform = `translate3d(${baseOffset + dragOffsetPx}px, 0, 0)`;

    dots.forEach((dot, idx) => {
      dot.setAttribute('aria-selected', idx === currentIndex ? 'true' : 'false');
    });

    if (hintEl) {
      hintEl.textContent = currentIndex === SPLASH_SLIDES.length - 1
        ? 'Нажмите «Начать тренировку» или свайпните для возврата'
        : 'Свайпните влево/вправо или вверх/вниз';
    }
  }

  function goTo(index, { fromAuto = false } = {}) {
    if (isCompleted) return;
    const clamped = Math.max(0, Math.min(SPLASH_SLIDES.length - 1, index));
    currentIndex = clamped;
    if (trackEl) {
      trackEl.classList.remove('is-dragging');
    }
    syncSlideUi(0);

    if (!fromAuto) {
      stopAutoAdvance();
    } else {
      scheduleAutoAdvance();
    }
  }

  function finishSplash(reason) {
    if (isCompleted) return;
    isCompleted = true;
    stopAutoAdvance();
    cleanupListeners();

    trackFunnelStep('splash_completed', {
      oncePerSession: true,
      meta: { reason: reason || 'cta', slideIndex: currentIndex }
    });

    overlay.classList.add('is-leaving');
    leaveTimerId = window.setTimeout(() => {
      overlay.remove();
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }, 260);
  }

  function handlePointerDown(event) {
    if (isCompleted) return;
    if (event.target && event.target.closest('button')) return;

    pointerId = event.pointerId;
    isDragging = true;
    startX = event.clientX;
    startY = event.clientY;
    deltaX = 0;
    deltaY = 0;
    stopAutoAdvance();

    if (trackEl) {
      trackEl.classList.add('is-dragging');
    }
    if (viewportEl && typeof viewportEl.setPointerCapture === 'function') {
      try {
        viewportEl.setPointerCapture(pointerId);
      } catch (_) {}
    }
  }

  function handlePointerMove(event) {
    if (!isDragging || event.pointerId !== pointerId) return;
    deltaX = event.clientX - startX;
    deltaY = event.clientY - startY;

    const dominantX = Math.abs(deltaX) >= Math.abs(deltaY);
    const previewOffset = dominantX ? deltaX * 0.65 : 0;
    syncSlideUi(previewOffset);
  }

  function handlePointerUp(event) {
    if (!isDragging || event.pointerId !== pointerId) return;
    isDragging = false;
    pointerId = null;

    if (trackEl) {
      trackEl.classList.remove('is-dragging');
    }

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (absX >= SWIPE_THRESHOLD_PX || absY >= SWIPE_THRESHOLD_PX) {
      const primaryDelta = absX >= absY ? deltaX : deltaY;
      if (primaryDelta < 0) {
        if (currentIndex < SPLASH_SLIDES.length - 1) {
          goTo(currentIndex + 1, { fromAuto: false });
        } else {
          syncSlideUi(0);
        }
      } else {
        goTo(currentIndex - 1, { fromAuto: false });
      }
    } else {
      syncSlideUi(0);
    }
  }

  function handleKeyDown(event) {
    if (isCompleted) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      goTo(currentIndex + 1, { fromAuto: false });
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      goTo(currentIndex - 1, { fromAuto: false });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finishSplash('escape');
    }
  }

  function handleResize() {
    if (!isCompleted) {
      syncSlideUi(0);
    }
  }

  const dotHandlers = dots.map((dot, idx) => {
    const handler = () => goTo(idx, { fromAuto: false });
    dot.addEventListener('click', handler);
    return { dot, handler };
  });

  const onSkipClick = () => finishSplash('skip');
  const onStartClick = () => finishSplash('cta');

  if (skipBtn) skipBtn.addEventListener('click', onSkipClick);
  if (startBtn) startBtn.addEventListener('click', onStartClick);
  if (viewportEl) {
    viewportEl.addEventListener('pointerdown', handlePointerDown);
    viewportEl.addEventListener('pointermove', handlePointerMove);
    viewportEl.addEventListener('pointerup', handlePointerUp);
    viewportEl.addEventListener('pointercancel', handlePointerUp);
  }
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', handleResize);

  function cleanupListeners() {
    if (skipBtn) skipBtn.removeEventListener('click', onSkipClick);
    if (startBtn) startBtn.removeEventListener('click', onStartClick);
    dotHandlers.forEach(({ dot, handler }) => dot.removeEventListener('click', handler));
    if (viewportEl) {
      viewportEl.removeEventListener('pointerdown', handlePointerDown);
      viewportEl.removeEventListener('pointermove', handlePointerMove);
      viewportEl.removeEventListener('pointerup', handlePointerUp);
      viewportEl.removeEventListener('pointercancel', handlePointerUp);
    }
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('resize', handleResize);
  }

  function destroy() {
    isCompleted = true;
    stopAutoAdvance();
    if (leaveTimerId !== null) {
      window.clearTimeout(leaveTimerId);
      leaveTimerId = null;
    }
    cleanupListeners();
    overlay.remove();
  }

  syncSlideUi(0);
  scheduleAutoAdvance();

  return {
    goTo: (idx) => goTo(idx, { fromAuto: false }),
    destroy
  };
}