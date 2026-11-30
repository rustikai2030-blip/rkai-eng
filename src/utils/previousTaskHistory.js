// src/utils/previousTaskHistory.js

const MAX_HISTORY_ITEMS = 30;
let taskHistory = [];

/**
 * Записывает выполненное (принятое) задание в историю текущей сессии.
 */
export function recordCompletedTask({
  questionText = '',
  direction = 'ru-en',
  acceptedAnswer = '',
  expectedAnswer = '',
  level = 1,
  category = 'statement',
  isTestMode = false
} = {}) {
  const cleanQuestion = String(questionText ?? '').trim();
  const cleanAccepted = String(acceptedAnswer ?? '').trim();
  const cleanExpected = String(expectedAnswer ?? '').trim();

  if (!cleanQuestion || !cleanAccepted) {
    return null;
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    questionText: cleanQuestion,
    direction: direction === 'en-ru' ? 'en-ru' : 'ru-en',
    acceptedAnswer: cleanAccepted,
    expectedAnswer: cleanExpected,
    level: Math.max(1, Number(level) || 1),
    category: String(category || 'statement'),
    isTestMode: Boolean(isTestMode),
    timestamp: Date.now()
  };

  taskHistory.push(entry);
  if (taskHistory.length > MAX_HISTORY_ITEMS) {
    taskHistory = taskHistory.slice(taskHistory.length - MAX_HISTORY_ITEMS);
  }

  return entry;
}

/**
 * Возвращает последнее принятое задание или null, если история пуста.
 */
export function getLatestCompletedTask() {
  if (taskHistory.length === 0) return null;
  return taskHistory[taskHistory.length - 1];
}

/**
 * Возвращает копию истории заданий (от нового к старому при reverse = true).
 */
export function getCompletedTasksHistory({ newestFirst = true } = {}) {
  const copy = [...taskHistory];
  return newestFirst ? copy.reverse() : copy;
}

/**
 * Проверяет, есть ли хотя бы одно сохранённое предыдущее задание.
 */
export function hasCompletedTasksHistory() {
  return taskHistory.length > 0;
}

/**
 * Очищает историю заданий сессии (например, при выходе из аккаунта).
 */
export function clearCompletedTasksHistory() {
  taskHistory = [];
}