import { randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';

export const SLIDER_WIDTH = 320;
export const SLIDER_HEIGHT = 160;
export const PUZZLE_SIZE = 56;
export const SLIDER_MIN_X = 80;
export const SLIDER_MAX_X = SLIDER_WIDTH - PUZZLE_SIZE - 16; // 248
export const SLIDER_MIN_Y = 16;
export const SLIDER_MAX_Y = SLIDER_HEIGHT - PUZZLE_SIZE - 16; // 88
export const DECOY_COUNT = 2;

export interface SliderPuzzleResult {
  backgroundImage: string;
  puzzleImage: string;
  width: number;
  height: number;
  puzzleSize: number;
  x: number;
  y: number;
}

export interface CustomBackgroundInput {
  width: number;
  height: number;
  /** RGB pixel buffer with length = width * height * 3 */
  rgb: Uint8Array;
}

type TabSign = -1 | 0 | 1;

interface JigsawTabs {
  top: TabSign;
  right: TabSign;
  bottom: TabSign;
  left: TabSign;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(
  width: number,
  height: number,
  pixels: Uint8Array,
  channels: 3 | 4,
): Buffer {
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = channels === 4 ? 6 : 2; // 6 = RGBA, 2 = RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function randomTabs(): JigsawTabs {
  const top: TabSign = randomInt(0, 2) === 0 ? 1 : -1;
  const right: TabSign = randomInt(0, 2) === 0 ? 1 : -1;
  const bottomPool: TabSign[] = [0, 0, 1, -1];
  const leftPool: TabSign[] = [0, 0, 1, -1];
  const bottom = bottomPool[randomInt(0, bottomPool.length)];
  const left = leftPool[randomInt(0, leftPool.length)];

  // Ensure at least one protruding tab and one concave notch for classic jigsaw silhouette
  if (top === right && bottom !== -top && left !== -top) {
    return { top, right: (right * -1) as TabSign, bottom, left };
  }
  return { top, right, bottom, left };
}

/**
 * Signed distance field (SDF) for a classic jigsaw piece centered at (0, 0)
 * inside a 56x56 bounding box. Negative = inside piece, Positive = outside.
 */
function jigsawSdf(dx: number, dy: number, tabs: JigsawTabs): number {
  const bodyHalf = 16;
  const cornerRadius = 3.2;
  const tabRadius = 6.0;
  const tabCenterOffset = 1.6;
  const smoothK = 1.8;

  const bx = Math.abs(dx) - (bodyHalf - cornerRadius);
  const by = Math.abs(dy) - (bodyHalf - cornerRadius);
  let d =
    Math.hypot(Math.max(bx, 0), Math.max(by, 0)) +
    Math.min(Math.max(bx, by), 0) -
    cornerRadius;

  const applyTab = (cx: number, cy: number, sign: TabSign) => {
    if (sign === 0) return;
    const cd = Math.hypot(dx - cx, dy - cy) - tabRadius;
    if (sign === 1) {
      d = smin(d, cd, smoothK);
    } else {
      d = -smin(-d, cd, smoothK);
    }
  };

  applyTab(0, -(bodyHalf + tabs.top * tabCenterOffset), tabs.top);
  applyTab(bodyHalf + tabs.right * tabCenterOffset, 0, tabs.right);
  applyTab(0, bodyHalf + tabs.bottom * tabCenterOffset, tabs.bottom);
  applyTab(-(bodyHalf + tabs.left * tabCenterOffset), 0, tabs.left);

  return d;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface BackgroundTheme {
  topLeft: RgbColor;
  topRight: RgbColor;
  bottomLeft: RgbColor;
  bottomRight: RgbColor;
  accent1: RgbColor;
  accent2: RgbColor;
  accent3: RgbColor;
  mountain1: RgbColor;
  mountain2: RgbColor;
  mountain3: RgbColor;
}

const THEMES: readonly BackgroundTheme[] = [
  // 0: Aurora Indigo & Teal
  {
    topLeft: { r: 22, g: 38, b: 86 },
    topRight: { r: 62, g: 46, b: 132 },
    bottomLeft: { r: 19, g: 118, b: 146 },
    bottomRight: { r: 94, g: 64, b: 162 },
    accent1: { r: 72, g: 229, b: 204 },
    accent2: { r: 164, g: 118, b: 255 },
    accent3: { r: 255, g: 186, b: 120 },
    mountain1: { r: 26, g: 64, b: 108 },
    mountain2: { r: 18, g: 46, b: 84 },
    mountain3: { r: 13, g: 32, b: 62 },
  },
  // 1: Sunset Coral & Amber
  {
    topLeft: { r: 58, g: 38, b: 96 },
    topRight: { r: 184, g: 76, b: 108 },
    bottomLeft: { r: 244, g: 146, b: 96 },
    bottomRight: { r: 250, g: 196, b: 114 },
    accent1: { r: 255, g: 230, b: 158 },
    accent2: { r: 255, g: 128, b: 148 },
    accent3: { r: 142, g: 98, b: 204 },
    mountain1: { r: 132, g: 62, b: 98 },
    mountain2: { r: 88, g: 42, b: 84 },
    mountain3: { r: 52, g: 28, b: 66 },
  },
  // 2: Emerald Forest & Mint
  {
    topLeft: { r: 16, g: 82, b: 92 },
    topRight: { r: 34, g: 148, b: 132 },
    bottomLeft: { r: 72, g: 192, b: 152 },
    bottomRight: { r: 154, g: 222, b: 168 },
    accent1: { r: 212, g: 250, b: 188 },
    accent2: { r: 66, g: 216, b: 206 },
    accent3: { r: 248, g: 212, b: 124 },
    mountain1: { r: 24, g: 112, b: 104 },
    mountain2: { r: 16, g: 84, b: 82 },
    mountain3: { r: 11, g: 58, b: 62 },
  },
  // 3: Ocean Sky & Cobalt
  {
    topLeft: { r: 26, g: 104, b: 196 },
    topRight: { r: 58, g: 172, b: 228 },
    bottomLeft: { r: 126, g: 214, b: 242 },
    bottomRight: { r: 64, g: 132, b: 218 },
    accent1: { r: 255, g: 246, b: 206 },
    accent2: { r: 116, g: 236, b: 255 },
    accent3: { r: 255, g: 174, b: 142 },
    mountain1: { r: 34, g: 98, b: 162 },
    mountain2: { r: 24, g: 72, b: 132 },
    mountain3: { r: 16, g: 50, b: 98 },
  },
  // 4: Prism Violet & Rose
  {
    topLeft: { r: 74, g: 44, b: 146 },
    topRight: { r: 194, g: 72, b: 146 },
    bottomLeft: { r: 58, g: 128, b: 214 },
    bottomRight: { r: 244, g: 156, b: 126 },
    accent1: { r: 255, g: 214, b: 156 },
    accent2: { r: 134, g: 224, b: 255 },
    accent3: { r: 255, g: 132, b: 192 },
    mountain1: { r: 84, g: 52, b: 128 },
    mountain2: { r: 56, g: 38, b: 102 },
    mountain3: { r: 36, g: 26, b: 74 },
  },
];

function blendOverRgb(
  buf: Uint8Array,
  idx: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  const a = clamp(alpha, 0, 1);
  if (a <= 0) return;
  const inv = 1 - a;
  buf[idx] = Math.round(buf[idx] * inv + r * a);
  buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * a);
  buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * a);
}

function generateProceduralBackground(
  width: number,
  height: number,
): Uint8Array {
  const pixels = new Uint8Array(width * height * 3);
  const theme = THEMES[randomInt(0, THEMES.length)];

  // Randomize scene parameters so every captcha looks distinct and rich in matching cues
  const phase1 = (randomInt(0, 628) / 100) * 1.0;
  const phase2 = (randomInt(0, 628) / 100) * 1.0;
  const phase3 = (randomInt(0, 628) / 100) * 1.0;
  const ribbonAmp = 14 + randomInt(0, 14);
  const ribbonY = 32 + randomInt(0, 44);
  const sunX = 48 + randomInt(0, width - 96);
  const sunY = 24 + randomInt(0, 56);
  const sunRadius = 18 + randomInt(0, 14);

  const circles = Array.from({ length: 7 }, (_, i) => ({
    x: randomInt(16, width - 16),
    y: randomInt(14, height - 14),
    r: 14 + randomInt(0, 28),
    ring: i % 2 === 0,
    color:
      i % 3 === 0
        ? theme.accent1
        : i % 3 === 1
          ? theme.accent2
          : theme.accent3,
    alpha: 0.14 + randomInt(0, 14) / 100,
  }));

  const stripes = Array.from({ length: 4 }, (_, i) => ({
    angle: (randomInt(15, 75) * Math.PI) / 180,
    offset: -80 + i * 75 + randomInt(-20, 20),
    width: 10 + randomInt(0, 14),
    color: i % 2 === 0 ? theme.accent1 : theme.accent2,
    alpha: 0.08 + randomInt(0, 8) / 100,
  }));

  // 1. Bilinear sky/mesh gradient + aurora ribbon + glowing sun + diagonal bands
  for (let y = 0; y < height; y += 1) {
    const ty = y / (height - 1);
    for (let x = 0; x < width; x += 1) {
      const tx = x / (width - 1);

      const topR = lerp(theme.topLeft.r, theme.topRight.r, tx);
      const topG = lerp(theme.topLeft.g, theme.topRight.g, tx);
      const topB = lerp(theme.topLeft.b, theme.topRight.b, tx);

      const botR = lerp(theme.bottomLeft.r, theme.bottomRight.r, tx);
      const botG = lerp(theme.bottomLeft.g, theme.bottomRight.g, tx);
      const botB = lerp(theme.bottomLeft.b, theme.bottomRight.b, tx);

      const idx = (y * width + x) * 3;
      pixels[idx] = Math.round(lerp(topR, botR, ty));
      pixels[idx + 1] = Math.round(lerp(topG, botG, ty));
      pixels[idx + 2] = Math.round(lerp(topB, botB, ty));

      // Flowing aurora wave ribbon
      const waveCenter =
        ribbonY +
        Math.sin(tx * Math.PI * 2.4 + phase1) * ribbonAmp +
        Math.cos(tx * Math.PI * 4.2 + phase2) * 5;
      const waveDist = Math.abs(y - waveCenter);
      if (waveDist < 26) {
        const wAlpha = (1 - smoothstep(0, 26, waveDist)) * 0.34;
        blendOverRgb(
          pixels,
          idx,
          theme.accent1.r,
          theme.accent1.g,
          theme.accent1.b,
          wAlpha,
        );
      }

      // Soft glowing sun/orb + halo
      const sunDist = Math.hypot(x - sunX, y - sunY);
      if (sunDist < sunRadius * 2.8) {
        const halo = (1 - smoothstep(sunRadius * 0.7, sunRadius * 2.8, sunDist)) * 0.35;
        blendOverRgb(
          pixels,
          idx,
          theme.accent1.r,
          theme.accent1.g,
          theme.accent1.b,
          halo,
        );
        if (sunDist < sunRadius + 1) {
          const core = (1 - smoothstep(sunRadius - 1, sunRadius + 1, sunDist)) * 0.82;
          blendOverRgb(pixels, idx, 255, 250, 232, core);
        }
      }

      // Translucent diagonal geometric ribbons (great visual alignment landmarks)
      for (const s of stripes) {
        const proj = x * Math.cos(s.angle) + y * Math.sin(s.angle) - s.offset;
        const dist = Math.abs(proj);
        if (dist < s.width) {
          const a = (1 - smoothstep(s.width - 1.5, s.width, dist)) * s.alpha;
          blendOverRgb(pixels, idx, s.color.r, s.color.g, s.color.b, a);
        }
      }

      // Layered parallax hills / waves at the bottom half
      const h1 =
        height * 0.62 +
        Math.sin(tx * Math.PI * 2.1 + phase1) * 16 +
        Math.cos(tx * Math.PI * 5.0 + phase2) * 6;
      const h2 =
        height * 0.74 +
        Math.sin(tx * Math.PI * 2.8 + phase2 + 1.2) * 13 +
        Math.cos(tx * Math.PI * 6.2 + phase3) * 4;
      const h3 =
        height * 0.85 +
        Math.sin(tx * Math.PI * 3.5 + phase3) * 9 +
        Math.cos(tx * Math.PI * 7.5 + phase1) * 3;

      if (y >= h1 - 1) {
        const cov = smoothstep(h1 - 1, h1 + 1, y);
        blendOverRgb(
          pixels,
          idx,
          theme.mountain1.r,
          theme.mountain1.g,
          theme.mountain1.b,
          cov * 0.86,
        );
      }
      if (y >= h2 - 1) {
        const cov = smoothstep(h2 - 1, h2 + 1, y);
        blendOverRgb(
          pixels,
          idx,
          theme.mountain2.r,
          theme.mountain2.g,
          theme.mountain2.b,
          cov * 0.92,
        );
      }
      if (y >= h3 - 1) {
        const cov = smoothstep(h3 - 1, h3 + 1, y);
        blendOverRgb(
          pixels,
          idx,
          theme.mountain3.r,
          theme.mountain3.g,
          theme.mountain3.b,
          cov * 0.96,
        );
      }
    }
  }

  // 2. Crisp bokeh circles & rings for extra local texture cues
  for (const c of circles) {
    const minX = Math.max(0, Math.floor(c.x - c.r - 2));
    const maxX = Math.min(width - 1, Math.ceil(c.x + c.r + 2));
    const minY = Math.max(0, Math.floor(c.y - c.r - 2));
    const maxY = Math.min(height - 1, Math.ceil(c.y + c.r + 2));

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const dist = Math.hypot(x - c.x, y - c.y);
        let alpha = 0;
        if (c.ring) {
          const ringDist = Math.abs(dist - c.r);
          if (ringDist < 2.2) {
            alpha = (1 - smoothstep(0.6, 2.2, ringDist)) * (c.alpha * 1.45);
          }
        } else if (dist < c.r + 1) {
          alpha = (1 - smoothstep(c.r - 1.5, c.r + 1, dist)) * c.alpha;
        }
        if (alpha > 0) {
          const idx = (y * width + x) * 3;
          blendOverRgb(pixels, idx, c.color.r, c.color.g, c.color.b, alpha);
        }
      }
    }
  }

  // 3. Subtle starlight / sparkle dots
  for (let i = 0; i < 28; i += 1) {
    const sx = randomInt(8, width - 8);
    const sy = randomInt(8, Math.floor(height * 0.7));
    const sr = 1 + (i % 3 === 0 ? 1 : 0);
    for (let dy = -sr; dy <= sr; dy += 1) {
      for (let dx = -sr; dx <= sr; dx += 1) {
        const dist = Math.hypot(dx, dy);
        if (dist <= sr + 0.5) {
          const idx = ((sy + dy) * width + (sx + dx)) * 3;
          const a = (1 - dist / (sr + 0.8)) * 0.65;
          blendOverRgb(pixels, idx, 255, 255, 255, a);
        }
      }
    }
  }

  return pixels;
}

