import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CURRENCIES } from './currency';

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

test('CURRENCIES contains exactly 146 unique currency codes and MoreMenu reports 146', () => {
  const uniqueCodes = new Set(CURRENCIES.map((c) => c.code));
  assert.equal(uniqueCodes.size, 146);

  const moreMenu = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/more/MoreMenu.tsx'),
    'utf8'
  );
  assert.ok(moreMenu.includes('146 عملة وأسعار حية'));
  assert.ok(moreMenu.includes('146 currencies & live rates'));
  assert.equal(moreMenu.includes('150+'), false);
});

test('Motion sweep invariants hold across all non-test source files', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const files = walkSourceFiles(srcRoot);

  let activeScaleCount = 0;
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(process.cwd(), filePath);

    assert.equal(content.includes('transition-all'), false, `${rel} must not use transition-all`);
    assert.equal(
      /\banimate-in\b/.test(content),
      false,
      `${rel} must not use animate-in`
    );
    assert.equal(
      /hover:-translate-y|hover:scale-105/.test(content),
      false,
      `${rel} must not use card lift/zoom hover transforms`
    );
    assert.equal(
      /from ['"]motion['"]/.test(content),
      false,
      `${rel} must not import motion`
    );

    const activeScaleMatches = content.match(/active:scale-/g);
    if (activeScaleMatches) {
      activeScaleCount += activeScaleMatches.length;
    }
  }

  // Only primary action FAB (+ in BottomNav) and primary Quick Add CTA in HomeDashboard keep active:scale-[0.98]
  assert.equal(activeScaleCount, 2);
});

test('RTL and visual hierarchy invariants hold across polished components', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  const statsSrc = read('src/components/home/StatisticsTab.tsx');
  assert.equal(/\btext-left\b|\btext-right\b/.test(statsSrc), false);
  assert.ok(statsSrc.includes('<bdi dir="ltr">'));
  assert.ok(statsSrc.includes('border-t border-[var(--color-line)]'));

  const homeSrc = read('src/components/home/HomeDashboard.tsx');
  assert.ok(homeSrc.includes('sm:grid-cols-12'));
  assert.ok(homeSrc.includes('sm:col-span-7'));
  assert.ok(homeSrc.includes('sm:col-span-5'));
  assert.ok(homeSrc.includes('h-px w-8 bg-[var(--color-gold)]/60 mt-1.5'));

  const budgetSrc = read('src/components/budget/BudgetPage.tsx');
  assert.ok(budgetSrc.includes('h-px w-8 bg-[var(--color-gold)]/60 mt-1.5'));
  assert.ok(budgetSrc.includes("isRTL ? '←' : '→'"));

  const walletCardSrc = read('src/components/wallets/WalletCard.tsx');
  assert.ok(walletCardSrc.includes('h-px w-8 bg-[var(--color-gold)]/60 mt-1.5'));

  const upgradeSrc = read('src/components/common/UpgradeModal.tsx');
  assert.ok(upgradeSrc.includes('grid-cols-[1.25fr_1.05fr_0.9fr]'));
  assert.ok(upgradeSrc.includes('grid-cols-[1.15fr_1fr]'));
  assert.ok(upgradeSrc.includes('text-[11px] font-semibold text-[var(--color-gold-text)] mt-1'));
});

