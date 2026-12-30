import type { Facing, TileKind } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawTileSprite(kind: TileKind, variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);

  const grassStyles: Record<string, [string, string, string]> = {
    grass: ['#679458', '#527946', '#81ad69'],
    grass_lush: ['#739f58', '#5e8747', '#8db86c'],
    grass_moss: ['#4d7349', '#3d5e3c', '#638b57'],
    grass_autumn: ['#8d824b', '#756639', '#b88d4f'],
    grass_pine: ['#4d6e59', '#3a5746', '#678b6e'],
    grass_bamboo: ['#699c61', '#4f7f4c', '#8dc279'],
    grass_meadow: ['#86b652', '#709e40', '#a9d36a'],
    grass_highland: ['#7b937a', '#637862', '#9fb39a'],
    grass_sakura: ['#8cb37a', '#739962', '#a8cc93'],
  };

  if (kind in grassStyles) {
    const [base, shade, hi] = grassStyles[kind];
    px(ctx, 0, 0, 16, 16, base);

    const seed = (variant + 1) * 31 + kind.length * 7;
    for (let i = 0; i < 8; i++) {
      const x = (seed * (i + 3) * 17) % 14;
      const y = (seed * (i + 5) * 11) % 14;
      px(ctx, x, y, 2, 1, i % 3 === 0 ? hi : shade);
    }
    if (kind === 'grass_autumn') {
      // Scattered fallen red/amber maple leaves
      px(ctx, (variant * 5 + 3) % 13, (variant * 4 + 6) % 13, 2, 1, '#b84c32');
      px(ctx, (variant * 7 + 9) % 13, (variant * 3 + 11) % 13, 2, 1, '#d98f38');
    } else if (kind === 'grass_bamboo') {
      // Subtle fallen pale bamboo leaf blades
      px(ctx, (variant * 4 + 2) % 12, (variant * 6 + 5) % 13, 3, 1, '#a6bf75');
    } else if (kind === 'grass_meadow') {
      // Wild meadow daisies & warm sunlit blades
      px(ctx, (variant * 6 + 2) % 14, (variant * 5 + 4) % 14, 1, 1, '#fff8c9');
      px(ctx, (variant * 3 + 10) % 14, (variant * 7 + 8) % 14, 1, 1, '#ffe484');
    } else if (kind === 'grass_highland') {
      // Crisp stone pebbles on windswept highland grass
      px(ctx, (variant * 5 + 4) % 13, (variant * 3 + 7) % 13, 2, 1, '#94a3b8');
      px(ctx, (variant * 7 + 1) % 13, (variant * 4 + 12) % 13, 2, 1, '#64748b');
    } else if (kind === 'grass_sakura') {
      // Drifting pink cherry blossom petals!
      px(ctx, (variant * 4 + 3) % 13, (variant * 5 + 5) % 13, 2, 1, '#f9a8d4');
      px(ctx, (variant * 7 + 8) % 13, (variant * 3 + 10) % 13, 1, 1, '#fce7f3');
      px(ctx, (variant * 6 + 11) % 13, (variant * 2 + 2) % 13, 1, 1, '#f472b6');
    }
    return c;
  }

  if (kind === 'world_border') {
    px(ctx, 0, 0, 16, 16, '#1e2724');
    px(ctx, 0, 0, 16, 4, '#2a3632');
    px(ctx, 2, 6, 4, 3, '#141c19');
    px(ctx, 9, 9, 5, 3, '#161f1c');
    px(ctx, 4, 2, 3, 2, '#3a4a44');
    px(ctx, 11, 5, 2, 2, '#2f3e38');
    return c;
  }

  if (kind === 'dirt') {
    px(ctx, 0, 0, 16, 16, '#9a7e5c');
    px(ctx, 2, 3, 2, 1, '#856b4c');
    px(ctx, 10, 8, 2, 1, '#aa8e6b');
    px(ctx, 6, 12, 2, 2, '#856b4c');
    px(ctx, 12, 2, 1, 1, '#b69c79');
    return c;
  }

  if (kind === 'sand') {
    px(ctx, 0, 0, 16, 16, '#c7b587');
    px(ctx, 3, 2, 2, 1, '#b6a374');
    px(ctx, 9, 6, 2, 1, '#d7c69a');
    px(ctx, 4, 11, 2, 1, '#b09c6d');
    px(ctx, 12, 13, 2, 1, '#d7c69a');
    return c;
  }

  if (kind === 'pebble') {
    px(ctx, 0, 0, 16, 16, '#9f9883');
    px(ctx, 2, 3, 3, 2, '#7d7868');
    px(ctx, 3, 3, 2, 1, '#b8b19c');
    px(ctx, 10, 5, 2, 2, '#716c5c');
    px(ctx, 6, 10, 3, 2, '#8a8472');
    px(ctx, 7, 10, 2, 1, '#bcb5a2');
    px(ctx, 12, 12, 2, 2, '#746f61');
    return c;
  }

  if (kind === 'dock') {
    px(ctx, 0, 0, 16, 16, '#2f5e61');
    for (let i = 0; i < 4; i++) {
      const y = i * 4;
      px(ctx, 0, y, 16, 3, i % 2 === 0 ? '#9c7349' : '#8f6841');
      px(ctx, 0, y, 16, 1, '#b48a5d');
      px(ctx, 1, y + 1, 1, 1, '#4c3824');
      px(ctx, 14, y + 1, 1, 1, '#4c3824');
    }
    return c;
  }

  if (kind === 'cave_wall') {
    px(ctx, 0, 0, 16, 16, '#1f1e26');
    px(ctx, 1, 1, 14, 14, '#2c2b36');
    px(ctx, 2, 2, 6, 5, '#3b3947');
    px(ctx, 9, 8, 5, 5, '#252430');
    px(ctx, 3, 10, 4, 2, '#18171f');
    px(ctx, 10, 2, 3, 2, '#444152');
    return c;
  }

  if (kind === 'cave_floor') {
    px(ctx, 0, 0, 16, 16, '#43414d');
    px(ctx, (variant * 5 + 2) % 13, (variant * 3 + 4) % 13, 3, 2, '#373540');
    px(ctx, (variant * 7 + 8) % 13, (variant * 4 + 9) % 13, 2, 2, '#54515e');
    px(ctx, (variant * 3 + 11) % 14, (variant * 5 + 2) % 14, 2, 1, '#5e5b69');
    return c;
  }

  if (kind === 'cave_moss') {
    px(ctx, 0, 0, 16, 16, '#39464a');
    px(ctx, (variant * 4 + 1) % 12, (variant * 6 + 3) % 12, 4, 2, '#2d5c57');
    px(ctx, (variant * 7 + 6) % 13, (variant * 3 + 9) % 13, 3, 2, '#468a7f');
    px(ctx, (variant * 5 + 10) % 14, (variant * 5 + 5) % 14, 1, 1, '#7cf0de');
    return c;
  }

  if (kind === 'city_stone') {
    px(ctx, 0, 0, 16, 16, '#8f897e');
    px(ctx, 0, 0, 7, 7, '#a39d90');
    px(ctx, 8, 0, 8, 7, '#999285');
    px(ctx, 0, 8, 8, 8, '#968f82');
    px(ctx, 9, 8, 7, 8, '#aba598');
    px(ctx, 1, 1, 5, 1, '#bdb7aa');
    px(ctx, 10, 9, 5, 1, '#c2bcb0');
    return c;
  }

  if (kind === 'city_plaza') {
    px(ctx, 0, 0, 16, 16, '#c4b89f');
    px(ctx, 1, 1, 14, 14, '#d4c9b2');
    px(ctx, 0, 7, 16, 1, '#b5a88f');
    px(ctx, 7, 0, 1, 16, '#b5a88f');
    px(ctx, 2, 2, 3, 2, '#e3dac8');
    px(ctx, 10, 10, 3, 2, '#e3dac8');
    return c;
  }

  if (kind === 'city_road') {
    px(ctx, 0, 0, 16, 16, '#7a7366');
    px(ctx, 1, 2, 6, 4, '#8d8678');
    px(ctx, 9, 8, 6, 5, '#8a8375');
    px(ctx, 2, 10, 5, 4, '#6e685c');
    px(ctx, 10, 2, 4, 4, '#9c9587');
    return c;
  }

  if (kind === 'rad_soil') {
    px(ctx, 0, 0, 16, 16, '#434a3c');
    px(ctx, (variant * 5 + 2) % 13, (variant * 3 + 4) % 13, 3, 2, '#343b2e');
    px(ctx, (variant * 7 + 8) % 13, (variant * 4 + 9) % 13, 2, 2, '#5a6648');
    if (variant === 0) px(ctx, 10, 4, 2, 1, '#75d450');
    return c;
  }

  if (kind === 'rad_ash') {
    px(ctx, 0, 0, 16, 16, '#363638');
    px(ctx, (variant * 4 + 1) % 12, (variant * 6 + 3) % 12, 3, 2, '#29292b');
    px(ctx, (variant * 5 + 9) % 13, (variant * 3 + 7) % 13, 2, 2, '#4a4a4e');
    return c;
  }

  // Water tiles (including mystical emerald-teal hidden canopy pool, cave lakes, ocean & glowing radiation lakes!)
  const waterColors: Record<string, [string, string, string]> = {
    pond_shallow: ['#4d9c93', '#3e8b84', '#6ab5ab'],
    pond_mid: ['#32787a', '#296669', '#499293'],
    pond_deep: ['#1f4f59', '#194049', '#2b6671'],
    pond_hidden: ['#1d5c57', '#154743', '#49a89a'],
    stream_shallow: ['#5ba9a6', '#469191', '#82c5c2'],
    stream_deep: ['#37848b', '#2b6f77', '#5aa5ac'],
    cave_water: ['#224157', '#183042', '#396985'],
    cave_deep_water: ['#162c42', '#0f2033', '#284d70'],
    cave_crystal_water: ['#1e6e7d', '#145161', '#5ce6e6'],
    ocean_shallow: ['#2e85ab', '#246f91', '#57b5db'],
    ocean_mid: ['#1d628c', '#154e73', '#398db8'],
    ocean_deep: ['#123c63', '#0b2b4a', '#235a8a'],
    rad_water_low: ['#3c7a36', '#2e6129', '#75e858'],
    rad_water_high: ['#4a8a29', '#326319', '#a6ff45'],
    rad_water_core: ['#3f2e61', '#281d42', '#8dff3b'],
  };
  const [base, dark, hi] = waterColors[kind] ?? ['#32787a', '#296669', '#499293'];
  px(ctx, 0, 0, 16, 16, base);
  px(ctx, (variant * 5 + 2) % 12, (variant * 3 + 4) % 12, 4, 1, dark);
  px(ctx, (variant * 7 + 8) % 11, (variant * 6 + 9) % 12, 3, 1, hi);
  return c;
}

