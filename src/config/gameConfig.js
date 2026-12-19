// src/config/gameConfig.js
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase.js";

export const DEFAULT_GAME_CONFIG = Object.freeze({
  stepPerStyleLevel: 5,
  baseStyleLevel: 10,
  stepPerElementLevel: 5,
  testQuestionCount: 30,
  testTimeSeconds: 120,
  testPassThreshold: 0.9,
  readinessWindowSize: 20,
  readinessPauseThresholdSeconds: 25,
  maxElementLevel: 7,
  levelTestSettings: Object.freeze({})
});

export const gameConfig = {
  ...DEFAULT_GAME_CONFIG,
  levelTestSettings: {}
};

function sanitizePositiveInt(value, fallback, min = 1) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min) {
    return fallback;
  }
  return Math.floor(num);
}

function sanitizeNonNegativeInt(value, fallback, min = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min) {
    return fallback;
  }
  return Math.floor(num);
}

function normalizeLevelKey(level) {
  const num = Number(level);
  if (!Number.isFinite(num) || num < 1) return null;
  return String(Math.floor(num));
}

/**
 * Нормализует карту настроек тестов по уровням:
 * { "1": { questionCount: 20, timeSeconds: 90 }, ... }
 */
export function normalizeLevelTestSettings(rawMap = {}, fallbackConfig = DEFAULT_GAME_CONFIG) {
  const result = {};
  if (!rawMap || typeof rawMap !== "object") {
    return result;
  }

  const defaultQ = sanitizePositiveInt(
    fallbackConfig.testQuestionCount,
    DEFAULT_GAME_CONFIG.testQuestionCount,
    1
  );
  const defaultSec = sanitizePositiveInt(
    fallbackConfig.testTimeSeconds,
    DEFAULT_GAME_CONFIG.testTimeSeconds,
    10
  );

  for (const [key, entry] of Object.entries(rawMap)) {
    const lvlKey = normalizeLevelKey(key);
    if (!lvlKey || !entry || typeof entry !== "object") continue;

    result[lvlKey] = {
      questionCount: sanitizePositiveInt(entry.questionCount, defaultQ, 1),
      timeSeconds: sanitizePositiveInt(entry.timeSeconds, defaultSec, 10)
    };
  }

  return result;
}

/**
 * Возвращает параметры теста { questionCount, timeSeconds } для конкретного уровня.
 * Если для уровня нет индивидуальной настройки — берёт общие значения из gameConfig.
 */
export function getTestSettingsForLevel(level = 1, cfg = gameConfig) {
  const safeCfg = cfg || gameConfig;
  const fallbackQ = sanitizePositiveInt(
    safeCfg.testQuestionCount,
    DEFAULT_GAME_CONFIG.testQuestionCount,
    1
  );
  const fallbackSec = sanitizePositiveInt(
    safeCfg.testTimeSeconds,
    DEFAULT_GAME_CONFIG.testTimeSeconds,
    10
  );

  const lvlKey = normalizeLevelKey(level);
  const levelMap = safeCfg.levelTestSettings && typeof safeCfg.levelTestSettings === "object"
    ? safeCfg.levelTestSettings
    : {};

  if (lvlKey && levelMap[lvlKey]) {
    return {
      questionCount: sanitizePositiveInt(levelMap[lvlKey].questionCount, fallbackQ, 1),
      timeSeconds: sanitizePositiveInt(levelMap[lvlKey].timeSeconds, fallbackSec, 10)
    };
  }

  return {
    questionCount: fallbackQ,
    timeSeconds: fallbackSec
  };
}

