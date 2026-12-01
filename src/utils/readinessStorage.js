// src/utils/readinessStorage.js
import { getScopeKey } from './statsTracker.js';

const READINESS_STORAGE_PREFIX = 'rkai_test_readiness_';
const MAX_STORED_ATTEMPTS = 50;

function normalizeLevelKey(level = 1) {
  return String(Math.max(1, Number(level) || 1));
}

function getReadinessStorageKey(user = null) {
  return `${READINESS_STORAGE_PREFIX}${getScopeKey(user)}`;
}

function sanitizeAttempt(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const activeMs = Number(raw.activeMs);
  const speedScore = Number(raw.speedScore);
  const timestamp = Number(raw.timestamp);

  if (!Number.isFinite(activeMs) || activeMs < 0) return null;
  if (!Number.isFinite(speedScore)) return null;

  return {
    isCorrect: Boolean(raw.isCorrect),
    activeMs: Math.round(activeMs),
    speedScore: Math.max(0, Math.min(1, speedScore)),
    isPauseFiltered: Boolean(raw.isPauseFiltered),
    timestamp: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Date.now()
  };
}

function readAllLevelsMap(user = null) {
  try {
    const raw = localStorage.getItem(getReadinessStorageKey(user));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.warn('Ошибка чтения данных готовности к тесту из localStorage:', err);
    return {};
  }
}

function writeAllLevelsMap(user = null, mapObj = {}) {
  try {
    localStorage.setItem(getReadinessStorageKey(user), JSON.stringify(mapObj));
  } catch (err) {
    console.warn('Ошибка сохранения данных готовности к тесту в localStorage:', err);
  }
}

/**
 * Загружает сохранённые попытки индикатора готовности для конкретного scope и уровня.
 */
export function loadReadinessAttempts(user = null, level = 1) {
  const mapObj = readAllLevelsMap(user);
  const levelKey = normalizeLevelKey(level);
  const rawList = mapObj[levelKey];
  if (!Array.isArray(rawList)) return [];

  return rawList
    .map(sanitizeAttempt)
    .filter(Boolean)
    .slice(-MAX_STORED_ATTEMPTS);
}

/**
 * Сохраняет попытки индикатора готовности для конкретного scope и уровня.
 */
export function saveReadinessAttempts(user = null, level = 1, attempts = []) {
  const mapObj = readAllLevelsMap(user);
  const levelKey = normalizeLevelKey(level);
  const list = Array.isArray(attempts) ? attempts : [];

  const sanitized = list
    .map(sanitizeAttempt)
    .filter(Boolean)
    .slice(-MAX_STORED_ATTEMPTS);

  if (sanitized.length === 0) {
    delete mapObj[levelKey];
  } else {
    mapObj[levelKey] = sanitized;
  }

  writeAllLevelsMap(user, mapObj);
  return sanitized;
}

/**
 * Очищает попытки индикатора готовности для конкретного уровня внутри scope.
 */
export function clearReadinessAttemptsForLevel(user = null, level = 1) {
  const mapObj = readAllLevelsMap(user);
  const levelKey = normalizeLevelKey(level);
  if (Object.prototype.hasOwnProperty.call(mapObj, levelKey)) {
    delete mapObj[levelKey];
    writeAllLevelsMap(user, mapObj);
  }
}

/**
 * Полностью очищает сохранённые данные индикатора готовности для scope (например, гостя при выходе).
 */
export function clearReadinessStorage(user = null) {
  try {
    localStorage.removeItem(getReadinessStorageKey(user));
  } catch (err) {
    console.warn('Ошибка очистки хранилища готовности к тесту:', err);
  }
}