// src/components/wordBuilder.js

const DEFAULT_WORD_BANK = Object.freeze({
  pronounGroupLabel: 'Местоимения',
  pronouns: ['I', 'you', 'we', 'they', 'he', 'she', 'it'],
  words: ['work', 'worked', 'will', 'works']
});

export function normalizeWordBank(rawBank) {
  if (!rawBank || typeof rawBank !== 'object') {
    return {
      pronounGroupLabel: DEFAULT_WORD_BANK.pronounGroupLabel,
      pronouns: [...DEFAULT_WORD_BANK.pronouns],
      words: [...DEFAULT_WORD_BANK.words]
    };
  }

  const pronouns = Array.isArray(rawBank.pronouns) && rawBank.pronouns.length > 0
    ? rawBank.pronouns.map((w) => String(w).trim()).filter(Boolean)
    : [...DEFAULT_WORD_BANK.pronouns];

  const words = Array.isArray(rawBank.words) && rawBank.words.length > 0
    ? rawBank.words.map((w) => String(w).trim()).filter(Boolean)
    : [...DEFAULT_WORD_BANK.words];

  return {
    pronounGroupLabel: String(rawBank.pronounGroupLabel || DEFAULT_WORD_BANK.pronounGroupLabel),
    pronouns,
    words
  };
}

export function tokensToSentence(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return '';
  return tokens
    .map((t) => String(t).trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+([?!.,:;])/g, '$1');
}

export function setupWordBuilder({
  containerId = 'word-builder',
  wordBank,
  tokens = [],
  disabled = false,
  onChange,
  onSubmit
}) {
  const container = document.getElementById(containerId);
  if (!container) {
    return { destroy: () => {} };
  }

  const bank = normalizeWordBank(wordBank);
  let selectedTokens = Array.isArray(tokens) ? [...tokens] : [];

  const notifyChange = () => {
    if (typeof onChange === 'function') {
      onChange([...selectedTokens], tokensToSentence(selectedTokens));
    }
  };

  const appendToken = (token) => {
    if (disabled) return;
    selectedTokens.push(token);
    notifyChange();
    render();
  };

  const removeTokenAt = (index) => {
    if (disabled) return;
    selectedTokens.splice(index, 1);
    notifyChange();
    render();
  };

  function render() {
    container.innerHTML = '';

    const panel = document.createElement('div');
    panel.className = 'word-builder-panel';

    const tray = document.createElement('div');
    tray.className = 'word-builder-tray';
    tray.setAttribute('aria-label', 'Собранный ответ');

    if (selectedTokens.length === 0) {
      const ph = document.createElement('span');
      ph.className = 'word-builder-placeholder';
      ph.textContent = 'Нажимайте на слова ниже, чтобы собрать ответ';
      tray.appendChild(ph);
    } else {
      selectedTokens.forEach((tok, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'word-chip word-chip--selected';
        chip.textContent = tok;
        chip.title = 'Убрать слово';
        chip.disabled = disabled;
        chip.addEventListener('click', () => removeTokenAt(idx));
        tray.appendChild(chip);
      });
    }

    const controls = document.createElement('div');
    controls.className = 'word-builder-controls';

    const pronounsRow = document.createElement('div');
    pronounsRow.className = 'word-builder-pronouns-row';
    pronounsRow.setAttribute('role', 'group');
    pronounsRow.setAttribute('aria-label', bank.pronounGroupLabel);

    bank.pronouns.forEach((pronoun) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-chip word-chip--pronoun';
      btn.textContent = pronoun;
      btn.disabled = disabled;
      btn.addEventListener('click', () => appendToken(pronoun));
      pronounsRow.appendChild(btn);
    });

    const wordsRow = document.createElement('div');
    wordsRow.className = 'word-builder-words-row';
    wordsRow.setAttribute('role', 'group');
    wordsRow.setAttribute('aria-label', 'Слова');

    bank.words.forEach((word) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-chip';
      btn.textContent = word;
      btn.disabled = disabled;
      btn.addEventListener('click', () => appendToken(word));
      wordsRow.appendChild(btn);
    });

    controls.appendChild(pronounsRow);
    controls.appendChild(wordsRow);

    const actions = document.createElement('div');
    actions.className = 'word-builder-actions';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'word-builder-action-btn';
    undoBtn.textContent = '⌫ Шаг назад';
    undoBtn.disabled = disabled || selectedTokens.length === 0;
    undoBtn.addEventListener('click', () => {
      selectedTokens.pop();
      notifyChange();
      render();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'word-builder-action-btn';
    clearBtn.textContent = 'Очистить';
    clearBtn.disabled = disabled || selectedTokens.length === 0;
    clearBtn.addEventListener('click', () => {
      selectedTokens = [];
      notifyChange();
      render();
    });

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'word-builder-action-btn word-builder-submit-btn';
    submitBtn.textContent = '✓ Проверить';
    submitBtn.disabled = disabled;
    submitBtn.addEventListener('click', () => {
      if (typeof onSubmit === 'function') {
        onSubmit([...selectedTokens], tokensToSentence(selectedTokens));
      }
    });

    actions.appendChild(undoBtn);
    actions.appendChild(clearBtn);
    actions.appendChild(submitBtn);

    panel.appendChild(tray);
    panel.appendChild(controls);
    panel.appendChild(actions);
    container.appendChild(panel);
  }

  render();

  return {
    setTokens(nextTokens = []) {
      selectedTokens = Array.isArray(nextTokens) ? [...nextTokens] : [];
      render();
    },
    getTokens() {
      return [...selectedTokens];
    },
    destroy() {
      container.innerHTML = '';
    }
  };
}