function sameTabs(a: JigsawTabs, b: JigsawTabs): boolean {
  return (
    a.top === b.top &&
    a.right === b.right &&
    a.bottom === b.bottom &&
    a.left === b.left
  );
}

function randomDistinctTabs(exclude: JigsawTabs): JigsawTabs {
  for (let i = 0; i < 20; i += 1) {
    const candidate = randomTabs();
    if (!sameTabs(candidate, exclude)) {
      return candidate;
    }
  }
  return {
    top: (exclude.top * -1) as TabSign,
    right: (exclude.right * -1) as TabSign,
    bottom: exclude.bottom,
    left: exclude.left,
  };
}

function pickDecoyPositions(
  width: number,
  height: number,
  puzzleSize: number,
  targetX: number,
  targetY: number,
  count: number,
): Array<{ x: number; y: number }> {
  const minX = 16;
  const maxX = Math.max(minX, width - puzzleSize - 16);
  const minY = SLIDER_MIN_Y;
  const maxY = Math.max(minY, height - puzzleSize - 16);
  const minCenterDist = puzzleSize + 6;
  const occupied: Array<{ x: number; y: number }> = [{ x: targetX, y: targetY }];
  const decoys: Array<{ x: number; y: number }> = [];

  const isFree = (cx: number, cy: number) =>
    occupied.every((o) => Math.hypot(cx - o.x, cy - o.y) >= minCenterDist);

  for (let idx = 0; idx < count; idx += 1) {
    let placed: { x: number; y: number } | null = null;

    // First decoy prefers a similar horizontal band to effectively confuse horizontal-scan bots
    if (idx === 0) {
      const bandMinY = Math.max(minY, targetY - 14);
      const bandMaxY = Math.min(maxY, targetY + 14);
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const cx = randomInt(minX, maxX + 1);
        const cy = randomInt(bandMinY, bandMaxY + 1);
        if (isFree(cx, cy)) {
          placed = { x: cx, y: cy };
          break;
        }
      }
    }

    if (!placed) {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const cx = randomInt(minX, maxX + 1);
        const cy = randomInt(minY, maxY + 1);
        if (isFree(cx, cy)) {
          placed = { x: cx, y: cy };
          break;
        }
      }
    }

    if (placed) {
      occupied.push(placed);
      decoys.push(placed);
    }
  }

  return decoys;
}

