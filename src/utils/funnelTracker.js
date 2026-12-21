// src/utils/funnelTracker.js
import { doc, setDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db, isProductionHost } from '../firebase.js';
import { getLocalDateKey } from './statsTracker.js';

const SESSION_STORAGE_KEY = 'rkai_funnel_sid_v1';
const SEEN_STEPS_KEY = 'rkai_funnel_seen_v1';
const PENDING_DELTAS_KEY = 'rkai_funnel_pending_v1';
const FLUSH_DEBOUNCE_MS = 4000;
const MAX_BATCH_EVENTS = 25;

export const FUNNEL_STEPS = Object.freeze([
  'landing_open',
  'first_task_shown',
  'first_answer_submit',
  'first_correct_answer',
  'auth_prompt_shown',
  'auth_prompt_dismissed',
  'auth_modal_opened',
  'auth_method_selected',
  'auth_submit_error',
  'auth_success',
  'intro_opened',
  'test_started',
  'test_aborted',
  'test_passed'
]);

let flushTimerId = null;
let isFlushing = false;
let lifecycleBound = false;

function safeSessionGet(key) {
  try {
    return sessionStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeSessionSet(key, val) {
  try {
    sessionStorage.setItem(key, val);
  } catch (_) {}
}

function getOrCreateSessionId() {
  let sid = safeSessionGet(SESSION_STORAGE_KEY);
  if (!sid) {
    sid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    safeSessionSet(SESSION_STORAGE_KEY, sid);
  }
  return sid;
}

function readSeenSteps() {
  try {
    const raw = safeSessionGet(SEEN_STEPS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
}

function writeSeenSteps(setObj) {
  safeSessionSet(SEEN_STEPS_KEY, JSON.stringify(Array.from(setObj).slice(-120)));
}

function sanitizeSourceKey(raw) {
  const cleaned = String(raw || 'direct')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 32);
  return cleaned || 'direct';
}

export function detectTrafficSource() {
  if (typeof window === 'undefined') return 'direct';
  try {
    const params = new URLSearchParams(window.location.search || '');
    const utmSource = params.get('utm_source') || params.get('utm_medium') || params.get('src');
    if (utmSource) return sanitizeSourceKey(utmSource);

    const ref = document.referrer || '';
    if (!ref) return 'direct';
    const host = new URL(ref).hostname.toLowerCase();
    if (host.includes('tiktok')) return 'tiktok';
    if (host.includes('youtube') || host.includes('youtu.be')) return 'youtube';
    if (host.includes('google')) return 'google';
    if (host.includes('yandex') || host.includes('ya.ru')) return 'yandex';
    if (host.includes('t.me') || host.includes('telegram')) return 'telegram';
    return sanitizeSourceKey(host);
  } catch (_) {
    return 'direct';
  }
}

function readPendingDeltas() {
  try {
    const raw = localStorage.getItem(PENDING_DELTAS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writePendingDeltas(mapObj) {
  try {
    const keys = Object.keys(mapObj || {});
    if (keys.length === 0) {
      localStorage.removeItem(PENDING_DELTAS_KEY);
      return;
    }
    localStorage.setItem(PENDING_DELTAS_KEY, JSON.stringify(mapObj));
  } catch (_) {}
}

function addPendingDelta(dateKey, fieldPath, delta = 1) {
  const pending = readPendingDeltas();
  if (!pending[dateKey]) pending[dateKey] = {};
  pending[dateKey][fieldPath] = (pending[dateKey][fieldPath] || 0) + delta;
  writePendingDeltas(pending);
}

function getPlatformBucket() {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  );
}

/**
 * Записывает шаг воронки (с дедупликацией за сессию по умолчанию).
 * Не блокирует UI и не делает мгновенных сетевых запросов на каждый клик.
 */
export function trackFunnelStep(step, { oncePerSession = true, meta = {} } = {}) {
  if (!step || typeof window === 'undefined') return;
  if (!isProductionHost() && meta?.forceInDev !== true) return;

  const sid = getOrCreateSessionId();
  const dedupeKey = `${sid}:${step}:${meta?.dedupeSuffix || ''}`;

  if (oncePerSession) {
    const seen = readSeenSteps();
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    writeSeenSteps(seen);
  }

  const dateKey = getLocalDateKey();
  const sourceKey = detectTrafficSource();
  const platform = getPlatformBucket();

  addPendingDelta(dateKey, `steps.${step}`, 1);
  addPendingDelta(dateKey, `sources.${sourceKey}.${step}`, 1);
  addPendingDelta(dateKey, `platforms.${platform}`, 1);
  addPendingDelta(dateKey, `lastDropoff.${step}`, 1);

  if (step === 'landing_open' && isStandalonePwa()) {
    addPendingDelta(dateKey, 'pwaStandaloneOpens', 1);
  }
  if (meta?.method) {
    const methodKey = sanitizeSourceKey(meta.method);
    addPendingDelta(dateKey, `authMethods.${methodKey}`, 1);
  }

  scheduleFlush();
}

/**
 * Фиксирует последний шаг сессии перед уходом (для оценки точки отвала).
 */
export function trackFunnelExit(lastStep) {
  if (!lastStep || typeof window === 'undefined') return;
  if (!isProductionHost()) return;
  const dateKey = getLocalDateKey();
  addPendingDelta(dateKey, `exitAt.${sanitizeSourceKey(lastStep)}`, 1);
  flushFunnelNow();
}

function scheduleFlush() {
  if (flushTimerId) return;
  flushTimerId = setTimeout(() => {
    flushTimerId = null;
    flushFunnelNow();
  }, FLUSH_DEBOUNCE_MS);
}

export async function flushFunnelNow() {
  if (isFlushing) return;
  const pending = readPendingDeltas();
  const dateKeys = Object.keys(pending);
  if (dateKeys.length === 0) return;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  isFlushing = true;
  try {
    for (const dateKey of dateKeys.slice(0, MAX_BATCH_EVENTS)) {
      const fields = pending[dateKey];
      if (!fields || typeof fields !== 'object') continue;

      const payload = {
        date: dateKey,
        updatedAt: serverTimestamp()
      };

      for (const [path, val] of Object.entries(fields)) {
        const num = Number(val) || 0;
        if (num > 0) {
          payload[path] = increment(num);
        }
      }

      const ref = doc(db, 'funnelDaily', dateKey);
      await setDoc(ref, payload, { merge: true });
      delete pending[dateKey];
    }
    writePendingDeltas(pending);
  } catch (_) {
    // Оставляем в localStorage для следующей попытки при появлении сети
  } finally {
    isFlushing = false;
  }
}

export function initFunnelLifecycle(getLastStepFn) {
  if (lifecycleBound || typeof window === 'undefined') return;
  lifecycleBound = true;

  // Засчитываем вход по рекламе/ссылке один раз на сессию
  trackFunnelStep('landing_open', { oncePerSession: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const lastStep = typeof getLastStepFn === 'function' ? getLastStepFn() : 'landing_open';
      trackFunnelExit(lastStep);
    }
  });

  window.addEventListener('pagehide', () => {
    const lastStep = typeof getLastStepFn === 'function' ? getLastStepFn() : 'landing_open';
    trackFunnelExit(lastStep);
  });
}