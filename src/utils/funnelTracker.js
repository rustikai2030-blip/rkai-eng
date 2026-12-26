// src/utils/funnelTracker.js
import { doc, setDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db, isProductionHost } from '../firebase.js';
import { getLocalDateKey } from './statsTracker.js';
import {
  FUNNEL_CORE_STEP_KEYS,
  extractAdAttribution,
  sanitizeKeyPart
} from './funnelSchema.js';

const SESSION_STORAGE_KEY = 'rkai_funnel_sid_v1';
const ATTRIBUTION_STORAGE_KEY = 'rkai_funnel_attr_v1';
const SEEN_STEPS_KEY = 'rkai_funnel_seen_v1';
const PENDING_DELTAS_KEY = 'rkai_funnel_pending_v1';
const DIAGNOSTIC_STORAGE_KEY = 'rkai_funnel_diag_v1';
const DEBUG_FLAG_KEY = 'rkai_funnel_debug';
const FLUSH_DEBOUNCE_MS = 3500;
const MAX_BATCH_DATES = 25;

export const FUNNEL_STEPS = Object.freeze([
  ...FUNNEL_CORE_STEP_KEYS,
  'words_stage_opened',
  'letters_mode_opened',
  'intro_opened',
  'splash_shown',
  'splash_completed',
  'test_started',
  'test_aborted',
  'test_passed',
  'auth_prompt_shown',
  'auth_prompt_dismissed',
  'auth_modal_cancelled',
  'auth_submit_error'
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

function isDebugFunnelEnabled() {
  try {
    return localStorage.getItem(DEBUG_FLAG_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function shouldTrackFunnel(meta = {}) {
  return isProductionHost() || meta?.forceInDev === true || isDebugFunnelEnabled();
}

function getOrCreateSessionId() {
  let sid = safeSessionGet(SESSION_STORAGE_KEY);
  if (!sid) {
    sid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    safeSessionSet(SESSION_STORAGE_KEY, sid);
  }
  return sid;
}

function getOrCreateAttribution() {
  try {
    const raw = safeSessionGet(ATTRIBUTION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.source) return parsed;
    }
  } catch (_) {}

  const attr = extractAdAttribution();
  safeSessionSet(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attr));
  return attr;
}

export function detectTrafficSource() {
  return getOrCreateAttribution().source || 'direct';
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
  safeSessionSet(SEEN_STEPS_KEY, JSON.stringify(Array.from(setObj).slice(-160)));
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

function saveDiagnostic(patch) {
  try {
    const prevRaw = localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    const prev = prevRaw ? JSON.parse(prevRaw) : {};
    const next = {
      ...prev,
      ...patch,
      updatedAtIso: new Date().toISOString()
    };
    localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(next));
  } catch (_) {}
}

export function getFunnelDiagnostics() {
  try {
    const raw = localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const pending = readPendingDeltas();
    const pendingCount = Object.values(pending).reduce(
      (acc, fields) => acc + Object.values(fields || {}).reduce((s, n) => s + (Number(n) || 0), 0),
      0
    );
    return {
      lastFlushOkAt: parsed.lastFlushOkAt || null,
      lastError: parsed.lastError || null,
      pendingDeltasCount: pendingCount,
      trackingActive: shouldTrackFunnel()
    };
  } catch (_) {
    return {
      lastFlushOkAt: null,
      lastError: null,
      pendingDeltasCount: 0,
      trackingActive: false
    };
  }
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

export function trackFunnelStep(step, { oncePerSession = true, meta = {} } = {}) {
  if (!step || typeof window === 'undefined') return;
  if (!shouldTrackFunnel(meta)) return;

  const sid = getOrCreateSessionId();
  const dedupeKey = `${sid}:${step}:${meta?.dedupeSuffix || ''}`;

  if (oncePerSession) {
    const seen = readSeenSteps();
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    writeSeenSteps(seen);
  }

  const dateKey = getLocalDateKey();
  const attr = getOrCreateAttribution();
  const sourceKey = sanitizeKeyPart(attr.source, 'direct', 32);
  const campaignKey = sanitizeKeyPart(attr.campaign, 'none', 32);
  const sourceCampaignKey = campaignKey !== 'none' ? `${sourceKey}__${campaignKey}` : sourceKey;
  const platform = getPlatformBucket();

  addPendingDelta(dateKey, `steps.${step}`, 1);
  addPendingDelta(dateKey, `sources.${sourceKey}.${step}`, 1);
  addPendingDelta(dateKey, `sourceCampaigns.${sourceCampaignKey}.${step}`, 1);
  addPendingDelta(dateKey, `platforms.${platform}`, 1);

  if (step === 'landing_open') {
    addPendingDelta(dateKey, `clickIds.${sanitizeKeyPart(attr.clickId, 'none', 16)}`, 1);
    if (isStandalonePwa()) {
      addPendingDelta(dateKey, 'pwaStandaloneOpens', 1);
    }
  }

  if (meta?.method) {
    const methodKey = sanitizeKeyPart(meta.method, 'unknown', 24);
    addPendingDelta(dateKey, `authMethods.${methodKey}`, 1);
  }

  scheduleFlush();
}

export function trackFunnelExit(lastStep) {
  if (!lastStep || typeof window === 'undefined') return;
  if (!shouldTrackFunnel()) return;

  const sid = getOrCreateSessionId();
  const exitKey = `${sid}:exit:${lastStep}`;
  const seen = readSeenSteps();
  if (seen.has(exitKey)) return;
  seen.add(exitKey);
  writeSeenSteps(seen);

  const dateKey = getLocalDateKey();
  const attr = getOrCreateAttribution();
  const sourceKey = sanitizeKeyPart(attr.source, 'direct', 32);
  const stepKey = sanitizeKeyPart(lastStep, 'landing_open', 32);

  addPendingDelta(dateKey, `exitAt.${stepKey}`, 1);
  addPendingDelta(dateKey, `sourceExits.${sourceKey}.${stepKey}`, 1);
  void flushFunnelNow();
}

function scheduleFlush() {
  if (flushTimerId) return;
  flushTimerId = setTimeout(() => {
    flushTimerId = null;
    void flushFunnelNow();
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
    const nextPending = { ...pending };
    for (const dateKey of dateKeys.slice(0, MAX_BATCH_DATES)) {
      const fields = nextPending[dateKey];
      if (!fields || typeof fields !== 'object') continue;

      const payload = {
        date: dateKey,
        updatedAt: serverTimestamp()
      };

      let hasIncrements = false;
      for (const [path, val] of Object.entries(fields)) {
        const num = Number(val) || 0;
        if (num > 0) {
          payload[path] = increment(num);
          hasIncrements = true;
        }
      }

      if (!hasIncrements) {
        delete nextPending[dateKey];
        continue;
      }

      const ref = doc(db, 'funnelDaily', dateKey);
      await setDoc(ref, payload, { merge: true });
      delete nextPending[dateKey];
      writePendingDeltas(nextPending);
    }
    saveDiagnostic({ lastFlushOkAt: new Date().toISOString(), lastError: null });
  } catch (err) {
    saveDiagnostic({
      lastError: String(err?.code || err?.message || err || 'firestore_write_failed').slice(0, 180)
    });
  } finally {
    isFlushing = false;
  }
}

export function initFunnelLifecycle(getLastStepFn) {
  if (lifecycleBound || typeof window === 'undefined') return;
  lifecycleBound = true;

  getOrCreateAttribution();
  trackFunnelStep('landing_open', { oncePerSession: true });

  const handleExit = () => {
    const lastStep = typeof getLastStepFn === 'function' ? getLastStepFn() : 'landing_open';
    trackFunnelExit(lastStep);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      handleExit();
    } else if (document.visibilityState === 'visible') {
      void flushFunnelNow();
    }
  });

  window.addEventListener('pagehide', handleExit);
  window.addEventListener('online', () => {
    void flushFunnelNow();
  });
}