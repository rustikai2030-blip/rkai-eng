// src/utils/styleTheme.js
import { DEFAULT_GAME_CONFIG, gameConfig } from '../config/gameConfig.js';

const GOLDEN_ANGLE = 137.508;
const BASE_HUE = 205; // Стартовый оттенок после витрины evolution.css
const EVOLUTION_SLOTS_COUNT = 10; // Уровни 10..19 в evolution.css

function normalizeHue(hue) {
  return ((hue % 360) + 360) % 360;
}

function getBaseStyleLevel() {
  const raw = Number(gameConfig?.baseStyleLevel);
  if (!Number.isFinite(raw) || raw < 0) {
    return DEFAULT_GAME_CONFIG.baseStyleLevel;
  }
  return Math.floor(raw);
}

function getGeneratedStyleThreshold() {
  return getBaseStyleLevel() + EVOLUTION_SLOTS_COUNT;
}

/**
 * Генерирует мягкую светлую пастельную тему с высоким контрастом текста
 * для уровней стиля начиная с порога генерации (по умолчанию с 20-го и выше).
 */
export function getPastelThemeForLevel(styleLevel) {
  const numericLevel = Number(styleLevel);
  const safeLevel = Number.isFinite(numericLevel) ? numericLevel : getBaseStyleLevel();
  const threshold = getGeneratedStyleThreshold();
  const stepIndex = Math.max(0, safeLevel - threshold);
  const hue = Math.round(normalizeHue(BASE_HUE + stepIndex * GOLDEN_ANGLE));

  // Приглушённая насыщенность и высокая светлота — пастель без режущих глаз цветов
  const saturation = 28;
  const bgLightness = 94;
  const btnLightness = 88;
  const borderLightness = 72;
  const accentLightness = 38;
  const accentSat = 46;

  const radiusPx = Math.min(10, 8 + Math.floor(stepIndex / 3));

  return {
    hue,
    backgroundColor: `hsl(${hue}, ${saturation}%, ${bgLightness}%)`,
    color: '#0f172a',
    btnBg: `hsl(${hue}, ${saturation}%, ${btnLightness}%)`,
    btnBorder: `hsl(${hue}, ${Math.min(42, saturation + 10)}%, ${borderLightness}%)`,
    btnColor: '#0f172a',
    accent: `hsl(${hue}, ${accentSat}%, ${accentLightness}%)`,
    accentBg: `hsla(${hue}, ${accentSat}%, ${accentLightness}%, 0.14)`,
    boxShadow: `0 3px 8px hsla(${hue}, 35%, 25%, 0.08)`,
    borderRadius: `${radiusPx}px`
  };
}

/**
 * Применяет уровень стиля к document.body:
 * - нормализует уровень так, чтобы он не опускался ниже baseStyleLevel (по умолчанию 10)
 * - [base..base+9] (по умолчанию 10..19) — стили из evolution.css
 * - >= base+10 (по умолчанию 20+) — бесконечная светлая пастельная палитра по золотому углу
 */
export function applyStyleLevelToBody(styleLevel) {
  const body = document.body;
  if (!body) return;

  const baseLevel = getBaseStyleLevel();
  const numericLevel = Number(styleLevel);
  const effectiveLevel = Number.isFinite(numericLevel)
    ? Math.max(baseLevel, Math.floor(numericLevel))
    : baseLevel;

  body.setAttribute('data-level', String(effectiveLevel));
  body.setAttribute('data-theme-mode', effectiveLevel >= baseLevel + 1 ? 'dark-or-evolved' : 'light');

  const pastelVars = [
    'background-color',
    'color',
    '--border-radius',
    '--box-shadow',
    '--btn-bg',
    '--btn-border',
    '--btn-color',
    '--accent',
    '--accent-bg'
  ];

  const threshold = getGeneratedStyleThreshold();

  if (effectiveLevel < threshold) {
    pastelVars.forEach((prop) => body.style.removeProperty(prop));
    return;
  }

  const theme = getPastelThemeForLevel(effectiveLevel);
  body.style.setProperty('background-color', theme.backgroundColor);
  body.style.setProperty('color', theme.color);
  body.style.setProperty('--border-radius', theme.borderRadius);
  body.style.setProperty('--box-shadow', theme.boxShadow);
  body.style.setProperty('--btn-bg', theme.btnBg);
  body.style.setProperty('--btn-border', theme.btnBorder);
  body.style.setProperty('--btn-color', theme.btnColor);
  body.style.setProperty('--accent', theme.accent);
  body.style.setProperty('--accent-bg', theme.accentBg);
}