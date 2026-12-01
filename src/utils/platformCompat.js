// src/utils/platformCompat.js

/**
 * Определяет окружение браузера и платформы без поломки стандартного поведения Chrome.
 */
export function getPlatformInfo() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      isYandex: false,
      isIos: false,
      isAndroid: false,
      isMobile: false,
      isStandalone: false
    };
  }

  const ua = navigator.userAgent || '';
  const isYandex = /YaBrowser|Yandex/i.test(ua);
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIos || isAndroid || /Mobile|Mobi/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    Boolean(navigator.standalone);

  return {
    isYandex,
    isIos,
    isAndroid,
    isMobile,
    isStandalone
  };
}

/**
 * Обновляет CSS-переменную --app-vh с учётом visualViewport,
 * чтобы нижняя панель Яндекс Браузера и других браузеров не перекрывала интерфейс.
 */
export function syncViewportMetrics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const vv = window.visualViewport;
  const activeHeight = vv && vv.height > 0 ? vv.height : window.innerHeight;
  const vhUnitPx = Math.max(3.2, activeHeight * 0.01);

  document.documentElement.style.setProperty('--app-vh', `${vhUnitPx}px`);
}

/**
 * Запускает отслеживание размеров окна и visualViewport для кроссплатформенной адаптации.
 * Возвращает функцию очистки слушателей.
 */
export function initViewportAdaptation() {
  if (typeof window === 'undefined') return () => {};

  syncViewportMetrics();

  const onResize = () => syncViewportMetrics();
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', onResize, { passive: true });
    vv.addEventListener('scroll', onResize, { passive: true });
  }

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    if (vv) {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
    }
  };
}

/**
 * Блокирует появление системной клавиатуры при работе со встроенной клавиатурой тренажёра,
 * сохраняя работу курсора (selectionStart / selectionEnd) и выделения.
 */
export function applyCustomKeyboardInputGuards(inputEl) {
  if (!inputEl) return;

  const { isYandex, isMobile } = getPlatformInfo();

  inputEl.setAttribute('inputmode', 'none');
  inputEl.setAttribute('autocomplete', 'off');
  inputEl.setAttribute('autocorrect', 'off');
  inputEl.setAttribute('autocapitalize', 'off');
  inputEl.setAttribute('spellcheck', 'false');

  // Для мобильных устройств и Яндекс Браузера readOnly подавляет системную клавиатуру,
  // а позицию курсора при касании/клике мы задаём программно.
  if (isYandex || isMobile) {
    inputEl.readOnly = true;
  } else {
    inputEl.readOnly = false;
  }
}

/**
 * Вычисляет индекс символа в однострочном input по горизонтальной координате clientX.
 * Позволяет плавно ставить курсор между буквами даже на мобильных экранах с readOnly.
 */
