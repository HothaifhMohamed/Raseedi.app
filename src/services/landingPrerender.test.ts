import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  injectPrerenderedLandingHtml,
  renderLandingHtmlViaEsbuild,
} from '../prerender/prerenderLanding';

test('renderLandingHtmlViaEsbuild renders full AuthGateScreen landing content as static HTML', async () => {
  const projectRoot = process.cwd();
  const html = await renderLandingHtmlViaEsbuild(projectRoot);

  assert.ok(html.includes('data-testid="auth-gate-screen"'));
  assert.ok(html.includes('<h1'));
  assert.ok(html.includes('مصاريفك وميزانيتك ومحافظك في مكان واحد'));
  assert.ok(html.includes('رصيدي هو تطبيق لتتبع المصاريف وإدارة الميزانية'));
  assert.ok(html.includes('2.99 دولار شهريًا (99 جنيهًا مصريًا)'));
  assert.ok(html.includes('يمكنك البدء مجانًا كضيف دون تسجيل'));
  assert.ok(html.includes('data-testid="auth-gate-overview-section"'));
  assert.ok(html.includes('data-testid="auth-gate-tips-section"'));
  assert.ok(html.includes('data-testid="auth-gate-faq-section"'));
  assert.ok(html.includes('href="/guide"'));
  assert.ok(html.includes('href="/about"'));
  assert.ok(html.includes('href="/support"'));
  assert.equal(html.includes('undefined'), false);
});

test('injectPrerenderedLandingHtml replaces #root while keeping head, JSON-LD, and boot scripts intact', () => {
  const sourceIndex = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const sampleLanding = '<div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div>';

  const result = injectPrerenderedLandingHtml(sourceIndex, sampleLanding);

  assert.ok(result.includes('<div id="root"><!--raseedi-prerender--><div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div><!--/raseedi-prerender--></div>'));
  assert.ok(result.includes('<script type="application/ld+json">'));
  assert.ok(result.includes('name="monetag" content="28dce08c56e1ff333a8ef6b51ff91fe0"'));
  assert.equal(sourceIndex.includes('jhnwr.com'), false, 'index.html must not unconditionally embed Monetag script');
  assert.equal(result.includes('jhnwr.com'), false, 'Prerendered HTML must not unconditionally embed Monetag script');
  assert.ok(result.includes('ca-pub-7802456607447662'));
  assert.ok(result.includes('<script type="module" src="/src/main.tsx"></script>'));
});

test('injectPrerenderedLandingHtml rejects missing #root or empty landing HTML', () => {
  assert.throws(
    () => injectPrerenderedLandingHtml('<html><body></body></html>', '<div data-testid="auth-gate-screen"></div>'),
    /id="root"/
  );
  assert.throws(
    () => injectPrerenderedLandingHtml('<div id="root"></div>', ''),
    /empty/i
  );
});

test('index.html and prerendered output include FAQPage JSON-LD matching AuthGateScreen QUICK_FAQS verbatim', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const authGateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/auth/AuthGateScreen.tsx'),
    'utf8'
  );

  const ldJsonMatches = Array.from(
    indexHtml.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)
  );
  assert.equal(ldJsonMatches.length, 2, 'index.html must contain Organization/WebSite and FAQPage JSON-LD blocks');

  const parsedBlocks = ldJsonMatches.map((m) => JSON.parse(m[1]) as Record<string, unknown>);
  const orgGraph = parsedBlocks.find((b) => Array.isArray(b['@graph']));
  assert.ok(orgGraph, 'Existing Organization + WebSite @graph JSON-LD must remain intact');

  const faqSchema = parsedBlocks.find((b) => b['@type'] === 'FAQPage') as
    | {
        '@context': string;
        '@type': string;
        inLanguage: string;
        mainEntity: Array<{
          '@type': string;
          name: string;
          acceptedAnswer: { '@type': string; text: string };
        }>;
      }
    | undefined;
  assert.ok(faqSchema, 'FAQPage JSON-LD block must exist in index.html');
  assert.equal(faqSchema['@context'], 'https://schema.org');
  assert.equal(faqSchema.inLanguage, 'ar');
  assert.equal(faqSchema.mainEntity.length, 4);

  for (const item of faqSchema.mainEntity) {
    assert.equal(item['@type'], 'Question');
    assert.equal(item.acceptedAnswer['@type'], 'Answer');
    assert.ok(authGateSrc.includes(item.name), `FAQ question must match QUICK_FAQS verbatim: ${item.name}`);
    assert.ok(
      authGateSrc.includes(item.acceptedAnswer.text),
      `FAQ answer must match QUICK_FAQS verbatim: ${item.acceptedAnswer.text}`
    );
  }

  // Ensure injectPrerenderedLandingHtml preserves the FAQPage JSON-LD block into built HTML
  const builtSample = injectPrerenderedLandingHtml(
    indexHtml,
    '<div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div>'
  );
  assert.ok(builtSample.includes('"@type":"FAQPage"'));
});

