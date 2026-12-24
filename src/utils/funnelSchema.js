// src/utils/funnelSchema.js

export const FUNNEL_STEP_DEFINITIONS = Object.freeze([
  { key: 'landing_open', label: '1. Заход по ссылке / рекламе', core: true },
  { key: 'first_task_shown', label: '2. Показано 1-е задание', core: true },
  { key: 'first_interaction', label: '3. Первое действие на экране', core: true },
  { key: 'first_answer_submit', label: '4. Первая попытка ответа', core: true },
  { key: 'first_correct_answer', label: '5. Первый верный ответ', core: true },
  { key: 'auth_entry_clicked', label: '6. Нажали «Регистрация / Войти»', core: true },
  { key: 'auth_modal_opened', label: '7. Открыто окно входа/рег.', core: true },
  { key: 'auth_method_selected', label: '8. Выбран способ входа', core: true },
  { key: 'auth_success', label: '9. Успешная рег. / вход', core: true }
]);

export const FUNNEL_CORE_STEP_KEYS = Object.freeze(
  FUNNEL_STEP_DEFINITIONS.filter((s) => s.core).map((s) => s.key)
);

export const FUNNEL_SIGNAL_LABELS = Object.freeze({
  registration_success: 'Новые регистрации',
  login_success: 'Повторные входы',
  words_stage_opened: 'Перешли на этап «Слова»',
  letters_mode_opened: 'Открыли режим «Буквы»',
  intro_opened: 'Открыли презентацию',
  test_started: 'Начали тест уровня',
  test_aborted: 'Прервали тест',
  test_passed: 'Прошли тест уровня',
  auth_prompt_shown: 'Показан попап после теста',
  auth_prompt_dismissed: 'Закрыли попап после теста',
  auth_modal_cancelled: 'Закрыли окно входа/рег.',
  auth_submit_error: 'Ошибка / отказ при отправке'
});

export const FUNNEL_STEP_LABEL_MAP = Object.freeze(
  Object.fromEntries([
    ...FUNNEL_STEP_DEFINITIONS.map((d) => [d.key, d.label]),
    ...Object.entries(FUNNEL_SIGNAL_LABELS)
  ])
);

export function resolveAuthSuccessSignalKey(mode) {
  if (mode === 'registration' || mode === 'signup' || mode === 'register') {
    return 'registration_success';
  }
  if (mode === 'login' || mode === 'signin') {
    return 'login_success';
  }
  return null;
}

export function sanitizeKeyPart(raw, fallback = 'unknown', maxLen = 40) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Извлекает источник рекламы, кампанию и клик-идентификаторы (gclid/yclid/fbclid/ttclid).
 */
export function extractAdAttribution(locationLike = null) {
  const fallback = {
    source: 'direct',
    medium: 'none',
    campaign: 'none',
    clickId: 'none',
    label: 'direct'
  };

  if (typeof window === 'undefined' && !locationLike) return fallback;

  try {
    const loc = locationLike || window.location;
    const params = new URLSearchParams(loc.search || '');

    const utmSource = params.get('utm_source') || params.get('src') || '';
    const utmMedium = params.get('utm_medium') || '';
    const utmCampaign = params.get('utm_campaign') || params.get('campaign') || '';

    let clickId = 'none';
    let inferredSource = utmSource;

    if (params.get('gclid')) {
      clickId = 'gclid';
      if (!inferredSource) inferredSource = 'google_ads';
    } else if (params.get('yclid')) {
      clickId = 'yclid';
      if (!inferredSource) inferredSource = 'yandex_direct';
    } else if (params.get('fbclid')) {
      clickId = 'fbclid';
      if (!inferredSource) inferredSource = 'meta_ads';
    } else if (params.get('ttclid')) {
      clickId = 'ttclid';
      if (!inferredSource) inferredSource = 'tiktok_ads';
    }

    if (!inferredSource && typeof document !== 'undefined' && document.referrer) {
      const host = new URL(document.referrer).hostname.toLowerCase();
      if (host.includes('tiktok')) inferredSource = 'tiktok';
      else if (host.includes('youtube') || host.includes('youtu.be')) inferredSource = 'youtube';
      else if (host.includes('google')) inferredSource = 'google';
      else if (host.includes('yandex') || host.includes('ya.ru')) inferredSource = 'yandex';
      else if (host.includes('t.me') || host.includes('telegram')) inferredSource = 'telegram';
      else inferredSource = host;
    }

    const source = sanitizeKeyPart(inferredSource, 'direct', 32);
    const medium = sanitizeKeyPart(utmMedium || (clickId !== 'none' ? 'cpc' : 'none'), 'none', 24);
    const campaign = sanitizeKeyPart(utmCampaign || 'none', 'none', 40);
    const label = campaign !== 'none' ? `${source} / ${campaign}` : source;

    return { source, medium, campaign, clickId, label };
  } catch (_) {
    return fallback;
  }
}