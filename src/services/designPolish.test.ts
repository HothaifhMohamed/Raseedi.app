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