export function resolveCaretIndexFromPoint(inputEl, clientX) {
  if (!inputEl || typeof document === 'undefined') {
    return String(inputEl?.value ?? '').length;
  }

  const text = String(inputEl.value ?? '');
  if (!text.length) return 0;

  const rect = inputEl.getBoundingClientRect();
  const style = window.getComputedStyle(inputEl);
  const paddingLeft = parseFloat(style.paddingLeft) || 0;
  const paddingRight = parseFloat(style.paddingRight) || 0;
  const scrollLeft = inputEl.scrollLeft || 0;

  const measurer = document.createElement('span');
  measurer.style.position = 'fixed';
  measurer.style.visibility = 'hidden';
  measurer.style.pointerEvents = 'none';
  measurer.style.whiteSpace = 'pre';
  measurer.style.font = style.font;
  measurer.style.fontFamily = style.fontFamily;
  measurer.style.fontSize = style.fontSize;
  measurer.style.fontWeight = style.fontWeight;
  measurer.style.letterSpacing = style.letterSpacing;
  measurer.style.top = '-9999px';
  measurer.style.left = '-9999px';

  document.body.appendChild(measurer);

  let bestIndex = 0;
  try {
    let totalTextWidth = 0;
    for (let i = 0; i < text.length; i++) {
      measurer.textContent = text.slice(0, i + 1);
      totalTextWidth = measurer.getBoundingClientRect().width;
    }

    const innerWidth = Math.max(0, rect.width - paddingLeft - paddingRight);
    const textAlign = style.textAlign;
    let contentStartX = rect.left + paddingLeft - scrollLeft;

    if (textAlign === 'center' && totalTextWidth < innerWidth) {
      contentStartX = rect.left + paddingLeft + (innerWidth - totalTextWidth) / 2 - scrollLeft;
    } else if (textAlign === 'right' && totalTextWidth < innerWidth) {
      contentStartX = rect.left + rect.width - paddingRight - totalTextWidth - scrollLeft;
    }

    const relativeX = clientX - contentStartX;
    if (relativeX <= 0) {
      bestIndex = 0;
    } else if (relativeX >= totalTextWidth) {
      bestIndex = text.length;
    } else {
      let prevWidth = 0;
      bestIndex = text.length;
      for (let i = 1; i <= text.length; i++) {
        measurer.textContent = text.slice(0, i);
        const currWidth = measurer.getBoundingClientRect().width;
        const midpoint = (prevWidth + currWidth) / 2;
        if (relativeX < midpoint) {
          bestIndex = i - 1;
          break;
        }
        prevWidth = currWidth;
      }
    }
  } finally {
    if (measurer.parentNode) {
      measurer.parentNode.removeChild(measurer);
    }
  }

  return Math.max(0, Math.min(bestIndex, text.length));
}

/**
 * Прокручивает поле ввода так, чтобы каретка оставалась видимой при длинных фразах.
 */
export function ensureCaretVisibleInInput(inputEl, caretIndex) {
  if (!inputEl || typeof document === 'undefined') return;

  const text = String(inputEl.value ?? '');
  const safeCaret = Math.max(0, Math.min(Number(caretIndex) || 0, text.length));
  const rect = inputEl.getBoundingClientRect();
  if (!rect.width) return;

  const style = window.getComputedStyle(inputEl);
  const paddingLeft = parseFloat(style.paddingLeft) || 0;
  const paddingRight = parseFloat(style.paddingRight) || 0;
  const visibleWidth = Math.max(24, rect.width - paddingLeft - paddingRight);

  const measurer = document.createElement('span');
  measurer.style.position = 'fixed';
  measurer.style.visibility = 'hidden';
  measurer.style.pointerEvents = 'none';
  measurer.style.whiteSpace = 'pre';
  measurer.style.font = style.font;
  measurer.style.fontFamily = style.fontFamily;
  measurer.style.fontSize = style.fontSize;
  measurer.style.fontWeight = style.fontWeight;
  measurer.style.letterSpacing = style.letterSpacing;
  measurer.style.top = '-9999px';
  measurer.style.left = '-9999px';

  document.body.appendChild(measurer);
  try {
    measurer.textContent = text.slice(0, safeCaret);
    const caretOffset = measurer.getBoundingClientRect().width;

    const currentScroll = inputEl.scrollLeft || 0;
    const margin = 14;

    if (caretOffset < currentScroll + margin) {
      inputEl.scrollLeft = Math.max(0, caretOffset - margin);
    } else if (caretOffset > currentScroll + visibleWidth - margin) {
      inputEl.scrollLeft = Math.max(0, caretOffset - visibleWidth + margin);
    }
  } finally {
    if (measurer.parentNode) {
      measurer.parentNode.removeChild(measurer);
    }
  }
}

/**
 * Безопасно задаёт значение и позицию курсора в поле ввода для кастомной клавиатуры.
 */
export function setCustomInputValueWithCaret(inputEl, nextValue, caretIndex) {
  if (!inputEl) return;

  const safeValue = String(nextValue ?? '');
  const safeCaret = Math.max(0, Math.min(Number(caretIndex) || 0, safeValue.length));

  inputEl.value = safeValue;
  try {
    inputEl.setSelectionRange(safeCaret, safeCaret);
  } catch (_) {
    try {
      inputEl.selectionStart = safeCaret;
      inputEl.selectionEnd = safeCaret;
    } catch (__) {}
  }

  ensureCaretVisibleInInput(inputEl, safeCaret);
}