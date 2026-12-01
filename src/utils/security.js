// src/utils/security.js

/**
 * Экранирует спецсимволы HTML для безопасной вставки текста в разметку.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Экранирует строку для безопасной подстановки в HTML-атрибуты (например, value="..." или data-...).
 */
export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

/**
 * Ограничивает длину строки и убирает управляющие символы.
 */
export function sanitizePlainText(value, maxLength = 500) {
  const cleaned = String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return cleaned.slice(0, maxLength);
}

/**
 * Безопасно приводит значение к неотрицательному целому числу.
 */
export function toSafeNonNegativeInt(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}