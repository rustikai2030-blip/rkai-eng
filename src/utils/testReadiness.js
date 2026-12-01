// src/utils/testReadiness.js

const DEFAULT_MAX_ACTIVE_QUESTION_MS = 25000; // Порог паузы отвлечения по умолчанию (25 сек)
const MIN_VALID_RESPONSE_MS = 350;            // Защита от случайного двойного клика
const TARGET_FAST_MS = 4500;                  // Отличный темп ответа (4.5 сек)
const DEFAULT_WINDOW_SIZE = 20;

export function createReadinessTracker({
  windowSize = DEFAULT_WINDOW_SIZE,
  passThresholdRatio = 0.9,
  pauseThresholdMs = DEFAULT_MAX_ACTIVE_QUESTION_MS
} = {}) {
  const safeWindow = Math.max(5, Number(windowSize) || DEFAULT_WINDOW_SIZE);
  const safePassRatio = Math.min(1, Math.max(0.5, Number(passThresholdRatio) || 0.9));

  let currentPauseThresholdMs = Math.max(
    5000,
    Number(pauseThresholdMs) || DEFAULT_MAX_ACTIVE_QUESTION_MS
  );

  let attempts = []; // { isCorrect: boolean, activeMs: number, speedScore: number, isPauseFiltered: boolean, timestamp: number }
  let questionStartMs = null;
  let awayStartedMs = null;
  let accumulatedAwayMs = 0;

  function setPauseThresholdMs(nextThresholdMs) {
    const parsed = Number(nextThresholdMs);
    if (Number.isFinite(parsed) && parsed >= 5000) {
      currentPauseThresholdMs = Math.floor(parsed);
    }
  }

  function beginQuestion(nowMs = Date.now()) {
    questionStartMs = nowMs;
    awayStartedMs = null;
    accumulatedAwayMs = 0;
  }

  function handleAwayStart(nowMs = Date.now()) {
    if (questionStartMs !== null && awayStartedMs === null) {
      awayStartedMs = nowMs;
    }
  }

  function handleAwayEnd(nowMs = Date.now()) {
    if (awayStartedMs !== null) {
      accumulatedAwayMs += Math.max(0, nowMs - awayStartedMs);
      awayStartedMs = null;
    }
  }

  function calculateSpeedScore(activeMs, isPauseFiltered) {
    if (isPauseFiltered || activeMs < MIN_VALID_RESPONSE_MS) {
      return 0.65;
    }
    if (activeMs <= TARGET_FAST_MS) {
      return 1;
    }
    const slowMs = Math.max(TARGET_FAST_MS + 1000, currentPauseThresholdMs * 0.72);
    if (activeMs >= slowMs) {
      return 0.25;
    }
    const span = slowMs - TARGET_FAST_MS;
    const progress = (activeMs - TARGET_FAST_MS) / span;
    return 1 - progress * 0.75;
  }

  function recordAttempt(isCorrect, nowMs = Date.now()) {
    if (awayStartedMs !== null) {
      handleAwayEnd(nowMs);
    }

    const rawElapsedMs = questionStartMs !== null
      ? Math.max(0, nowMs - questionStartMs - accumulatedAwayMs)
      : TARGET_FAST_MS;

    const isPauseFiltered = rawElapsedMs > currentPauseThresholdMs;
    const slowFallbackMs = Math.max(TARGET_FAST_MS + 1000, currentPauseThresholdMs * 0.72);
    const activeMs = isPauseFiltered ? slowFallbackMs : rawElapsedMs;
    const speedScore = calculateSpeedScore(activeMs, isPauseFiltered);

    attempts.push({
      isCorrect: Boolean(isCorrect),
      activeMs,
      speedScore,
      isPauseFiltered,
      timestamp: nowMs
    });

    if (attempts.length > safeWindow) {
      attempts = attempts.slice(attempts.length - safeWindow);
    }

    beginQuestion(nowMs);
  }

  function getReadiness() {
    const count = attempts.length;
    if (count === 0) {
      return {
        percent: 0,
        sampleSize: 0,
        minSampleSize: 6,
        accuracyRatio: 0,
        avgActiveSeconds: 0,
        status: 'collecting',
        label: 'Готовность: мало данных',
        hint: 'Ответьте на несколько вопросов'
      };
    }

    const correctCount = attempts.filter((a) => a.isCorrect).length;
    const accuracyRatio = correctCount / count;
    const normalizedAccuracy = Math.min(1, accuracyRatio / safePassRatio);

    const avgSpeedScore =
      attempts.reduce((sum, item) => sum + item.speedScore, 0) / count;

    const nonPaused = attempts.filter((a) => !a.isPauseFiltered);
    const avgActiveMs = nonPaused.length > 0
      ? nonPaused.reduce((sum, item) => sum + item.activeMs, 0) / nonPaused.length
      : attempts.reduce((sum, item) => sum + item.activeMs, 0) / count;

    const sampleConfidence = Math.min(1, count / 6);
    const rawScore = (normalizedAccuracy * 0.68 + avgSpeedScore * 0.32) * sampleConfidence;
    const percent = Math.max(0, Math.min(100, Math.round(rawScore * 100)));

    let status = 'low';
    let label = `Готовность: ${percent}%`;
    let hint = 'Больше практики и точности';

    if (count < 6) {
      status = 'collecting';
      hint = `Ещё ${6 - count} отв. для точной оценки`;
    } else if (percent >= 80 && accuracyRatio >= safePassRatio * 0.9) {
      status = 'ready';
      hint = 'Можно пробовать тест';
    } else if (percent >= 50) {
      status = 'almost';
      hint = accuracyRatio < safePassRatio
        ? 'Подтяните точность ответов'
        : 'Ускоряйте темп ответов';
    }

    return {
      percent,
      sampleSize: count,
      minSampleSize: 6,
      accuracyRatio,
      avgActiveSeconds: Number((avgActiveMs / 1000).toFixed(1)),
      status,
      label,
      hint
    };
  }

  function reset() {
    attempts = [];
    questionStartMs = null;
    awayStartedMs = null;
    accumulatedAwayMs = 0;
  }

  return {
    setPauseThresholdMs,
    beginQuestion,
    handleAwayStart,
    handleAwayEnd,
    recordAttempt,
    getReadiness,
    reset
  };
}