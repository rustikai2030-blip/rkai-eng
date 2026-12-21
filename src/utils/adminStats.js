// src/utils/adminStats.js
import { formatStatsDuration, getLocalDateKey } from './statsTracker.js';

const CATEGORY_LABELS = {
  statement: 'Утверждения',
  negative: 'Отрицания',
  question: 'Вопросы',
  unknown: 'Прочее'
};

export const FUNNEL_STEP_META = Object.freeze([
  { key: 'landing_open', label: '1. Заход на сайт (реклама)' },
  { key: 'first_task_shown', label: '2. Показано 1-е задание' },
  { key: 'first_answer_submit', label: '3. Первая попытка ответа' },
  { key: 'first_correct_answer', label: '4. Первый верный ответ' },
  { key: 'auth_prompt_shown', label: '5. Показан попап регистрации' },
  { key: 'auth_modal_opened', label: '6. Открыто окно входа/рег.' },
  { key: 'auth_success', label: '7. Успешная регистрация/вход' }
]);

const FUNNEL_SIGNAL_LABELS = Object.freeze({
  auth_prompt_dismissed: 'Закрыли попап регистрации',
  auth_method_selected: 'Выбрали способ входа',
  auth_submit_error: 'Ошибка / отказ при отправке',
  intro_opened: 'Открыли презентацию',
  test_started: 'Начали тест уровня',
  test_aborted: 'Прервали тест',
  test_passed: 'Прошли тест уровня'
});

