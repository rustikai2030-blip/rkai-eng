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

function textToTokens(text) {
  const normalized = String(text ?? '')
    .replace(/\s+([?!.,:;])/g, '$1')
    .trim();
  if (!normalized) return [];
  return normalized.split(/\s+/);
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
  let selectedTokens = Array.isArray(tokens)
    ? tokens.map((t) => String(t).trim()).filter(Boolean)
    : [];
  let textValue = tokensToSentence(selectedTokens);

  let inputEl = null;
  let undoBtnEl = null;
  let clearBtnEl = null;

  const syncActionStates = () => {
    const hasText = Boolean(textValue.trim());
    if (undoBtnEl) undoBtnEl.disabled = disabled || !hasText;
    if (clearBtnEl) clearBtnEl.disabled = disabled || !hasText;
  };

  const notifyChange = () => {
    selectedTokens = textToTokens(textValue);
    syncActionStates();
    if (typeof onChange === 'function') {
      onChange([...selectedTokens], textValue.trim());
    }
  };

  const appendToken = (token) => {
    if (disabled) return;
    const cleanToken = String(token ?? '').trim();
    if (!cleanToken) return;

    const needsSpace = textValue.length > 0 && !/\s$/.test(textValue);
    textValue = `${textValue}${needsSpace ? ' ' : ''}${cleanToken}`;
    if (inputEl) {
      inputEl.value = textValue;
    }
    notifyChange();
  };

  function render() {
    container.innerHTML = '';

    const panel = document.createElement('div');
    panel.className = 'word-builder-panel';

    inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'word-builder-input';
    inputEl.value = textValue;
    inputEl.disabled = disabled;
    inputEl.autocomplete = 'off';
    inputEl.autocorrect = 'off';
    inputEl.autocapitalize = 'off';
    inputEl.spellcheck = false;
    inputEl.setAttribute('aria-label', 'Собранный ответ');
    inputEl.placeholder = 'Нажимайте на слова ниже, чтобы собрать ответ';
    inputEl.addEventListener('input', () => {
      textValue = inputEl.value;
      notifyChange();
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !disabled) {
        e.preventDefault();
        const sentence = textValue.trim();
        if (typeof onSubmit === 'function') {
          onSubmit(textToTokens(sentence), sentence);
        }
      }
    });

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

    undoBtnEl = document.createElement('button');
    undoBtnEl.type = 'button';
    undoBtnEl.className = 'word-builder-action-btn';
    undoBtnEl.textContent = '⌫ Шаг назад';
    undoBtnEl.addEventListener('click', () => {
      const tokensNow = textToTokens(textValue);
      tokensNow.pop();
      textValue = tokensToSentence(tokensNow);
      if (inputEl) inputEl.value = textValue;
      notifyChange();
    });

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'word-builder-action-btn';
    clearBtnEl.textContent = 'Очистить';
    clearBtnEl.addEventListener('click', () => {
      textValue = '';
      if (inputEl) inputEl.value = '';
      notifyChange();
    });

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'word-builder-action-btn word-builder-submit-btn';
    submitBtn.textContent = '✓ Проверить';
    submitBtn.disabled = disabled;
    submitBtn.addEventListener('click', () => {
      const sentence = textValue.trim();
      if (typeof onSubmit === 'function') {
        onSubmit(textToTokens(sentence), sentence);
      }
    });

    actions.appendChild(undoBtnEl);
    actions.appendChild(clearBtnEl);
    actions.appendChild(submitBtn);

    panel.appendChild(inputEl);
    panel.appendChild(controls);
    panel.appendChild(actions);
    container.appendChild(panel);

    syncActionStates();
  }

  render();

  return {
    setTokens(nextTokens = []) {
      selectedTokens = Array.isArray(nextTokens)
        ? nextTokens.map((t) => String(t).trim()).filter(Boolean)
        : [];
      textValue = tokensToSentence(selectedTokens);
      if (inputEl) inputEl.value = textValue;
      syncActionStates();
    },
    getTokens() {
      return textToTokens(textValue);
    },
    destroy() {
      inputEl = null;
      undoBtnEl = null;
      clearBtnEl = null;
      container.innerHTML = '';
    }
  };
}