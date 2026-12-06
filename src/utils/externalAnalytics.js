// src/utils/externalAnalytics.js
import { isProductionHost } from '../firebase.js';

export const GA4_MEASUREMENT_ID = 'G-9TRG4D0LNR';
export const YANDEX_METRIKA_COUNTER_ID = '114915778'; // Замените на реальный ID счётчика Яндекс Метрики

let isAnalyticsInitialized = false;

function hasValidMetrikaId(counterId) {
  const clean = String(counterId || '').trim();
  return /^\d{5,}$/.test(clean) && clean !== '00000000';
}

function injectExternalScript(src, { async = true, defer = false, id = '' } = {}) {
  if (typeof document === 'undefined') return;
  if (id && document.getElementById(id)) return;

  const existingBySrc = Array.from(document.scripts || []).find((s) => s.src === src);
  if (existingBySrc) return;

  const script = document.createElement('script');
  if (id) script.id = id;
  script.src = src;
  script.async = async;
  script.defer = defer;
  document.head.appendChild(script);
}

function initGoogleAnalytics(measurementId) {
  const cleanId = String(measurementId || '').trim();
  if (!cleanId || typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }

  window.gtag('js', new Date());
  window.gtag('config', cleanId, {
    send_page_view: true,
    anonymize_ip: true
  });

  injectExternalScript(
    `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanId)}`,
    { async: true, id: 'ga4-gtag-script' }
  );
}

function initYandexMetrika(counterId) {
  if (!hasValidMetrikaId(counterId) || typeof window === 'undefined') return;

  const numericId = Number(counterId);

  window.ym = window.ym || function ym() {
    (window.ym.a = window.ym.a || []).push(arguments);
  };
  window.ym.l = 1 * new Date();

  window.ym(numericId, 'init', {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: false
  });

  injectExternalScript('https://mc.yandex.ru/metrika/tag.js', {
    async: true,
    id: 'yandex-metrika-script'
  });
}

/**
 * Инициализирует GA4 и Яндекс Метрику на продакшен-хосте.
 * Безопасно вызывается повторно (идемпотентно).
 */
export function initExternalAnalytics({
  gaMeasurementId = GA4_MEASUREMENT_ID,
  ymCounterId = YANDEX_METRIKA_COUNTER_ID
} = {}) {
  if (isAnalyticsInitialized) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!isProductionHost()) return;

  isAnalyticsInitialized = true;

  const start = () => {
    try {
      initGoogleAnalytics(gaMeasurementId);
      initYandexMetrika(ymCounterId);
    } catch (err) {
      console.warn('Ошибка инициализации внешней аналитики:', err);
    }
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 2500 });
  } else {
    setTimeout(start, 0);
  }
}

/**
 * Отправляет пользовательское событие в GA4 и при необходимости в Яндекс Метрику.
 */
export function trackAnalyticsEvent(eventName, params = {}) {
  if (!eventName || typeof window === 'undefined' || !isProductionHost()) return;

  const safeParams = params && typeof params === 'object' ? params : {};

  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, safeParams);
    }
  } catch (_) {}

  try {
    if (hasValidMetrikaId(YANDEX_METRIKA_COUNTER_ID) && typeof window.ym === 'function') {
      window.ym(Number(YANDEX_METRIKA_COUNTER_ID), 'reachGoal', eventName, safeParams);
    }
  } catch (_) {}
}