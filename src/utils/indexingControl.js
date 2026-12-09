// src/utils/indexingControl.js
import { isProductionHost } from '../firebase.js';

export const PRODUCTION_ORIGIN = 'https://eng80.com';

const ROBOTS_META_ID = 'pareto-robots-meta';
const CANONICAL_LINK_ID = 'pareto-canonical-link';

function ensureRobotsMetaElement() {
  if (typeof document === 'undefined' || !document.head) return null;

  let meta = document.getElementById(ROBOTS_META_ID) || document.querySelector('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'robots';
    document.head.appendChild(meta);
  }
  meta.id = ROBOTS_META_ID;
  return meta;
}

function ensureCanonicalLinkElement() {
  if (typeof document === 'undefined' || !document.head) return null;

  let link = document.getElementById(CANONICAL_LINK_ID) || document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.id = CANONICAL_LINK_ID;
  return link;
}

function buildCanonicalHref(productionOrigin = PRODUCTION_ORIGIN) {
  const cleanOrigin = String(productionOrigin || PRODUCTION_ORIGIN).replace(/\/+$/, '');
  if (typeof window === 'undefined' || !window.location) {
    return `${cleanOrigin}/`;
  }

  const pathname = String(window.location.pathname || '/');
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${cleanOrigin}${normalizedPath}`;
}

/**
 * Управляет индексацией сайта в зависимости от хоста:
 * - На рабочем домене (eng80.com): разрешает индексацию (index, follow) и задаёт канонический URL.
 * - На тестовом (eng.rkai.app) и прочих не-prod хостах: запрещает индексацию (noindex, nofollow, noarchive).
 */
export function syncIndexingMeta({ productionOrigin = PRODUCTION_ORIGIN } = {}) {
  if (typeof document === 'undefined' || !document.head) return;

  const isProd = isProductionHost();
  const robotsMeta = ensureRobotsMetaElement();
  const canonicalLink = ensureCanonicalLinkElement();

  if (robotsMeta) {
    robotsMeta.setAttribute(
      'content',
      isProd ? 'index, follow' : 'noindex, nofollow, noarchive, nosnippet'
    );
  }

  if (canonicalLink) {
    canonicalLink.setAttribute('href', buildCanonicalHref(productionOrigin));
  }
}