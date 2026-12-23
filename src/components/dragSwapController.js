// src/components/dragSwapController.js

const DRAG_THRESHOLD_PX = 8;
const SETTLE_DURATION_MS = 240;

/**
 * Кроссплатформенный контроллер перетаскивания плашек с обменом местами (Pointer Events).
 * Поддерживает touch, мышь, плавный полёт призрака в целевую ячейку и подсветку зоны сброса.
 */
export function createDragSwapController({
  container,
  itemSelector = '[data-drag-index]',
  getIndex = (el) => Number(el?.getAttribute('data-drag-index')),
  canDrag = () => true,
  onSwap = null,
  onTap = null
}) {
  if (!container) {
    return { destroy: () => {} };
  }

  let activePointerId = null;
  let sourceEl = null;
  let sourceIndex = null;
  let startX = 0;
  let startY = 0;
  let offsetX = 0;
  let offsetY = 0;
  let isDragging = false;
  let isSettling = false;
  let settleTimerId = null;
  let ghostEl = null;
  let hoveredIndex = null;
  let isDestroyed = false;

  function clearSettleTimer() {
    if (settleTimerId) {
      clearTimeout(settleTimerId);
      settleTimerId = null;
    }
  }

  function clearHoverHighlights() {
    container.querySelectorAll('.is-drag-over').forEach((el) => {
      el.classList.remove('is-drag-over');
    });
    hoveredIndex = null;
  }

  function removeGhost() {
    if (ghostEl && ghostEl.parentNode) {
      ghostEl.parentNode.removeChild(ghostEl);
    }
    ghostEl = null;
  }

  function resetSourceStyles() {
    if (sourceEl) {
      sourceEl.classList.remove('is-dragging', 'is-drag-source');
      sourceEl.style.removeProperty('opacity');
    }
  }

  function findTargetElementAt(clientX, clientY) {
    if (ghostEl) {
      ghostEl.style.visibility = 'hidden';
    }
    const hitEl = document.elementFromPoint(clientX, clientY);
    if (ghostEl) {
      ghostEl.style.visibility = '';
    }

    const candidate = hitEl ? hitEl.closest(itemSelector) : null;
    if (!candidate || !container.contains(candidate)) {
      return null;
    }

    const idx = getIndex(candidate);
    if (!Number.isInteger(idx) || idx < 0 || idx === sourceIndex) {
      return null;
    }
    return { el: candidate, index: idx };
  }

  function createGhost(source, clientX, clientY) {
    const rect = source.getBoundingClientRect();
    offsetX = clientX - rect.left;
    offsetY = clientY - rect.top;

    const ghost = document.createElement('div');
    ghost.className = 'drag-swap-ghost';
    const textNode = source.querySelector('.tense-tile__text');
    ghost.textContent = (textNode ? textNode.textContent : source.textContent || '').trim();
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;

    document.body.appendChild(ghost);
    ghostEl = ghost;
  }

  function moveGhost(clientX, clientY) {
    if (!ghostEl) return;
    const x = clientX - offsetX;
    const y = clientY - offsetY;
    ghostEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function cleanupDragState() {
    clearSettleTimer();
    clearHoverHighlights();
    removeGhost();
    resetSourceStyles();
    activePointerId = null;
    sourceEl = null;
    sourceIndex = null;
    isDragging = false;
    isSettling = false;
  }

  function animateGhostToTarget(targetEl, onComplete) {
    if (!ghostEl || !targetEl) {
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    const rect = targetEl.getBoundingClientRect();
    const activeGhost = ghostEl;
    ghostEl = null;
    isSettling = true;

    activeGhost.classList.add('is-settling');
    activeGhost.style.width = `${rect.width}px`;
    activeGhost.style.height = `${rect.height}px`;

    requestAnimationFrame(() => {
      activeGhost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1)`;
    });

    settleTimerId = setTimeout(() => {
      settleTimerId = null;
      if (activeGhost.parentNode) {
        activeGhost.parentNode.removeChild(activeGhost);
      }
      isSettling = false;
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }, SETTLE_DURATION_MS);
  }

  function handlePointerDown(event) {
    if (isDestroyed || isSettling || !canDrag()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const itemEl = event.target.closest(itemSelector);
    if (!itemEl || !container.contains(itemEl)) return;

    const idx = getIndex(itemEl);
    if (!Number.isInteger(idx) || idx < 0) return;

    activePointerId = event.pointerId;
    sourceEl = itemEl;
    sourceIndex = idx;
    startX = event.clientX;
    startY = event.clientY;
    isDragging = false;

    try {
      itemEl.setPointerCapture(event.pointerId);
    } catch (_) {}
  }

  function handlePointerMove(event) {
    if (isDestroyed || isSettling || activePointerId !== event.pointerId || !sourceEl) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (!isDragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
        return;
      }
      isDragging = true;
      sourceEl.classList.add('is-dragging', 'is-drag-source');
      createGhost(sourceEl, event.clientX, event.clientY);
    }

    if (event.cancelable) {
      event.preventDefault();
    }

    moveGhost(event.clientX, event.clientY);

    const target = findTargetElementAt(event.clientX, event.clientY);
    clearHoverHighlights();
    if (target) {
      target.el.classList.add('is-drag-over');
      hoveredIndex = target.index;
    }
  }

  function finishPointerInteraction(event, allowCommit) {
    if (isDestroyed || activePointerId !== event.pointerId) return;
    if (isSettling) return;

    const capturedSourceIndex = sourceIndex;
    const capturedSourceEl = sourceEl;
    const wasDragging = isDragging;
    const targetIndex = hoveredIndex;
    const targetEl = targetIndex !== null
      ? container.querySelector(`${itemSelector}[data-right-index="${targetIndex}"]`) ||
        Array.from(container.querySelectorAll(itemSelector)).find((el) => getIndex(el) === targetIndex)
      : null;

    if (capturedSourceEl) {
      try {
        if (capturedSourceEl.hasPointerCapture?.(event.pointerId)) {
          capturedSourceEl.releasePointerCapture(event.pointerId);
        }
      } catch (_) {}
    }

    activePointerId = null;
    sourceEl = null;
    sourceIndex = null;
    isDragging = false;
    clearHoverHighlights();

    if (!allowCommit || capturedSourceIndex === null) {
      cleanupDragState();
      return;
    }

    if (wasDragging) {
      if (targetIndex !== null && targetIndex !== capturedSourceIndex && targetEl && typeof onSwap === 'function') {
        const rectsBefore = new Map();
        container.querySelectorAll(itemSelector).forEach((el) => {
          rectsBefore.set(getIndex(el), el.getBoundingClientRect());
        });

        // Скрываем обе участвующие плашки на время плавного обмена
        capturedSourceEl.style.opacity = '0';
        targetEl.style.opacity = '0';

        animateGhostToTarget(targetEl, () => {
          resetSourceStyles();
          onSwap(capturedSourceIndex, targetIndex, rectsBefore);
        });
      } else {
        cleanupDragState();
      }
    } else {
      resetSourceStyles();
      removeGhost();
      if (typeof onTap === 'function') {
        onTap(capturedSourceIndex);
      }
    }
  }

  function handlePointerUp(event) {
    finishPointerInteraction(event, true);
  }

  function handlePointerCancel(event) {
    finishPointerInteraction(event, false);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && (isDragging || isSettling)) {
      cleanupDragState();
    }
  }

  container.addEventListener('pointerdown', handlePointerDown);
  container.addEventListener('pointermove', handlePointerMove, { passive: false });
  container.addEventListener('pointerup', handlePointerUp);
  container.addEventListener('pointercancel', handlePointerCancel);
  window.addEventListener('keydown', handleKeyDown);

  return {
    cancel() {
      cleanupDragState();
    },
    destroy() {
      isDestroyed = true;
      cleanupDragState();
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    }
  };
}