test('Performance Task 4: vercel.json cache headers, 180ms search debounce, and trimmed font weights hold', () => {
  const vercelJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
  ) as {
    headers?: Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>;
  };

  const rules = vercelJson.headers || [];
  const rootRule = rules.find((r) => r.source === '/(.*)');
  assert.ok(rootRule);
  assert.equal(
    rootRule.headers.some((h) => h.key.toLowerCase() === 'cache-control'),
    false,
    'Root /(.*) rule must not set Cache-Control on HTML/API/auth responses'
  );

  const assetsRule = rules.find((r) => r.source === '/assets/(.*)');
  assert.equal(
    assetsRule?.headers.find((h) => h.key === 'Cache-Control')?.value,
    'public, max-age=31536000, immutable'
  );

  const iconsRule = rules.find((r) => r.source.includes('app-icon\\.png') && r.source.includes('apple-touch-icon\\.png'));
  assert.equal(
    iconsRule?.headers.find((h) => h.key === 'Cache-Control')?.value,
    'public, max-age=2592000'
  );

  const initScriptRule = rules.find((r) => r.source === '/raseedi-init.js');
  assert.equal(
    initScriptRule?.headers.find((h) => h.key === 'Cache-Control')?.value,
    'public, max-age=3600'
  );

  const txTabSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/home/TransactionsTab.tsx'),
    'utf8'
  );
  assert.ok(txTabSrc.includes('const [searchInput, setSearchInput]'));
  assert.ok(txTabSrc.includes('}, 180);'));

  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('IBM+Plex+Sans+Arabic:wght@400;500;600;700'));
  assert.ok(indexHtml.includes('Reem+Kufi:wght@700'));
  assert.equal(indexHtml.includes('Reem+Kufi:wght@500;600;700'), false);
});

test('Premium polish design contracts: depth tokens, gold sheen, reduced-motion guards, and identity preservation', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  const css = read('src/index.css');
  for (const token of [
    '--shadow-rest',
    '--shadow-raised',
    '--shadow-overlay',
    '--shadow-hero',
    '--highlight-inner-top',
    '--gold-sheen-static',
    '--gold-sheen-sweep',
    '--gold-cta-highlight',
    '--gold-metal-badge',
  ]) {
    assert.ok(css.includes(token), `src/index.css must define ${token}`);
  }

  for (const utility of [
    '.raseedi-surface-rest',
    '.raseedi-surface-raised',
    '.raseedi-surface-overlay',
    '.raseedi-hero-surface',
    '.raseedi-gold-sheen',
    '.raseedi-gold-badge',
    '.raseedi-gold-cta',
    '.raseedi-press',
    '.raseedi-lift',
    '.raseedi-lift-dark',
    '.raseedi-enter',
    '.raseedi-stagger-1',
    '.raseedi-stagger-2',
    '.raseedi-stagger-3',
  ]) {
    assert.ok(css.includes(utility), `src/index.css must define ${utility}`);
  }

  // Reduced-motion guards must disable sheen sweep and press/enter transforms
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('.raseedi-gold-sheen::after'));
  assert.ok(css.includes('.raseedi-press:not(:disabled):active'));

  // Brand identity colors preserved verbatim
  for (const hex of ['#F5EFE3', '#FFFDF8', '#0E5E58', '#08423E', '#C98E1F', '#E8BE56']) {
    assert.ok(css.toUpperCase().includes(hex), `src/index.css must preserve brand color ${hex}`);
  }

  // Landing hero verbatim copy, PRO pricing, and RTL-safe preview deltas
  const authGate = read('src/components/auth/AuthGateScreen.tsx');
  assert.ok(authGate.includes('2.99'));
  assert.ok(authGate.includes('99'));
  assert.ok(authGate.includes('رصيدي هو تطبيق لتتبع المصاريف وإدارة الميزانية، صُمم للأفراد والعائلات في مصر والعالم العربي'));
  assert.ok(authGate.includes('بسعر 2.99 دولار شهريًا (99 جنيهًا مصريًا)'));
  assert.ok(authGate.includes('−4,200'));
  assert.ok(authGate.includes('<bdi dir="ltr">'));

  // Launch offer gate remains disabled by default
  const launchOfferSrc = read('src/services/launchOffer.ts');
  assert.ok(launchOfferSrc.includes('return { enabled: false, announcementStartMs: null, maxSlots, claimedCount };'));

  // BottomNav active page semantics & GoalsPage RTL percentage
  const bottomNav = read('src/components/BottomNav.tsx');
  assert.ok(bottomNav.includes("aria-current={activeNav === 'home' ? 'page' : undefined}"));
  const goalsPage = read('src/components/goals/GoalsPage.tsx');
  assert.ok(goalsPage.includes('<bdi dir="ltr" className="num-tabular">({percentage}%)</bdi>'));
  assert.ok(goalsPage.includes('h-px w-8 bg-[var(--color-gold)]/60 mt-1.5'));
});