type TreeStyle = 'banyan' | 'oak' | 'willow' | 'pine' | 'bamboo' | 'maple';

function drawAncientCanopy(variant: number, style: TreeStyle): HTMLCanvasElement {
  if (style === 'pine') {
    const [c, ctx] = makeCanvas(44, 52);
    const tiers = [
      { y: 26, w: 36, h: 13, col: '#1f3f2f', hi: '#315b43' },
      { y: 16, w: 28, h: 12, col: '#274d38', hi: '#3f7051' },
      { y: 8, w: 20, h: 11, col: '#315e43', hi: '#4f855f' },
      { y: 2, w: 12, h: 8, col: '#3f7351', hi: '#68a073' },
    ];
    for (const t of tiers) {
      px(ctx, 22 - t.w / 2, t.y, t.w, t.h, '#13261c');
      px(ctx, 22 - t.w / 2 + 1, t.y + 1, t.w - 2, t.h - 2, t.col);
      px(ctx, 22 - t.w / 2 + 2, t.y + 1, t.w - 7, 3, t.hi);
    }
    return c;
  }

  const size = style === 'banyan' ? 116 : style === 'maple' ? 98 : style === 'bamboo' ? 80 : 92;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  const paletteMap: Record<Exclude<TreeStyle, 'pine'>, string[][]> = {
    banyan: [
      ['#1a3323', '#274c31', '#3b6d41', '#5c9150', '#84b362'],
      ['#1d3626', '#2b5134', '#407343', '#619652', '#89b865'],
      ['#1b3024', '#294a33', '#3c6a43', '#5a8e54', '#7faf67'],
    ],
    willow: [
      ['#243d2c', '#365b3c', '#53814f', '#78a561', '#a0c478'],
      ['#233b2b', '#33583b', '#4d7a4c', '#719f5e', '#98bd73'],
      ['#28402d', '#3a603e', '#588652', '#7daa64', '#a5c87c'],
    ],
    oak: [
      ['#1f3725', '#305434', '#487645', '#6b9a54', '#92bc68'],
      ['#243822', '#3a5730', '#587b3e', '#7fa151', '#a6c069'],
      ['#263726', '#365136', '#4d7244', '#719756', '#98ba6d'],
    ],
    bamboo: [
      ['#23402c', '#366341', '#4f8c56', '#74b56a', '#a1d484'],
      ['#26452e', '#3c6e46', '#58995b', '#7fc070', '#addb8e'],
      ['#203b2a', '#31593c', '#4a8050', '#6ca864', '#98c97e'],
    ],
    maple: [
      ['#4c1d18', '#782a20', '#ab422a', '#d66c36', '#f0a642'],
      ['#522618', '#803d1f', '#b55e28', '#de8a33', '#f5bf56'],
      ['#471a1c', '#702725', '#9e3e2f', '#c9653c', '#e69850'],
    ],
  };

  const pals = paletteMap[style];
  const pal = pals[variant % pals.length];

  const drawBlob = (bx: number, by: number, rx: number, ry: number, col: string) => {
    const x0 = Math.floor(bx - rx);
    const x1 = Math.ceil(bx + rx);
    const y0 = Math.floor(by - ry);
    const y1 = Math.ceil(by + ry);
    ctx.fillStyle = col;
    for (let y = y0; y <= y1; y += 2) {
      for (let x = x0; x <= x1; x += 2) {
        const dx = (x - bx) / rx;
        const dy = (y - by) / ry;
        if (dx * dx + dy * dy <= 1.0) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  };

  const lobes = [
    [0, 0, size * 0.35, size * 0.31],
    [-size * 0.22, size * 0.04, size * 0.22, size * 0.2],
    [size * 0.23, size * 0.03, size * 0.21, size * 0.19],
    [-size * 0.1, -size * 0.21, size * 0.23, size * 0.18],
    [size * 0.14, -size * 0.18, size * 0.2, size * 0.17],
    [-size * 0.14, size * 0.18, size * 0.2, size * 0.17],
    [size * 0.13, size * 0.19, size * 0.2, size * 0.16],
  ];

  for (const [ox, oy, rx, ry] of lobes) {
    drawBlob(cx + ox, cy + oy + 2, rx + 2, ry + 2, pal[0]);
  }
  for (const [ox, oy, rx, ry] of lobes) {
    drawBlob(cx + ox, cy + oy, rx, ry, pal[1]);
  }
  for (const [ox, oy, rx, ry] of lobes) {
    drawBlob(cx + ox - 2, cy + oy - 3, rx * 0.86, ry * 0.82, pal[2]);
  }
  for (let i = 0; i < lobes.length; i++) {
    const [ox, oy, rx, ry] = lobes[i];
    drawBlob(cx + ox - 5, cy + oy - 6, rx * 0.62, ry * 0.56, pal[3]);
    if (i < 4) {
      drawBlob(cx + ox - 7, cy + oy - 8, rx * 0.34, ry * 0.3, pal[4]);
    }
  }

  if (style === 'willow' || style === 'banyan') {
    for (let i = 0; i < (style === 'willow' ? 11 : 7); i++) {
      const vx = Math.floor(cx - size * 0.32 + i * ((size * 0.64) / (style === 'willow' ? 10 : 6)));
      const vy = Math.floor(cy + size * 0.16 + ((i * 7) % 8));
      const vh = style === 'willow' ? 16 + ((i * 11) % 14) : 10 + ((i * 5) % 8);
      px(ctx, vx, vy, 2, vh, style === 'willow' ? pal[2] : '#5a432d');
      if (style === 'willow') {
        px(ctx, vx, vy + Math.floor(vh * 0.55), 2, Math.floor(vh * 0.35), pal[3]);
      }
    }
  }

  return c;
}

function drawTrunk(style: TreeStyle): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 32);
  if (style === 'bamboo') {
    // Graceful cluster of jointed green bamboo stalks
    px(ctx, 7, 24, 18, 5, 'rgba(18, 28, 20, 0.3)');
    [9, 14, 19].forEach((bx, idx) => {
      const h = idx === 1 ? 22 : 18;
      const y = 27 - h;
      px(ctx, bx, y, 4, h, '#274d33');
      px(ctx, bx + 1, y, 2, h, '#69a667');
      for (let ny = y + 4; ny < 26; ny += 5) {
        px(ctx, bx, ny, 4, 1, '#315938');
      }
    });
    return c;
  }
  if (style === 'banyan') {
    px(ctx, 4, 24, 24, 6, 'rgba(18, 28, 20, 0.38)');
    px(ctx, 7, 16, 18, 12, '#4a3525');
    px(ctx, 5, 22, 6, 6, '#3d2c1e');
    px(ctx, 21, 22, 6, 6, '#3d2c1e');
    px(ctx, 9, 10, 14, 16, '#5c432f');
    px(ctx, 11, 10, 4, 14, '#72553c');
    px(ctx, 15, 22, 3, 5, '#3b5e39');
    return c;
  }
  if (style === 'pine') {
    px(ctx, 11, 24, 10, 5, 'rgba(18, 28, 20, 0.32)');
    px(ctx, 13, 14, 6, 13, '#4c3624');
    px(ctx, 14, 14, 2, 11, '#664a32');
    return c;
  }
  const barkDark = style === 'maple' ? '#473026' : '#543c29';
  const barkHi = style === 'maple' ? '#6b493b' : '#6f5138';
  px(ctx, 7, 23, 18, 6, 'rgba(18, 28, 20, 0.35)');
  px(ctx, 10, 12, 12, 15, barkDark);
  px(ctx, 12, 12, 3, 13, barkHi);
  px(ctx, 9, 22, 4, 5, '#3b291d');
  px(ctx, 19, 22, 4, 5, '#3b291d');
  return c;
}

