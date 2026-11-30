// src/utils/networkStatus.js

const listeners = new Set();
let isInitialized = false;
let currentOnlineState = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn(currentOnlineState);
    } catch (err) {
      console.warn('Ошибка слушателя статуса сети:', err);
    }
  });
}

function handleOnline() {
  if (currentOnlineState === true) return;
  currentOnlineState = true;
  notifyListeners();
}

function handleOffline() {
  if (currentOnlineState === false) return;
  currentOnlineState = false;
  notifyListeners();
}

function ensureInitialized() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  currentOnlineState = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  window.addEventListener('online', handleOnline, { passive: true });
  window.addEventListener('offline', handleOffline, { passive: true });
}

/**
 * Возвращает текущее состояние подключения к сети (true — онлайн, false — офлайн).
 */
export function isNetworkOnline() {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    currentOnlineState = navigator.onLine;
  }
  return currentOnlineState;
}

/**
 * Подписывается на изменение статуса сети.
 * Сразу вызывает callback с актуальным значением и возвращает функцию отписки.
 */
export function subscribeNetworkStatus(callback) {
  if (typeof callback !== 'function') return () => {};
  ensureInitialized();

  listeners.add(callback);
  callback(isNetworkOnline());

  return () => {
    listeners.delete(callback);
  };
}