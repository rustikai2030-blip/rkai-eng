import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function autoReleaseManifestPlugin() {
  return {
    name: 'auto-release-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const versionFile = path.join(distDir, 'version.json');
      const swFile = path.join(distDir, 'sw.js');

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
        builtAt: now.toISOString()
      };

      fs.writeFileSync(versionFile, JSON.stringify(releasePayload, null, 2), 'utf-8');

      if (fs.existsSync(swFile)) {
        const swContent = fs.readFileSync(swFile, 'utf-8');
        const updatedSw = swContent.replace(
          /const CACHE_NAME = `\$\{CACHE_PREFIX\}-v\$\{CACHE_VERSION\}`;/,
          `const CACHE_NAME = "pareto-eng-cache-v${baseVersion}-${stamp}";`
        );
        fs.writeFileSync(swFile, updatedSw, 'utf-8');
      }
    }
  };
}

export default defineConfig({
  plugins: [autoReleaseManifestPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    hmr: {
      clientPort: 443
    }
  }
});