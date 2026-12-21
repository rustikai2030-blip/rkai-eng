// src/levels/registry.js
import {
  level1KeyboardRows,
  level1WordBank,
  level1Words,
  level1RuEn,
  level1EnRu
} from '../data/levels/level1.js';

const levelModules = import.meta.glob('../data/levels/level*.js');

function extractLevelNumber(filePath) {
  const match = filePath.match(/level(\d+)\.js$/i);
  return match ? Number(match[1]) : null;
}

const LEVEL_LOADERS = {};
for (const [filePath, loader] of Object.entries(levelModules)) {
  const lvlNum = extractLevelNumber(filePath);
  if (lvlNum && lvlNum >= 1) {
    LEVEL_LOADERS[lvlNum] = loader;
  }
}

function normalizeLevelData(lvlNum, mod) {
  const keyboardRows =
    mod[`level${lvlNum}KeyboardRows`] ||
    mod.keyboardRows ||
    level1KeyboardRows;

  const wordBank =
    mod[`level${lvlNum}WordBank`] ||
    mod.wordBank ||
    (lvlNum === 1 ? level1WordBank : null);

  const words =
    mod[`level${lvlNum}Words`] ||
    mod.words ||
    [];

  const ruEn =
    mod[`level${lvlNum}RuEn`] ||
    mod.ruEn ||
    [];

  const enRu =
    mod[`level${lvlNum}EnRu`] ||
    mod.enRu ||
    [];

  return {
    level: lvlNum,
    title: mod.levelTitle || `Уровень ${lvlNum}`,
    keyboardRows,
    wordBank,
    words,
    tasks: { ruEn, enRu }
  };
}

export const LEVELS_REGISTRY = {
  1: {
    level: 1,
    title: 'Уровень 1',
    keyboardRows: level1KeyboardRows,
    wordBank: level1WordBank,
    words: level1Words,
    tasks: { ruEn: level1RuEn, enRu: level1EnRu }
  }
};

const detectedLevelNumbers = Object.keys(LEVEL_LOADERS).map(Number);
export const MAX_REGISTERED_LEVEL =
  detectedLevelNumbers.length > 0 ? Math.max(...detectedLevelNumbers, 1) : 1;

export function getRegisteredLevelNumbers() {
  const numbersSet = new Set([1, ...detectedLevelNumbers]);
  return Array.from(numbersSet)
    .filter((n) => Number.isFinite(n) && n >= 1)
    .sort((a, b) => a - b);
}

const inFlightLevelLoads = new Map();

export async function ensureLevelLoaded(level = 1, { preloadDictionaryHistory = false } = {}) {
  const numericLevel = Math.max(1, Number(level) || 1);
  const clampedLevel = Math.min(numericLevel, MAX_REGISTERED_LEVEL);

  const levelsToLoad = [];
  if (preloadDictionaryHistory) {
    for (let l = 1; l <= clampedLevel; l++) {
      levelsToLoad.push(l);
    }
  } else {
    levelsToLoad.push(clampedLevel);
  }

  await Promise.all(
    levelsToLoad.map(async (lvl) => {
      if (LEVELS_REGISTRY[lvl]) return LEVELS_REGISTRY[lvl];
      const loader = LEVEL_LOADERS[lvl];
      if (!loader) return null;

      if (inFlightLevelLoads.has(lvl)) {
        return inFlightLevelLoads.get(lvl);
      }

      const promise = loader()
        .then((mod) => {
          const normalized = normalizeLevelData(lvl, mod);
          LEVELS_REGISTRY[lvl] = normalized;
          return normalized;
        })
        .catch((err) => {
          console.error(`Ошибка загрузки уровня ${lvl}:`, err);
          return null;
        })
        .finally(() => {
          inFlightLevelLoads.delete(lvl);
        });

      inFlightLevelLoads.set(lvl, promise);
      return promise;
    })
  );

  return getLevelConfig(clampedLevel);
}

export async function ensureAllLevelsLoaded() {
  return ensureLevelLoaded(MAX_REGISTERED_LEVEL, { preloadDictionaryHistory: true });
}

export function getLevelConfig(level = 1) {
  const numericLevel = Math.max(1, Number(level) || 1);
  const clampedLevel = Math.min(numericLevel, MAX_REGISTERED_LEVEL);

  if (LEVELS_REGISTRY[clampedLevel]) {
    return LEVELS_REGISTRY[clampedLevel];
  }

  for (let fallback = clampedLevel - 1; fallback >= 1; fallback--) {
    if (LEVELS_REGISTRY[fallback]) {
      return LEVELS_REGISTRY[fallback];
    }
  }

  return LEVELS_REGISTRY[1];
}

export function getTasksForLevel(level = 1) {
  return getLevelConfig(level).tasks;
}

export function getKeyboardRowsForLevel(level = 1) {
  return getLevelConfig(level).keyboardRows;
}

export function getWordBankForLevel(level = 1) {
  return getLevelConfig(level).wordBank || level1WordBank;
}

function getWordKey(wordItem) {
  const en = String(wordItem?.en || '').trim().toLowerCase();
  const ru = String(wordItem?.ru || '').trim().toLowerCase();
  return `${en}::${ru}`;
}

export function getDictionaryForLevel(level = 1) {
  const numericLevel = Math.max(1, Number(level) || 1);
  const clampedLevel = Math.min(numericLevel, MAX_REGISTERED_LEVEL);

  const rawNewWords = getLevelConfig(clampedLevel)?.words || [];
  const seenKeys = new Set();
  const newWords = [];

  for (const item of rawNewWords) {
    const key = getWordKey(item);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      newWords.push(item);
    }
  }

  const previousWords = [];
  for (let lvl = clampedLevel - 1; lvl >= 1; lvl--) {
    const prevList = LEVELS_REGISTRY[lvl]?.words || [];
    for (const item of prevList) {
      const key = getWordKey(item);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        previousWords.push(item);
      }
    }
  }

  return {
    level: clampedLevel,
    newWords,
    previousWords
  };
}