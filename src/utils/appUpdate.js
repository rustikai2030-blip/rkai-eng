// src/utils/appUpdate.js
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase.js";

const SETTINGS_DOC_PATH = ["settings", "game"];
const LOCAL_APPLIED_VERSION_KEY = "rkai_applied_app_version";
const LOCAL_APPLIED_BUILD_KEY = "rkai_applied_build_id";
const ATTEMPTED_VERSION_GUARD_KEY = "rkai_update_attempted_ver";
const VERSION_CHECK_CACHE_KEY = "rkai_last_remote_ver_check";
const VERSION_CHECK_TTL_MS = 30000;

let pendingUpdateVersion = null;
let pendingUpdateBuildId = null;
let isApplyingUpdate = false;
let updateCheckInFlight = null;
const updateListeners = new Set();

function normalizeVersion(val, fallback = 1) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

function normalizeBuildId(val) {
  return typeof val === "string" ? val.trim() : "";
}

function readCachedRemoteVersion() {
  try {
    const raw = sessionStorage.getItem(VERSION_CHECK_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number") return null;
    if (Date.now() - parsed.ts > VERSION_CHECK_TTL_MS) return null;
    return {
      ver: normalizeVersion(parsed.ver, 0) || null,
      buildId: normalizeBuildId(parsed.buildId)
    };
  } catch (_) {
    return null;
  }
}

function writeCachedRemoteVersion(ver, buildId = "") {
  try {
    sessionStorage.setItem(
      VERSION_CHECK_CACHE_KEY,
      JSON.stringify({
        ver: normalizeVersion(ver, 1),
        buildId: normalizeBuildId(buildId),
        ts: Date.now()
      })
    );
  } catch (_) {}
}

export function getLocalAppliedVersion() {
  const raw = localStorage.getItem(LOCAL_APPLIED_VERSION_KEY);
  return normalizeVersion(raw, 1);
}

export function getLocalAppliedBuildId() {
  try {
    return normalizeBuildId(localStorage.getItem(LOCAL_APPLIED_BUILD_KEY));
  } catch (_) {
    return "";
  }
}

export function setLocalAppliedVersion(version, buildId = null) {
  const safeVer = normalizeVersion(version, 1);
  localStorage.setItem(LOCAL_APPLIED_VERSION_KEY, String(safeVer));
  if (typeof buildId === "string" && buildId.trim()) {
    try {
      localStorage.setItem(LOCAL_APPLIED_BUILD_KEY, buildId.trim());
    } catch (_) {}
  }
}

export function getPendingUpdateVersion() {
  return pendingUpdateVersion;
}

export function onUpdateAvailable(listener) {
  if (typeof listener !== "function") return () => {};
  updateListeners.add(listener);
  listener(pendingUpdateVersion);
  return () => updateListeners.delete(listener);
}

function notifyUpdateListeners() {
  updateListeners.forEach((fn) => {
    try {
      fn(pendingUpdateVersion);
    } catch (err) {
      console.warn("Ошибка слушателя обновления:", err);
    }
  });
}

async function fetchManifestVersionInfo() {
  if (typeof fetch !== "function") return null;
  try {
    const url = `/version.json?_cb=${Date.now()}`;
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const ver = normalizeVersion(data?.version, 0);
    const buildId = normalizeBuildId(data?.buildId);
    if (!ver && !buildId) return null;
    return { ver, buildId };
  } catch (_) {
    return null;
  }
}

function registerAvailableRelease({ remoteVersion = 0, remoteBuildId = "" }) {
  const safeRemoteVer = normalizeVersion(remoteVersion, 0);
  const safeRemoteBuild = normalizeBuildId(remoteBuildId);
  if (!safeRemoteVer && !safeRemoteBuild) return false;

  const localVersion = getLocalAppliedVersion();
  const localBuildId = getLocalAppliedBuildId();

  // При первом запуске фиксируем текущий buildId как базовый без ложного баннера
  if (!localBuildId && safeRemoteBuild) {
    setLocalAppliedVersion(Math.max(localVersion, safeRemoteVer || 1), safeRemoteBuild);
    writeCachedRemoteVersion(Math.max(localVersion, safeRemoteVer || 1), safeRemoteBuild);
    return false;
  }

  writeCachedRemoteVersion(safeRemoteVer || localVersion, safeRemoteBuild || localBuildId);

  const hasNewVersion = safeRemoteVer > localVersion;
  const hasNewBuild = Boolean(safeRemoteBuild && localBuildId && safeRemoteBuild !== localBuildId);

  if (!hasNewVersion && !hasNewBuild) {
    return false;
  }

  const candidateVersion = hasNewVersion
    ? safeRemoteVer
    : Math.max(localVersion + 1, safeRemoteVer || localVersion + 1);

  const guardKey = `${candidateVersion}:${safeRemoteBuild}`;
  let attemptedGuard = "";
  try {
    attemptedGuard = sessionStorage.getItem(ATTEMPTED_VERSION_GUARD_KEY) || "";
  } catch (_) {}

  if (attemptedGuard === guardKey) {
    return false;
  }

  if (pendingUpdateVersion !== candidateVersion || pendingUpdateBuildId !== safeRemoteBuild) {
    pendingUpdateVersion = candidateVersion;
    pendingUpdateBuildId = safeRemoteBuild;
    notifyUpdateListeners();
  }
  return true;
}

export async function fetchRemoteAppVersion(forceNetwork = false) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return getLocalAppliedVersion();
  }

  if (!forceNetwork) {
    const cached = readCachedRemoteVersion();
    if (cached && cached.ver) return cached.ver;
  }

  let firestoreVer = 0;
  try {
    const ref = doc(db, ...SETTINGS_DOC_PATH);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      firestoreVer = normalizeVersion(snap.data().appVersion, 0);
    }
  } catch (err) {
    console.warn("Не удалось получить версию приложения из Firestore:", err.message);
  }

  const manifestInfo = await fetchManifestVersionInfo();
  const bestVer = Math.max(firestoreVer, manifestInfo?.ver || 0, getLocalAppliedVersion());
  writeCachedRemoteVersion(bestVer, manifestInfo?.buildId || getLocalAppliedBuildId());
  return bestVer;
}