function carveRecessedSlot(
  bgRgb: Uint8Array,
  width: number,
  puzzleSize: number,
  slotX: number,
  slotY: number,
  tabs: JigsawTabs,
): void {
  const half = puzzleSize / 2;
  for (let ly = 0; ly < puzzleSize; ly += 1) {
    const by = slotY + ly;
    const dy = ly - half;
    for (let lx = 0; lx < puzzleSize; lx += 1) {
      const bx = slotX + lx;
      const dx = lx - half;
      const d = jigsawSdf(dx, dy, tabs);
      const coverage = clamp(0.5 - d, 0, 1);
      if (coverage <= 0) continue;

      const srcIdx = (by * width + bx) * 3;
      const dInnerShadow = jigsawSdf(dx - 2.0, dy - 2.0, tabs);
      const innerShadow =
        d < 0 && dInnerShadow > -0.5
          ? clamp((dInnerShadow + 0.5) / 2.2, 0, 1) * 0.45
          : 0;

      const slotDarken = 0.56 + innerShadow * 0.34;
      blendOverRgb(bgRgb, srcIdx, 12, 18, 32, coverage * slotDarken);

      const borderBand = 1 - smoothstep(0.0, 1.35, Math.abs(d + 0.35));
      if (borderBand > 0) {
        blendOverRgb(bgRgb, srcIdx, 255, 255, 255, borderBand * 0.55);
      }
    }
  }
}

