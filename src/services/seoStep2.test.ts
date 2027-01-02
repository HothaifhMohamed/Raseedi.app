import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderRouteHtmlViaEsbuild } from '../prerender/prerenderLanding';
import { buildPublicRouteUrl, type PublicRouteSection } from './publicRoutes';
import { applyRouteSeo, ROUTE_SEO_MAP } from './publicRouteSeo';

function stripHtmlTagsToWords(html: string): string[] {
  // Isolate the primary <article ...>...</article> so header/footer boilerplate never pads article word counts
  const articleMatch = html.match(/<article[^>]*>[\s\S]*<\/article>/i);
  const target = articleMatch ? articleMatch[0] : html;
  const textOnly = target
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return textOnly ? textOnly.split(' ').filter(Boolean) : [];
}

test('SEO topic pages prerender with >= 400 original words, hypothetical examples, common mistakes, and no unsupported best claims', async () => {
  const projectRoot = process.cwd();

  const topicRoutes: Array<{ section: PublicRouteSection; keyword: string }> = [
    { section: 'expense-tracker', keyword: 'تطبيق تتبع المصاريف' },
    { section: 'expense-management', keyword: 'برنامج إدارة المصاريف' },
    { section: 'monthly-budget', keyword: 'برنامج إدارة الميزانية الشهرية' },
    { section: 'arabic-expense-app', keyword: 'تطبيق مصاريف عربي' },
    { section: 'monthly-budget-guide', keyword: 'كيفية تنظيم ميزانية شهرية' },
    { section: 'best-expense-app-egypt', keyword: 'تطبيق للمصاريف في مصر' },
    { section: 'debt-management', keyword: 'تطبيق إدارة الديون' },
    { section: 'receipts-vouchers', keyword: 'برنامج سندات قبض وصرف' },
  ];

  for (const r of topicRoutes) {
    const html = await renderRouteHtmlViaEsbuild(projectRoot, r.section);
    assert.ok(html.includes('data-testid="auth-gate-screen"'), `Route ${r.section} must render AuthGateScreen`);
    assert.ok(html.includes(`data-testid="public-${r.section}-page"`), `Route ${r.section} must render public page article`);
    assert.ok(html.includes(r.keyword), `Route ${r.section} must contain keyword: ${r.keyword}`);
    assert.ok(html.includes('مثال افتراضي'), `Route ${r.section} must include a clearly-labelled hypothetical example`);
    assert.ok(html.includes('أخطاء شائعة'), `Route ${r.section} must include common mistakes section`);
    assert.ok(html.includes('<a href="/'), `Route ${r.section} must include crawlable internal anchor links`);
    assert.equal(html.includes('undefined'), false, `Route ${r.section} must not contain undefined`);

    // Must not contain unsupported "best app" superlatives
    assert.equal(/أفضل تطبيق|التطبيق الأفضل|الخيار الأبرز/.test(html), false, `Route ${r.section} must not make unsupported best claims`);

    const words = stripHtmlTagsToWords(html);
    assert.ok(
      words.length >= 400,
      `Topic route ${r.section} article must have >= 400 words (actual: ${words.length})`
    );
  }
});

test('SEO long financial guides prerender with >= 700 words, hypothetical examples, common mistakes, and internal links', async () => {
  const projectRoot = process.cwd();

  const longGuides: PublicRouteSection[] = [
    'money-circles-guide',
    'emergency-fund-guide',
    'salary-budget-guide',
  ];

  for (const section of longGuides) {
    const html = await renderRouteHtmlViaEsbuild(projectRoot, section);
    assert.ok(html.includes(`data-testid="public-${section}-page"`));
    assert.ok(html.includes('مثال افتراضي'), `Guide ${section} must include clearly-labelled hypothetical example`);
    assert.ok(html.includes('أخطاء شائعة'), `Guide ${section} must include common mistakes`);
    assert.ok(html.includes('<a href="/'), `Guide ${section} must include crawlable internal links`);
    assert.equal(/أفضل تطبيق|التطبيق الأفضل|الخيار الأبرز/.test(html), false);

    const words = stripHtmlTagsToWords(html);
    assert.ok(
      words.length >= 700,
      `Long guide ${section} article must have >= 700 words (actual: ${words.length})`
    );
  }
});