function drawAnglerSprite(facing: Facing, stepFrame: number, outfitIdx: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 24);
  const hats = ['#d6b370', '#c97b4b', '#6c9db0', '#9b7eb3'];
  const tunics = ['#3a6e59', '#9a4f3f', '#3c638c', '#6e5285'];
  const hat = hats[outfitIdx % hats.length];
  const tunic = tunics[outfitIdx % tunics.length];

  px(ctx, 5, 20, 10, 3, 'rgba(15, 24, 18, 0.35)');

  const leftY = stepFrame === 1 ? 16 : 17;
  const rightY = stepFrame === 2 ? 16 : 17;
  px(ctx, 6, leftY, 3, 4, '#2e2a27');
  px(ctx, 11, rightY, 3, 4, '#2e2a27');

  px(ctx, 5, 11, 10, 7, '#1d211c');
  px(ctx, 6, 12, 8, 5, tunic);
  if (facing === 'down') {
    px(ctx, 6, 12, 2, 5, '#8c6239');
  } else if (facing === 'up') {
    px(ctx, 6, 12, 8, 4, '#6e4c2d');
  }

  px(ctx, 6, 5, 8, 7, '#1d211c');
  px(ctx, 7, 6, 6, 5, '#f1c7a0');
  if (facing === 'down') {
    px(ctx, 8, 8, 1, 2, '#1f241d');
    px(ctx, 11, 8, 1, 2, '#1f241d');
  } else if (facing === 'left') {
    px(ctx, 7, 8, 1, 2, '#1f241d');
  } else if (facing === 'right') {
    px(ctx, 12, 8, 1, 2, '#1f241d');
  } else {
    px(ctx, 7, 6, 6, 5, '#3b2d22');
  }

  px(ctx, 3, 4, 14, 3, '#1d211c');
  px(ctx, 4, 4, 12, 2, hat);
  px(ctx, 6, 2, 8, 2, hat);
  px(ctx, 8, 1, 4, 1, '#ebd29b');
  px(ctx, 6, 4, 8, 1, '#9e4736');

  return c;
}

