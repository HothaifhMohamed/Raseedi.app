import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPublicRouteUrl,
  FINANCIAL_PLANNING_TIPS,
  isPublicLegalOrInfoRoute,
  parsePublicRouteFromLocation,
  PUBLISHER_CAPABILITY_GUIDES,
} from './publicRoutes';

test('public route parser maps /privacy, /terms, /about, /support, /guide and hash variants accurately', () => {
  assert.equal(parsePublicRouteFromLocation('/', ''), 'overview');
  assert.equal(parsePublicRouteFromLocation('/privacy', ''), 'privacy');
  assert.equal(parsePublicRouteFromLocation('/privacy-policy/', ''), 'privacy');
  assert.equal(parsePublicRouteFromLocation('/terms', ''), 'terms');
  assert.equal(parsePublicRouteFromLocation('/terms-of-use', ''), 'terms');
  assert.equal(parsePublicRouteFromLocation('/about', ''), 'about');
  assert.equal(parsePublicRouteFromLocation('/support', ''), 'support');
  assert.equal(parsePublicRouteFromLocation('/contact', ''), 'support');
  assert.equal(parsePublicRouteFromLocation('/guide', ''), 'guide');
  assert.equal(parsePublicRouteFromLocation('/tips', ''), 'guide');

  assert.equal(parsePublicRouteFromLocation('/', '#/privacy'), 'privacy');
  assert.equal(parsePublicRouteFromLocation('/', '#/terms'), 'terms');
  assert.equal(parsePublicRouteFromLocation('/', '#/guide'), 'guide');

  assert.equal(isPublicLegalOrInfoRoute('/', ''), false);
  assert.equal(isPublicLegalOrInfoRoute('/privacy', ''), true);
  assert.equal(isPublicLegalOrInfoRoute('/', '#/terms'), true);

  assert.equal(buildPublicRouteUrl('overview'), '/');
  assert.equal(buildPublicRouteUrl('privacy'), '/privacy');
  assert.equal(buildPublicRouteUrl('terms'), '/terms');
  assert.equal(buildPublicRouteUrl('about'), '/about');
  assert.equal(buildPublicRouteUrl('support'), '/support');
  assert.equal(buildPublicRouteUrl('guide'), '/guide');
});

test('publisher capability guides and financial planning tips provide rich bilingual educational content', () => {
  assert.ok(PUBLISHER_CAPABILITY_GUIDES.length >= 4);
  for (const guide of PUBLISHER_CAPABILITY_GUIDES) {
    assert.ok(guide.titleAr.trim().length > 10);
    assert.ok(guide.titleEn.trim().length > 10);
    assert.ok(guide.summaryAr.trim().length > 40);
    assert.ok(guide.summaryEn.trim().length > 40);
    assert.ok(guide.detailsAr.length >= 3);
    assert.ok(guide.detailsEn.length >= 3);
  }

  assert.ok(FINANCIAL_PLANNING_TIPS.length >= 4);
  for (const tip of FINANCIAL_PLANNING_TIPS) {
    assert.ok(tip.titleAr.trim().length > 10);
    assert.ok(tip.titleEn.trim().length > 10);
    assert.ok(tip.bodyAr.trim().length > 80);
    assert.ok(tip.bodyEn.trim().length > 80);
    assert.ok(tip.actionHintAr.trim().length > 10);
    assert.ok(tip.actionHintEn.trim().length > 10);
  }
});

test('AuthGateScreen exposes rich planning tips, public legal/support routes, and follows RTL typography rules', () => {
  const authGateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/auth/AuthGateScreen.tsx'),
    'utf8'
  );

  // Required publisher content sections and route navigation
  assert.ok(authGateSrc.includes('auth-gate-overview-section'));
  assert.ok(authGateSrc.includes('auth-gate-tips-section'));
  assert.ok(authGateSrc.includes('auth-gate-faq-section'));
  assert.ok(authGateSrc.includes('FINANCIAL_PLANNING_TIPS'));
  assert.ok(authGateSrc.includes('PUBLISHER_CAPABILITY_GUIDES'));
  assert.ok(authGateSrc.includes('public-${publicSection}-page'));
  assert.ok(authGateSrc.includes('href="/privacy"'));
  assert.ok(authGateSrc.includes('href="/terms"'));
  assert.ok(authGateSrc.includes('href="/guide"'));
  assert.ok(authGateSrc.includes('href="/about"'));
  assert.ok(authGateSrc.includes('href="/support"'));

  // Zero RTL-breaking tracking classes
  assert.equal(/tracking-(wide|wider|widest|\[)/.test(authGateSrc), false);
});

test('AppContext preserves public routes unauthenticated and vercel.json excludes ads.txt from SPA HTML rewrite', () => {
  const appCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AppContext.tsx'),
    'utf8'
  );
  assert.ok(appCtxSrc.includes('isPublicLegalOrInfoRoute'));
  assert.ok(appCtxSrc.includes('isShellEntered'));

  const vercelConfig = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
  ) as { rewrites?: Array<{ source: string; destination: string }> };

  const spaRewrite = vercelConfig.rewrites?.find((r) => r.destination === '/index.html');
  assert.ok(spaRewrite, 'vercel.json must configure SPA fallback rewrite');
  assert.ok(
    spaRewrite.source.includes('ads\\.txt'),
    'vercel.json SPA rewrite must explicitly exclude ads.txt so HTTP 200 text/plain is served'
  );
});