test('/about and /guide render unique standalone content distinct from homepage overview', async () => {
  const projectRoot = process.cwd();
  const overviewHtml = await renderRouteHtmlViaEsbuild(projectRoot, 'overview');
  const aboutHtml = await renderRouteHtmlViaEsbuild(projectRoot, 'about');
  const guideHtml = await renderRouteHtmlViaEsbuild(projectRoot, 'guide');

  assert.ok(overviewHtml.includes('مصاريفك وميزانيتك ومحافظك في مكان واحد'));

  assert.ok(aboutHtml.includes('data-testid="public-about-page"'));
  assert.equal(aboutHtml.includes('مصاريفك وميزانيتك ومحافظك في مكان واحد'), false, '/about must not duplicate homepage hero');
  assert.ok(stripHtmlTagsToWords(aboutHtml).length >= 350, '/about must have substantial unique editorial content');

  assert.ok(guideHtml.includes('data-testid="public-guide-page"'));
  assert.equal(guideHtml.includes('مصاريفك وميزانيتك ومحافظك في مكان واحد'), false, '/guide must not duplicate homepage hero');
  assert.ok(stripHtmlTagsToWords(guideHtml).length >= 350, '/guide must have substantial unique guide content');
});

test('every public route has unique title, unique meta description, canonical, and robots.txt/sitemap.xml are properly configured', () => {
  const allSections = Object.keys(ROUTE_SEO_MAP) as PublicRouteSection[];
  assert.equal(allSections.length, 18, 'ROUTE_SEO_MAP must cover all 18 PublicRouteSection routes');

  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const canonicals = new Set<string>();

  const sourceIndex = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

  for (const section of allSections) {
    const seo = ROUTE_SEO_MAP[section];
    assert.ok(seo.title.trim().length > 10, `${section} needs non-empty title`);
    assert.ok(seo.description.trim().length >= 60, `${section} needs informative meta description`);
    assert.equal(
      seo.canonical,
      `https://raseedi-app-steel.vercel.app${buildPublicRouteUrl(section)}`,
      `${section} canonical must match public route URL`
    );
    assert.equal(/أفضل تطبيق|التطبيق الأفضل|الخيار الأبرز/.test(seo.title + seo.description), false, `${section} SEO tags must avoid unsupported best claims`);

    assert.equal(titles.has(seo.title), false, `Duplicate SEO title detected on ${section}`);
    assert.equal(descriptions.has(seo.description), false, `Duplicate meta description detected on ${section}`);
    assert.equal(canonicals.has(seo.canonical), false, `Duplicate canonical detected on ${section}`);
    titles.add(seo.title);
    descriptions.add(seo.description);
    canonicals.add(seo.canonical);

    const injected = applyRouteSeo(sourceIndex, section);
    assert.ok(injected.includes(`<title>${seo.title}</title>`), `${section} HTML must get unique <title>`);
    assert.ok(injected.includes(`<meta name="description" content="${seo.description}" />`), `${section} HTML must get unique meta description`);
    assert.ok(injected.includes(`<link rel="canonical" href="${seo.canonical}" />`), `${section} HTML must get unique canonical`);
  }

  // robots.txt exists and references sitemap.xml
  const robotsTxt = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
  assert.ok(robotsTxt.includes('User-agent: *'));
  assert.ok(robotsTxt.includes('Allow: /'));
  assert.ok(robotsTxt.includes('Sitemap: https://raseedi-app-steel.vercel.app/sitemap.xml'));

  // vercel.json excludes robots.txt and sitemap.xml from /index.html SPA rewrite
  const vercelJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
    rewrites?: Array<{ source: string; destination: string }>;
  };
  const spaRewrite = vercelJson.rewrites?.find((r) => r.destination === '/index.html');
  assert.ok(spaRewrite);
  assert.ok(spaRewrite.source.includes('robots\\.txt'));
  assert.ok(spaRewrite.source.includes('sitemap\\.xml'));

  // sitemap.xml has <lastmod> for every <url>
  const sitemapXml = fs.readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
  const urlCount = (sitemapXml.match(/<url>/g) || []).length;
  const lastmodCount = (sitemapXml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length;
  assert.equal(urlCount, 18);
  assert.equal(lastmodCount, urlCount, 'Every <url> in sitemap.xml must include <lastmod>');
});
