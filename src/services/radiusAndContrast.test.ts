import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CATEGORIES } from './db.ts';
import {
  blendOverBackground,
  getAccessibleCategoryTextColor,
  getContrastRatio,
} from './contrastUtils.ts';

const ROOT = process.cwd();
const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

function extractThemeBlock(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `Missing selector ${selector} in src/index.css`);
  const braceStart = css.indexOf('{', start);
  const braceEnd = css.indexOf('}', braceStart);
  const body = css.slice(braceStart + 1, braceEnd);
  const tokens: Record<string, string> = {};
  for (const match of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

function walkTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('radius system (8 / 12 / 16 / 24 px)', () => {
  it('defines canonical radius tokens and utility classes in src/index.css', () => {
    const css = readRepoFile('src/index.css');
    const light = extractThemeBlock(css, ':root');
    assert.equal(light['--radius-sm'], '8px');
    assert.equal(light['--radius-md'], '12px');
    assert.equal(light['--radius-lg'], '16px');
    assert.equal(light['--radius-xl'], '24px');

    for (const cls of [
      '.raseedi-radius-sm',
      '.raseedi-radius-md',
      '.raseedi-radius-lg',
      '.raseedi-radius-xl',
    ]) {
      assert.ok(css.includes(cls), `Missing utility ${cls}`);
    }
  });

  it('keeps components free of off-system rounded-md (6px) and arbitrary rounded-[...] classes', () => {
    const files = walkTsxFiles(path.join(ROOT, 'src/components'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(
        /\brounded-md\b/.test(content),
        false,
        `Found off-system rounded-md in ${path.relative(ROOT, file)}`
      );
      assert.equal(
        /\brounded-\[[0-9]/.test(content),
        false,
        `Found arbitrary pixel radius in ${path.relative(ROOT, file)}`
      );
    }
  });
});

describe('WCAG AA contrast invariants (light & dark)', () => {
  it('passes >= 4.5:1 for core light semantic text tokens on surface, bg, and 15% tinted chips', () => {
    const css = readRepoFile('src/index.css');
    const light = extractThemeBlock(css, ':root');
    const surface = light['--color-surface'];
    const bg = light['--color-bg'];

    for (const token of [
      '--color-ink',
      '--color-muted',
      '--color-accent',
      '--color-income',
      '--color-expense',
      '--color-gold-text',
      '--color-warning-text',
    ]) {
      const fg = light[token];
      const onSurface = getContrastRatio(fg, surface);
      const onBg = getContrastRatio(fg, bg);
      assert.ok(onSurface >= 4.5, `Light ${token} (${fg}) on ${surface} = ${onSurface.toFixed(2)}:1`);
      assert.ok(onBg >= 4.5, `Light ${token} (${fg}) on ${bg} = ${onBg.toFixed(2)}:1`);

      if (['--color-income', '--color-expense', '--color-gold-text', '--color-warning-text'].includes(token)) {
        const tint15 = blendOverBackground(fg, surface, 0.15);
        const onTint = getContrastRatio(fg, tint15);
        assert.ok(onTint >= 4.5, `Light ${token} (${fg}) on 15% tint = ${onTint.toFixed(2)}:1`);
      }
    }

    // Hero card gold text (#F5D680 on --color-hero-bg #08423E)
    const heroGoldRatio = getContrastRatio('#F5D680', light['--color-hero-bg']);
    assert.ok(heroGoldRatio >= 7.0, `Hero gold #F5D680 on ${light['--color-hero-bg']} = ${heroGoldRatio.toFixed(2)}:1`);
  });

  it('passes >= 4.5:1 for core dark semantic text tokens on surface, bg, and 15% tinted chips', () => {
    const css = readRepoFile('src/index.css');
    const dark = extractThemeBlock(css, '\n.dark,\n[data-theme="dark"]');
    const surface = dark['--color-surface'];
    const bg = dark['--color-bg'];

    for (const token of [
      '--color-ink',
      '--color-muted',
      '--color-accent',
      '--color-income',
      '--color-expense',
      '--color-gold',
      '--color-gold-text',
      '--color-warning-text',
    ]) {
      const fg = dark[token];
      const onSurface = getContrastRatio(fg, surface);
      const onBg = getContrastRatio(fg, bg);
      assert.ok(onSurface >= 4.5, `Dark ${token} (${fg}) on ${surface} = ${onSurface.toFixed(2)}:1`);
      assert.ok(onBg >= 4.5, `Dark ${token} (${fg}) on ${bg} = ${onBg.toFixed(2)}:1`);

      if (['--color-income', '--color-expense', '--color-gold-text', '--color-warning-text'].includes(token)) {
        const tint15 = blendOverBackground(fg, surface, 0.15);
        const onTint = getContrastRatio(fg, tint15);
        assert.ok(onTint >= 4.5, `Dark ${token} (${fg}) on 15% tint = ${onTint.toFixed(2)}:1`);
      }
    }
  });

  it('passes >= 4.5:1 for every DEFAULT_CATEGORIES color on light surface, 15% tint, and dark resolver', () => {
    for (const cat of DEFAULT_CATEGORIES) {
      const onSurface = getContrastRatio(cat.color, '#FFFDF8');
      const onTint15 = getContrastRatio(
        cat.color,
        blendOverBackground(cat.color, '#FFFDF8', 0.15)
      );
      assert.ok(
        onSurface >= 4.5,
        `Category ${cat.id} (${cat.color}) on light surface = ${onSurface.toFixed(2)}:1`
      );
      assert.ok(
        onTint15 >= 4.5,
        `Category ${cat.id} (${cat.color}) on 15% light tint = ${onTint15.toFixed(2)}:1`
      );

      const darkFg = getAccessibleCategoryTextColor(cat.color, true, 4.5, '#0F2422');
      const onDark = getContrastRatio(darkFg, '#0F2422');
      assert.ok(
        onDark >= 4.5,
        `Category ${cat.id} dark resolved (${darkFg}) on #0F2422 = ${onDark.toFixed(2)}:1`
      );
    }
  });

  it('avoids raw decorative --color-gold small text on light surfaces in PinLockModal, SensitiveFeedback, BackupModal, and HomeDashboard hero', () => {
    const pin = readRepoFile('src/components/common/PinLockModal.tsx');
    assert.ok(pin.includes('text-[var(--color-gold-text)] dark:text-[var(--color-gold)]'));

    const feedback = readRepoFile('src/components/common/SensitiveFeedback.tsx');
    assert.ok(feedback.includes("gold: 'text-[var(--color-gold-text)] dark:text-[var(--color-gold)]'"));

    const backup = readRepoFile('src/components/more/BackupModal.tsx');
    assert.ok(backup.includes("bg-[var(--color-gold)]/15 text-[var(--color-gold-text)] dark:text-[var(--color-gold)]"));

    const home = readRepoFile('src/components/home/HomeDashboard.tsx');
    assert.ok(home.includes('text-[#F5D680]'));
  });
});
