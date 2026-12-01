// src/utils/categoryPreferences.js
import { getScopeKey } from './statsTracker.js';

const STORAGE_KEY_PREFIX = 'rkai_active_categories_';
export const ALL_TASK_CATEGORIES = Object.freeze(['statement', 'negative', 'question']);

function getStorageKey(user = null) {
  return `${STORAGE_KEY_PREFIX}${getScopeKey(user)}`;
}

function readStorageMap(user = null) {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getStorageKey(user));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeStorageMap(user = null, mapObj = {}) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(user), JSON.stringify(mapObj));
  } catch (_) {}
}

/**
 * Нормализует список выбранных категорий под доступные на конкретном уровне.
 * Если сохранённый список пуст или не пересекается с доступными — возвращает все доступные по умолчанию.
 */
export function normalizeCategoriesForLevel(categories, availableCategories) {
  const available = Array.isArray(availableCategories) && availableCategories.length > 0
    ? [...availableCategories]
    : ['statement'];

  const rawList = Array.isArray(categories) ? categories : [];
  const filtered = available.filter((cat) => rawList.includes(cat));

  return filtered.length > 0 ? filtered : [...available];
}

/**
 * Загружает сохранённые категории для текущего пользователя и уровня.
 * Если пользователь ещё не менял выбор для этого уровня — возвращает все доступные категории уровня.
 */
export function loadSavedCategoriesForLevel(user = null, level = 1, availableCategories = ['statement']) {
  const available = Array.isArray(availableCategories) && availableCategories.length > 0
    ? [...availableCategories]
    : ['statement'];

  const mapObj = readStorageMap(user);
  const levelKey = String(Math.max(1, Number(level) || 1));
  const savedForLevel = mapObj[levelKey];

  if (!Array.isArray(savedForLevel)) {
    return [...available];
  }

  return normalizeCategoriesForLevel(savedForLevel, available);
}

/**
 * Сохраняет выбранные пользователем категории для текущего пользователя и уровня.
 */
export function saveCategoriesForLevel(user = null, level = 1, categories = [], availableCategories = ['statement']) {
  const available = Array.isArray(availableCategories) && availableCategories.length > 0
    ? [...availableCategories]
    : ['statement'];

  const normalized = normalizeCategoriesForLevel(categories, available);
  const mapObj = readStorageMap(user);
  const levelKey = String(Math.max(1, Number(level) || 1));

  mapObj[levelKey] = normalized;
  writeStorageMap(user, mapObj);
  return normalized;
}

/**
 * Очищает сохранённые настройки категорий для указанного скоупа (например, при сбросе гостя).
 */
export function clearSavedCategories(user = null) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getStorageKey(user));
  } catch (_) {}
}