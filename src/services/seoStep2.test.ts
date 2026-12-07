import test from 'node:test';
import assert from 'node:assert/strict';
import { renderRouteHtmlViaEsbuild } from '../prerender/prerenderLanding';
import { buildPublicRouteUrl } from './publicRoutes';

test('SEO Step 2 keyword pages and content hub prerender with correct H1s and internal links', async () => {
  const projectRoot = process.cwd();

  const routes = [
    { section: 'expense-tracker' as const, keyword: 'تطبيق تتبع المصاريف' },
    { section: 'expense-management' as const, keyword: 'برنامج إدارة المصاريف' },
    { section: 'monthly-budget' as const, keyword: 'برنامج إدارة الميزانية الشهرية' },
    { section: 'arabic-expense-app' as const, keyword: 'تطبيق مصاريف عربي' },
    { section: 'monthly-budget-guide' as const, keyword: 'كيفية تنظيم ميزانية شهرية' },
    { section: 'best-expense-app-egypt' as const, keyword: 'أفضل تطبيق للمصاريف في مصر' },
    { section: 'debt-management' as const, keyword: 'تطبيق إدارة الديون' },
    { section: 'receipts-vouchers' as const, keyword: 'برنامج سندات قبض وصرف' },
  ];

  for (const r of routes) {
    const html = await renderRouteHtmlViaEsbuild(projectRoot, r.section);
    assert.ok(html.includes('data-testid="auth-gate-screen"'), `Route ${r.section} must render AuthGateScreen`);
    assert.ok(html.includes(r.keyword), `Route ${r.section} must contain keyword: ${r.keyword}`);
    assert.ok(html.includes('الرئيسية'), `Route ${r.section} must link back to home`);
    assert.equal(html.includes('undefined'), false, `Route ${r.section} must not contain undefined`);
  }
});
