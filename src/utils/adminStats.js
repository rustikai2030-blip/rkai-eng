// src/utils/adminStats.js
import { formatStatsDuration, getLocalDateKey } from './statsTracker.js';
import {
  FUNNEL_STEP_DEFINITIONS,
  FUNNEL_SIGNAL_LABELS,
  FUNNEL_STEP_LABEL_MAP
} from './funnelSchema.js';

const CATEGORY_LABELS = {
  statement: 'Утверждения',
  negative: 'Отрицания',
  question: 'Вопросы',
  unknown: 'Прочее'
};

export const FUNNEL_STEP_META = FUNNEL_STEP_DEFINITIONS;

function extractDate(rawVal) {
  if (!rawVal) return null;
  if (typeof rawVal.toDate === 'function') {
    const d = rawVal.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (rawVal instanceof Date) {
    return Number.isNaN(rawVal.getTime()) ? null : rawVal;
  }
  if (typeof rawVal === 'number' || typeof rawVal === 'string') {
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

function buildRowsFromSteps(stepsTotals = {}) {
  const baseOpens = Math.max(0, stepsTotals.landing_open || 0);
  let prevRawCount = null;
  let prevMonotonicCount = null;
  let biggestDropoff = null;

  const rows = FUNNEL_STEP_DEFINITIONS.map((meta) => {
    const rawCount = Math.max(0, stepsTotals[meta.key] || 0);
    const fromStartPct = baseOpens > 0 ? Math.round((rawCount / baseOpens) * 1000) / 10 : 0;

    let stepConversionPct = 100;
    let droppedCount = 0;
    let dropoffPct = 0;
    let hasAnomaly = false;

    if (prevRawCount !== null) {
      if (rawCount > prevRawCount) {
        hasAnomaly = true;
      }

      const effectivePrev = prevMonotonicCount !== null ? prevMonotonicCount : prevRawCount;
      const effectiveCurr = Math.min(rawCount, effectivePrev);

      stepConversionPct = effectivePrev > 0 ? Math.round((effectiveCurr / effectivePrev) * 1000) / 10 : 0;
      droppedCount = Math.max(0, effectivePrev - effectiveCurr);
      dropoffPct = effectivePrev > 0 ? Math.round((droppedCount / effectivePrev) * 1000) / 10 : 0;

      if (effectivePrev >= 3 && (!biggestDropoff || droppedCount > biggestDropoff.droppedCount)) {
        biggestDropoff = {
          stepKey: meta.key,
          label: meta.label,
          droppedCount,
          dropoffPct
        };
      }

      prevMonotonicCount = effectiveCurr;
    } else {
      prevMonotonicCount = rawCount;
    }

    prevRawCount = rawCount;
    return {
      key: meta.key,
      label: meta.label,
      count: rawCount,
      fromStartPct,
      stepConversionPct,
      droppedCount,
      dropoffPct,
      hasAnomaly
    };
  });

  const rawAuthSuccess = Math.max(0, stepsTotals.auth_success || 0);
  const authSuccessCount = baseOpens > 0 ? Math.min(rawAuthSuccess, baseOpens) : rawAuthSuccess;
  const overallConversionPct = baseOpens > 0
    ? Math.round((authSuccessCount / baseOpens) * 1000) / 10
    : 0;

  return {
    opens: baseOpens,
    authSuccessCount,
    rawAuthSuccessCount: rawAuthSuccess,
    overallConversionPct,
    biggestDropoff,
    rows
  };
}

function ingestSourceMap(targetMap, docItem, prefix) {
  if (docItem?.[prefix] && typeof docItem[prefix] === 'object') {
    Object.entries(docItem[prefix]).forEach(([src, stepMap]) => {
      if (!targetMap[src]) targetMap[src] = {};
      addNestedNumericMap(targetMap[src], stepMap);
    });
  }
  const dottedPrefix = `${prefix}.`;
  Object.entries(docItem || {}).forEach(([key, val]) => {
    if (!key.startsWith(dottedPrefix)) return;
    const rest = key.slice(dottedPrefix.length);
    const dotIdx = rest.indexOf('.');
    if (dotIdx <= 0) return;
    const src = rest.slice(0, dotIdx);
    const step = rest.slice(dotIdx + 1);
    const num = Math.max(0, Number(val) || 0);
    if (num <= 0) return;
    if (!targetMap[src]) targetMap[src] = {};
    targetMap[src][step] = (targetMap[src][step] || 0) + num;
  });
}

export function normalizePeriodKey(period = '14d') {
  const normalized = String(period || '14d').toLowerCase();
  if (['1h', '1d', '7d', '14d', '30d'].includes(normalized)) {
    return normalized;
  }
  const asNum = Number(period);
  if (asNum === 1) return '1d';
  if (asNum === 7) return '7d';
  if (asNum === 30) return '30d';
  return '14d';
}

export function getPeriodLabel(period = '14d') {
  const key = normalizePeriodKey(period);
  if (key === '1h') return '1ч';
  if (key === '1d') return '1д';
  if (key === '7d') return '7д';
  if (key === '30d') return '30д';
  return '14д';
}

export function getCutoffDateKey(periodOrDays = '14d') {
  const key = normalizePeriodKey(periodOrDays);
  const daysMap = { '1h': 1, '1d': 1, '7d': 7, '14d': 14, '30d': 30 };
  const safeDays = daysMap[key] || 14;
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (safeDays - 1));
  return getLocalDateKey(cutoff);
}

export function computeFunnelReport(funnelDocs = [], periodOrDays = '14d', selectedSource = 'all') {
  const period = normalizePeriodKey(periodOrDays);
  const isHourly = period === '1h';
  const periodLabel = getPeriodLabel(period);
  const cutoffKey = getCutoffDateKey(period);
  const todayKey = getLocalDateKey(new Date());

  const stepsTotals = {};
  const exitTotals = {};
  const platformsTotals = {};
  const authMethodsTotals = {};
  const clickIdsTotals = {};
  const sourcesStepsMap = {};
  const campaignsStepsMap = {};
  const sourceExitsMap = {};

  let pwaStandaloneOpens = 0;
  let docsCount = 0;

  (Array.isArray(funnelDocs) ? funnelDocs : []).forEach((docItem) => {
    const dateKey = String(docItem?.date || docItem?.id || '');
    if (isHourly) {
      if (dateKey && dateKey !== todayKey) return;
    } else if (dateKey && dateKey < cutoffKey) {
      return;
    }
    docsCount++;

    pwaStandaloneOpens += Math.max(0, Number(docItem?.pwaStandaloneOpens) || 0);

    addNestedNumericMap(stepsTotals, extractDottedBucket(docItem, 'steps'));
    addNestedNumericMap(exitTotals, extractDottedBucket(docItem, 'exitAt'));
    addNestedNumericMap(platformsTotals, extractDottedBucket(docItem, 'platforms'));
    addNestedNumericMap(authMethodsTotals, extractDottedBucket(docItem, 'authMethods'));
    addNestedNumericMap(clickIdsTotals, extractDottedBucket(docItem, 'clickIds'));

    ingestSourceMap(sourcesStepsMap, docItem, 'sources');
    ingestSourceMap(campaignsStepsMap, docItem, 'sourceCampaigns');
    ingestSourceMap(sourceExitsMap, docItem, 'sourceExits');
  });

  const requestedSource = selectedSource && selectedSource !== 'all' ? selectedSource : null;
  const hasSelectedSource = Boolean(requestedSource && sourcesStepsMap[requestedSource]);
  const activeSourceKey = hasSelectedSource ? requestedSource : null;
  const effectiveSteps = activeSourceKey
    ? (sourcesStepsMap[activeSourceKey] || {})
    : stepsTotals;

  const coreFunnel = buildRowsFromSteps(effectiveSteps);

  const sources = Object.entries(sourcesStepsMap)
    .map(([source, sMap]) => {
      const opens = Math.max(0, Number(sMap.landing_open) || 0);
      const rawAuthSuccess = Math.max(0, Number(sMap.auth_success) || 0);
      const authSuccess = opens > 0 ? Math.min(rawAuthSuccess, opens) : rawAuthSuccess;
      const firstSubmit = Math.max(0, Number(sMap.first_answer_submit) || 0);
      const modalOpened = Math.max(0, Number(sMap.auth_modal_opened) || 0);
      const conversionPct = opens > 0 ? Math.round((authSuccess / opens) * 1000) / 10 : 0;

      const srcCore = buildRowsFromSteps(sMap);
      return {
        source,
        opens,
        firstSubmit,
        modalOpened,
        authSuccess,
        rawAuthSuccess,
        conversionPct,
        biggestDropoff: srcCore.biggestDropoff
      };
    })
    .sort((a, b) => b.opens - a.opens)
    .slice(0, 12);

  const campaigns = Object.entries(campaignsStepsMap)
    .map(([key, cMap]) => {
      const opens = Math.max(0, Number(cMap.landing_open) || 0);
      const rawAuthSuccess = Math.max(0, Number(cMap.auth_success) || 0);
      const authSuccess = opens > 0 ? Math.min(rawAuthSuccess, opens) : rawAuthSuccess;
      const conversionPct = opens > 0 ? Math.round((authSuccess / opens) * 1000) / 10 : 0;
      return { key, label: key.replace('__', ' / '), opens, authSuccess, conversionPct };
    })
    .filter((c) => c.opens > 0)
    .sort((a, b) => b.opens - a.opens)
    .slice(0, 8);

  const sourceExitSource = activeSourceKey ? (sourceExitsMap[activeSourceKey] || {}) : exitTotals;
  const exits = Object.entries(sourceExitSource)
    .map(([key, count]) => ({
      key,
      label: FUNNEL_STEP_LABEL_MAP[key] || key,
      count: Math.max(0, Number(count) || 0)
    }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const signals = Object.entries(FUNNEL_SIGNAL_LABELS)
    .map(([key, label]) => ({
      key,
      label,
      count: Math.max(0, Number(effectiveSteps[key]) || 0)
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  const platforms = Object.entries(platformsTotals)
    .map(([platform, count]) => ({ platform, count }))
    .sort((a, b) => b.count - a.count);

  const authMethods = Object.entries(authMethodsTotals)
    .map(([method, count]) => ({ method, count }))
    .sort((a, b) => b.count - a.count);

  const clickIds = Object.entries(clickIdsTotals)
    .filter(([k]) => k !== 'none')
    .map(([clickId, count]) => ({ clickId, count }))
    .sort((a, b) => b.count - a.count);

  return {
    period,
    periodLabel,
    isHourlyFunnelApproximate: isHourly,
    daysCount: period === '1h' || period === '1d' ? 1 : period === '7d' ? 7 : period === '30d' ? 30 : 14,
    selectedSource: activeSourceKey || 'all',
    sourceFallbackApplied: Boolean(requestedSource && !hasSelectedSource),
    docsCount,
    opens: coreFunnel.opens,
    authSuccessCount: coreFunnel.authSuccessCount,
    rawAuthSuccessCount: coreFunnel.rawAuthSuccessCount,
    overallConversionPct: coreFunnel.overallConversionPct,
    pwaStandaloneOpens,
    biggestDropoff: coreFunnel.biggestDropoff,
    funnelRows: coreFunnel.rows,
    signals,
    exits,
    sources,
    campaigns,
    platforms,
    authMethods,
    clickIds
  };
}

export function formatUserMetricsSummary(userData = {}) {
  const correct = Math.max(0, Number(userData.totalCorrect) || 0);
  const incorrect = Math.max(0, Number(userData.totalIncorrect) || 0);
  const totalAnswers = correct + incorrect;
  const accuracyPercent = totalAnswers > 0 ? Math.round((correct / totalAnswers) * 100) : 0;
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
  const oneHourAgoMs = now.getTime() - 60 * 60 * 1000;
  const todayKey = getLocalDateKey(now);
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const sevenDaysAgoKey = getLocalDateKey(sevenDaysAgo);

  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalSeconds = 0;
  let active1hCount = 0;
  let reg1hCount = 0;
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
      if (n > 0) aggCategoryErrors[cat] = (aggCategoryErrors[cat] || 0) + n;
    });

    const activityDate = extractDate(user.lastActive) || extractDate(user.lastLogin);
    if (activityDate) {
      const actKey = getLocalDateKey(activityDate);
      dauByDay[actKey] = (dauByDay[actKey] || 0) + 1;
      if (actKey >= sevenDaysAgoKey && actKey <= todayKey) active7dCount++;
      if (activityDate.getTime() >= oneHourAgoMs) active1hCount++;
    }

    const regDate = extractDate(user.createdAt);
    if (regDate) {
      const regKey = getLocalDateKey(regDate);
      regByDay[regKey] = (regByDay[regKey] || 0) + 1;
      if (regDate.getTime() >= oneHourAgoMs) reg1hCount++;
    }
  });

  const totalAnswers = totalCorrect + totalIncorrect;
  const accuracyPercent = totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : 0;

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
    .map((lvl) => ({ level: Number(lvl), count: levelCounts[lvl] }))
    .sort((a, b) => a.level - b.level);

  const topErrorCategories = Object.entries(aggCategoryErrors)
    .map(([key, count]) => ({ key, label: CATEGORY_LABELS[key] || key, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalUsers,
    active1hCount,
    reg1hCount,
    activeToday: dauByDay[todayKey] || 0,
    regToday: regByDay[todayKey] || 0,
    active7dCount,
    totalCorrect,
    totalIncorrect,
    accuracyPercent,
    totalTimeFormatted: formatStatsDuration(totalSeconds),
    levelsDistribution,
    topErrorCategories,
    series: { labels, dauSeries, regSeries }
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

  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const parentWidth = canvas.parentElement ? canvas.parentElement.clientWidth - 24 : 320;
  const w = Math.max(260, parentWidth);
  const h = 210;

  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.clearRect(0, 0, w, h);

  const padLeft = 34;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 36;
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
    const labelStride = labels.length > 10 ? 2 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    labels.forEach((lbl, idx) => {
      if (idx % labelStride !== 0 && idx !== labels.length - 1) return;
      const x = labels.length > 1 ? padLeft + idx * stepX : padLeft + plotWidth / 2;
      ctx.fillStyle = '#64748b';
      ctx.font = '10px sans-serif';
      ctx.fillText(lbl, x, padTop + plotHeight + 8);
    });
  }
}