function drawSmallProp(kind: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 20);
  if (kind === 'lily_pad' || kind === 'lotus') {
    px(ctx, 4, 7, 12, 8, '#265c40');
    px(ctx, 5, 8, 10, 6, '#3e8e5c');
    px(ctx, 6, 9, 4, 2, '#5cb577');
    px(ctx, 10, 7, 2, 4, '#2d7577');
    if (kind === 'lotus') {
      px(ctx, 7, 6, 6, 5, '#e89bb0');
      px(ctx, 8, 5, 4, 3, '#f6cad6');
      px(ctx, 9, 7, 2, 1, '#f0c954');
    }
    return c;
  }
  if (kind === 'reed') {
    px(ctx, 6, 6, 1, 12, '#3d693c');
    px(ctx, 10, 4, 1, 14, '#4c7e47');
    px(ctx, 13, 8, 1, 10, '#365f35');
    px(ctx, 9, 3, 3, 4, '#6b4528');
    px(ctx, 13, 7, 2, 3, '#5d3b22');
    return c;
  }
  if (kind === 'rock') {
    px(ctx, 4, 11, 12, 5, 'rgba(15, 24, 18, 0.25)');
    px(ctx, 4, 8, 12, 7, '#4d524c');
    px(ctx, 5, 7, 10, 7, '#7c8178');
    px(ctx, 6, 7, 6, 3, '#9ea398');
    return c;
  }
  if (kind === 'fern') {
    px(ctx, 9, 10, 2, 6, '#335c36');
    px(ctx, 4, 10, 6, 2, '#4a8347');
    px(ctx, 10, 10, 6, 2, '#4a8347');
    px(ctx, 6, 7, 4, 2, '#6ba45e');
    px(ctx, 10, 7, 4, 2, '#6ba45e');
    return c;
  }
  if (kind === 'flower_gold' || kind === 'flower_white') {
    const petal = kind === 'flower_gold' ? '#edc453' : '#f2ede1';
    px(ctx, 6, 11, 1, 4, '#3d693c');
    px(ctx, 13, 10, 1, 5, '#3d693c');
    px(ctx, 5, 9, 3, 3, petal);
    px(ctx, 6, 10, 1, 1, '#c47b2b');
    px(ctx, 12, 8, 3, 3, petal);
    px(ctx, 13, 9, 1, 1, '#c47b2b');
    return c;
  }
  if (kind === 'stepping_stone') {
    px(ctx, 3, 6, 14, 9, '#4c6d6e');
    px(ctx, 4, 7, 12, 7, '#898e82');
    px(ctx, 5, 7, 8, 3, '#b2b6a8');
    return c;
  }
  if (kind === 'lantern' || kind === 'cave_lantern') {
    px(ctx, 6, 15, 8, 3, 'rgba(15, 24, 18, 0.35)');
    px(ctx, 9, 7, 2, 10, '#4f3825');
    px(ctx, 6, 4, 8, 5, '#2f2218');
    px(ctx, 7, 5, 6, 3, kind === 'cave_lantern' ? '#ffda78' : '#f2c15b');
    px(ctx, 5, 3, 10, 2, '#403024');
    return c;
  }
  if (kind === 'crystal_cluster') {
    px(ctx, 4, 13, 12, 4, 'rgba(20, 180, 185, 0.25)');
    px(ctx, 5, 9, 4, 6, '#2b8a99');
    px(ctx, 6, 7, 2, 6, '#69f0e8');
    px(ctx, 9, 6, 5, 9, '#62479e');
    px(ctx, 10, 4, 3, 8, '#b58cf5');
    px(ctx, 11, 5, 1, 4, '#f0e6ff');
    px(ctx, 13, 10, 3, 5, '#39adb5');
    return c;
  }
  if (kind === 'glow_mushroom') {
    px(ctx, 7, 11, 2, 5, '#a8ccc4');
    px(ctx, 12, 12, 1, 4, '#92b8b0');
    px(ctx, 5, 8, 6, 4, '#246e73');
    px(ctx, 6, 7, 4, 3, '#5ce6d8');
    px(ctx, 10, 10, 5, 3, '#6b3e96');
    px(ctx, 11, 9, 3, 2, '#c88cf5');
    return c;
  }
  if (kind === 'stalagmite') {
    px(ctx, 4, 14, 12, 3, 'rgba(10, 10, 16, 0.35)');
    px(ctx, 5, 10, 10, 6, '#2c2a36');
    px(ctx, 6, 7, 8, 7, '#454352');
    px(ctx, 8, 4, 4, 5, '#595666');
    px(ctx, 9, 3, 2, 3, '#757182');
    return c;
  }
  if (kind === 'cave_entrance') {
    const [big, bc] = makeCanvas(40, 32);
    // Outer mossy limestone cliff arch
    px(bc, 2, 6, 36, 24, '#1b1d21');
    px(bc, 4, 4, 32, 24, '#45474f');
    px(bc, 6, 2, 28, 8, '#5a5e66');
    // Moss drapes along top of archway
    px(bc, 5, 2, 10, 4, '#3e6e48');
    px(bc, 16, 3, 8, 3, '#4f8554');
    px(bc, 26, 2, 9, 4, '#366141');
    px(bc, 8, 5, 3, 4, '#518756');
    px(bc, 29, 5, 2, 5, '#43754a');
    // Dark inviting cavern opening + subtle glowing cyan crystal hint inside!
    px(bc, 11, 10, 18, 20, '#101017');
    px(bc, 13, 8, 14, 4, '#101017');
    px(bc, 15, 22, 3, 3, '#3dc9c0');
    px(bc, 22, 20, 2, 4, '#8865d4');
    // Stone steps leading in
    px(bc, 10, 28, 20, 3, '#6b6d73');
    px(bc, 12, 26, 16, 2, '#53555c');
    return big;
  }
  if (kind === 'cave_exit') {
    const [big, bc] = makeCanvas(34, 30);
    // Stone arch bathed in bright daylight from above!
    px(bc, 2, 4, 30, 24, '#24232e');
    px(bc, 4, 2, 26, 24, '#4c4a57');
    px(bc, 9, 8, 16, 18, '#bfe8d8');
    px(bc, 11, 6, 12, 4, '#e8faef');
    px(bc, 10, 14, 14, 12, '#78ba9b');
    // Wooden ladder rungs leading up to the forest
    px(bc, 13, 10, 2, 16, '#6e492a');
    px(bc, 19, 10, 2, 16, '#6e492a');
    px(bc, 13, 13, 8, 2, '#9c6e44');
    px(bc, 13, 17, 8, 2, '#9c6e44');
    px(bc, 13, 21, 8, 2, '#9c6e44');
    return big;
  }
  if (kind === 'city_shop' || kind === 'city_inn' || kind === 'city_market' || kind === 'city_arena' || kind === 'city_pavilion') {
    const [big, bc] = makeCanvas(44, 42);
    const roofColors: Record<string, [string, string, string]> = {
      city_shop: ['#2d6a4f', '#1e4a37', '#52b788'],
      city_inn: ['#b85037', '#823422', '#e8825d'],
      city_market: ['#c98c2c', '#916117', '#f5c45d'],
      city_arena: ['#703875', '#4b214f', '#c772cf'],
      city_pavilion: ['#265c85', '#173e5c', '#5cb4f2'],
    };
    const [rMain, rDark, rHi] = roofColors[kind];
    // Shadow
    px(bc, 3, 35, 38, 6, 'rgba(20, 18, 15, 0.32)');
    // Timber wall base
    px(bc, 6, 18, 32, 20, '#e8dcc5');
    px(bc, 6, 18, 4, 20, '#6e4e32');
    px(bc, 34, 18, 4, 20, '#6e4e32');
    px(bc, 6, 33, 32, 5, '#8c7d65');
    // Warm glowing doorway & windows
    px(bc, 18, 25, 8, 13, '#5c3c24');
    px(bc, 19, 26, 6, 12, '#3b2414');
    px(bc, 11, 23, 5, 5, '#ffd778');
    px(bc, 28, 23, 5, 5, '#ffd778');
    // Curved Asian-inspired tiled roof
    px(bc, 2, 14, 40, 7, rDark);
    px(bc, 4, 9, 36, 9, rMain);
    px(bc, 8, 4, 28, 6, rMain);
    px(bc, 12, 2, 20, 4, rHi);
    px(bc, 2, 12, 4, 3, rHi);
    px(bc, 38, 12, 4, 3, rHi);
    // Hanging lanterns
    px(bc, 14, 20, 3, 4, '#ffcf5c');
    px(bc, 27, 20, 3, 4, '#ffcf5c');
    return big;
  }
  if (kind === 'city_arch') {
    const [big, bc] = makeCanvas(40, 34);
    px(bc, 4, 10, 4, 22, '#7a2c22');
    px(bc, 32, 10, 4, 22, '#7a2c22');
    px(bc, 2, 4, 36, 7, '#a33b2e');
    px(bc, 4, 2, 32, 4, '#d9a441');
    px(bc, 10, 9, 20, 5, '#2b2622');
    px(bc, 12, 10, 16, 3, '#f2d388');
    return big;
  }
  if (kind === 'city_barrel') {
    px(ctx, 5, 6, 10, 10, '#6e4a2b');
    px(ctx, 6, 5, 8, 3, '#8f633c');
    px(ctx, 5, 9, 10, 1, '#3b3733');
    px(ctx, 5, 13, 10, 1, '#3b3733');
    return c;
  }
  if (kind === 'rad_crystal') {
    px(ctx, 4, 13, 12, 4, 'rgba(110, 255, 66, 0.3)');
    px(ctx, 5, 7, 5, 8, '#3da828');
    px(ctx, 6, 5, 3, 7, '#9aff54');
    px(ctx, 10, 8, 4, 7, '#642c8f');
    px(ctx, 11, 6, 2, 6, '#d870ff');
    return c;
  }
  if (kind === 'rad_sign') {
    px(ctx, 9, 9, 2, 8, '#4a4a4a');
    px(ctx, 5, 3, 10, 7, '#d9c42b');
    px(ctx, 6, 4, 8, 5, '#f5e042');
    px(ctx, 8, 5, 4, 3, '#222222');
    return c;
  }
  if (kind === 'buoy') {
    px(ctx, 5, 12, 10, 3, 'rgba(200, 240, 255, 0.35)');
    px(ctx, 7, 5, 6, 8, '#c94036');
    px(ctx, 7, 8, 6, 2, '#f5f5f5');
    px(ctx, 9, 2, 2, 4, '#ffd766');
    return c;
  }
  return c;
}

