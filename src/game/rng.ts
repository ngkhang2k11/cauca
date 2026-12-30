// Pure deterministic seeded RNG and 2D value/gradient noise utilities.

const SEED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizeSeed(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'SUOI-7K4M';
}

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateRandomSeed(rand: () => number = Math.random): string {
  const prefixes = ['SUOI', 'HOAN', 'TRE', 'SUONG', 'RONG', 'LAN'];
  const prefix = prefixes[Math.floor(rand() * prefixes.length)] ?? 'SUOI';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += SEED_ALPHABET[Math.floor(rand() * SEED_ALPHABET.length)] ?? '7';
  }
  return `${prefix}-${suffix}`;
}

export function mulberry32(seedInt: number): () => number {
  let a = seedInt >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = fade(xf);
  const v = fade(yf);

  const n00 = hash2D(xi, yi, seed);
  const n10 = hash2D(xi + 1, yi, seed);
  const n01 = hash2D(xi, yi + 1, seed);
  const n11 = hash2D(xi + 1, yi + 1, seed);

  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

// Returns value roughly in [0, 1]
export function fbm2D(x: number, y: number, seed: number, octaves = 3): number {
  let total = 0;
  let amp = 0.5;
  let freq = 1;
  let maxVal = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise2D(x * freq, y * freq, seed + i * 1013) * amp;
    maxVal += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return maxVal > 0 ? total / maxVal : 0.5;
}

// Returns ridged value in [0, 1], with 0 along continuous winding valley lines.
export function streamValley2D(x: number, y: number, seed: number): number {
  const warpX = (fbm2D(x * 0.011, y * 0.011, seed + 17, 3) - 0.5) * 28;
  const warpY = (fbm2D(x * 0.011 + 41.3, y * 0.011 - 19.7, seed + 53, 3) - 0.5) * 28;
  const n = fbm2D((x + warpX) * 0.0145, (y + warpY) * 0.0145, seed + 97, 2);
  return Math.abs(n - 0.5) * 2;
}
