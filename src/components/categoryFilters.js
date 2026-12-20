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
  visible = true,
  onToggleCategory
}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const buttons = getCategoryButtonsForLevel(currentLevel);
  if (isTestMode || !visible || buttons.length <= 1) {
    container.innerHTML = '';
    return;
  }

  const activeList = Array.isArray(activeCategories) ? activeCategories : [];

  container.innerHTML = `
    <div class="category-filters-bar" role="group" aria-label="Фильтры форм глагола">
      ${buttons.map(btn => {
        const isActive = activeList.includes(btn.id);
        return `
          <button
            type="button"
            class="cat-filter-btn ${isActive ? 'active' : ''}"
            data-cat="${btn.id}"
            aria-pressed="${isActive ? 'true' : 'false'}"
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