function drawBoatSprite(level: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 22);
  // Water foam shadow
  px(ctx, 2, 16, 28, 4, 'rgba(200, 240, 255, 0.32)');
  if (level <= 1) {
    // Wooden rowboat (Thuyền Nan)
    px(ctx, 4, 10, 24, 7, '#6e4726');
    px(ctx, 2, 11, 28, 4, '#8f6036');
    px(ctx, 5, 12, 22, 3, '#b88552');
    px(ctx, 12, 12, 3, 4, '#59371c');
    return c;
  }
  if (level === 2) {
    // Sailboat (Thuyền Buồm Gió Nam)
    px(ctx, 3, 12, 26, 6, '#5e3a1f');
    px(ctx, 1, 13, 30, 3, '#8c5a32');
    px(ctx, 6, 13, 20, 3, '#b57e4c');
    px(ctx, 15, 2, 2, 11, '#4f321c');
    px(ctx, 17, 2, 9, 8, '#f7f1e1');
    px(ctx, 18, 4, 6, 4, '#e3d5b8');
    px(ctx, 14, 1, 4, 2, '#c94a34');
    return c;
  }
  // Grand Ocean Ship (Tàu Viễn Dương Cổ Ngư)
  px(ctx, 1, 12, 30, 7, '#382a24');
  px(ctx, 0, 11, 32, 4, '#5c4232');
  px(ctx, 3, 12, 26, 3, '#8f6642');
  px(ctx, 4, 14, 24, 1, '#e3b84d');
  px(ctx, 11, 1, 2, 11, '#422c1d');
  px(ctx, 20, 3, 2, 9, '#422c1d');
  px(ctx, 13, 2, 6, 8, '#fcf6e8');
  px(ctx, 22, 4, 6, 6, '#f2e8cf');
  px(ctx, 10, 0, 5, 2, '#d94c38');
  px(ctx, 26, 10, 3, 3, '#ffd766');
  return c;
}

