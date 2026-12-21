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
  let isDropdownOpen = false;
  let dropdownMenuEl = null;

  const closeDropdown = () => {
    isDropdownOpen = false;
    if (dropdownMenuEl && dropdownMenuEl.parentNode) {
      dropdownMenuEl.parentNode.removeChild(dropdownMenuEl);
    }
    dropdownMenuEl = null;
  };

  const notifyChange = () => {
    if (typeof onChange === 'function') {
      onChange([...selectedTokens], tokensToSentence(selectedTokens));
    }
  };

  const appendToken = (token) => {
    if (disabled) return;
    selectedTokens.push(token);
    closeDropdown();
    notifyChange();
    render();
  };

  const removeTokenAt = (index) => {
    if (disabled) return;
    selectedTokens.splice(index, 1);
    notifyChange();
    render();
  };

  const openDropdownAtButton = (anchorBtn) => {
    closeDropdown();
    if (disabled || !anchorBtn) return;

    const rect = anchorBtn.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'pronouns-dropdown-menu';
    menu.setAttribute('role', 'menu');

    bank.pronouns.forEach((pronoun) => {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'word-chip';
      itemBtn.textContent = pronoun;
      itemBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        appendToken(pronoun);
      });
      menu.appendChild(itemBtn);
    });

    document.body.appendChild(menu);
    dropdownMenuEl = menu;
    isDropdownOpen = true;

    const menuRect = menu.getBoundingClientRect();
    const viewportW = window.innerWidth || document.documentElement.clientWidth || 360;
    const left = Math.max(8, Math.min(rect.left, viewportW - menuRect.width - 8));
    const spaceAbove = rect.top;
    const top = spaceAbove >= menuRect.height + 10
      ? rect.top - menuRect.height - 6
      : Math.min(window.innerHeight - menuRect.height - 8, rect.bottom + 6);

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  };

  const onDocumentClick = (e) => {
    if (!isDropdownOpen) return;
    const target = e.target;
    if (dropdownMenuEl && dropdownMenuEl.contains(target)) return;
    if (container.contains(target)) return;
    closeDropdown();
  };

  function render() {
    closeDropdown();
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

    const dropdownWrap = document.createElement('div');
    dropdownWrap.className = 'pronouns-dropdown-wrap';

    const pronounsBtn = document.createElement('button');
    pronounsBtn.type = 'button';
    pronounsBtn.className = 'pronouns-dropdown-btn';
    pronounsBtn.textContent = `${bank.pronounGroupLabel} ▾`;
    pronounsBtn.disabled = disabled;
    pronounsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isDropdownOpen) {
        closeDropdown();
      } else {
        openDropdownAtButton(pronounsBtn);
      }
    });

    dropdownWrap.appendChild(pronounsBtn);
    controls.appendChild(dropdownWrap);

    bank.words.forEach((word) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-chip';
      btn.textContent = word;
      btn.disabled = disabled;
      btn.addEventListener('click', () => appendToken(word));
      controls.appendChild(btn);
    });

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
      closeDropdown();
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

  document.addEventListener('click', onDocumentClick);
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
      closeDropdown();
      document.removeEventListener('click', onDocumentClick);
      container.innerHTML = '';
    }
  };
}