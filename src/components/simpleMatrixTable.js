// src/components/simpleMatrixTable.js
// Переиспользуемый модуль таблицы Simple (3x3): 7 местоимений + глагол work,
// с выделением среднего столбца «Утверждение» в трёх временах.

export const SIMPLE_MATRIX_COLUMNS = Object.freeze([
  { key: 'question', label: 'Вопрос', isFocus: false },
  { key: 'statement', label: 'Утверждение', isFocus: true },
  { key: 'negation', label: 'Отрицание', isFocus: false }
]);

export const SIMPLE_MATRIX_PRONOUNS = Object.freeze([
  'I', 'you', 'we', 'they', 'he', 'she', 'it'
]);

export const SIMPLE_MATRIX_ROWS = Object.freeze([
  {
    key: 'future',
    label: 'Будущее',
    cells: {
      question: 'Will I/he/they work?',
      statement: 'will work',
      negation: "won't work"
    }
  },
  {
    key: 'present',
    label: 'Настоящее',
    cells: {
      question: 'Do/Does … work?',
      statement: 'work / works',
      negation: "don't / doesn't work"
    }
  },
  {
    key: 'past',
    label: 'Прошлое',
    cells: {
      question: 'Did … work?',
      statement: 'worked',
      negation: "didn't work"
    }
  }
]);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Рендерит компактную кроссплатформенную таблицу Simple (3x3) с обводкой столбца «Утверждение».
 * @param {Object} [options]
 * @param {string} [options.verb='work']
 * @param {string} [options.highlightLabel='Старт здесь']
 * @returns {string}
 */
export function renderSimpleMatrixHtml({
  verb = 'work',
  highlightLabel = 'Старт здесь'
} = {}) {
  const pronounsText = SIMPLE_MATRIX_PRONOUNS.join(', ');

  return `
    <div class="simple-matrix-card" role="region" aria-label="Таблица времён Simple с глаголом ${escapeHtml(verb)}">
      <div class="simple-matrix-meta">
        <span class="simple-matrix-verb">Глагол: <code>${escapeHtml(verb)}</code></span>
        <span class="simple-matrix-pronouns" title="7 местоимений">7 местоимений: ${escapeHtml(pronounsText)}</span>
      </div>

      <div class="simple-matrix-scroll">
        <table class="simple-matrix-table">
          <thead>
            <tr>
              <th class="simple-matrix-corner" scope="col">Время</th>
              ${SIMPLE_MATRIX_COLUMNS.map((col) => `
                <th
                  scope="col"
                  class="simple-matrix-col-head ${col.isFocus ? 'is-focus-col is-focus-top' : ''}"
                >
                  ${col.isFocus ? `<span class="simple-matrix-tag">${escapeHtml(highlightLabel)}</span>` : ''}
                  <span>${escapeHtml(col.label)}</span>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${SIMPLE_MATRIX_ROWS.map((row, rowIdx) => {
              const isLastRow = rowIdx === SIMPLE_MATRIX_ROWS.length - 1;
              return `
                <tr>
                  <th scope="row" class="simple-matrix-row-head">${escapeHtml(row.label)}</th>
                  ${SIMPLE_MATRIX_COLUMNS.map((col) => {
                    const cellText = row.cells[col.key] || '';
                    return `
                      <td class="simple-matrix-cell ${col.isFocus ? 'is-focus-col' : ''} ${col.isFocus && isLastRow ? 'is-focus-bottom' : ''}">
                        ${escapeHtml(cellText)}
                      </td>
                    `;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}