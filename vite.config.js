import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const PROD_SITE_URL = 'https://eng80.com';
const SITEMAP_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' }
];

function normalizeRoutePath(routePath) {
  if (!routePath || routePath === '/') return '/';
  return routePath.startsWith('/') ? routePath : `/${routePath}`;
}

function buildSitemapXml(lastModIsoDate, routes = SITEMAP_ROUTES) {
  const safeDate = String(lastModIsoDate || new Date().toISOString()).slice(0, 10);
  const baseUrl = PROD_SITE_URL.replace(/\/+$/, '');
  const list = Array.isArray(routes) && routes.length > 0 ? routes : SITEMAP_ROUTES;

  const urlEntries = list.map((item) => {
    const cleanPath = normalizeRoutePath(item?.path);
    const loc = `${baseUrl}${cleanPath}`;
    const changefreq = item?.changefreq || 'weekly';
    const priority = item?.priority || '0.8';

    return [
      '  <url>',
      `    <loc>${loc}</loc>`,
      `    <lastmod>${safeDate}</lastmod>`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      '  </url>'
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlEntries,
    '</urlset>',
    ''
  ].join('\n');
}

function autoReleaseManifestPlugin(mode = 'development') {
  const isStaging = mode === 'staging';

  return {
    name: 'auto-release-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const versionFile = path.join(distDir, 'version.json');
      const swFile = path.join(distDir, 'sw.js');
      const indexFile = path.join(distDir, 'index.html');
      const manifestFile = path.join(distDir, 'manifest.json');
      const robotsFile = path.join(distDir, 'robots.txt');
      const sitemapFile = path.join(distDir, 'sitemap.xml');

      let baseVersion = 8;
      if (fs.existsSync(versionFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf-8'));
          if (Number.isFinite(Number(parsed.version))) {
            baseVersion = Number(parsed.version);
          }
        } catch (_) {}
      }

      const now = new Date();
      const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
      const releasePayload = {
        version: baseVersion,
        buildId: `${stamp}-v${baseVersion}`,
        builtAt: now.toISOString(),
        env: isStaging ? 'staging' : 'prod'
      };

      fs.writeFileSync(versionFile, JSON.stringify(releasePayload, null, 2), 'utf-8');

      // Настраиваем robots.txt и sitemap.xml в зависимости от окружения
      if (isStaging) {
        fs.writeFileSync(robotsFile, 'User-agent: *\nDisallow: /\n', 'utf-8');
        if (fs.existsSync(sitemapFile)) {
          fs.unlinkSync(sitemapFile);
        }
      } else {
        fs.writeFileSync(
          robotsFile,
          `User-agent: *\nAllow: /\nSitemap: ${PROD_SITE_URL}/sitemap.xml\n`,
          'utf-8'
        );
        fs.writeFileSync(sitemapFile, buildSitemapXml(now.toISOString(), SITEMAP_ROUTES), 'utf-8');
      }

      if (fs.existsSync(swFile)) {
        const swContent = fs.readFileSync(swFile, 'utf-8');
        const updatedSw = swContent.replace(
          /const CACHE_NAME = `\$\{CACHE_PREFIX\}-v\$\{CACHE_VERSION\}`;/,
          `const CACHE_NAME = "pareto-eng-cache-v${baseVersion}-${stamp}";`
        );
        fs.writeFileSync(swFile, updatedSw, 'utf-8');
      }

      if (isStaging) {
        if (fs.existsSync(indexFile)) {
          let htmlContent = fs.readFileSync(indexFile, 'utf-8');
          htmlContent = htmlContent.replace(
            /<title>([^<]*)<\/title>/i,
            '<title>[TEST] $1</title>'
          );
          htmlContent = htmlContent.replace(
            /<meta\s+name="apple-mobile-web-app-title"\s+content="([^"]*)"\s*\/?>/i,
            '<meta name="apple-mobile-web-app-title" content="Pareto TEST" />'
          );
          htmlContent = htmlContent.replace(
            /<meta\s+id="pareto-robots-meta"\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
            '<meta id="pareto-robots-meta" name="robots" content="noindex, nofollow, noarchive, nosnippet" />'
          );
          fs.writeFileSync(indexFile, htmlContent, 'utf-8');
        }

        if (fs.existsSync(manifestFile)) {
          try {
            const manifestData = JSON.parse(fs.readFileSync(manifestFile, 'utf-8'));
            manifestData.name = 'Pareto TEST';
            manifestData.short_name = 'TEST';
            fs.writeFileSync(manifestFile, JSON.stringify(manifestData, null, 2), 'utf-8');
          } catch (_) {}
        }
      } else if (fs.existsSync(indexFile)) {
        let htmlContent = fs.readFileSync(indexFile, 'utf-8');
        htmlContent = htmlContent.replace(
          /<meta\s+id="pareto-robots-meta"\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
          '<meta id="pareto-robots-meta" name="robots" content="index, follow" />'
        );
        fs.writeFileSync(indexFile, htmlContent, 'utf-8');
      }
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [autoReleaseManifestPlugin(mode)],
  server: {
    host: '0.0.0.0',
    port: 5173,
    hmr: {
      clientPort: 443
    }
  }
}));