export function applyGameSettings(rawData = {}) {
  const safeData = rawData && typeof rawData === "object" ? rawData : {};

  gameConfig.stepPerStyleLevel = sanitizePositiveInt(
    safeData.stepPerStyleLevel,
    DEFAULT_GAME_CONFIG.stepPerStyleLevel,
    1
  );
  gameConfig.baseStyleLevel = sanitizeNonNegativeInt(
    safeData.baseStyleLevel,
    DEFAULT_GAME_CONFIG.baseStyleLevel,
    0
  );
  gameConfig.stepPerElementLevel = sanitizePositiveInt(
    safeData.stepPerElementLevel,
    DEFAULT_GAME_CONFIG.stepPerElementLevel,
    1
  );
  gameConfig.testQuestionCount = sanitizePositiveInt(
    safeData.testQuestionCount,
    DEFAULT_GAME_CONFIG.testQuestionCount,
    1
  );
  gameConfig.testTimeSeconds = sanitizePositiveInt(
    safeData.testTimeSeconds,
    DEFAULT_GAME_CONFIG.testTimeSeconds,
    10
  );
  gameConfig.readinessPauseThresholdSeconds = sanitizePositiveInt(
    safeData.readinessPauseThresholdSeconds,
    DEFAULT_GAME_CONFIG.readinessPauseThresholdSeconds,
    5
  );
  gameConfig.levelTestSettings = normalizeLevelTestSettings(
    safeData.levelTestSettings,
    gameConfig
  );

  return gameConfig;
}

export async function loadGameSettings() {
  try {
    const settingsRef = doc(db, "settings", "game");
    const docSnap = await getDoc(settingsRef);
    if (docSnap.exists()) {
      applyGameSettings(docSnap.data());
    }
  } catch (err) {
    console.warn("Не удалось загрузить настройки из Firestore:", err.message);
  }
  return gameConfig;
}

export async function saveGameSettings(nextValues = {}) {
  const mergedLevelTestSettings = nextValues.levelTestSettings !== undefined
    ? normalizeLevelTestSettings(nextValues.levelTestSettings, {
        testQuestionCount: nextValues.testQuestionCount ?? gameConfig.testQuestionCount,
        testTimeSeconds: nextValues.testTimeSeconds ?? gameConfig.testTimeSeconds
      })
    : normalizeLevelTestSettings(gameConfig.levelTestSettings, gameConfig);

  const normalized = {
    stepPerStyleLevel: sanitizePositiveInt(
      nextValues.stepPerStyleLevel,
      gameConfig.stepPerStyleLevel,
      1
    ),
    baseStyleLevel: sanitizeNonNegativeInt(
      nextValues.baseStyleLevel,
      gameConfig.baseStyleLevel,
      0
    ),
    stepPerElementLevel: sanitizePositiveInt(
      nextValues.stepPerElementLevel,
      gameConfig.stepPerElementLevel,
      1
    ),
    testQuestionCount: sanitizePositiveInt(
      nextValues.testQuestionCount,
      gameConfig.testQuestionCount,
      1
    ),
    testTimeSeconds: sanitizePositiveInt(
      nextValues.testTimeSeconds,
      gameConfig.testTimeSeconds,
      10
    ),
    readinessPauseThresholdSeconds: sanitizePositiveInt(
      nextValues.readinessPauseThresholdSeconds,
      gameConfig.readinessPauseThresholdSeconds,
      5
    ),
    levelTestSettings: mergedLevelTestSettings
  };

  const settingsRef = doc(db, "settings", "game");
  await setDoc(settingsRef, normalized, { merge: true });
  applyGameSettings(normalized);
  return gameConfig;
}

loadGameSettings();

export function calculateStyleLevel(totalCorrect) {
  const safeCorrect = Math.max(0, Number(totalCorrect) || 0);
  const base = sanitizeNonNegativeInt(gameConfig.baseStyleLevel, DEFAULT_GAME_CONFIG.baseStyleLevel, 0);
  return base + Math.floor(safeCorrect / gameConfig.stepPerStyleLevel);
}

/**
 * Все 7 уровней элементов интерфейса объединены в один максимальный уровень,
 * чтобы элементы отображались сразу независимо от числа выполненных заданий.
 */
export function getUnifiedElementLevel(cfg = gameConfig) {
  const safeCfg = cfg || gameConfig;
  return sanitizePositiveInt(
    safeCfg.maxElementLevel,
    DEFAULT_GAME_CONFIG.maxElementLevel,
    1
  );
}

export function calculateElementLevel(_totalCorrect) {
  return getUnifiedElementLevel(gameConfig);
}