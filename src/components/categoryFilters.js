// src/components/categoryFilters.js

const LEVEL_CATEGORY_BUTTONS = Object.freeze([
  { id: 'question', label: 'Вопрос', minLevel: 3 },
  { id: 'statement', label: 'Утверждение', minLevel: 1 },
  { id: 'negative', label: 'Отрицание', minLevel: 2 }
]);

export function getCategoryButtonsForLevel(level = 1) {
  const safeLevel = Math.max(1, Number(level) || 1);
  return LEVEL_CATEGORY_BUTTONS.filter((item) => safeLevel >= item.minLevel);
}

export function renderCategoryFilters({
  containerId,
  currentLevel,
  activeCategories,
  isTestMode,
  onToggleCategory
}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (isTestMode) {
    container.innerHTML = '';
    return;
  }

  const buttons = getCategoryButtonsForLevel(currentLevel);
  const activeList = Array.isArray(activeCategories) ? activeCategories : [];

  container.innerHTML = `
    <div style="display: flex; justify-content: center; gap: 6px; margin-bottom: var(--ui-gap, 8px);">
      ${buttons.map(btn => {
        const isActive = activeList.includes(btn.id);
        return `
          <button
            type="button"
            class="cat-filter-btn"
            data-cat="${btn.id}"
            aria-pressed="${isActive ? 'true' : 'false'}"
            style="
              flex: 1;
              padding: clamp(6px, 1.1dvh, 9px) 4px;
              font-size: clamp(12px, 1.9dvh, 14px);
              font-weight: 700;
              cursor: pointer;
              border-radius: var(--border-radius, 8px);
              background: ${isActive ? 'var(--accent, #38bdf8)' : 'var(--btn-bg, transparent)'};
              color: ${isActive ? '#ffffff' : 'inherit'};
              border: 2px solid ${isActive ? 'var(--accent, #38bdf8)' : 'var(--btn-border, currentColor)'};
              opacity: ${isActive ? '1' : '0.55'};
              transition: all 0.2s ease;
            "
          >
            ${btn.label}
          </button>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('.cat-filter-btn').forEach(btn => {
    btn.onclick = () => {
      const cat = btn.getAttribute('data-cat');
      if (cat && typeof onToggleCategory === 'function') {
        onToggleCategory(cat);
      }
    };
  });
}