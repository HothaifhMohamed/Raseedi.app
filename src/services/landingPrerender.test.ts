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
  assert.ok(html.includes('ابدأ إدارة رصيدك بوضوح تام'));
  assert.ok(html.includes('رصيدي هو تطبيق لتتبع المصاريف وإدارة الميزانية'));
  assert.ok(html.includes('2.99 دولار شهريًا (99 جنيهًا مصريًا)'));
  assert.ok(html.includes('يمكنك البدء مجانًا كضيف دون تسجيل'));
  assert.ok(html.includes('data-testid="auth-gate-overview-section"'));
  assert.ok(html.includes('data-testid="auth-gate-tips-section"'));
  assert.ok(html.includes('data-testid="auth-gate-faq-section"'));
  assert.ok(html.includes('href="/privacy"'));
  assert.ok(html.includes('href="/terms"'));
  assert.ok(html.includes('href="/support"'));
  assert.equal(html.includes('undefined'), false);
});

test('injectPrerenderedLandingHtml replaces #root while keeping head, JSON-LD, and boot scripts intact', () => {
  const sourceIndex = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const sampleLanding = '<div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div>';

  const result = injectPrerenderedLandingHtml(sourceIndex, sampleLanding);

  assert.ok(result.includes('<div id="root"><div data-testid="auth-gate-screen"><h1>رَصِيدِي</h1></div></div>'));
  assert.ok(result.includes('<script type="application/ld+json">'));
  assert.ok(result.includes('https://jhnwr.com/400/12336201'));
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
