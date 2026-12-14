import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import type { PublicRouteSection } from '../services/publicRoutes';

const ROOT_DIV_PATTERN = /<div\s+id=["']root["']\s*>[\s\S]*?<\/div>/i;

const PRERENDER_STUB_APP_CONTEXT = `
export function useApp() {
  return {
    user: null,
    isGuestMode: false,
    signInWithGoogleAccount: async () => null,
    enterGuestMode: () => {},
    loadDemoData: () => {},
    cloudSyncError: null,
    settings: { theme: 'light', language: 'ar' },
    updateSettings: () => {},
    isRTL: true,
    t: (key) => String(key),
    canInstallPWA: false,
    isPWAInstalled: false,
    isIOSDevice: false,
    promptPWAInstall: async () => false,
    showToast: () => {},
  };
}
`;

const PRERENDER_STUB_FIREBASE = `
export const auth = { currentUser: null };
`;

const PRERENDER_STUB_PWA_PROMPT = `
export const DirectPWAInstallButton = () => null;
`;

const PRERENDER_STUB_LEGAL_MODAL = `
export const SupportAndLegalModal = () => null;
`;

function createPrerenderStubPlugin(projectRoot: string): esbuild.Plugin {
  const appContextPath = path.resolve(projectRoot, 'src/context/AppContext.tsx');
  const firebasePath = path.resolve(projectRoot, 'src/services/firebase.ts');
  const pwaPromptPath = path.resolve(projectRoot, 'src/components/common/PWAInstallPrompt.tsx');
  const legalModalPath = path.resolve(projectRoot, 'src/components/more/SupportAndLegalModal.tsx');

  const resolveCandidate = (importer: string, specifier: string): string => {
    const base = path.resolve(path.dirname(importer), specifier);
    for (const ext of ['', '.ts', '.tsx', '.js', '.jsx']) {
      if (fs.existsSync(base + ext)) {
        return base + ext;
      }
    }
    return base;
  };

  return {
    name: 'raseedi-prerender-stubs',
    setup(build) {
      build.onResolve(
        {
          filter: /(AppContext|services\/firebase|common\/PWAInstallPrompt|more\/SupportAndLegalModal)$/,
        },
        (args) => {
          if (!args.importer || !args.path.startsWith('.')) return null;
          const resolved = resolveCandidate(args.importer, args.path);
          if (resolved === appContextPath) {
            return { path: 'stub:app-context', namespace: 'raseedi-prerender-stub' };
          }
          if (resolved === firebasePath) {
            return { path: 'stub:firebase', namespace: 'raseedi-prerender-stub' };
          }
          if (resolved === pwaPromptPath) {
            return { path: 'stub:pwa-prompt', namespace: 'raseedi-prerender-stub' };
          }
          if (resolved === legalModalPath) {
            return { path: 'stub:legal-modal', namespace: 'raseedi-prerender-stub' };
          }
          return null;
        }
      );

      build.onLoad({ filter: /.*/, namespace: 'raseedi-prerender-stub' }, (args) => {
        if (args.path === 'stub:app-context') {
          return { contents: PRERENDER_STUB_APP_CONTEXT, loader: 'js' };
        }
        if (args.path === 'stub:firebase') {
          return { contents: PRERENDER_STUB_FIREBASE, loader: 'js' };
        }
        if (args.path === 'stub:pwa-prompt') {
          return { contents: PRERENDER_STUB_PWA_PROMPT, loader: 'js' };
        }
        if (args.path === 'stub:legal-modal') {
          return { contents: PRERENDER_STUB_LEGAL_MODAL, loader: 'js' };
        }
        return null;
      });
    },
  };
}

/**
 * Bundles src/prerender/renderLanding.tsx for Node using esbuild and executes
 * renderLandingHtml() to obtain the static HTML markup of AuthGateScreen.
 */
export async function renderLandingHtmlViaEsbuild(projectRoot: string): Promise<string> {
  const entryPath = path.resolve(projectRoot, 'src/prerender/renderLanding.tsx');
  const cacheDir = path.resolve(projectRoot, 'node_modules/.cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const tempBundlePath = path.join(
    cacheDir,
    `raseedi-prerender-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`
  );

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: tempBundlePath,
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      jsx: 'automatic',
      logLevel: 'silent',
      plugins: [createPrerenderStubPlugin(projectRoot)],
    });

    const mod = (await import(pathToFileURL(tempBundlePath).href)) as {
      renderLandingHtml?: () => string;
    };
    if (typeof mod.renderLandingHtml !== 'function') {
      throw new Error('Prerender bundle did not export renderLandingHtml()');
    }

    const html = mod.renderLandingHtml();
    if (!html || !html.includes('data-testid="auth-gate-screen"')) {
      throw new Error('Prerendered landing HTML is empty or missing AuthGateScreen root');
    }
    return html;
  } finally {
    try {
      if (fs.existsSync(tempBundlePath)) {
        fs.unlinkSync(tempBundlePath);
      }
    } catch {
      // Ignore cleanup errors for temporary build artifacts
    }
  }
}

export async function renderRouteHtmlViaEsbuild(
  projectRoot: string,
  section: PublicRouteSection
): Promise<string> {
  const entryPath = path.resolve(projectRoot, 'src/prerender/renderLanding.tsx');
  const cacheDir = path.resolve(projectRoot, 'node_modules/.cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const tempBundlePath = path.join(
    cacheDir,
    `raseedi-prerender-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`
  );

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: tempBundlePath,
      bundle: true,
      platform: 'node',
      format: 'esm',
      packages: 'external',
      jsx: 'automatic',
      logLevel: 'silent',
      plugins: [createPrerenderStubPlugin(projectRoot)],
    });

    const mod = (await import(pathToFileURL(tempBundlePath).href)) as {
      renderLandingHtml?: (sec: PublicRouteSection) => string;
    };
    if (typeof mod.renderLandingHtml !== 'function') {
      throw new Error('Prerender bundle did not export renderLandingHtml()');
    }

    const html = mod.renderLandingHtml(section);
    if (!html || !html.includes('data-testid="auth-gate-screen"')) {
      throw new Error('Prerendered route HTML is empty or missing AuthGateScreen root');
    }
    return html;
  } finally {
    try {
      if (fs.existsSync(tempBundlePath)) {
        fs.unlinkSync(tempBundlePath);
      }
    } catch {}
  }
}

/**
 * Injects prerendered landing markup into the built index.html #root container
 * without modifying head tags, JSON-LD, ad scripts, or boot scripts.
 */
export function injectPrerenderedLandingHtml(indexHtml: string, landingHtml: string): string {
  if (!landingHtml || !landingHtml.includes('data-testid="auth-gate-screen"')) {
    throw new Error('Refusing to inject invalid or empty prerendered landing HTML');
  }

  const markerStart = '<!--raseedi-prerender-->';
  const markerEnd = '<!--/raseedi-prerender-->';
  const wrappedLanding = `${markerStart}${landingHtml}${markerEnd}`;

  // If markers already exist, replace between markers idempotently
  if (indexHtml.includes(markerStart) && indexHtml.includes(markerEnd)) {
    const escapedStart = markerStart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedEnd = markerEnd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`${escapedStart}[\\s\\S]*?${escapedEnd}`, 'i');
    return indexHtml.replace(pattern, wrappedLanding);
  }

  if (!ROOT_DIV_PATTERN.test(indexHtml)) {
    throw new Error('Cannot inject prerendered landing HTML: <div id="root"></div> not found');
  }

  return indexHtml.replace(ROOT_DIV_PATTERN, () => `<div id="root">${wrappedLanding}</div>`);
}