export interface SpriteAtlas {
  tiles: Map<string, HTMLCanvasElement>;
  canopies: Map<string, HTMLCanvasElement>;
  trunks: Map<string, HTMLCanvasElement>;
  props: Map<string, HTMLCanvasElement>;
  anglers: Map<string, HTMLCanvasElement>;
  boats: Map<number, HTMLCanvasElement>;
}

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const tiles = new Map<string, HTMLCanvasElement>();
  const tileKinds: TileKind[] = [
    'grass',
    'grass_lush',
    'grass_moss',
    'grass_autumn',
    'grass_pine',
    'grass_bamboo',
    'grass_meadow',
    'grass_highland',
    'grass_sakura',
    'world_border',
    'dirt',
    'sand',
    'pebble',
    'pond_shallow',
    'pond_mid',
    'pond_deep',
    'pond_hidden',
    'stream_shallow',
    'stream_deep',
    'dock',
    'cave_wall',
    'cave_floor',
    'cave_moss',
    'cave_water',
    'cave_deep_water',
    'cave_crystal_water',
    'city_stone',
    'city_plaza',
    'city_road',
    'ocean_shallow',
    'ocean_mid',
    'ocean_deep',
    'rad_soil',
    'rad_ash',
    'rad_water_low',
    'rad_water_high',
    'rad_water_core',
  ];
  for (const kind of tileKinds) {
    for (let v = 0; v < 3; v++) {
      tiles.set(`${kind}_${v}`, drawTileSprite(kind, v));
    }
  }

  const canopies = new Map<string, HTMLCanvasElement>();
  const trunks = new Map<string, HTMLCanvasElement>();
  (['banyan', 'oak', 'willow', 'pine', 'bamboo', 'maple'] as const).forEach((style) => {
    trunks.set(style, drawTrunk(style));
    for (let v = 0; v < 3; v++) {
      canopies.set(`${style}_${v}`, drawAncientCanopy(v, style));
    }
  });

  const props = new Map<string, HTMLCanvasElement>();
  [
    'lily_pad',
    'lotus',
    'reed',
    'rock',
    'fern',
    'flower_gold',
    'flower_white',
    'stepping_stone',
    'lantern',
    'cave_lantern',
    'crystal_cluster',
    'glow_mushroom',
    'stalagmite',
    'cave_entrance',
    'cave_exit',
    'city_shop',
    'city_inn',
    'city_market',
    'city_arena',
    'city_pavilion',
    'city_arch',
    'city_barrel',
    'rad_crystal',
    'rad_sign',
    'buoy',
  ].forEach((k) => props.set(k, drawSmallProp(k)));

  const anglers = new Map<string, HTMLCanvasElement>();
  const dirs: Facing[] = ['up', 'down', 'left', 'right'];
  for (let outfit = 0; outfit < 4; outfit++) {
    for (const d of dirs) {
      for (let f = 0; f < 3; f++) {
        anglers.set(`${outfit}_${d}_${f}`, drawAnglerSprite(d, f, outfit));
      }
    }
  }

  const boats = new Map<number, HTMLCanvasElement>();
  for (let lv = 1; lv <= 3; lv++) {
    boats.set(lv, drawBoatSprite(lv));
  }

  cachedAtlas = { tiles, canopies, trunks, props, anglers, boats };
  return cachedAtlas;
}
