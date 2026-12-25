/**
 * Pure, dependency-free WCAG 2.1 contrast utilities for Raseedi themes & category chips.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function getRelativeLuminance(color: string | RgbColor): number {
  const rgb = typeof color === 'string' ? hexToRgb(color) : color;
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

export function getContrastRatio(
  foreground: string | RgbColor,
  background: string | RgbColor
): number {
  const l1 = getRelativeLuminance(foreground);
  const l2 = getRelativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function blendOverBackground(
  fgHex: string,
  bgHex: string,
  alpha: number
): RgbColor {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  return {
    r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
  };
}

/**
 * Adjusts a category hue slightly darker (light mode) or lighter (dark mode)
 * until it reaches at least `minRatio` contrast against `surfaceHex`.
 * Preserves the category's distinct hue while guaranteeing WCAG AA readability.
 */
export function getAccessibleCategoryTextColor(
  baseHex: string,
  isDark: boolean,
  minRatio = 4.5,
  surfaceHex?: string
): string {
  const bg = surfaceHex || (isDark ? '#0F2422' : '#FFFDF8');
  if (getContrastRatio(baseHex, bg) >= minRatio) {
    return baseHex.toUpperCase();
  }
  const base = hexToRgb(baseHex);
  const target = isDark ? { r: 255, g: 255, b: 255 } : { r: 15, g: 38, b: 37 };
  let lo = 0;
  let hi = 1;
  let best = rgbToHex(target);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const candidate = {
      r: base.r + (target.r - base.r) * mid,
      g: base.g + (target.g - base.g) * mid,
      b: base.b + (target.b - base.b) * mid,
    };
    const hex = rgbToHex(candidate);
    if (getContrastRatio(hex, bg) >= minRatio) {
      best = hex;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}
