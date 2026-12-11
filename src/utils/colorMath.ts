export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export function normalizeHex(hex: string, fallback = '#3b82f6'): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return `#${r}${g}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex);
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function hexToRgbTuple(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hexToHsv(hex: string): HsvColor {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

/**
 * Computes WCAG-aligned perceived luminance (0..1) so custom backgrounds
 * automatically choose crisp light or dark foreground typography.
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function parseRgbTuple(
  tuple: string,
  fallback: RgbColor = { r: 66, g: 133, b: 244 },
): RgbColor {
  const parts = tuple
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  if (parts.length >= 3) {
    return {
      r: Math.max(0, Math.min(255, Math.round(parts[0]))),
      g: Math.max(0, Math.min(255, Math.round(parts[1]))),
      b: Math.max(0, Math.min(255, Math.round(parts[2]))),
    };
  }
  return fallback;
}

function linearizeChannel(c: number): number {
  const v = Math.max(0, Math.min(255, c)) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Standard WCAG 2.1 relative luminance (0..1). */
export function getWcagLuminance(rgb: RgbColor): number {
  return (
    0.2126 * linearizeChannel(rgb.r) +
    0.7152 * linearizeChannel(rgb.g) +
    0.0722 * linearizeChannel(rgb.b)
  );
}

/** Standard WCAG 2.1 contrast ratio (1..21). */
export function getContrastRatio(a: RgbColor, b: RgbColor): number {
  const la = getWcagLuminance(a);
  const lb = getWcagLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE_RGB: RgbColor = { r: 255, g: 255, b: 255 };
const INK_DARK_RGB: RgbColor = { r: 15, g: 23, b: 42 };
const LIGHT_SURFACE_REF: RgbColor = { r: 247, g: 249, b: 252 };
const DARK_SURFACE_REF: RgbColor = { r: 24, g: 27, b: 36 };

/**
 * Derives WCAG AA accessible accent tokens from any user/album accent RGB:
 * - fillRgbTuple + onFill (#ffffff or #0f172a) for primary pill/buttons (>= 4.5:1)
 * - textHex for accent-colored labels/badges on the active theme surface (>= 4.5:1)
 */
export function deriveAccessibleAccent(
  accentRgb: RgbColor,
  theme: 'dark' | 'light',
): {
  fillRgbTuple: string;
  onFill: '#ffffff' | '#0f172a';
  textHex: string;
} {
  const baseHex = rgbToHex(accentRgb.r, accentRgb.g, accentRgb.b);
  const baseTuple = `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`;
  const whiteContrast = getContrastRatio(WHITE_RGB, accentRgb);
  const darkInkContrast = getContrastRatio(INK_DARK_RGB, accentRgb);

  let fillRgbTuple = baseTuple;
  let onFill: '#ffffff' | '#0f172a' = '#ffffff';

  if (whiteContrast >= 4.5) {
    fillRgbTuple = baseTuple;
    onFill = '#ffffff';
  } else if (darkInkContrast >= 5.2) {
    fillRgbTuple = baseTuple;
    onFill = '#0f172a';
  } else {
    const hsv = hexToHsv(baseHex);
    let found = false;
    for (let step = 1; step <= 24; step++) {
      const candV = Math.max(0.18, hsv.v * (1 - step * 0.025));
      const candHex = hsvToHex(hsv.h, hsv.s, candV);
      const candRgb = hexToRgb(candHex);
      if (getContrastRatio(WHITE_RGB, candRgb) >= 4.55) {
        fillRgbTuple = `${candRgb.r}, ${candRgb.g}, ${candRgb.b}`;
        onFill = '#ffffff';
        found = true;
        break;
      }
      if (candV <= hsv.v * 0.65) break;
    }
    if (!found) {
      if (darkInkContrast >= whiteContrast) {
        onFill = '#0f172a';
      } else {
        // Darken further if needed so white ink stays AA
        for (let candV = hsv.v * 0.65; candV >= 0.12; candV -= 0.03) {
          const candRgb = hexToRgb(hsvToHex(hsv.h, hsv.s, candV));
          if (getContrastRatio(WHITE_RGB, candRgb) >= 4.55) {
            fillRgbTuple = `${candRgb.r}, ${candRgb.g}, ${candRgb.b}`;
            onFill = '#ffffff';
            found = true;
            break;
          }
        }
        if (!found) {
          onFill = whiteContrast >= darkInkContrast ? '#ffffff' : '#0f172a';
        }
      }
    }
  }

  const surface = theme === 'light' ? LIGHT_SURFACE_REF : DARK_SURFACE_REF;
  let textHex = baseHex;
  if (getContrastRatio(accentRgb, surface) < 4.6) {
    const hsv = hexToHsv(baseHex);
    let solved = false;
    if (theme === 'light') {
      for (let step = 1; step <= 32; step++) {
        const candV = Math.max(0.12, hsv.v * (1 - step * 0.025));
        const candHex = hsvToHex(hsv.h, hsv.s, candV);
        if (getContrastRatio(hexToRgb(candHex), surface) >= 4.6) {
          textHex = candHex;
          solved = true;
          break;
        }
      }
    } else {
      for (let step = 1; step <= 16; step++) {
        const candV = Math.min(1, hsv.v + (1 - hsv.v) * (step / 16));
        const candHex = hsvToHex(hsv.h, hsv.s, candV);
        if (getContrastRatio(hexToRgb(candHex), surface) >= 4.6) {
          textHex = candHex;
          solved = true;
          break;
        }
      }
      if (!solved) {
        const liftedBase = hexToRgb(hsvToHex(hsv.h, hsv.s, 1));
        for (let step = 1; step <= 24; step++) {
          const t = step / 24;
          const blended: RgbColor = {
            r: Math.round(liftedBase.r + (255 - liftedBase.r) * t),
            g: Math.round(liftedBase.g + (255 - liftedBase.g) * t),
            b: Math.round(liftedBase.b + (255 - liftedBase.b) * t),
          };
          if (getContrastRatio(blended, surface) >= 4.6) {
            textHex = rgbToHex(blended.r, blended.g, blended.b);
            break;
          }
        }
      }
    }
  }

  return { fillRgbTuple, onFill, textHex };
}

/**
 * Estimates perceived background luminance for multi-stop custom palettes
 * so light gradients/meshes resolve to crisp dark typography.
 */
export function estimateCanvasLuminance(
  baseHex: string,
  secondaryHex: string,
  blendStyle: string,
  intensity: number,
): number {
  const baseL = getRelativeLuminance(baseHex);
  if (blendStyle === 'mesh' || blendStyle === 'gradient') {
    const secL = getRelativeLuminance(secondaryHex);
    const weight = Math.max(0, Math.min(0.45, (Math.max(0, Math.min(100, intensity)) / 100) * 0.35));
    return baseL * (1 - weight) + secL * weight;
  }
  return baseL;
}
