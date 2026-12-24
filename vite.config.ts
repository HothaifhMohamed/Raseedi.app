import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import {
  injectPrerenderedLandingHtml,
  renderLandingHtmlViaEsbuild,
  renderRouteHtmlViaEsbuild,
} from './src/prerender/prerenderLanding.ts';
import {
  buildPublicRouteUrl,
  type PublicRouteSection,
} from './src/services/publicRoutes.ts';

function conditionalAdsTxtPlugin(): Plugin {
  return {
    name: 'conditional-ads-txt',
    closeBundle() {
      const client = process.env.VITE_ADSENSE_CLIENT_ID?.trim() || 'ca-pub-7802456807447662';
      const outAdsPath = path.resolve(import.meta.dirname, 'dist', 'ads.txt');
      if (!fs.existsSync(path.dirname(outAdsPath))) return;
      const pubId = client.replace(/^ca-/, '');
      const content = `# Google AdSense Authorized Digital Sellers (ads.txt) for Raseedi\ngoogle.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
      fs.writeFileSync(outAdsPath, content, 'utf8');
    },
  };
}

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(import.meta.dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    return pkg.version?.trim() || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function versionManifestPlugin(version: string, buildId: string): Plugin {
  const payload = JSON.stringify(
    {
      version,
      buildId,
      builtAt: new Date().toISOString(),
    },
    null,
    2
  );

  return {
    name: 'raseedi-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.end(payload);
      });
    },
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      fs.writeFileSync(path.join(distDir, 'version.json'), payload, 'utf8');
    },
  };
}

const ROUTE_SEO_MAP: Record<string, { title: string; canonical: string }> = {
  overview: {
    title: 'رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية الشهرية',
    canonical: 'https://raseedi-app-steel.vercel.app/',
  },
  about: {
    title: 'عن رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية',
    canonical: 'https://raseedi-app-steel.vercel.app/about',
  },
  'expense-tracker': {
    title: 'تطبيق تتبع المصاريف الأفضل لإدارة دخلك اليومي | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/expense-tracker',
  },
  'expense-management': {
    title: 'برنامج إدارة المصاريف والسيولة النقدية بدقة | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/expense-management',
  },
  'monthly-budget': {
    title: 'برنامج إدارة الميزانية الشهرية وضبط سقف الصرف | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/monthly-budget',
  },
  'arabic-expense-app': {
    title: 'تطبيق مصاريف عربي متكامل لإدارة الأموال والأعمال | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app',
  },
  'monthly-budget-guide': {
    title: 'دليل إدارة الميزانية الشهرية خطوة بخطوة | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/monthly-budget-guide',
  },
  'best-expense-app-egypt': {
    title: 'أفضل تطبيق تتبع مصاريف في مصر | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/best-expense-app-egypt',
  },
  'debt-management': {
    title: 'إدارة الديون والأقساط والجمعيات بذكاء | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/debt-management',
  },
  'receipts-vouchers': {
    title: 'إدارة الإيصالات وسندات القبض والصرف | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/receipts-vouchers',
  },
  'money-circles-guide': {
    title: 'دليل الجمعيات المالية | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/money-circles-guide',
  },
  'emergency-fund-guide': {
    title: 'دليل صندوق الطوارئ | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/emergency-fund-guide',
  },
  'salary-budget-guide': {
    title: 'ميزانية يوم الراتب | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/arabic-expense-app/salary-budget-guide',
  },
  downloads: {
    title: 'تحميل تطبيق رصيدي للأندرويد | رصيدي',
    canonical: 'https://raseedi-app-steel.vercel.app/downloads',
  },
};

function applyRouteSeo(html: string, section: string): string {
  const info = ROUTE_SEO_MAP[section];
  if (!info) return html;
  let updated = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${info.title}</title>`);
  if (/<link\s+rel=["']canonical["'][^>]*>/i.test(updated)) {
    updated = updated.replace(/<link\s+rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${info.canonical}" />`);
  } else {
    updated = updated.replace(/<\/head>/i, `    <link rel="canonical" href="${info.canonical}" />\n  </head>`);
  }
  return updated;
}

function prerenderLandingPlugin(): Plugin {
  return {
    name: 'raseedi-prerender-landing',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        const landingHtml = await renderLandingHtmlViaEsbuild(import.meta.dirname);
        const injected = injectPrerenderedLandingHtml(html, landingHtml);
        return applyRouteSeo(injected, 'overview');
      },
    },
    async closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      const builtIndexHtmlPath = path.join(distDir, 'index.html');
      const baseIndexHtml = fs.existsSync(builtIndexHtmlPath)
        ? fs.readFileSync(builtIndexHtmlPath, 'utf8')
        : fs.readFileSync(path.resolve(import.meta.dirname, 'index.html'), 'utf8');

      const seoSections: PublicRouteSection[] = [
        'overview',
        'about',
        'expense-tracker',
        'expense-management',
        'monthly-budget',
        'arabic-expense-app',
        'monthly-budget-guide',
        'best-expense-app-egypt',
        'debt-management',
        'receipts-vouchers',
        'privacy',
        'terms',
        'support',
        'guide',
        'money-circles-guide',
        'emergency-fund-guide',
        'salary-budget-guide',
        'downloads',
      ];

      for (const section of seoSections) {
        try {
          const routeHtml = await renderRouteHtmlViaEsbuild(
            import.meta.dirname,
            section === 'overview' ? 'overview' : section
          );
          const injected = injectPrerenderedLandingHtml(baseIndexHtml, routeHtml);
          const seoInjected = applyRouteSeo(injected, section);
          const urlPath = buildPublicRouteUrl(section).replace(/^\//, '');
          if (!urlPath) {
            fs.writeFileSync(path.join(distDir, 'index.html'), seoInjected, 'utf8');
          } else {
            const outDir = path.join(distDir, urlPath);
            fs.mkdirSync(outDir, { recursive: true });
            fs.writeFileSync(path.join(outDir, 'index.html'), seoInjected, 'utf8');
          }
        } catch (err) {
          console.warn(`Prerender warning for section ${section}:`, err);
        }
      }
    },
  };
}

export default defineConfig(() => {
  const appVersion = readAppVersion();
  const buildId = `${appVersion}-${Date.now().toString(36)}`;

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      conditionalAdsTxtPlugin(),
      versionManifestPlugin(appVersion, buildId),
      prerenderLandingPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        manifestFilename: 'manifest.json',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'app-icon.png',
          'icon-192.png',
          'icon-512.png',
        ],
        manifest: {
          id: '/',
          name: 'رَصِيدِي - Raseedi',
          short_name: 'Raseedi',
          description: 'تطبيق عربي شامل لإدارة وتتبع المصاريف، الميزانيات، المحافظ، والديون وحسابات المؤسسات.',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#F5EFE3',
          background_color: '#F5EFE3',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/app-icon.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            '**/version.json',
            '*/**/*.html', // Exclude all 13 subroute HTMLs, keep only /index.html
            '**/icon-512.png',
            '**/app-icon.png',
            '**/apple-touch-icon.png',
            '**/*512*.png',
            '**/assets/vendor-xlsx-*.js',
            '**/assets/vendor-charts-*.js',
            '**/assets/*Modal-*.js',
            '**/assets/*Page-*.js',
            '**/assets/*Tab-*.js',
            '**/assets/MoreMenu-*.js',
            '**/assets/CreditsContextualPrompt-*.js',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/ads\.txt$/, /^\/api\//, /^\/version\.json$/],
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/manifest\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'raseedi-manifest',
                networkTimeoutSeconds: 3,
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/assets\/.*\.js$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'raseedi-dynamic-chunks',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/.*\.html$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'raseedi-prerendered-pages',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 7 * 24 * 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'raseedi-images',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'raseedi-fonts',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 365 * 24 * 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false
        }
      })
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('@firebase/')) return 'vendor-firebase';
            if (id.includes('/recharts/') || id.includes('/d3-')) return 'vendor-charts';
            if (id.includes('/xlsx/')) return 'vendor-xlsx';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
