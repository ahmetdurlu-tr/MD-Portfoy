import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true';
  const base = command === 'build' ? (isCapacitorBuild ? './' : '/MD-Portfoy/') : '/';
  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        disable: isCapacitorBuild,
        registerType: 'autoUpdate',
        filename: 'sw.js',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'favicon.ico',
          'favicon-16x16.png',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: base,
          name: 'MD Portföy — Finans Takip Sistemi',
          short_name: 'MD Portföy',
          description: 'Yerel öncelikli, IndexedDB tabanlı döviz, altın, gümüş ve hisse/ETF portföy takip PWA uygulaması.',
          theme_color: '#0B0F17',
          background_color: '#0B0F17',
          display: 'standalone',
          start_url: base,
          scope: base,
          lang: 'tr',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(api\.frankfurter\.(dev|app)|cdn\.jsdelivr\.net\/npm\/@fawazahmed0\/currency-api|api\.gold-api\.com)\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'market-data-cache',
                networkTimeoutSeconds: 5,
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // For Capacitor Android APK builds, omit viewport-fit=cover so Capacitor 9's
      // built-in SystemBars plugin automatically pads status bar, nav bar, and keyboard.
      {
        name: 'capacitor-native-insets-viewport',
        apply: 'build',
        transformIndexHtml(html: string): string {
          if (!isCapacitorBuild) return html;
          return html.replace(/,\s*viewport-fit=cover/g, '');
        },
      },
      // Prevents Vite's dev client (/@vite/client) from falling back to ws(s)://localhost:3000
      // on remote HTTPS origins (which triggers Chrome's "Access other apps and services on this device"
      // Local Network Access prompt). Production builds never include /@vite/client.
      {
        name: 'prevent-hmr-loopback-fallback',
        apply: 'serve',
        enforce: 'post',
        transform(code, id) {
          if (!id.replace(/\\/g, '/').endsWith('vite/dist/client/client.mjs')) {
            return null;
          }
          let transformed = code.replace(
            'if (!hmrPort) {',
            'if (!hmrPort && (importMetaUrl.hostname === "localhost" || importMetaUrl.hostname === "127.0.0.1" || importMetaUrl.hostname === "[::1]")) {',
          );
          if (process.env.DISABLE_HMR === 'true') {
            transformed = transformed
              .replace(
                /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
                '/* HMR disabled: WebSocket connection skipped */',
              )
              .replace(
                /const directSocketHost\s*=\s*[^;]+;/g,
                'const directSocketHost = "";',
              );
          }
          return transformed === code ? null : {code: transformed, map: null};
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