export function generateSliderCaptchaImages(
  customBackground?: CustomBackgroundInput,
): SliderPuzzleResult {
  const width = customBackground?.width ?? SLIDER_WIDTH;
  const height = customBackground?.height ?? SLIDER_HEIGHT;
  const puzzleSize = PUZZLE_SIZE;

  const baseRgb =
    customBackground !== undefined
      ? new Uint8Array(customBackground.rgb)
      : generateProceduralBackground(width, height);

  const bgRgb = new Uint8Array(baseRgb);
  const puzzleRgba = new Uint8Array(puzzleSize * puzzleSize * 4);

  const maxX = Math.max(SLIDER_MIN_X, width - puzzleSize - 16);
  const maxY = Math.max(SLIDER_MIN_Y, height - puzzleSize - 16);
  const targetX = randomInt(SLIDER_MIN_X, maxX + 1);
  const targetY = randomInt(SLIDER_MIN_Y, maxY + 1);
  const tabs = randomTabs();
  const half = puzzleSize / 2;

  // Carve real target slot + 2 decoy slots with distinct jigsaw silhouettes
  carveRecessedSlot(bgRgb, width, puzzleSize, targetX, targetY, tabs);
  const decoys = pickDecoyPositions(
    width,
    height,
    puzzleSize,
    targetX,
    targetY,
    DECOY_COUNT,
  );
  for (const decoy of decoys) {
    carveRecessedSlot(
      bgRgb,
      width,
      puzzleSize,
      decoy.x,
      decoy.y,
      randomDistinctTabs(tabs),
    );
  }

  for (let ly = 0; ly < puzzleSize; ly += 1) {
    const by = targetY + ly;
    for (let lx = 0; lx < puzzleSize; lx += 1) {
      const bx = targetX + lx;
      const dx = lx - half;
      const dy = ly - half;

      const d = jigsawSdf(dx, dy, tabs);
      const coverage = clamp(0.5 - d, 0, 1);
      const srcIdx = (by * width + bx) * 3;
      const sr = baseRgb[srcIdx];
      const sg = baseRgb[srcIdx + 1];
      const sb = baseRgb[srcIdx + 2];

      // Render jigsaw puzzle tile (RGBA with bevel border + drop shadow)
      const pIdx = (ly * puzzleSize + lx) * 4;

      // Soft outer drop shadow
      const dShadow = jigsawSdf(dx - 1.2, dy - 1.8, tabs);
      let shadowAlpha = 0;
      if (dShadow > -0.5 && dShadow < 3.6) {
        const sNorm = clamp(1 - Math.max(dShadow, 0) / 3.6, 0, 1);
        shadowAlpha = sNorm * sNorm * 0.46;
      }

      if (coverage > 0) {
        // Subtle brightness lift so the piece stands out cleanly
        let pr = clamp(Math.round(sr * 1.07 + 8), 0, 255);
        let pg = clamp(Math.round(sg * 1.07 + 8), 0, 255);
        let pb = clamp(Math.round(sb * 1.07 + 8), 0, 255);

        // Crisp white outer bevel stroke inside the edge
        if (d > -2.0) {
          const strokeStrength = smoothstep(-2.0, -0.3, d);
          // Slightly stronger highlight on top-left edge for 3D feel
          const lightBias = dx + dy < 0 ? 0.92 : 0.72;
          const strokeAlpha = strokeStrength * lightBias;
          pr = Math.round(lerp(pr, 255, strokeAlpha));
          pg = Math.round(lerp(pg, 255, strokeAlpha));
          pb = Math.round(lerp(pb, 255, strokeAlpha));
        }

        // Composite piece pixel over drop shadow
        const outAlpha = coverage + shadowAlpha * (1 - coverage);
        if (outAlpha > 0) {
          const shadowR = 10;
          const shadowG = 16;
          const shadowB = 30;
          puzzleRgba[pIdx] = Math.round(
            (pr * coverage + shadowR * shadowAlpha * (1 - coverage)) / outAlpha,
          );
          puzzleRgba[pIdx + 1] = Math.round(
            (pg * coverage + shadowG * shadowAlpha * (1 - coverage)) / outAlpha,
          );
          puzzleRgba[pIdx + 2] = Math.round(
            (pb * coverage + shadowB * shadowAlpha * (1 - coverage)) / outAlpha,
          );
          puzzleRgba[pIdx + 3] = Math.round(clamp(outAlpha, 0, 1) * 255);
        }
      } else if (shadowAlpha > 0) {
        puzzleRgba[pIdx] = 10;
        puzzleRgba[pIdx + 1] = 16;
        puzzleRgba[pIdx + 2] = 30;
        puzzleRgba[pIdx + 3] = Math.round(shadowAlpha * 255);
      }
    }
  }

  const bgPng = encodePng(width, height, bgRgb, 3);
  const puzzlePng = encodePng(puzzleSize, puzzleSize, puzzleRgba, 4);

  return {
    backgroundImage: `data:image/png;base64,${bgPng.toString('base64')}`,
    puzzleImage: `data:image/png;base64,${puzzlePng.toString('base64')}`,
    width,
    height,
    puzzleSize,
    x: targetX,
    y: targetY,
  };
}
