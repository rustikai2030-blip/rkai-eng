// src/utils/inputHint.js

/**
 * Базовые стандартизированные подсказки для поля ввода перевода.
 * Показываются только до достижения порога правильных ответов, после чего поле остаётся чистым.
 */
const DEFAULT_INPUT_HINTS = Object.freeze({
  ruEn: 'Введите перевод на английском...',
  enRu: 'Введите перевод на русском...'
});

const STARTER_HINT_MAX_CORRECT = 5;

/**
 * Возвращает текст подсказки (placeholder) для поля ввода ответа.
 *
 * @param {object} options
 * @param {boolean} [options.isEnglishToRussian=false]
 * @param {boolean} [options.isTestMode=false]
 * @param {number} [options.correctAnswersCount=0]
 * @param {number} [options.maxCorrectAnswers=5]
 * @returns {string}
 */
export function getAnswerInputPlaceholder({
  isEnglishToRussian = false,
  isTestMode = false,
  correctAnswersCount = 0,
  maxCorrectAnswers = STARTER_HINT_MAX_CORRECT
} = {}) {
  if (isTestMode) {
    return '';
  }

  const safeCorrectCount = Math.max(0, Number(correctAnswersCount) || 0);
  const threshold = Math.max(0, Number(maxCorrectAnswers) || 0);

  if (safeCorrectCount >= threshold) {
    return '';
  }

  return isEnglishToRussian
    ? DEFAULT_INPUT_HINTS.enRu
    : DEFAULT_INPUT_HINTS.ruEn;
}

/**
 * Возвращает доступную метку (aria-label) для экранных читалок и ассистентов.
 *
 * @param {object} options
 * @param {string} [options.sourcePhrase='']
 * @param {boolean} [options.isEnglishToRussian=false]
 * @returns {string}
 */
export function getAnswerInputAriaLabel({
  sourcePhrase = '',
  isEnglishToRussian = false
} = {}) {
  const directionLabel = isEnglishToRussian
    ? 'Перевод на русский язык'
    : 'Перевод на английский язык';

  const cleanSource = String(sourcePhrase || '').trim();
  return cleanSource ? `${directionLabel}: ${cleanSource}` : directionLabel;
}