/**
 * Админ-действие: повышает версию приложения в Firestore для оповещения клиентов.
 */
export async function triggerForceAppUpdateForAllUsers() {
  const currentRemote = await fetchRemoteAppVersion(true);
  const currentLocal = getLocalAppliedVersion();
  const nextVersion = Math.max(currentRemote, currentLocal) + 1;
  const nextBuildId = `${getLocalAppliedBuildId() || "build"}-v${nextVersion}-${Date.now()}`;

  const ref = doc(db, ...SETTINGS_DOC_PATH);
  await setDoc(
    ref,
    {
      appVersion: nextVersion,
      forceUpdateAt: Date.now()
    },
    { merge: true }
  );

  writeCachedRemoteVersion(nextVersion, nextBuildId);
  setLocalAppliedVersion(nextVersion, nextBuildId);
  pendingUpdateVersion = null;
  pendingUpdateBuildId = null;
  notifyUpdateListeners();
  return nextVersion;
}

async function waitForWorkerActivation(reg, timeoutMs = 2000) {
  if (!reg) return;
  const worker = reg.installing || reg.waiting || reg.active;
  if (!worker) return;
  if (worker.state === "activated" && navigator.serviceWorker.controller) return;

  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.removeEventListener("statechange", onStateChange);
      resolve();
    };
    const onStateChange = () => {
      if (worker.state === "activated") finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    worker.addEventListener("statechange", onStateChange);
  });
}

/**
 * Мягко активирует новый Service Worker и перезагружает страницу один раз.
 */
export async function applyPendingAppUpdate(explicitVersion = null) {
  if (isApplyingUpdate) return;
  isApplyingUpdate = true;

  const targetVer = normalizeVersion(
    explicitVersion || pendingUpdateVersion || getLocalAppliedVersion(),
    1
  );
  const targetBuild = pendingUpdateBuildId || "";
  const guardKey = `${targetVer}:${targetBuild}`;

  setLocalAppliedVersion(targetVer, targetBuild || null);
  try {
    sessionStorage.setItem(ATTEMPTED_VERSION_GUARD_KEY, guardKey);
    sessionStorage.removeItem(VERSION_CHECK_CACHE_KEY);
  } catch (_) {}

  pendingUpdateVersion = null;
  pendingUpdateBuildId = null;
  notifyUpdateListeners();

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        await waitForWorkerActivation(reg);
      }
    }
  } catch (err) {
    console.warn("Ошибка обновления Service Worker:", err);
  }

  window.location.reload();
}

/**
 * Совместимость со старым именем вызова: мягко фиксирует версию без принудительного срыва.
 */
export async function performHardPwaRefresh(targetVersion) {
  const safeVer = normalizeVersion(targetVersion, getLocalAppliedVersion());
  setLocalAppliedVersion(safeVer);
  pendingUpdateVersion = null;
  pendingUpdateBuildId = null;
  notifyUpdateListeners();
}

/**
 * Проверяет появление новой версии по событию (старт, возврат во вкладку, появление сети).
 */
export async function checkAndApplyRemoteVersion(forceCheck = false) {
  if (isApplyingUpdate) return false;
  if (!forceCheck && typeof document !== "undefined" && document.visibilityState === "hidden") {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;

  if (updateCheckInFlight) {
    return updateCheckInFlight;
  }

  updateCheckInFlight = (async () => {
    try {
      if (!forceCheck) {
        const cached = readCachedRemoteVersion();
        if (cached && (cached.ver || cached.buildId)) {
          return registerAvailableRelease({
            remoteVersion: cached.ver || 0,
            remoteBuildId: cached.buildId || ""
          });
        }
      }

      const [manifestInfo, firestoreVer] = await Promise.all([
        fetchManifestVersionInfo(),
        (async () => {
          try {
            const ref = doc(db, ...SETTINGS_DOC_PATH);
            const snap = await getDoc(ref);
            return snap.exists() ? normalizeVersion(snap.data().appVersion, 0) : 0;
          } catch (_) {
            return 0;
          }
        })()
      ]);

      return registerAvailableRelease({
        remoteVersion: Math.max(firestoreVer, manifestInfo?.ver || 0),
        remoteBuildId: manifestInfo?.buildId || ""
      });
    } finally {
      updateCheckInFlight = null;
    }
  })();

  return updateCheckInFlight;
}

/**
 * Периодическая мягкая проверка версии при активном приложении (без постоянного onSnapshot).
 */
export function startRemoteVersionWatcher() {
  checkAndApplyRemoteVersion(false);
}