function extractDate(rawVal) {
  if (!rawVal) return null;
  if (typeof rawVal.toDate === 'function') {
    const d = rawVal.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (rawVal instanceof Date) {
    return Number.isNaN(rawVal.getTime()) ? null : rawVal;
  }
  if (typeof rawVal === 'number') {
    const d = new Date(rawVal);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof rawVal === 'string') {
    const d = new Date(rawVal);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function addNestedNumericMap(target, source) {
  if (!source || typeof source !== 'object') return;
  Object.entries(source).forEach(([k, v]) => {
    const num = Math.max(0, Number(v) || 0);
    if (num > 0) {
      target[k] = (target[k] || 0) + num;
    }
  });
}

function extractDottedBucket(docData, prefix) {
  const result = {};
  if (!docData || typeof docData !== 'object') return result;

  if (docData[prefix] && typeof docData[prefix] === 'object') {
    addNestedNumericMap(result, docData[prefix]);
  }

  const dottedPrefix = `${prefix}.`;
  Object.entries(docData).forEach(([key, val]) => {
    if (key.startsWith(dottedPrefix)) {
      const rest = key.slice(dottedPrefix.length);
      const num = Math.max(0, Number(val) || 0);
      if (num > 0) {
        result[rest] = (result[rest] || 0) + num;
      }
    }
  });

  return result;
}

export function computeFunnelReport(funnelDocs = [], daysCount = 14) {
  const safeDays = Math.max(1, Math.min(90, Number(daysCount) || 14));
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (safeDays - 1));
  const cutoffKey = getLocalDateKey(cutoff);

  const stepsTotals = {};
  const exitTotals = {};
  const platformsTotals = {};
  const authMethodsTotals = {};
  const sourcesMap = {};
  let pwaStandaloneOpens = 0;
  let docsCount = 0;

  (Array.isArray(funnelDocs) ? funnelDocs : []).forEach((docItem) => {
    const dateKey = String(docItem?.date || docItem?.id || '');
    if (dateKey && dateKey < cutoffKey) return;
    docsCount++;

    pwaStandaloneOpens += Math.max(0, Number(docItem?.pwaStandaloneOpens) || 0);

    const stepsBucket = extractDottedBucket(docItem, 'steps');
    addNestedNumericMap(stepsTotals, stepsBucket);

    const exitBucket = extractDottedBucket(docItem, 'exitAt');
    addNestedNumericMap(exitTotals, exitBucket);

    const platformsBucket = extractDottedBucket(docItem, 'platforms');
    addNestedNumericMap(platformsTotals, platformsBucket);

    const methodsBucket = extractDottedBucket(docItem, 'authMethods');
    addNestedNumericMap(authMethodsTotals, methodsBucket);

    // Поддержка как вложенного sources.{src}.{step}, так и плоского sources.{src}.{step}
    if (docItem?.sources && typeof docItem.sources === 'object') {
      Object.entries(docItem.sources).forEach(([src, stepMap]) => {
        if (!sourcesMap[src]) sourcesMap[src] = { source: src, opens: 0, authSuccess: 0 };
        sourcesMap[src].opens += Math.max(0, Number(stepMap?.landing_open) || 0);
        sourcesMap[src].authSuccess += Math.max(0, Number(stepMap?.auth_success) || 0);
      });
    }
    Object.entries(docItem || {}).forEach(([key, val]) => {
      if (!key.startsWith('sources.')) return;
      const parts = key.split('.');
      if (parts.length < 3) return;
      const src = parts[1];
      const stepName = parts.slice(2).join('.');
      if (!sourcesMap[src]) sourcesMap[src] = { source: src, opens: 0, authSuccess: 0 };
      const num = Math.max(0, Number(val) || 0);
      if (stepName === 'landing_open') sourcesMap[src].opens += num;
      if (stepName === 'auth_success') sourcesMap[src].authSuccess += num;
    });
  });

  const baseOpens = Math.max(0, stepsTotals.landing_open || 0);
  let prevCount = null;
  let biggestDropoff = null;

  const funnelRows = FUNNEL_STEP_META.map((meta) => {
    const count = Math.max(0, stepsTotals[meta.key] || 0);
    const fromStartPct = baseOpens > 0 ? Math.round((count / baseOpens) * 1000) / 10 : 0;

    let stepConversionPct = 100;
    let dropoffPct = 0;
    let droppedCount = 0;

    if (prevCount !== null) {
      stepConversionPct = prevCount > 0 ? Math.round((count / prevCount) * 1000) / 10 : 0;
      droppedCount = Math.max(0, prevCount - count);
      dropoffPct = prevCount > 0 ? Math.round((droppedCount / prevCount) * 1000) / 10 : 0;

      if (prevCount >= 5 && (!biggestDropoff || droppedCount > biggestDropoff.droppedCount)) {
        biggestDropoff = {
          stepKey: meta.key,
          label: meta.label,
          droppedCount,
          dropoffPct
        };
      }
    }

    prevCount = count;
    return {
      key: meta.key,
      label: meta.label,
      count,
      fromStartPct,
      stepConversionPct,
      droppedCount,
      dropoffPct
    };
  });

  const signals = Object.entries(FUNNEL_SIGNAL_LABELS)
    .map(([key, label]) => ({
      key,
      label,
      count: Math.max(0, stepsTotals[key] || 0)
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const exits = Object.entries(exitTotals)
    .map(([key, count]) => ({
      key,
      label: FUNNEL_SIGNAL_LABELS[key] || FUNNEL_STEP_META.find((s) => s.key === key)?.label || key,
      count
    }))
    .sort((a, b) => b.count - a.count);

  const sources = Object.values(sourcesMap)
    .map((s) => ({
      ...s,
      conversionPct: s.opens > 0 ? Math.round((s.authSuccess / s.opens) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.opens - a.opens)
    .slice(0, 8);

  const platforms = Object.entries(platformsTotals)
    .map(([platform, count]) => ({ platform, count }))
    .sort((a, b) => b.count - a.count);

  const authMethods = Object.entries(authMethodsTotals)
    .map(([method, count]) => ({ method, count }))
    .sort((a, b) => b.count - a.count);

  const authSuccessCount = Math.max(0, stepsTotals.auth_success || 0);
  const overallConversionPct = baseOpens > 0
    ? Math.round((authSuccessCount / baseOpens) * 1000) / 10
    : 0;

  return {
    daysCount: safeDays,
    docsCount,
    opens: baseOpens,
    authSuccessCount,
    overallConversionPct,
    pwaStandaloneOpens,
    biggestDropoff,
    funnelRows,
    signals,
    exits,
    sources,
    platforms,
    authMethods
  };
}

export function formatUserMetricsSummary(userData = {}) {
  const correct = Math.max(0, Number(userData.totalCorrect) || 0);
  const incorrect = Math.max(0, Number(userData.totalIncorrect) || 0);
  const totalAnswers = correct + incorrect;
  const accuracyPercent = totalAnswers > 0
    ? Math.round((correct / totalAnswers) * 100)
    : 0;
  const level = Math.max(1, Number(userData.currentLessonLevel) || 1);
  const timeFormatted = formatStatsDuration(userData.totalTimeSpent || 0);

  const byCategoryRaw = userData.errorStats?.byCategory || {};
  const categoryErrors = Object.entries(byCategoryRaw)
    .map(([key, count]) => ({
      key,
      label: CATEGORY_LABELS[key] || key,
      count: Math.max(0, Number(count) || 0)
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const byDirectionRaw = userData.errorStats?.byDirection || {};
  const ruEnErrors = Math.max(0, Number(byDirectionRaw.ruEn) || 0);
  const enRuErrors = Math.max(0, Number(byDirectionRaw.enRu) || 0);

  const regDateObj = extractDate(userData.createdAt);
  const regDateFormatted = regDateObj ? regDateObj.toLocaleDateString('ru-RU') : '—';

  const lastActiveObj = extractDate(userData.lastActive) || extractDate(userData.lastLogin);
  const lastActiveFormatted = lastActiveObj ? lastActiveObj.toLocaleDateString('ru-RU') : '—';

  return {
    level,
    correct,
    incorrect,
    accuracyPercent,
    timeFormatted,
    regDateFormatted,
    lastActiveFormatted,
    categoryErrors,
    ruEnErrors,
    enRuErrors
  };
}

export function computeAdminAnalytics(usersList = [], daysCount = 12) {
  const safeUsers = Array.isArray(usersList) ? usersList : [];
  const totalUsers = safeUsers.length;

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const sevenDaysAgoKey = getLocalDateKey(sevenDaysAgo);

  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalSeconds = 0;
  let active7dCount = 0;

  const dauByDay = {};
  const regByDay = {};
  const levelCounts = {};
  const aggCategoryErrors = {};

  safeUsers.forEach((user) => {
    const correct = Math.max(0, Number(user.totalCorrect) || 0);
    const incorrect = Math.max(0, Number(user.totalIncorrect) || 0);
    const seconds = Math.max(0, Number(user.totalTimeSpent) || 0);
    const level = Math.max(1, Number(user.currentLessonLevel) || 1);

    totalCorrect += correct;
    totalIncorrect += incorrect;
    totalSeconds += seconds;
    levelCounts[level] = (levelCounts[level] || 0) + 1;

    const byCategoryRaw = user.errorStats?.byCategory || {};
    Object.entries(byCategoryRaw).forEach(([cat, cnt]) => {
      const n = Math.max(0, Number(cnt) || 0);
      if (n > 0) {
        aggCategoryErrors[cat] = (aggCategoryErrors[cat] || 0) + n;
      }
    });

    const activityDate = extractDate(user.lastActive) || extractDate(user.lastLogin);
    if (activityDate) {
      const actKey = getLocalDateKey(activityDate);
      dauByDay[actKey] = (dauByDay[actKey] || 0) + 1;
      if (actKey >= sevenDaysAgoKey && actKey <= todayKey) {
        active7dCount++;
      }
    }

    const regDate = extractDate(user.createdAt) || extractDate(user.lastLogin);
    if (regDate) {
      const regKey = getLocalDateKey(regDate);
      regByDay[regKey] = (regByDay[regKey] || 0) + 1;
    }
  });

  const totalAnswers = totalCorrect + totalIncorrect;
  const accuracyPercent = totalAnswers > 0
    ? Math.round((totalCorrect / totalAnswers) * 100)
    : 0;

  const labels = [];
  const dauSeries = [];
  const regSeries = [];

  const safeDays = Math.max(3, Math.min(60, Number(daysCount) || 12));
  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const mStr = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    const key = getLocalDateKey(d);

    labels.push(`${mStr}-${dayStr}`);
    dauSeries.push(dauByDay[key] || 0);
    regSeries.push(regByDay[key] || 0);
  }

  const levelsDistribution = Object.keys(levelCounts)
    .map((lvl) => ({
      level: Number(lvl),
      count: levelCounts[lvl]
    }))
    .sort((a, b) => a.level - b.level);

  const topErrorCategories = Object.entries(aggCategoryErrors)
    .map(([key, count]) => ({
      key,
      label: CATEGORY_LABELS[key] || key,
      count
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalUsers,
    activeToday: dauByDay[todayKey] || 0,
    active7dCount,
    totalCorrect,
    totalIncorrect,
    accuracyPercent,
    totalTimeFormatted: formatStatsDuration(totalSeconds),
    levelsDistribution,
    topErrorCategories,
    series: {
      labels,
      dauSeries,
      regSeries
    }
  };
}

function drawSeriesLine(ctx, values, color, plotLeft, plotTop, plotWidth, plotHeight, maxY) {
  if (!Array.isArray(values) || values.length === 0) return;

  const count = values.length;
  const stepX = count > 1 ? plotWidth / (count - 1) : 0;

  const getPoint = (idx, val) => {
    const x = count > 1 ? plotLeft + idx * stepX : plotLeft + plotWidth / 2;
    const ratio = maxY > 0 ? Math.max(0, Math.min(1, val / maxY)) : 0;
    const y = plotTop + plotHeight - ratio * plotHeight;
    return { x, y };
  };

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();

  values.forEach((val, idx) => {
    const pt = getPoint(idx, val);
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();

  values.forEach((val, idx) => {
    const pt = getPoint(idx, val);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

export function renderAnalyticsChart(canvas, series = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const labels = Array.isArray(series.labels) ? series.labels : [];
  const dauSeries = Array.isArray(series.dauSeries) ? series.dauSeries : [];
  const regSeries = Array.isArray(series.regSeries) ? series.regSeries : [];

  const parentWidth = canvas.parentElement ? canvas.parentElement.clientWidth - 24 : 320;
  const w = canvas.width = Math.max(260, parentWidth);
  const h = canvas.height = 210;

  ctx.clearRect(0, 0, w, h);

  const padLeft = 34;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 34;
  const plotWidth = Math.max(40, w - padLeft - padRight);
  const plotHeight = Math.max(40, h - padTop - padBottom);

  const rawMax = Math.max(0, ...dauSeries, ...regSeries);
  const gridSteps = 4;
  const stepUnit = rawMax <= gridSteps ? 1 : Math.ceil(rawMax / gridSteps);
  const maxY = stepUnit * gridSteps;

  ctx.font = '10px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let s = 0; s <= gridSteps; s++) {
    const val = s * stepUnit;
    const y = padTop + plotHeight - (val / maxY) * plotHeight;

    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(w - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.fillText(String(val), padLeft - 6, y);
  }

  drawSeriesLine(ctx, dauSeries, '#22c55e', padLeft, padTop, plotWidth, plotHeight, maxY);
  drawSeriesLine(ctx, regSeries, '#38bdf8', padLeft, padTop, plotWidth, plotHeight, maxY);

  if (labels.length > 0) {
    const stepX = labels.length > 1 ? plotWidth / (labels.length - 1) : 0;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    labels.forEach((lbl, idx) => {
      const x = labels.length > 1 ? padLeft + idx * stepX : padLeft + plotWidth / 2;
      ctx.save();
      ctx.translate(x, padTop + plotHeight + 8);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = '#64748b';
      ctx.font = '9px sans-serif';
      ctx.fillText(lbl, -8, 0);
      ctx.restore();
    });
  }
}