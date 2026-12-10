import { rgbToHex } from '../utils/colorMath';

export interface AmbientPalette {
  primary: string;
  secondary: string;
  tertiary: string;
}

export interface ExtractedImageTheme {
  baseHex: string;
  secondaryHex: string;
  accentHex: string;
}

export const DEFAULT_AMBIENT_PALETTE: AmbientPalette = {
  primary: '56, 139, 253',
  secondary: '132, 94, 247',
  tertiary: '32, 201, 151',
};

function rgbToTuple(r: number, g: number, b: number): string {
  return `${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}`;
}

/**
 * Samples a cover image onto a 24x24 canvas to extract 3 vivid yet harmonious
 * RGB triplets for the Liquid Glass ambient backdrop.
 */
export async function extractPaletteFromImage(imageUrl: string): Promise<AmbientPalette> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_AMBIENT_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets: { r: number; g: number; b: number; score: number }[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const luma = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          const sat = max === 0 ? 0 : (max - min) / max;

          // Favor vibrant mid-tones over near-black or near-white pixels
          if (luma < 0.08 || luma > 0.94) continue;
          const score = sat * 2.2 + (1 - Math.abs(luma - 0.52));
          buckets.push({ r, g, b, score });
        }

        if (buckets.length < 3) {
          resolve(DEFAULT_AMBIENT_PALETTE);
          return;
        }

        buckets.sort((a, b) => b.score - a.score);
        const first = buckets[0];
        let second = buckets[Math.floor(buckets.length * 0.35)];
        let third = buckets[Math.floor(buckets.length * 0.7)];

        // Pick colors with distinct hue/RGB distance when available
        for (const c of buckets) {
          const dist1 = Math.abs(c.r - first.r) + Math.abs(c.g - first.g) + Math.abs(c.b - first.b);
          if (dist1 > 110) {
            second = c;
            break;
          }
        }
        for (const c of buckets) {
          const dist1 = Math.abs(c.r - first.r) + Math.abs(c.g - first.g) + Math.abs(c.b - first.b);
          const dist2 = Math.abs(c.r - second.r) + Math.abs(c.g - second.g) + Math.abs(c.b - second.b);
          if (dist1 > 110 && dist2 > 90) {
            third = c;
            break;
          }
        }

        resolve({
          primary: rgbToTuple(first.r, first.g, first.b),
          secondary: rgbToTuple(second.r, second.g, second.b),
          tertiary: rgbToTuple(third.r, third.g, third.b),
        });
      } catch {
        resolve(DEFAULT_AMBIENT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_AMBIENT_PALETTE);
    img.src = imageUrl;
  });
}

/**
 * Extracts dominant base tone, secondary glow color, and vibrant accent color
 * from a user-uploaded background wallpaper for Super Palette auto-theming.
 */
export async function extractImageThemeColors(imageUrl: string): Promise<ExtractedImageTheme> {
  const fallback: ExtractedImageTheme = {
    baseHex: '#121829',
    secondaryHex: '#5b3cc4',
    accentHex: '#3b82f6',
  };

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;
        const buckets: { r: number; g: number; b: number; score: number }[] = [];

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;

          sumR += r;
          sumG += g;
          sumB += b;
          count += 1;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const luma = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          const sat = max === 0 ? 0 : (max - min) / max;

          if (luma < 0.08 || luma > 0.92) continue;
          // Strongly favor rich, lively dominant colors for accent & secondary glow
          const lumaComfort = 1 - Math.abs(luma - 0.52);
          const score = sat * 2.8 + lumaComfort * 1.1;
          buckets.push({ r, g, b, score });
        }

        if (count === 0) {
          resolve(fallback);
          return;
        }

        const baseHex = rgbToHex(sumR / count, sumG / count, sumB / count);
        if (buckets.length === 0) {
          resolve({ baseHex, secondaryHex: baseHex, accentHex: '#3b82f6' });
          return;
        }

        buckets.sort((a, b) => b.score - a.score);
        const primary = buckets[0];
        let secondary = buckets[Math.floor(buckets.length * 0.25)] ?? primary;

        for (const c of buckets) {
          const dist =
            Math.abs(c.r - primary.r) + Math.abs(c.g - primary.g) + Math.abs(c.b - primary.b);
          if (dist > 95) {
            secondary = c;
            break;
          }
        }

        resolve({
          baseHex,
          secondaryHex: rgbToHex(secondary.r, secondary.g, secondary.b),
          accentHex: rgbToHex(primary.r, primary.g, primary.b),
        });
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = imageUrl;
  });
}
