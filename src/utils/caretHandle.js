// src/utils/caretHandle.js
import { resolveCaretIndexFromPoint, ensureCaretVisibleInInput } from './platformCompat.js';

const BLINK_INTERVAL_MS = 530;

/**
 * Вычисляет горизонтальную координату каретки внутри viewport по индексу символа.
 */
export function resolveCaretViewportX(inputEl, caretIndex) {
  if (!inputEl || typeof document === 'undefined') return 0;

  const text = String(inputEl.value ?? '');
  const safeCaret = Math.max(0, Math.min(Number(caretIndex) || 0, text.length));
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
  let caretOffset = 0;
  let totalTextWidth = 0;

  try {
    measurer.textContent = text.slice(0, safeCaret);
    caretOffset = measurer.getBoundingClientRect().width;

    if (style.textAlign === 'center' || style.textAlign === 'right') {
      measurer.textContent = text;
      totalTextWidth = measurer.getBoundingClientRect().width;
    }
  } finally {
    if (measurer.parentNode) {
      measurer.parentNode.removeChild(measurer);
    }
  }

  const innerWidth = Math.max(0, rect.width - paddingLeft - paddingRight);
  let contentStartX = rect.left + paddingLeft - scrollLeft;

  if (style.textAlign === 'center' && totalTextWidth < innerWidth) {
    contentStartX = rect.left + paddingLeft + (innerWidth - totalTextWidth) / 2 - scrollLeft;
  } else if (style.textAlign === 'right' && totalTextWidth < innerWidth) {
    contentStartX = rect.left + rect.width - paddingRight - totalTextWidth - scrollLeft;
  }

  return contentStartX + caretOffset;
}

/**
 * Создаёт и привязывает мигающий курсор, отцентрированный по высоте строки ввода,
 * и активируемый только после касания пальцем.
 */