test('prerendered landing HTML contains all 4 FAQ answers in the DOM with 1st expanded and 3 CSS-hidden', async () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const ldJsonBlocks = Array.from(
    indexHtml.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)
  ).map((m) => JSON.parse(m[1]) as Record<string, unknown>);
  const faqSchema = ldJsonBlocks.find((b) => b['@type'] === 'FAQPage') as
    | {
        mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
      }
    | undefined;
  assert.ok(faqSchema, 'FAQPage JSON-LD must exist in index.html');

  const landingHtml = await renderLandingHtmlViaEsbuild(process.cwd());
  for (const item of faqSchema.mainEntity) {
    assert.ok(landingHtml.includes(item.name), `Missing FAQ question in prerendered DOM: ${item.name}`);
    assert.ok(
      landingHtml.includes(item.acceptedAnswer.text),
      `Missing FAQ answer in prerendered DOM: ${item.acceptedAnswer.text}`
    );
  }

  // First item expanded by default; other 3 collapsed via CSS hidden class
  assert.ok(landingHtml.includes('data-testid="auth-faq-answer-free"'));
  assert.match(
    landingHtml,
    /aria-hidden="false"\s+data-testid="auth-faq-answer-free"\s+class="px-3\.5 pb-3 pt-1/
  );
  for (const collapsedId of ['privacy', 'offline', 'workspaces']) {
    assert.match(
      landingHtml,
      new RegExp(`aria-hidden="true"\\s+data-testid="auth-faq-answer-${collapsedId}"\\s+class="hidden"`)
    );
  }
});

test('SEO Step 1 head tags and summary section are correctly configured and prerendered', async () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const landingHtml = await renderLandingHtmlViaEsbuild(process.cwd());

  const titleMatch = indexHtml.match(/<title>([\s\S]*?)<\/title>/);
  assert.ok(titleMatch, 'Title tag must exist in index.html');
  const titleText = titleMatch[1].trim();
  assert.equal(titleText, 'رصيدي | تطبيق تتبع المصاريف وإدارة الميزانية الشهرية');
  assert.ok(
    titleText.length >= 50 && titleText.length <= 60,
    `Title length must be 50-60 characters (actual: ${titleText.length})`
  );

  assert.ok(
    indexHtml.includes('<link rel="canonical" href="https://raseedi-app-steel.vercel.app/" />'),
    'Canonical link must exist in index.html'
  );
  assert.ok(
    indexHtml.includes('<meta name="google-site-verification" content="Fn7CWl4ak-Vk6jhIdrtgXWJbkzXpvYSPnvci2aIX8hk" />'),
    'Google Search Console verification meta tag must exist in index.html'
  );

  assert.ok(
    landingHtml.includes('data-testid="raseedi-summary-section"'),
    'What is Raseedi summary section must be present in prerendered landing HTML'
  );
  assert.ok(
    landingHtml.includes('ما هو رصيدي؟'),
    'Summary section title must be present'
  );
  assert.ok(
    landingHtml.includes('المسح الذكي للإيصالات عبر كاميرا الهاتف'),
    'Summary section must mention receipt scanning with camera'
  );
});

test('injectPrerenderedLandingHtml is strictly idempotent and prevents double-injection of landing markup', () => {
  const sourceIndex = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const sampleLanding = '<div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div>';

  const once = injectPrerenderedLandingHtml(sourceIndex, sampleLanding);
  const twice = injectPrerenderedLandingHtml(once, sampleLanding);

  const matches = twice.match(/data-testid="auth-gate-screen"/g);
  assert.equal(
    matches?.length,
    1,
    'Landing markup must be injected exactly once even if injectPrerenderedLandingHtml is called multiple times'
  );
});

test('injectPrerenderedLandingHtml prevents nested double-injection if called on already injected HTML', () => {
  const sourceIndex = '<div id="root"></div>';
  const sampleLanding = '<div data-testid="auth-gate-screen">Landing</div>';
  const once = injectPrerenderedLandingHtml(sourceIndex, sampleLanding);
  const twice = injectPrerenderedLandingHtml(once, sampleLanding);

  const count = (twice.match(/data-testid="auth-gate-screen"/g) || []).length;
  assert.equal(count, 1, 'Should not inject multiple times or nest root divs');
});