export function attachCaretDragHandle(inputEl, options = {}) {
  if (!inputEl || typeof document === 'undefined') {
    return {
      getCaretIndex: () => 0,
      setCaretIndex: () => {},
      activateByTouch: () => {},
      deactivate: () => {},
      update: () => {},
      destroy: () => {}
    };
  }

  const {
    isEnabled = () => true,
    onCaretChange = null
  } = options;

  let manualCaretIndex = null;
  let isTouchActivated = false;
  let isDragging = false;
  let activePointerId = null;
  let blinkTimerId = null;
  let blinkVisible = true;

  const overlayEl = document.createElement('div');
  overlayEl.className = 'caret-handle-overlay';
  overlayEl.setAttribute('aria-hidden', 'true');
  overlayEl.style.position = 'fixed';
  overlayEl.style.zIndex = '9999';
  overlayEl.style.width = '0px';
  overlayEl.style.height = '0px';
  overlayEl.style.pointerEvents = 'none';
  overlayEl.style.display = 'none';

  const blinkBarEl = document.createElement('div');
  blinkBarEl.className = 'caret-blink-bar';
  blinkBarEl.style.position = 'absolute';
  blinkBarEl.style.left = '-1px';
  blinkBarEl.style.top = '50%';
  blinkBarEl.style.transform = 'translateY(-50%)';
  blinkBarEl.style.width = '2.5px';
  blinkBarEl.style.height = '24px';
  blinkBarEl.style.borderRadius = '2px';
  blinkBarEl.style.background = 'var(--accent, #0284c7)';
  blinkBarEl.style.opacity = '1';
  blinkBarEl.style.pointerEvents = 'none';

  const handleEl = document.createElement('div');
  handleEl.className = 'caret-drag-handle';
  handleEl.style.position = 'absolute';
  handleEl.style.left = '-20px';
  handleEl.style.top = '10px';
  handleEl.style.width = '40px';
  handleEl.style.height = '34px';
  handleEl.style.pointerEvents = 'auto';
  handleEl.style.touchAction = 'none';
  handleEl.style.userSelect = 'none';
  handleEl.style.webkitUserSelect = 'none';
  handleEl.style.webkitTouchCallout = 'none';
  handleEl.style.cursor = 'grab';
  handleEl.style.background = 'transparent';

  overlayEl.appendChild(blinkBarEl);
  overlayEl.appendChild(handleEl);
  document.body.appendChild(overlayEl);

  const stopBlinkLoop = () => {
    if (blinkTimerId !== null) {
      clearInterval(blinkTimerId);
      blinkTimerId = null;
    }
  };

  const applyBlinkOpacity = () => {
    if (!blinkBarEl) return;
    if (isDragging) {
      blinkBarEl.style.opacity = '1';
      return;
    }
    blinkBarEl.style.opacity = blinkVisible ? '1' : '0';
  };

  const startBlinkLoop = (resetToVisible = true) => {
    stopBlinkLoop();
    if (resetToVisible) {
      blinkVisible = true;
    }
    applyBlinkOpacity();

    blinkTimerId = setInterval(() => {
      if (!isTouchActivated || !isEnabled() || overlayEl.style.display === 'none') {
        stopBlinkLoop();
        return;
      }
      if (isDragging) {
        blinkVisible = true;
        applyBlinkOpacity();
        return;
      }
      blinkVisible = !blinkVisible;
      applyBlinkOpacity();
    }, BLINK_INTERVAL_MS);
  };

  const getCurrentCaretIndex = () => {
    const len = String(inputEl.value ?? '').length;
    if (typeof manualCaretIndex === 'number') {
      return Math.max(0, Math.min(manualCaretIndex, len));
    }
    const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : len;
    const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
    return Math.max(0, Math.min(start === end ? start : end, len));
  };

  const syncBlinkHeight = () => {
    const style = window.getComputedStyle(inputEl);
    const fontSize = parseFloat(style.fontSize) || 18;
    const barHeight = Math.max(18, Math.min(34, Math.round(fontSize * 1.15)));
    blinkBarEl.style.height = `${barHeight}px`;
  };

  const hideOverlay = () => {
    stopBlinkLoop();
    overlayEl.style.display = 'none';
  };

  const updatePosition = (explicitCaret = null, shouldRestartBlink = false) => {
    if (!isTouchActivated || !isEnabled() || !inputEl.isConnected || !overlayEl.isConnected) {
      hideOverlay();
      return;
    }

    const inputRect = inputEl.getBoundingClientRect();
    if (!inputRect.width || !inputRect.height) {
      hideOverlay();
      return;
    }

    syncBlinkHeight();

    const caretIdx = typeof explicitCaret === 'number'
      ? Math.max(0, Math.min(explicitCaret, String(inputEl.value ?? '').length))
      : getCurrentCaretIndex();

    const viewportCaretX = resolveCaretViewportX(inputEl, caretIdx);
    const minViewportX = inputRect.left + 4;
    const maxViewportX = inputRect.right - 4;
    const clampedViewportX = Math.max(minViewportX, Math.min(viewportCaretX, maxViewportX));
    const verticalCenterY = inputRect.top + inputRect.height / 2;

    overlayEl.style.display = 'block';
    overlayEl.style.left = `${Math.round(clampedViewportX)}px`;
    overlayEl.style.top = `${Math.round(verticalCenterY)}px`;

    if (shouldRestartBlink || blinkTimerId === null) {
      startBlinkLoop(true);
    } else {
      applyBlinkOpacity();
    }
  };

  const setCaretIndex = (nextIndex, shouldRestartBlink = true) => {
    const len = String(inputEl.value ?? '').length;
    const clamped = Math.max(0, Math.min(Number(nextIndex) || 0, len));
    manualCaretIndex = clamped;

    try {
      inputEl.setSelectionRange(clamped, clamped);
    } catch (_) {
      try {
        inputEl.selectionStart = clamped;
        inputEl.selectionEnd = clamped;
      } catch (__) {}
    }

    ensureCaretVisibleInInput(inputEl, clamped);
    if (isTouchActivated) {
      updatePosition(clamped, shouldRestartBlink);
    }
    if (typeof onCaretChange === 'function') {
      onCaretChange(clamped);
    }
  };

  const activateByTouch = (explicitCaret = null) => {
    if (!isEnabled()) return;
    isTouchActivated = true;
    const targetCaret = typeof explicitCaret === 'number' ? explicitCaret : getCurrentCaretIndex();
    setCaretIndex(targetCaret, true);
  };

  const deactivate = () => {
    isTouchActivated = false;
    isDragging = false;
    activePointerId = null;
    overlayEl.classList.remove('is-dragging');
    hideOverlay();
  };

  const applyCaretFromClientX = (clientX) => {
    if (!isEnabled() || typeof clientX !== 'number') return;
    isTouchActivated = true;
    const nextIndex = resolveCaretIndexFromPoint(inputEl, clientX);
    setCaretIndex(nextIndex, true);
  };

  const onHandlePointerDown = (e) => {
    if (!isEnabled() || !isTouchActivated) return;
    e.preventDefault();
    e.stopPropagation();

    try {
      window.getSelection()?.removeAllRanges?.();
    } catch (_) {}

    isDragging = true;
    activePointerId = e.pointerId ?? 'touch';
    overlayEl.classList.add('is-dragging');
    blinkVisible = true;
    applyBlinkOpacity();

    if (typeof handleEl.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    }

    if (typeof e.clientX === 'number') {
      applyCaretFromClientX(e.clientX);
    }
  };

  const onDocumentPointerMove = (e) => {
    if (!isDragging) return;
    if (activePointerId !== 'touch' && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    if (typeof e.clientX === 'number') {
      e.preventDefault();
      applyCaretFromClientX(e.clientX);
    }
  };

  const stopDragging = (e) => {
    if (!isDragging) return;
    if (activePointerId !== 'touch' && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    isDragging = false;
    activePointerId = null;
    overlayEl.classList.remove('is-dragging');
    updatePosition(null, true);
  };

  const onInputScrollOrResize = () => {
    if (!isTouchActivated) return;
    if (typeof inputEl.selectionStart === 'number') {
      manualCaretIndex = inputEl.selectionStart;
    }
    updatePosition(null, false);
  };

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      onInputScrollOrResize();
    });
    resizeObserver.observe(inputEl);
  }

  window.addEventListener('resize', onInputScrollOrResize, { passive: true });
  window.addEventListener('scroll', onInputScrollOrResize, { passive: true });
  inputEl.addEventListener('scroll', onInputScrollOrResize, { passive: true });
  handleEl.addEventListener('pointerdown', onHandlePointerDown);
  document.addEventListener('pointermove', onDocumentPointerMove, { passive: false });
  document.addEventListener('pointerup', stopDragging);
  document.addEventListener('pointercancel', stopDragging);

  return {
    getCaretIndex: getCurrentCaretIndex,
    setCaretIndex,
    activateByTouch,
    deactivate,
    update: updatePosition,
    destroy: () => {
      deactivate();
      window.removeEventListener('resize', onInputScrollOrResize);
      window.removeEventListener('scroll', onInputScrollOrResize);
      inputEl.removeEventListener('scroll', onInputScrollOrResize);
      handleEl.removeEventListener('pointerdown', onHandlePointerDown);
      document.removeEventListener('pointermove', onDocumentPointerMove);
      document.removeEventListener('pointerup', stopDragging);
      document.removeEventListener('pointercancel', stopDragging);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (overlayEl.parentNode) {
        overlayEl.parentNode.removeChild(overlayEl);
      }
    }
  };
}