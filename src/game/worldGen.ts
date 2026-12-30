import { fbm2D, hash2D, hashSeed, sanitizeSeed, streamValley2D } from './rng';
import { BIOME_LABELS } from './fishCatalog';
import type {
  BiomeKind,
  HabitatKind,
  PondFeature,
  PropKind,
  TileData,
  TileKind,
  WorldChunk,
  WorldProp,
} from './types';

export const CHUNK_SIZE = 16;
export const TILE_PX = 16;
export const POND_CELL_SIZE = 72; // Spacious macro grid -> ponds feel special!
export const CAVE_CELL_SIZE = 88; // Cave entrance spacing across the world
export const RAD_CELL_SIZE = 148; // Natural Radiation ecosystems scattered infinitely across the map
export const TREE_CELL_SIZE = 5.2; // Forest canopy spacing

export const SPAWN_POINT = { x: 6.5, y: 14.5 };

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export function isOceanTile(kind: TileKind): boolean {
  return kind === 'ocean_shallow' || kind === 'ocean_mid' || kind === 'ocean_deep';
}

export function isRadiationWaterTile(kind: TileKind): boolean {
  return kind === 'rad_water_low' || kind === 'rad_water_high' || kind === 'rad_water_core';
}

export function isWaterTile(kind: TileKind): boolean {
  return (
    kind === 'pond_shallow' ||
    kind === 'pond_mid' ||
    kind === 'pond_deep' ||
    kind === 'pond_hidden' ||
    kind === 'stream_shallow' ||
    kind === 'stream_deep' ||
    kind === 'cave_water' ||
    kind === 'cave_deep_water' ||
    kind === 'cave_crystal_water' ||
    isOceanTile(kind) ||
    isRadiationWaterTile(kind)
  );
}

export function isSolidTerrainTile(kind: TileKind): boolean {
  return kind === 'cave_wall' || kind === 'world_border' || isWaterTile(kind);
}

export interface CaveEntranceInfo {
  caveId: string;
  x: number;
  y: number;
  name: string;
}

interface TreeCandidate {
  x: number;
  y: number;
  kind: 'ancient_oak' | 'ancient_banyan' | 'willow' | 'pine' | 'bamboo' | 'maple';
  canopyRadius: number;
  solidRadius: number;
  scale: number;
  variant: number;
  swayOffset: number;
  isHiddenCover?: boolean;
}

export class SeededWorldGenerator {
  readonly seed: string;
  readonly seedInt: number;
  readonly spawnPoint: { x: number; y: number };
  readonly defaultFacing: 'up' | 'down' | 'left' | 'right';
  readonly signaturePondCenter: { x: number; y: number };
  readonly signatureDockSide: 'west' | 'east' | 'south' | 'north';
  readonly cityPortalPos: { x: number; y: number };
  readonly radiationZone: { cx: number; cy: number; radius: number };
  private readonly chunkCache = new Map<string, WorldChunk>();
  private readonly pondCache = new Map<string, PondFeature | null>();
  private readonly caveEntranceCache = new Map<string, CaveEntranceInfo | null>();
  private readonly maxCachedChunks = 140;

  constructor(seed: string) {
    this.seed = sanitizeSeed(seed);
    this.seedInt = hashSeed(this.seed);

    // Seed-varied default fishing spot & signature pond (different every seed!)
    const offsetX = Math.round((hash2D(3, 17, this.seedInt + 61) - 0.5) * 44);
    const offsetY = Math.round((hash2D(11, 7, this.seedInt + 73) - 0.5) * 44);
    const sidePick = Math.floor(hash2D(23, 29, this.seedInt + 89) * 4);
    const sides: Array<'west' | 'east' | 'south' | 'north'> = ['west', 'east', 'south', 'north'];
    this.signatureDockSide = sides[sidePick] ?? 'west';

    const pcx = 15.5 + offsetX;
    const pcy = 14.5 + offsetY;
    this.signaturePondCenter = { x: pcx, y: pcy };

    if (this.signatureDockSide === 'west') {
      this.spawnPoint = { x: Math.floor(pcx - 7.1) - 0.5, y: Math.floor(pcy) + 0.5 };
      this.defaultFacing = 'right';
      this.cityPortalPos = { x: this.spawnPoint.x - 4.0, y: this.spawnPoint.y + 3.0 };
    } else if (this.signatureDockSide === 'east') {
      this.spawnPoint = { x: Math.floor(pcx + 7.1) + 1.5, y: Math.floor(pcy) + 0.5 };
      this.defaultFacing = 'left';
      this.cityPortalPos = { x: this.spawnPoint.x + 4.0, y: this.spawnPoint.y + 3.0 };
    } else if (this.signatureDockSide === 'north') {
      this.spawnPoint = { x: Math.floor(pcx) + 0.5, y: Math.floor(pcy - 5.5) - 0.5 };
      this.defaultFacing = 'down';
      this.cityPortalPos = { x: this.spawnPoint.x - 4.0, y: this.spawnPoint.y - 3.5 };
    } else {
      this.spawnPoint = { x: Math.floor(pcx) + 0.5, y: Math.floor(pcy + 5.5) + 1.5 };
      this.defaultFacing = 'up';
      this.cityPortalPos = { x: this.spawnPoint.x - 4.0, y: this.spawnPoint.y + 3.5 };
    }

    // Guaranteed starter natural Radiation ecosystem near spawn so players can discover one early
    const radAngle = hash2D(41, 13, this.seedInt + 991) * Math.PI * 2;
    const radDist = 86 + hash2D(19, 53, this.seedInt + 997) * 28;
    const radCx = Math.round(pcx + Math.cos(radAngle) * radDist);
    const radCy = Math.round(pcy + Math.sin(radAngle) * radDist);
    this.radiationZone = { cx: radCx, cy: radCy, radius: 34 };
  }

  private getRadiationZoneForCell(cellX: number, cellY: number): { cx: number; cy: number; radius: number; intensity: number } | null {
    if (cellX === 0 && cellY === 0) return null; // starter zone handled explicitly
    const chance = hash2D(cellX * 13 + 7, cellY * 17 - 11, this.seedInt + 1601);
    if (chance > 0.44) return null;
    const cx = cellX * RAD_CELL_SIZE + 44 + hash2D(cellX + 5, cellY - 9, this.seedInt + 1607) * (RAD_CELL_SIZE - 88);
    const cy = cellY * RAD_CELL_SIZE + 44 + hash2D(cellX - 7, cellY + 11, this.seedInt + 1613) * (RAD_CELL_SIZE - 88);
    // Keep clear of starting clearing
    if (Math.hypot(cx - this.signaturePondCenter.x, cy - this.signaturePondCenter.y) < 62) return null;
    const radius = 28 + hash2D(cellX + 23, cellY + 31, this.seedInt + 1619) * 12;
    const distFromOrigin = Math.hypot(cx - this.signaturePondCenter.x, cy - this.signaturePondCenter.y);
    const distScale = Math.min(82, Math.floor(distFromOrigin / 14));
    const intensity = Math.max(1, Math.min(100, 3 + distScale + Math.floor(hash2D(cellX + 41, cellY - 3, this.seedInt + 1621) * 16)));
    return { cx, cy, radius, intensity };
  }

  private getClosestRadiationZone(wx: number, wy: number): { cx: number; cy: number; radius: number; intensity: number; dist: number } | null {
    const startDist = Math.hypot(wx - this.radiationZone.cx, wy - this.radiationZone.cy);
    let best: { cx: number; cy: number; radius: number; intensity: number; dist: number } | null =
      startDist < this.radiationZone.radius + 2
        ? { ...this.radiationZone, intensity: 1 + Math.floor(hash2D(Math.round(this.radiationZone.cx), Math.round(this.radiationZone.cy), this.seedInt + 1627) * 5), dist: startDist }
        : null;

    const ccx = Math.floor(wx / RAD_CELL_SIZE);
    const ccy = Math.floor(wy / RAD_CELL_SIZE);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const z = this.getRadiationZoneForCell(ccx + dx, ccy + dy);
        if (!z) continue;
        const d = Math.hypot(wx - z.cx, wy - z.cy);
        if (d < z.radius + 2 && (!best || d < best.dist)) {
          best = { ...z, dist: d };
        }
      }
    }
    return best;
  }

  getRadiationIntensityAt(wx: number, wy: number): number {
    const z = this.getClosestRadiationZone(wx, wy);
    return z ? z.intensity : 1;
  }

  getCaveEntranceAtCell(cellX: number, cellY: number): CaveEntranceInfo | null {
    const key = `${cellX},${cellY}`;
    if (this.caveEntranceCache.has(key)) {
      return this.caveEntranceCache.get(key) ?? null;
    }
    let info: CaveEntranceInfo | null = null;
    if (cellX === 0 && cellY === 0) {
      info = {
        caveId: 'cave_0_0',
        x: Math.floor(this.spawnPoint.x) - 5.5,
        y: Math.floor(this.spawnPoint.y) + 8.5,
        name: 'Hang Rừng Cổ Thụ',
      };
    } else {
      const chance = hash2D(cellX * 7 + 13, cellY * 5 - 19, this.seedInt + 1201);
      if (chance < 0.48) {
        const rx = cellX * CAVE_CELL_SIZE + 14 + hash2D(cellX + 3, cellY - 7, this.seedInt + 1217) * (CAVE_CELL_SIZE - 28);
        const ry = cellY * CAVE_CELL_SIZE + 14 + hash2D(cellX - 11, cellY + 5, this.seedInt + 1223) * (CAVE_CELL_SIZE - 28);
        const sample = this.sampleRawTile(Math.floor(rx), Math.floor(ry));
        if (!isWaterTile(sample.kind) && sample.kind !== 'dock' && sample.pondDist > 1.35) {
          const names = [
            'Hang Đá Rêu',
            'Động Pha Lê',
            'Hang Suối Ngầm',
            'Động Thạch Nhũ',
            'Mật Động Lòng Đất',
          ];
          const nIdx = Math.floor(hash2D(cellX + 29, cellY + 31, this.seedInt + 1231) * names.length);
          info = {
            caveId: `cave_${cellX}_${cellY}`,
            x: Math.floor(rx) + 0.5,
            y: Math.floor(ry) + 0.5,
            name: names[nIdx] ?? 'Hang Động Ngầm',
          };
        }
      }
    }
    this.caveEntranceCache.set(key, info);
    return info;
  }

  getNearbyCaveEntrances(wx: number, wy: number): CaveEntranceInfo[] {
    const cx = Math.floor(wx / CAVE_CELL_SIZE);
    const cy = Math.floor(wy / CAVE_CELL_SIZE);
    const out: CaveEntranceInfo[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const info = this.getCaveEntranceAtCell(cx + dx, cy + dy);
        if (info) out.push(info);
      }
    }
    return out;
  }

  getBiomeAt(wx: number, wy: number): BiomeKind {
    // Natural surface Radiation Ecosystems distributed infinitely across the world!
    const radZone = this.getClosestRadiationZone(wx, wy);
    if (radZone && radZone.dist < radZone.radius) {
      return 'radiation';
    }

    // Keep starting clearing & signature pond in lush Ancient Forest or scenic biome
    if (Math.hypot(wx - this.signaturePondCenter.x, wy - this.signaturePondCenter.y) < 22) {
      return 'ancient_forest';
    }

    const temp = fbm2D(wx * 0.011 + 17, wy * 0.011 - 23, this.seedInt + 307, 3);
    const moist = fbm2D(wx * 0.0115 - 51, wy * 0.0115 + 39, this.seedInt + 347, 3);
    const elev = fbm2D(wx * 0.01 + 77, wy * 0.01 - 63, this.seedInt + 389, 2);

    if (elev > 0.68 && temp < 0.56) return 'highland';
    if (temp > 0.62 && moist > 0.56) return 'sakura_valley';
    if (temp > 0.58 && moist < 0.44) return 'grassland';
    if (temp < 0.37) return 'pine_highland';
    if (temp > 0.63 && moist < 0.58) return 'autumn_maple';
    if (moist > 0.62) return 'willow_wetland';
    if (moist > 0.43 && temp > 0.46) return 'bamboo_forest';
    return 'ancient_forest';
  }

  getPondAtCell(cellX: number, cellY: number): PondFeature | null {
    const key = `${cellX},${cellY}`;
    if (this.pondCache.has(key)) {
      return this.pondCache.get(key) ?? null;
    }
    const pond = this.computePondInCell(cellX, cellY);
    this.pondCache.set(key, pond);
    return pond;
  }

  private computePondInCell(cellX: number, cellY: number): PondFeature | null {
    // Signature open-dock pond whose position & dockSide vary per seed!
    if (cellX === 0 && cellY === 0) {
      return {
        cellX: 0,
        cellY: 0,
        cx: this.signaturePondCenter.x,
        cy: this.signaturePondCenter.y,
        rx: 7.1,
        ry: 5.5,
        angle: (hash2D(5, 9, this.seedInt + 55) - 0.5) * 0.4,
        phase: hash2D(8, 12, this.seedInt + 59) * Math.PI * 2,
        biome: 'ancient_forest',
        isSignature: true,
        isHiddenCanopy: false,
        hasDock: true,
        dockSide: this.signatureDockSide,
      };
    }

    // Guaranteed completely hidden canopy pond west of signature pond for discovery!
    if (cellX === -1 && cellY === 0) {
      const hcx = this.signaturePondCenter.x - 44;
      const hcy = this.signaturePondCenter.y - 2;
      return {
        cellX: -1,
        cellY: 0,
        cx: hcx,
        cy: hcy,
        rx: 4.5,
        ry: 3.9,
        angle: 0.35,
        phase: 2.4,
        biome: this.getBiomeAt(hcx, hcy),
        isSignature: false,
        isHiddenCanopy: true,
        hasDock: false,
        dockSide: 'east',
      };
    }

    // Sparse realistic pond density (~36% per 76x76 macro cell!)
    const chance = hash2D(cellX * 3 + 7, cellY * 5 - 11, this.seedInt + 409);
    if (chance > 0.36) return null;

    const isHiddenCanopy = hash2D(cellX - 11, cellY + 19, this.seedInt + 413) < 0.42;
    const rx = isHiddenCanopy
      ? 3.8 + hash2D(cellX, cellY, this.seedInt + 419) * 1.9
      : 4.8 + hash2D(cellX, cellY, this.seedInt + 419) * 3.6;
    const ry = isHiddenCanopy
      ? 3.4 + hash2D(cellX + 17, cellY - 9, this.seedInt + 431) * 1.6
      : 4.1 + hash2D(cellX + 17, cellY - 9, this.seedInt + 431) * 3.1;

    const pad = Math.max(rx, ry) + 7;
    const span = Math.max(10, POND_CELL_SIZE - pad * 2);

    const cx = cellX * POND_CELL_SIZE + pad + hash2D(cellX - 5, cellY + 13, this.seedInt + 443) * span;
    const cy = cellY * POND_CELL_SIZE + pad + hash2D(cellX + 23, cellY - 3, this.seedInt + 457) * span;
    const biome = this.getBiomeAt(cx, cy);
    const angle = hash2D(cellX + 3, cellY + 29, this.seedInt + 461) * Math.PI;
    const phase = hash2D(cellX - 19, cellY + 7, this.seedInt + 479) * Math.PI * 2;
    const hasDock = !isHiddenCanopy && hash2D(cellX + 31, cellY - 17, this.seedInt + 487) < 0.35;
    const sidePick = Math.floor(hash2D(cellX + 1, cellY + 1, this.seedInt + 491) * 4);
    const sides: PondFeature['dockSide'][] = ['west', 'east', 'south', 'north'];

    return {
      cellX,
      cellY,
      cx,
      cy,
      rx,
      ry,
      angle,
      phase,
      biome,
      isSignature: false,
      isHiddenCanopy,
      hasDock,
      dockSide: sides[sidePick] ?? 'west',
    };
  }

  private evalPondDistance(wx: number, wy: number, pond: PondFeature): number {
    const dx = wx - pond.cx;
    const dy = wy - pond.cy;
    const cosA = Math.cos(pond.angle);
    const sinA = Math.sin(pond.angle);
    const lx = dx * cosA + dy * sinA;
    const ly = -dx * sinA + dy * cosA;
    const theta = Math.atan2(ly, lx);
    const wobble =
      1 +
      0.12 * Math.sin(theta * 2 + pond.phase) +
      0.08 * Math.cos(theta * 3 - pond.phase * 1.4) +
      0.04 * Math.sin(theta * 5 + pond.phase * 0.7);
    const nx = lx / (pond.rx * wobble);
    const ny = ly / (pond.ry * wobble);
    return Math.sqrt(nx * nx + ny * ny);
  }

  getNearbyPonds(wx: number, wy: number): PondFeature[] {
    const cellX = Math.floor(wx / POND_CELL_SIZE);
    const cellY = Math.floor(wy / POND_CELL_SIZE);
    const list: PondFeature[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const p = this.getPondAtCell(cellX + dx, cellY + dy);
        if (p) list.push(p);
      }
    }
    return list;
  }

  private getStreamField(wx: number, wy: number): number {
    // Keep spawn area & starter pond calm and uninterrupted
    const distSpawn = Math.hypot(wx - this.spawnPoint.x, wy - this.spawnPoint.y);
    if (distSpawn < 18) return 0.5;

    // Regional mask -> streams appear MUCH less frequently across the infinite map!
    const region = fbm2D(wx * 0.0052 + 83, wy * 0.0052 - 47, this.seedInt + 163, 2);
    if (region < 0.52) return 0.5;

    const raw = streamValley2D(wx + 24, wy - 18, this.seedInt + 101);
    return raw;
  }

  private sampleDockTile(wx: number, wy: number, pond: PondFeature): boolean {
    if (!pond.hasDock) return false;
    const tx = Math.floor(wx);
    const ty = Math.floor(wy);
    const pcx = Math.floor(pond.cx);
    const pcy = Math.floor(pond.cy);
    if (pond.dockSide === 'west') {
      const startX = Math.floor(pond.cx - pond.rx) - 1;
      return tx >= startX && tx <= startX + 3 && ty === pcy;
    }
    if (pond.dockSide === 'east') {
      const endX = Math.floor(pond.cx + pond.rx) + 1;
      return tx >= endX - 3 && tx <= endX && ty === pcy;
    }
    if (pond.dockSide === 'north') {
      const startY = Math.floor(pond.cy - pond.ry) - 1;
      return ty >= startY && ty <= startY + 3 && tx === pcx;
    }
    const endY = Math.floor(pond.cy + pond.ry) + 1;
    return ty >= endY - 3 && ty <= endY && tx === pcx;
  }

  private sampleRawTile(tx: number, ty: number): {
    kind: TileKind;
    biome: BiomeKind;
    elevation: number;
    moisture: number;
    flowX: number;
    flowY: number;
    pond: PondFeature | null;
    pondDist: number;
  } {
    const wx = tx + 0.5;
    const wy = ty + 0.5;

    const biome = this.getBiomeAt(wx, wy);
    const elevation = fbm2D(wx * 0.03, wy * 0.03, this.seedInt + 11, 3);
    const moisture = fbm2D(wx * 0.025 + 100, wy * 0.025 - 60, this.seedInt + 29, 3);

    // Natural glowing Radiation Lake inside any surface Radiation Ecosystem (infinite map, no level gate!)
    if (biome === 'radiation') {
      const radZone = this.getClosestRadiationZone(wx, wy);
      if (radZone && radZone.dist < 17.5) {
        const wobble = 1 + 0.14 * Math.sin(Math.atan2(wy - radZone.cy, wx - radZone.cx) * 3 + 0.7);
        const nr = radZone.dist / (14.5 * wobble);
        if (nr < 1.0) {
          const kind: TileKind =
            nr < 0.36 ? 'rad_water_core' : nr < 0.7 ? 'rad_water_high' : 'rad_water_low';
          return {
            kind,
            biome: 'radiation',
            elevation: 0.2,
            moisture: 1,
            flowX: 0,
            flowY: 0,
            pond: null,
            pondDist: nr,
          };
        }
        return {
          kind: hash2D(tx, ty, this.seedInt + 811) > 0.45 ? 'rad_ash' : 'rad_soil',
          biome: 'radiation',
          elevation: 0.45,
          moisture: 0.4,
          flowX: 0,
          flowY: 0,
          pond: null,
          pondDist: nr,
        };
      }
    }

    const nearbyPonds = this.getNearbyPonds(wx, wy);
    let closestPond: PondFeature | null = null;
    let minPondDist = 99;
    for (const p of nearbyPonds) {
      const d = this.evalPondDistance(wx, wy, p);
      if (d < minPondDist) {
        minPondDist = d;
        closestPond = p;
      }
    }

    if (closestPond && this.sampleDockTile(wx, wy, closestPond)) {
      return {
        kind: 'dock',
        biome,
        elevation: 0.45,
        moisture: 0.65,
        flowX: 0,
        flowY: 0,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }

    if (minPondDist < 1.0 && closestPond) {
      let kind: TileKind = closestPond.isHiddenCanopy ? 'pond_hidden' : 'pond_shallow';
      if (!closestPond.isHiddenCanopy) {
        if (minPondDist < 0.48) kind = 'pond_deep';
        else if (minPondDist < 0.78) kind = 'pond_mid';
      }
      return {
        kind,
        biome,
        elevation: minPondDist * 0.35,
        moisture: 1,
        flowX: 0,
        flowY: 0,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }

    // Much rarer winding streams
    const streamVal = this.getStreamField(wx, wy);
    const streamWidth = 0.028 + 0.008 * Math.sin((wx + wy) * 0.035);
    if (streamVal < streamWidth) {
      const gx = this.getStreamField(wx + 0.8, wy) - this.getStreamField(wx - 0.8, wy);
      const gy = this.getStreamField(wx, wy + 0.8) - this.getStreamField(wx, wy - 0.8);
      const len = Math.hypot(gx, gy) || 1;
      const kind: TileKind = streamVal < streamWidth * 0.56 ? 'stream_deep' : 'stream_shallow';
      return {
        kind,
        biome,
        elevation: 0.18 + streamVal * 2,
        moisture: 0.95,
        flowX: -gy / len,
        flowY: gx / len,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }

    // Soft shore transitions
    if (minPondDist < 1.15 && closestPond && !closestPond.isHiddenCanopy) {
      return {
        kind: hash2D(tx, ty, this.seedInt + 211) > 0.38 ? 'sand' : 'pebble',
        biome,
        elevation: 0.42,
        moisture: 0.78,
        flowX: 0,
        flowY: 0,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }
    if (minPondDist < 1.12 && closestPond && closestPond.isHiddenCanopy) {
      // Hidden canopy ponds blend right into mossy forest edge!
      return {
        kind: 'grass_moss',
        biome,
        elevation: 0.42,
        moisture: 0.9,
        flowX: 0,
        flowY: 0,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }
    if (streamVal < streamWidth + 0.016) {
      return {
        kind: hash2D(tx, ty, this.seedInt + 223) > 0.42 ? 'pebble' : 'sand',
        biome,
        elevation: 0.4,
        moisture: 0.72,
        flowX: 0,
        flowY: 0,
        pond: closestPond,
        pondDist: minPondDist,
      };
    }

    // Spawn path dirt
    if (Math.hypot(wx - this.spawnPoint.x, wy - this.spawnPoint.y) < 2.1) {
      return { kind: 'dirt', biome, elevation, moisture, flowX: 0, flowY: 0, pond: closestPond, pondDist: minPondDist };
    }

    // Biome-native ground palettes
    let kind: TileKind = 'grass';
    if (biome === 'radiation') {
      kind = elevation > 0.52 ? 'rad_ash' : 'rad_soil';
    } else if (biome === 'grassland') {
      kind = 'grass_meadow';
    } else if (biome === 'highland') {
      kind = 'grass_highland';
    } else if (biome === 'sakura_valley') {
      kind = 'grass_sakura';
    } else if (biome === 'autumn_maple') {
      kind = elevation > 0.48 ? 'grass_autumn' : 'grass_lush';
    } else if (biome === 'pine_highland') {
      kind = 'grass_pine';
    } else if (biome === 'bamboo_forest') {
      kind = moisture > 0.46 ? 'grass_bamboo' : 'grass_lush';
    } else if (biome === 'willow_wetland') {
      kind = moisture > 0.56 ? 'grass_moss' : 'grass';
    } else {
      kind = moisture > 0.56 ? 'grass_moss' : elevation > 0.65 ? 'grass_lush' : 'grass';
    }

    return { kind, biome, elevation, moisture, flowX: 0, flowY: 0, pond: closestPond, pondDist: minPondDist };
  }

  private isSpawnSafeArea(wx: number, wy: number): boolean {
    return (
      Math.hypot(wx - this.spawnPoint.x, wy - this.spawnPoint.y) < 4.0 ||
      Math.hypot(wx - this.signaturePondCenter.x, wy - this.signaturePondCenter.y) < 8.5 ||
      Math.hypot(wx - this.cityPortalPos.x, wy - this.cityPortalPos.y) < 3.0
    );
  }

  private pickTreeKindForBiome(biome: BiomeKind, pick: number): {
    kind: TreeCandidate['kind'];
    canopyRadius: number;
    solidRadius: number;
  } {
    switch (biome) {
      case 'bamboo_forest':
        if (pick < 0.78) return { kind: 'bamboo', canopyRadius: 3.1, solidRadius: 0.36 };
        return { kind: 'ancient_oak', canopyRadius: 3.6, solidRadius: 0.45 };
      case 'pine_highland':
        if (pick < 0.76) return { kind: 'pine', canopyRadius: 2.5, solidRadius: 0.38 };
        return { kind: 'ancient_oak', canopyRadius: 3.2, solidRadius: 0.44 };
      case 'autumn_maple':
        if (pick < 0.78) return { kind: 'maple', canopyRadius: 3.8, solidRadius: 0.44 };
        return { kind: 'ancient_oak', canopyRadius: 3.4, solidRadius: 0.44 };
      case 'willow_wetland':
        if (pick < 0.72) return { kind: 'willow', canopyRadius: 3.9, solidRadius: 0.42 };
        return { kind: 'ancient_banyan', canopyRadius: 4.3, solidRadius: 0.48 };
      case 'grassland':
        return { kind: 'willow', canopyRadius: 3.2, solidRadius: 0.36 };
      case 'highland':
        return { kind: 'pine', canopyRadius: 2.6, solidRadius: 0.38 };
      case 'sakura_valley':
        return { kind: 'maple', canopyRadius: 3.8, solidRadius: 0.42 };
      case 'radiation':
        return { kind: 'pine', canopyRadius: 2.2, solidRadius: 0.32 };
      case 'ancient_forest':
      default:
        if (pick < 0.5) return { kind: 'ancient_banyan', canopyRadius: 4.4, solidRadius: 0.48 };
        if (pick < 0.85) return { kind: 'ancient_oak', canopyRadius: 3.6, solidRadius: 0.44 };
        return { kind: 'willow', canopyRadius: 3.8, solidRadius: 0.42 };
    }
  }

  private getHiddenPondCoverTrees(pond: PondFeature): TreeCandidate[] {
    // Completely shroud secret hidden ponds with giant overlapping outer ring + central leaf veil!
    const ringCount = 7;
    const out: TreeCandidate[] = [];
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + pond.phase;
      const distX = pond.rx + 0.85;
      const distY = pond.ry + 0.78;
      const tx = pond.cx + Math.cos(ang) * distX;
      const ty = pond.cy + Math.sin(ang) * distY;
      const kind = this.pickTreeKindForBiome(pond.biome, 0.1).kind;
      out.push({
        x: tx,
        y: ty,
        kind: pond.biome === 'pine_highland' ? 'ancient_oak' : kind,
        canopyRadius: 6.2,
        solidRadius: 0.36,
        scale: 1.72 + (i % 3) * 0.22,
        variant: i % 3,
        swayOffset: i * 1.1,
        isHiddenCover: true,
      });
    }
    // Colossal overhead canopy veil directly covering the entire hidden pond center (non-solid!)
    out.push({
      x: pond.cx,
      y: pond.cy + 1.0,
      kind: pond.biome === 'autumn_maple' ? 'maple' : pond.biome === 'bamboo_forest' ? 'bamboo' : 'ancient_banyan',
      canopyRadius: Math.max(pond.rx, pond.ry) + 2.5,
      solidRadius: 0, // NO trunk blocking water or fishing!
      scale: 2.15,
      variant: 0,
      swayOffset: 0.6,
      isHiddenCover: true,
    });
    return out;
  }

  private getTreeCandidateForCell(cellX: number, cellY: number): TreeCandidate | null {
    const r = hash2D(cellX, cellY, this.seedInt + 701);
    const wx = (cellX + 0.18 + hash2D(cellX + 5, cellY - 3, this.seedInt + 709) * 0.64) * TREE_CELL_SIZE;
    const wy = (cellY + 0.18 + hash2D(cellX - 7, cellY + 11, this.seedInt + 719) * 0.64) * TREE_CELL_SIZE;

    if (this.isSpawnSafeArea(wx, wy)) return null;

    // Leave clear sightline right in front of cave entrances so players can spot them!
    const caves = this.getNearbyCaveEntrances(wx, wy);
    for (const cv of caves) {
      if (Math.hypot(wx - cv.x, wy - cv.y) < 3.4) return null;
    }

    const sample = this.sampleRawTile(Math.floor(wx), Math.floor(wy));
    if (isWaterTile(sample.kind) || sample.kind === 'dock') return null;

    // Avoid dropping random trunks right on top of hidden pond rings
    if (sample.pond?.isHiddenCanopy && sample.pondDist < 1.65) return null;

    // Leave open dock sightline on regular ponds
    if (sample.pond && !sample.pond.isHiddenCanopy && sample.pondDist < 1.6) {
      const dx = wx - sample.pond.cx;
      const dy = wy - sample.pond.cy;
      if (sample.pond.dockSide === 'west' && dx < -sample.pond.rx * 0.6 && Math.abs(dy) < 3.4) return null;
      if (sample.pond.dockSide === 'east' && dx > sample.pond.rx * 0.6 && Math.abs(dy) < 3.4) return null;
      if (sample.pond.dockSide === 'north' && dy < -sample.pond.ry * 0.6 && Math.abs(dx) < 3.4) return null;
      if (sample.pond.dockSide === 'south' && dy > sample.pond.ry * 0.6 && Math.abs(dx) < 3.4) return null;
    }

    // Open scenic density in meadows/highlands, sparse eerie dead pines in radiation zone, dense canopies in forests!
    const forestDensity = fbm2D(wx * 0.02, wy * 0.02, this.seedInt + 733, 2);
    let threshold =
      sample.pondDist >= 1.05 && sample.pondDist <= 1.75
        ? 0.92
        : 0.85 + forestDensity * 0.14;
    if (sample.biome === 'grassland') threshold = 0.14;
    else if (sample.biome === 'highland') threshold = 0.28;
    else if (sample.biome === 'sakura_valley') threshold = 0.56;
    else if (sample.biome === 'radiation') threshold = 0.09;
    if (r > threshold) return null;

    const pick = hash2D(cellX + 19, cellY - 23, this.seedInt + 743);
    const spec = this.pickTreeKindForBiome(sample.biome, pick);

    // Wide canopy scale variance: understory saplings (0.82) to colossal emergent crowns (2.52)!
    const sizeRoll = hash2D(cellX, cellY, this.seedInt + 757);
    const scale =
      sizeRoll < 0.18
        ? 0.82 + (sizeRoll / 0.18) * 0.28 // 0.82 - 1.10 understory
        : sizeRoll < 0.58
        ? 1.24 + ((sizeRoll - 0.18) / 0.4) * 0.48 // 1.24 - 1.72 mature
        : 1.78 + ((sizeRoll - 0.58) / 0.42) * 0.74; // 1.78 - 2.52 colossal emergent ancient!

    return {
      x: wx,
      y: wy,
      kind: spec.kind,
      canopyRadius: spec.canopyRadius * Math.max(0.95, scale * 0.82),
      solidRadius: Math.min(0.46, spec.solidRadius * 0.86), // keep walking smooth & effortless under huge crowns!
      scale,
      variant: Math.floor(hash2D(cellX + 41, cellY + 7, this.seedInt + 773) * 3),
      swayOffset: hash2D(cellX - 13, cellY + 29, this.seedInt + 787) * Math.PI * 2,
    };
  }

  private getSignatureTrees(): TreeCandidate[] {
    const ox = this.signaturePondCenter.x - 15.5;
    const oy = this.signaturePondCenter.y - 14.5;
    return [
      { x: 14.0 + ox, y: 7.2 + oy, kind: 'ancient_banyan', canopyRadius: 6.8, solidRadius: 0.44, scale: 2.15, variant: 0, swayOffset: 0.4 },
      { x: 23.0 + ox, y: 9.6 + oy, kind: 'willow', canopyRadius: 5.5, solidRadius: 0.4, scale: 1.68, variant: 1, swayOffset: 1.7 },
      { x: 24.0 + ox, y: 17.8 + oy, kind: 'ancient_oak', canopyRadius: 6.0, solidRadius: 0.42, scale: 1.88, variant: 2, swayOffset: 2.5 },
      { x: 16.5 + ox, y: 22.2 + oy, kind: 'willow', canopyRadius: 5.2, solidRadius: 0.4, scale: 1.54, variant: 0, swayOffset: 3.2 },
      { x: 10.2 + ox, y: 20.8 + oy, kind: 'ancient_oak', canopyRadius: 5.4, solidRadius: 0.4, scale: 1.65, variant: 1, swayOffset: 4.1 },
      { x: 8.2 + ox, y: 8.0 + oy, kind: 'ancient_banyan', canopyRadius: 5.8, solidRadius: 0.42, scale: 1.82, variant: 0, swayOffset: 5.0 },
    ];
  }

  private collectTreesForChunk(cx: number, cy: number): TreeCandidate[] {
    const minWX = cx * CHUNK_SIZE - 10;
    const maxWX = (cx + 1) * CHUNK_SIZE + 10;
    const minWY = cy * CHUNK_SIZE - 10;
    const maxWY = (cy + 1) * CHUNK_SIZE + 10;

    const minTCX = Math.floor(minWX / TREE_CELL_SIZE);
    const maxTCX = Math.floor(maxWX / TREE_CELL_SIZE);
    const minTCY = Math.floor(minWY / TREE_CELL_SIZE);
    const maxTCY = Math.floor(maxWY / TREE_CELL_SIZE);

    const trees: TreeCandidate[] = [];
    for (let tcy = minTCY; tcy <= maxTCY; tcy++) {
      for (let tcx = minTCX; tcx <= maxTCX; tcx++) {
        const cand = this.getTreeCandidateForCell(tcx, tcy);
        if (!cand) continue;
        if (Math.hypot(cand.x - this.signaturePondCenter.x, cand.y - this.signaturePondCenter.y) < 12.0) continue;
        if (Math.hypot(cand.x - this.cityPortalPos.x, cand.y - this.cityPortalPos.y) < 3.6) continue;
        trees.push(cand);
      }
    }

    // Add dense canopy shroud trees over any nearby hidden canopy ponds!
    const centerPonds = this.getNearbyPonds((minWX + maxWX) / 2, (minWY + maxWY) / 2);
    for (const p of centerPonds) {
      if (!p.isHiddenCanopy) continue;
      for (const ht of this.getHiddenPondCoverTrees(p)) {
        if (ht.x >= minWX && ht.x <= maxWX && ht.y >= minWY && ht.y <= maxWY) {
          trees.push(ht);
        }
      }
    }

    for (const st of this.getSignatureTrees()) {
      if (st.x >= minWX && st.x <= maxWX && st.y >= minWY && st.y <= maxWY) {
        trees.push(st);
      }
    }

    return trees;
  }

  getChunk(cx: number, cy: number): WorldChunk {
    const key = chunkKey(cx, cy);
    const cached = this.chunkCache.get(key);
    if (cached) {
      cached.lastUsed = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return cached;
    }

    const nearbyTrees = this.collectTreesForChunk(cx, cy);
    const tiles: TileData[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const props: WorldProp[] = [];
    const canopyProps: WorldProp[] = [];

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = cx * CHUNK_SIZE + lx;
        const ty = cy * CHUNK_SIZE + ly;
        const wx = tx + 0.5;
        const wy = ty + 0.5;

        const raw = this.sampleRawTile(tx, ty);
        let shade = raw.kind === 'pond_hidden' ? 0.65 : 0;
        for (const t of nearbyTrees) {
          const d = Math.hypot(wx - t.x, wy - (t.y - 0.5));
          if (d < t.canopyRadius * 1.05) {
            const s = Math.max(0, 1 - d / (t.canopyRadius * 1.05));
            shade = Math.max(shade, s * 0.85);
          }
        }

        const rProp = hash2D(tx, ty, this.seedInt + 911);
        const rVar = Math.floor(hash2D(tx + 3, ty - 5, this.seedInt + 919) * 3);
        let hasLily = false;

        // Calm water details
        if (raw.kind === 'pond_shallow' || raw.kind === 'pond_mid' || raw.kind === 'pond_hidden') {
          if (rProp < 0.085 && !this.isDockAdjacent(tx, ty, raw.pond)) {
            hasLily = true;
            const kind: PropKind = rProp < 0.03 ? 'lotus' : 'lily_pad';
            props.push({
              id: `p_${tx}_${ty}`,
              kind,
              x: wx + (hash2D(tx, ty, this.seedInt + 929) - 0.5) * 0.35,
              y: wy + (hash2D(tx + 7, ty, this.seedInt + 937) - 0.5) * 0.35,
              scale: 0.9 + hash2D(tx, ty + 11, this.seedInt + 941) * 0.25,
              variant: rVar,
              canopyRadius: 0,
              solidRadius: 0,
              swayOffset: rProp * 40,
            });
          } else if (raw.kind === 'pond_shallow' && raw.pondDist > 0.84 && rProp > 0.84 && !this.isDockAdjacent(tx, ty, raw.pond)) {
            props.push({
              id: `r_${tx}_${ty}`,
              kind: 'reed',
              x: wx + (hash2D(tx, ty, this.seedInt + 947) - 0.5) * 0.3,
              y: wy + (hash2D(tx, ty + 5, this.seedInt + 953) - 0.5) * 0.25,
              scale: 0.95 + hash2D(tx, ty, this.seedInt + 967) * 0.2,
              variant: rVar,
              canopyRadius: 0,
              solidRadius: 0,
              swayOffset: rProp * 25,
            });
          }
        } else if (raw.kind === 'stream_shallow' && rProp < 0.04) {
          props.push({
            id: `st_${tx}_${ty}`,
            kind: 'stepping_stone',
            x: wx,
            y: wy,
            scale: 1,
            variant: rVar,
            canopyRadius: 0,
            solidRadius: 0,
            swayOffset: 0,
          });
        } else if (!isWaterTile(raw.kind) && raw.kind !== 'dock' && !this.isSpawnSafeArea(wx, wy)) {
          // Very light, NON-BLOCKING ground flora so walking through forests feels effortless!
          if (rProp < 0.032) {
            props.push({
              id: `fn_${tx}_${ty}`,
              kind: 'fern',
              x: wx,
              y: wy,
              scale: 1,
              variant: rVar,
              canopyRadius: 0,
              solidRadius: 0,
              swayOffset: rProp * 30,
            });
          } else if (rProp < 0.056) {
            props.push({
              id: `fl_${tx}_${ty}`,
              kind: rVar === 0 ? 'flower_gold' : 'flower_white',
              x: wx,
              y: wy,
              scale: 1,
              variant: rVar,
              canopyRadius: 0,
              solidRadius: 0,
              swayOffset: rProp * 22,
            });
          } else if (rProp < 0.062) {
            // Very sparse decorative flat rock (walkable over edges!)
            props.push({
              id: `rk_${tx}_${ty}`,
              kind: 'rock',
              x: wx,
              y: wy,
              scale: 0.78,
              variant: rVar,
              canopyRadius: 0,
              solidRadius: 0, // zero collision snag!
              swayOffset: 0,
            });
          }
        }

        tiles[ly * CHUNK_SIZE + lx] = {
          kind: raw.kind,
          biome: raw.biome,
          elevation: raw.elevation,
          moisture: raw.moisture,
          flowX: raw.flowX,
          flowY: raw.flowY,
          shade,
          hasLily,
          variant: rVar,
        };
      }
    }

    const cMinX = cx * CHUNK_SIZE;
    const cMaxX = (cx + 1) * CHUNK_SIZE;
    const cMinY = cy * CHUNK_SIZE;
    const cMaxY = (cy + 1) * CHUNK_SIZE;

    const lanternPos =
      this.signatureDockSide === 'west'
        ? { x: this.spawnPoint.x + 0.9, y: this.spawnPoint.y - 1.6 }
        : this.signatureDockSide === 'east'
        ? { x: this.spawnPoint.x - 0.9, y: this.spawnPoint.y - 1.6 }
        : this.signatureDockSide === 'north'
        ? { x: this.spawnPoint.x + 1.4, y: this.spawnPoint.y + 0.9 }
        : { x: this.spawnPoint.x + 1.4, y: this.spawnPoint.y - 0.9 };

    if (lanternPos.x >= cMinX && lanternPos.x < cMaxX && lanternPos.y >= cMinY && lanternPos.y < cMaxY) {
      props.push({
        id: 'lantern_dock',
        kind: 'lantern',
        x: lanternPos.x,
        y: lanternPos.y,
        scale: 1,
        variant: 0,
        canopyRadius: 0,
        solidRadius: 0,
        swayOffset: 0,
      });
    }

    if (
      this.cityPortalPos.x >= cMinX &&
      this.cityPortalPos.x < cMaxX &&
      this.cityPortalPos.y >= cMinY &&
      this.cityPortalPos.y < cMaxY
    ) {
      props.push({
        id: 'city_portal_spawn',
        kind: 'city_arch',
        x: this.cityPortalPos.x,
        y: this.cityPortalPos.y,
        scale: 1.05,
        variant: 0,
        canopyRadius: 0,
        solidRadius: 0,
        swayOffset: 0,
        portalTarget: 'city',
        label: 'Thành Phố Ngư Hải',
      });
    }

    // Place cave entrances inside this chunk if any
    const chunkCaves = this.getNearbyCaveEntrances((cMinX + cMaxX) / 2, (cMinY + cMaxY) / 2);
    for (const cv of chunkCaves) {
      if (cv.x >= cMinX && cv.x < cMaxX && cv.y >= cMinY && cv.y < cMaxY) {
        props.push({
          id: `entrance_${cv.caveId}`,
          kind: 'cave_entrance',
          x: cv.x,
          y: cv.y,
          scale: 1.22,
          variant: 0,
          canopyRadius: 0,
          solidRadius: 0, // walk right up to archway to enter!
          swayOffset: 0,
          caveId: cv.caveId,
        });
        props.push({
          id: `entrance_lantern_${cv.caveId}`,
          kind: 'lantern',
          x: cv.x + 1.35,
          y: cv.y + 0.65,
          scale: 0.92,
          variant: 0,
          canopyRadius: 0,
          solidRadius: 0,
          swayOffset: 0,
        });
      }
    }

    for (const t of nearbyTrees) {
      const worldProp: WorldProp = {
        id: `tr_${Math.round(t.x * 10)}_${Math.round(t.y * 10)}_${t.isHiddenCover ? 'h' : 'n'}`,
        kind: t.kind,
        x: t.x,
        y: t.y,
        scale: t.scale,
        variant: t.variant,
        canopyRadius: t.canopyRadius,
        solidRadius: t.solidRadius,
        swayOffset: t.swayOffset,
        isHiddenCover: t.isHiddenCover,
      };
      if (t.x >= cMinX && t.x < cMaxX && t.y >= cMinY && t.y < cMaxY) {
        props.push(worldProp);
        canopyProps.push(worldProp);
      }
    }

    const chunk: WorldChunk = {
      cx,
      cy,
      key,
      tiles,
      props,
      canopyProps,
      lastUsed: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    };

    this.chunkCache.set(key, chunk);
    if (this.chunkCache.size > this.maxCachedChunks) {
      this.evictOldest();
    }
    return chunk;
  }

  private isDockAdjacent(tx: number, ty: number, pond: PondFeature | null): boolean {
    if (!pond || !pond.hasDock) return false;
    const pcx = Math.floor(pond.cx);
    const pcy = Math.floor(pond.cy);
    if (pond.dockSide === 'west' && Math.abs(ty - pcy) <= 1 && tx <= pcx - 3) return true;
    if (pond.dockSide === 'east' && Math.abs(ty - pcy) <= 1 && tx >= pcx + 3) return true;
    if (pond.dockSide === 'north' && Math.abs(tx - pcx) <= 1 && ty <= pcy - 3) return true;
    if (pond.dockSide === 'south' && Math.abs(tx - pcx) <= 1 && ty >= pcy + 3) return true;
    return false;
  }

  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [k, c] of this.chunkCache.entries()) {
      if (c.lastUsed < oldestTime) {
        oldestTime = c.lastUsed;
        oldestKey = k;
      }
    }
    if (oldestKey) {
      this.chunkCache.delete(oldestKey);
    }
  }

  getTileAt(tx: number, ty: number): TileData {
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cy);
    const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx];
  }

  getHabitatAt(wx: number, wy: number): HabitatKind | null {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (!isWaterTile(tile.kind)) return null;
    if (isRadiationWaterTile(tile.kind)) return 'radiation_lake';
    if (tile.kind === 'pond_hidden') return 'hidden_canopy_pond';
    if (tile.kind === 'stream_shallow' || tile.kind === 'stream_deep') return 'stream';
    if (tile.shade >= 0.34) return 'shaded_pond';
    if (tile.hasLily) return 'lily_pond';
    if (tile.kind === 'pond_deep') return 'deep_pond';
    return 'pond';
  }

  getZoneLabelAt(wx: number, wy: number): string {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (isRadiationWaterTile(tile.kind)) {
      return `Hồ Phóng Xạ Tự Nhiên (Cấp ${this.getRadiationIntensityAt(wx, wy)})`;
    }
    if (tile.kind === 'dock') return 'Bến gỗ ven hồ';
    if (tile.shade >= 0.45) return 'Mật khu dưới tán cây';
    return BIOME_LABELS[tile.biome];
  }

  isWalkable(wx: number, wy: number, radius = 0.24): boolean {
    const samples = [
      [wx - radius, wy - radius],
      [wx + radius, wy - radius],
      [wx - radius, wy + radius],
      [wx + radius, wy + radius],
    ];
    for (const [sx, sy] of samples) {
      const tile = this.getTileAt(Math.floor(sx), Math.floor(sy));
      if (isWaterTile(tile.kind)) return false;
    }

    const minCX = Math.floor((wx - 1.0) / CHUNK_SIZE);
    const maxCX = Math.floor((wx + 1.0) / CHUNK_SIZE);
    const minCY = Math.floor((wy - 1.0) / CHUNK_SIZE);
    const maxCY = Math.floor((wy + 1.0) / CHUNK_SIZE);

    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const chunk = this.getChunk(cx, cy);
        for (const p of chunk.props) {
          if (p.solidRadius <= 0) continue;
          const d = Math.hypot(wx - p.x, wy - p.y);
          if (d < p.solidRadius + radius * 0.65) {
            return false;
          }
        }
      }
    }
    return true;
  }

  isPointUnderCanopy(wx: number, wy: number): boolean {
    const minCX = Math.floor((wx - 6.0) / CHUNK_SIZE);
    const maxCX = Math.floor((wx + 6.0) / CHUNK_SIZE);
    const minCY = Math.floor((wy - 6.0) / CHUNK_SIZE);
    const maxCY = Math.floor((wy + 6.0) / CHUNK_SIZE);

    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const chunk = this.getChunk(cx, cy);
        for (const t of chunk.canopyProps) {
          const d = Math.hypot(wx - t.x, wy - (t.y - 1.0));
          if (d < t.canopyRadius * 0.94) {
            return true;
          }
        }
      }
    }
    return false;
  }

  findNearbyWaterTarget(
    px: number,
    py: number,
    facing: 'up' | 'down' | 'left' | 'right',
    maxDist = 4.8
  ): { x: number; y: number; habitat: HabitatKind } | null {
    const dirVec = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[facing];

    for (let step = 1.0; step <= maxDist; step += 0.35) {
      const wx = px + dirVec[0] * step;
      const wy = py + dirVec[1] * step;
      const hab = this.getHabitatAt(wx, wy);
      if (hab) {
        return { x: wx, y: wy, habitat: hab };
      }
    }
    return null;
  }

  findNearbyPortal(px: number, py: number, maxDist = 2.0): CaveEntranceInfo | null {
    const caves = this.getNearbyCaveEntrances(px, py);
    for (const cv of caves) {
      if (Math.hypot(px - cv.x, py - cv.y) <= maxDist) {
        return cv;
      }
    }
    return null;
  }
}

/**
 * Deterministic subterranean cave generator keyed by (worldSeed, caveId).
 * Carves spacious limestone chambers, winding tunnels, underground rivers,
 * dark subterranean pools, and glowing crystal cavern lakes!
 */
export class CaveWorldGenerator {
  readonly seed: string;
  readonly caveId: string;
  readonly seedInt: number;
  readonly exitPos = { x: 0.5, y: -1.5 };
  readonly spawnPos = { x: 0.5, y: 0.8 };
  private readonly chunkCache = new Map<string, WorldChunk>();
  private readonly maxCachedChunks = 96;

  constructor(seed: string, caveId: string) {
    this.seed = sanitizeSeed(seed);
    this.caveId = caveId;
    this.seedInt = hashSeed(`${this.seed}::${this.caveId}`);
  }

  private sampleCaveRaw(tx: number, ty: number): { kind: TileKind; flowX: number; flowY: number } {
    const wx = tx + 0.5;
    const wy = ty + 0.5;

    // Guaranteed welcoming entrance hall with dry ground around exit ladder
    const distStart = Math.hypot(wx - 0.5, wy - 0.5);
    if (distStart < 5.6) {
      return { kind: distStart > 4.2 ? 'cave_moss' : 'cave_floor', flowX: 0, flowY: 0 };
    }

    // Guaranteed crystal cavern lake right south-east of entrance so every cave feels magical!
    const crystalCX = 13.5;
    const crystalCY = 8.5;
    const dCrystal = Math.hypot((wx - crystalCX) / 5.2, (wy - crystalCY) / 4.2);
    if (dCrystal < 0.86) {
      return { kind: 'cave_crystal_water', flowX: 0, flowY: 0 };
    }
    if (dCrystal < 1.38) {
      return { kind: 'cave_moss', flowX: 0, flowY: 0 };
    }

    // Wide dry stone bridge connecting entrance hall to crystal cavern lake
    const dBridge = Math.abs((wy - 0.5) - (wx - 0.5) * 0.58);
    if (wx >= 0 && wx <= 12 && dBridge < 2.4) {
      return { kind: 'cave_floor', flowX: 0, flowY: 0 };
    }

    // Procedural expansive cavern rooms & winding corridors
    const roomField = fbm2D(wx * 0.055 + 19, wy * 0.055 - 13, this.seedInt + 211, 3);
    const detailField = fbm2D(wx * 0.12 - 7, wy * 0.12 + 23, this.seedInt + 229, 2);
    const caveOpen = roomField * 0.78 + detailField * 0.22;

    // Guaranteed subterranean river winding west of entrance hall
    const riverOffset = Math.sin(wy * 0.11 + (this.seedInt % 17)) * 3.4;
    const distMainRiver = Math.abs(wx + 11.5 - riverOffset);
    if (distMainRiver < 2.55) {
      return { kind: 'cave_deep_water', flowX: Math.cos(wy * 0.11) * 0.3, flowY: 0.9 };
    }
    if (distMainRiver < 4.5) {
      return { kind: distMainRiver < 3.4 ? 'cave_moss' : 'cave_floor', flowX: 0, flowY: 0 };
    }
    // Corridor connecting entrance to main underground river
    if (wx >= -12 && wx <= 1 && Math.abs(wy - 0.8) < 2.3) {
      return { kind: 'cave_floor', flowX: 0, flowY: 0 };
    }

    if (caveOpen < 0.39) {
      return { kind: 'cave_wall', flowX: 0, flowY: 0 };
    }

    // Subterranean water pools & crystal pockets inside large cavern rooms
    if (caveOpen > 0.69) {
      return { kind: 'cave_crystal_water', flowX: 0, flowY: 0 };
    }
    if (caveOpen > 0.6) {
      return { kind: 'cave_water', flowX: 0, flowY: 0 };
    }
    if (caveOpen > 0.54) {
      return { kind: 'cave_moss', flowX: 0, flowY: 0 };
    }
    return { kind: 'cave_floor', flowX: 0, flowY: 0 };
  }

  getChunk(cx: number, cy: number): WorldChunk {
    const key = chunkKey(cx, cy);
    const cached = this.chunkCache.get(key);
    if (cached) {
      cached.lastUsed = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return cached;
    }

    const tiles: TileData[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const props: WorldProp[] = [];

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = cx * CHUNK_SIZE + lx;
        const ty = cy * CHUNK_SIZE + ly;
        const wx = tx + 0.5;
        const wy = ty + 0.5;
        const raw = this.sampleCaveRaw(tx, ty);
        const r = hash2D(tx, ty, this.seedInt + 503);
        const rVar = Math.floor(hash2D(tx + 9, ty - 4, this.seedInt + 509) * 3);

        if (raw.kind === 'cave_moss' || raw.kind === 'cave_floor') {
          if (Math.hypot(wx - this.exitPos.x, wy - this.exitPos.y) > 2.2) {
            if (r < 0.032) {
              props.push({
                id: `gm_${tx}_${ty}`,
                kind: 'glow_mushroom',
                x: wx,
                y: wy,
                scale: 0.9 + rVar * 0.1,
                variant: rVar,
                canopyRadius: 0,
                solidRadius: 0,
                swayOffset: r * 30,
              });
            } else if (raw.kind === 'cave_moss' && r < 0.056) {
              props.push({
                id: `cr_${tx}_${ty}`,
                kind: 'crystal_cluster',
                x: wx,
                y: wy,
                scale: 0.95 + rVar * 0.14,
                variant: rVar,
                canopyRadius: 0,
                solidRadius: 0,
                swayOffset: 0,
              });
            } else if (r > 0.992) {
              props.push({
                id: `st_${tx}_${ty}`,
                kind: 'stalagmite',
                x: wx,
                y: wy,
                scale: 0.95,
                variant: rVar,
                canopyRadius: 0,
                solidRadius: 0.34,
                swayOffset: 0,
              });
            }
          }
        }

        tiles[ly * CHUNK_SIZE + lx] = {
          kind: raw.kind,
          biome: 'cave',
          elevation: raw.kind === 'cave_wall' ? 0.9 : isWaterTile(raw.kind) ? 0.1 : 0.4,
          moisture: 0.88,
          flowX: raw.flowX,
          flowY: raw.flowY,
          shade: raw.kind === 'cave_wall' ? 0.2 : 0,
          hasLily: false,
          variant: rVar,
        };
      }
    }

    // Place sunlit cave exit ladder & warm lanterns in the entrance chamber chunk (0, 0) / (0, -1)
    const cMinX = cx * CHUNK_SIZE;
    const cMaxX = (cx + 1) * CHUNK_SIZE;
    const cMinY = cy * CHUNK_SIZE;
    const cMaxY = (cy + 1) * CHUNK_SIZE;

    const fixtures: { id: string; kind: PropKind; x: number; y: number; scale: number; caveId?: string }[] = [
      { id: 'exit_portal', kind: 'cave_exit', x: this.exitPos.x, y: this.exitPos.y, scale: 1.15, caveId: this.caveId },
      { id: 'cl_1', kind: 'cave_lantern', x: -1.8, y: 0.2, scale: 0.95 },
      { id: 'cl_2', kind: 'cave_lantern', x: 2.8, y: 0.4, scale: 0.95 },
      { id: 'cl_3', kind: 'cave_lantern', x: 8.2, y: 5.5, scale: 0.95 },
      { id: 'cl_4', kind: 'cave_lantern', x: -6.8, y: 0.8, scale: 0.95 },
      { id: 'cr_hero_1', kind: 'crystal_cluster', x: 10.6, y: 4.9, scale: 1.28 },
      { id: 'cr_hero_2', kind: 'crystal_cluster', x: 16.5, y: 12.2, scale: 1.32 },
    ];

    for (const fx of fixtures) {
      if (fx.x >= cMinX && fx.x < cMaxX && fx.y >= cMinY && fx.y < cMaxY) {
        props.push({
          id: fx.id,
          kind: fx.kind,
          x: fx.x,
          y: fx.y,
          scale: fx.scale,
          variant: 0,
          canopyRadius: 0,
          solidRadius: 0,
          swayOffset: 0,
          caveId: fx.caveId,
        });
      }
    }

    const chunk: WorldChunk = {
      cx,
      cy,
      key,
      tiles,
      props,
      canopyProps: [],
      lastUsed: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    };
    this.chunkCache.set(key, chunk);
    if (this.chunkCache.size > this.maxCachedChunks) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, c] of this.chunkCache.entries()) {
        if (c.lastUsed < oldestTime) {
          oldestTime = c.lastUsed;
          oldestKey = k;
        }
      }
      if (oldestKey) this.chunkCache.delete(oldestKey);
    }
    return chunk;
  }

  getTileAt(tx: number, ty: number): TileData {
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cy);
    const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx];
  }

  getHabitatAt(wx: number, wy: number): HabitatKind | null {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (tile.kind === 'cave_crystal_water') return 'crystal_cavern';
    if (tile.kind === 'cave_deep_water') return 'cave_river';
    if (tile.kind === 'cave_water') return 'cave_pool';
    return null;
  }

  getZoneLabelAt(wx: number, wy: number): string {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (Math.hypot(wx - this.exitPos.x, wy - this.exitPos.y) < 3.5) return 'Lối ra cửa hang';
    if (tile.kind === 'cave_crystal_water') return 'Mật hồ pha lê ngầm';
    if (tile.kind === 'cave_deep_water') return 'Sông đá ngầm';
    if (tile.kind === 'cave_moss') return 'Thảm rêu phát sáng';
    return 'Hang Động Ngầm';
  }

  isWalkable(wx: number, wy: number, radius = 0.24): boolean {
    const samples = [
      [wx - radius, wy - radius],
      [wx + radius, wy - radius],
      [wx - radius, wy + radius],
      [wx + radius, wy + radius],
    ];
    for (const [sx, sy] of samples) {
      const tile = this.getTileAt(Math.floor(sx), Math.floor(sy));
      if (isSolidTerrainTile(tile.kind)) return false;
    }

    const minCX = Math.floor((wx - 1.0) / CHUNK_SIZE);
    const maxCX = Math.floor((wx + 1.0) / CHUNK_SIZE);
    const minCY = Math.floor((wy - 1.0) / CHUNK_SIZE);
    const maxCY = Math.floor((wy + 1.0) / CHUNK_SIZE);
    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const chunk = this.getChunk(cx, cy);
        for (const p of chunk.props) {
          if (p.solidRadius <= 0) continue;
          if (Math.hypot(wx - p.x, wy - p.y) < p.solidRadius + radius * 0.65) {
            return false;
          }
        }
      }
    }
    return true;
  }

  findNearbyWaterTarget(
    px: number,
    py: number,
    facing: 'up' | 'down' | 'left' | 'right',
    maxDist = 5.4
  ): { x: number; y: number; habitat: HabitatKind } | null {
    const dirVec = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[facing];

    for (let step = 1.0; step <= maxDist; step += 0.35) {
      const wx = px + dirVec[0] * step;
      const wy = py + dirVec[1] * step;
      const hab = this.getHabitatAt(wx, wy);
      if (hab) {
        return { x: wx, y: wy, habitat: hab };
      }
    }
    return null;
  }

  isNearExit(px: number, py: number, maxDist = 2.0): boolean {
    return Math.hypot(px - this.exitPos.x, py - this.exitPos.y) <= maxDist;
  }
}

export interface CityInteractiveSpot {
  id: string;
  kind: 'exit_city' | 'open_shop' | 'open_inn' | 'open_market' | 'open_arena' | 'open_pavilion';
  x: number;
  y: number;
  label: string;
}

/**
 * Harbor City Hub ("Thành Phố Ngư Hải") with seamless vast Ocean ("Biển Đông Hải")
 * extending infinitely to the east off the harbor pier!
 */
export class CityWorldGenerator {
  readonly seed: string;
  readonly spawnPos = { x: 0.5, y: 2.5 };
  readonly dockLaunchPos = { x: 16.5, y: 2.5 };
  readonly oceanEntryPos = { x: 20.5, y: 2.5 };
  readonly spots: CityInteractiveSpot[] = [
    { id: 'spot_exit', kind: 'exit_city', x: -10.5, y: 2.5, label: 'Về Rừng Cổ Thụ' },
    { id: 'spot_shop', kind: 'open_shop', x: -4.5, y: -3.2, label: 'Tiệm Cần & Thuyền' },
    { id: 'spot_inn', kind: 'open_inn', x: 3.5, y: -3.2, label: 'Quán Ăn & Đan Dược' },
    { id: 'spot_market', kind: 'open_market', x: -4.5, y: 8.2, label: 'Chợ, Nhiệm Vụ & Bản Đồ' },
    { id: 'spot_pavilion', kind: 'open_pavilion', x: 3.5, y: 8.2, label: 'Võ Đường Công Pháp' },
    { id: 'spot_arena', kind: 'open_arena', x: 9.5, y: -3.2, label: 'Đấu Trường Câu Cá AI' },
  ];
  private readonly chunkCache = new Map<string, WorldChunk>();

  constructor(seed: string) {
    this.seed = sanitizeSeed(seed);
  }

  private sampleCityTile(tx: number, ty: number): TileKind {
    // Endless East Ocean starting at x >= 15 (except wooden harbor pier!)
    if (tx >= 15) {
      if (tx <= 19 && ty >= 1 && ty <= 3) return 'dock';
      if (tx < 27) return 'ocean_shallow';
      if (tx < 42) return 'ocean_mid';
      return 'ocean_deep';
    }
    if (tx === 14) {
      if (ty >= 1 && ty <= 3) return 'dock';
      return 'sand';
    }
    if (tx === 13) return 'sand';

    // City west road leading back to forest arch
    if (ty >= 1 && ty <= 3 && tx >= -14 && tx <= 13) return 'city_road';
    // North-south boulevard
    if (tx >= -1 && tx <= 1 && ty >= -6 && ty <= 10) return 'city_road';
    // Central cobblestone plaza
    if (tx >= -6 && tx <= 6 && ty >= -1 && ty <= 5) return 'city_plaza';
    // Outer stone town floor
    if (tx >= -14 && tx <= 12 && ty >= -10 && ty <= 13) return 'city_stone';
    // Soft green perimeter meadow
    return 'grass_lush';
  }

  getChunk(cx: number, cy: number): WorldChunk {
    const key = `city_${chunkKey(cx, cy)}`;
    const cached = this.chunkCache.get(key);
    if (cached) return cached;

    const tiles: TileData[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const props: WorldProp[] = [];
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = cx * CHUNK_SIZE + lx;
        const ty = cy * CHUNK_SIZE + ly;
        const kind = this.sampleCityTile(tx, ty);
        const variant = Math.abs(tx * 7 + ty * 13) % 3;
        tiles[ly * CHUNK_SIZE + lx] = {
          kind,
          biome: isOceanTile(kind) ? 'ocean' : 'ancient_forest',
          elevation: 0.45,
          moisture: isOceanTile(kind) ? 1 : 0.4,
          flowX: isOceanTile(kind) ? 0.35 : 0,
          flowY: isOceanTile(kind) ? 0.15 : 0,
          shade: 0,
          hasLily: false,
          variant,
        };
      }
    }

    const cMinX = cx * CHUNK_SIZE;
    const cMaxX = (cx + 1) * CHUNK_SIZE;
    const cMinY = cy * CHUNK_SIZE;
    const cMaxY = (cy + 1) * CHUNK_SIZE;

    const townProps: WorldProp[] = [
      { id: 'c_arch_exit', kind: 'city_arch', x: -10.5, y: 2.5, scale: 1.1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0, portalTarget: 'surface', label: 'Về Rừng Cổ Thụ' },
      { id: 'c_shop', kind: 'city_shop', x: -4.5, y: -4.5, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0.9, swayOffset: 0, portalTarget: 'shop', label: 'Tiệm Cần & Thuyền' },
      { id: 'c_inn', kind: 'city_inn', x: 3.5, y: -4.5, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0.9, swayOffset: 0, portalTarget: 'inn', label: 'Quán Ăn & Đan Dược' },
      { id: 'c_arena', kind: 'city_arena', x: 9.5, y: -4.5, scale: 1.28, variant: 0, canopyRadius: 0, solidRadius: 0.9, swayOffset: 0, portalTarget: 'arena', label: 'Đấu Trường Câu Cá AI' },
      { id: 'c_market', kind: 'city_market', x: -4.5, y: 6.8, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0.9, swayOffset: 0, portalTarget: 'market', label: 'Chợ, Nhiệm Vụ & Bản Đồ' },
      { id: 'c_pavilion', kind: 'city_pavilion', x: 3.5, y: 6.8, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0.9, swayOffset: 0, portalTarget: 'pavilion', label: 'Võ Đường Công Pháp' },
      { id: 'c_l1', kind: 'lantern', x: -1.5, y: 0.5, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'c_l2', kind: 'lantern', x: 1.5, y: 0.5, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'c_l3', kind: 'lantern', x: 15.2, y: 0.6, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'c_l4', kind: 'lantern', x: 18.8, y: 0.6, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'c_buoy_1', kind: 'buoy', x: 26.5, y: -1.5, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0.5 },
      { id: 'c_buoy_2', kind: 'buoy', x: 26.5, y: 6.5, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 1.7 },
      { id: 'c_buoy_3', kind: 'buoy', x: 42.5, y: 2.5, scale: 1.15, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 2.4 },
      { id: 'c_bar_1', kind: 'city_barrel', x: 13.8, y: 0.5, scale: 1, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
    ];

    for (const p of townProps) {
      if (p.x >= cMinX && p.x < cMaxX && p.y >= cMinY && p.y < cMaxY) {
        props.push(p);
      }
    }

    const chunk: WorldChunk = { cx, cy, key, tiles, props, canopyProps: [], lastUsed: Date.now() };
    this.chunkCache.set(key, chunk);
    return chunk;
  }

  getTileAt(tx: number, ty: number): TileData {
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cy);
    const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx];
  }

  getHabitatAt(wx: number, wy: number): HabitatKind | null {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (tile.kind === 'ocean_deep') return 'ocean_deep';
    if (tile.kind === 'ocean_mid') return 'ocean_deep';
    if (tile.kind === 'ocean_shallow') return 'ocean_shallow';
    return null;
  }

  getZoneLabelAt(wx: number, wy: number): string {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (tile.kind === 'ocean_deep' || tile.kind === 'ocean_mid') return 'Biển khơi sâu thẳm';
    if (tile.kind === 'ocean_shallow') return 'Biển ven cảng Ngư Hải';
    if (tile.kind === 'dock') return 'Cầu cảng xuất khơi';
    return 'Thành Phố Ngư Hải';
  }

  isWalkable(wx: number, wy: number, onBoat: boolean, deepAccess: boolean, radius = 0.24): boolean {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    if (onBoat) {
      if (isOceanTile(tile.kind)) {
        if ((tile.kind === 'ocean_deep') && !deepAccess) return false;
        return true;
      }
      if (tile.kind === 'dock') return true;
      return false;
    }

    const samples = [
      [wx - radius, wy - radius],
      [wx + radius, wy - radius],
      [wx - radius, wy + radius],
      [wx + radius, wy + radius],
    ];
    for (const [sx, sy] of samples) {
      const t = this.getTileAt(Math.floor(sx), Math.floor(sy));
      if (isWaterTile(t.kind)) return false;
    }
    return true;
  }

  findNearbyWaterTarget(
    px: number,
    py: number,
    facing: 'up' | 'down' | 'left' | 'right',
    maxDist = 5.4
  ): { x: number; y: number; habitat: HabitatKind } | null {
    const dirVec = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[facing];
    for (let step = 1.0; step <= maxDist; step += 0.35) {
      const wx = px + dirVec[0] * step;
      const wy = py + dirVec[1] * step;
      const hab = this.getHabitatAt(wx, wy);
      if (hab) return { x: wx, y: wy, habitat: hab };
    }
    return null;
  }

  findNearbySpot(px: number, py: number, maxDist = 2.6): CityInteractiveSpot | null {
    for (const spot of this.spots) {
      if (Math.hypot(px - spot.x, py - spot.y) <= maxDist) return spot;
    }
    return null;
  }

  isNearBoatDock(px: number, py: number): boolean {
    return px >= 13.5 && px <= 21.5 && py >= 0 && py <= 5;
  }
}

/**
 * Radiation Lake Generator ("Hồ Phóng Xạ Cấp 1 -> Cấp 100").
 * Visuals intensify dramatically from eerie lime pools (Lv 1–20) to neon emerald (Lv 21–59)
 * to volatile violet-lime reactor cores (Lv 60–100)!
 */
export class RadiationWorldGenerator {
  readonly seed: string;
  readonly level: number;
  readonly spawnPos = { x: -8.5, y: 0.5 };
  readonly exitPos = { x: -12.5, y: 0.5 };
  private readonly chunkCache = new Map<string, WorldChunk>();

  constructor(seed: string, level: number) {
    this.seed = sanitizeSeed(seed);
    this.level = Math.max(1, Math.min(100, Math.round(level)));
  }

  private sampleRadTile(tx: number, ty: number): TileKind {
    const wx = tx + 0.5;
    const wy = ty + 0.5;
    const dLake = Math.hypot((wx - 2.5) / 8.5, wy / 7.2);
    if (dLake < 0.48) {
      return this.level >= 50 ? 'rad_water_core' : this.level >= 20 ? 'rad_water_high' : 'rad_water_low';
    }
    if (dLake < 0.85) {
      return this.level >= 65 ? 'rad_water_high' : 'rad_water_low';
    }
    if (dLake < 1.15) return 'rad_ash';
    return (tx + ty) % 3 === 0 ? 'rad_ash' : 'rad_soil';
  }

  getChunk(cx: number, cy: number): WorldChunk {
    const key = `rad_${this.level}_${chunkKey(cx, cy)}`;
    const cached = this.chunkCache.get(key);
    if (cached) return cached;

    const tiles: TileData[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const props: WorldProp[] = [];
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = cx * CHUNK_SIZE + lx;
        const ty = cy * CHUNK_SIZE + ly;
        const kind = this.sampleRadTile(tx, ty);
        const variant = Math.abs(tx * 11 + ty * 7 + this.level) % 3;
        tiles[ly * CHUNK_SIZE + lx] = {
          kind,
          biome: 'radiation',
          elevation: 0.4,
          moisture: isRadiationWaterTile(kind) ? 1 : 0.25,
          flowX: 0,
          flowY: 0,
          shade: 0,
          hasLily: false,
          variant,
        };
      }
    }

    const cMinX = cx * CHUNK_SIZE;
    const cMaxX = (cx + 1) * CHUNK_SIZE;
    const cMinY = cy * CHUNK_SIZE;
    const cMaxY = (cy + 1) * CHUNK_SIZE;

    const radProps: WorldProp[] = [
      { id: 'r_exit', kind: 'city_arch', x: -12.5, y: 0.5, scale: 1.08, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0, portalTarget: 'city', label: 'Về Thành Phố Ngư Hải' },
      { id: 'r_sign', kind: 'rad_sign', x: -7.5, y: -2.2, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'r_c1', kind: 'rad_crystal', x: -6.5, y: 4.5, scale: 1.2, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'r_c2', kind: 'rad_crystal', x: 11.5, y: -4.2, scale: 1.35, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'r_c3', kind: 'rad_crystal', x: 10.5, y: 5.6, scale: 1.3, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'r_c4', kind: 'rad_crystal', x: 1.5, y: -8.2, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
      { id: 'r_c5', kind: 'rad_crystal', x: 2.5, y: 8.5, scale: 1.25, variant: 0, canopyRadius: 0, solidRadius: 0, swayOffset: 0 },
    ];
    for (const p of radProps) {
      if (p.x >= cMinX && p.x < cMaxX && p.y >= cMinY && p.y < cMaxY) {
        props.push(p);
      }
    }

    const chunk: WorldChunk = { cx, cy, key, tiles, props, canopyProps: [], lastUsed: Date.now() };
    this.chunkCache.set(key, chunk);
    return chunk;
  }

  getTileAt(tx: number, ty: number): TileData {
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cy);
    const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx];
  }

  getHabitatAt(wx: number, wy: number): HabitatKind | null {
    const tile = this.getTileAt(Math.floor(wx), Math.floor(wy));
    return isRadiationWaterTile(tile.kind) ? 'radiation_lake' : null;
  }

  getZoneLabelAt(_wx: number, _wy: number): string {
    return `Hồ Phóng Xạ Cấp ${this.level}`;
  }

  isWalkable(wx: number, wy: number, radius = 0.24): boolean {
    const samples = [
      [wx - radius, wy - radius],
      [wx + radius, wy - radius],
      [wx - radius, wy + radius],
      [wx + radius, wy + radius],
    ];
    for (const [sx, sy] of samples) {
      const t = this.getTileAt(Math.floor(sx), Math.floor(sy));
      if (isWaterTile(t.kind)) return false;
    }
    return true;
  }

  findNearbyWaterTarget(
    px: number,
    py: number,
    facing: 'up' | 'down' | 'left' | 'right',
    maxDist = 5.4
  ): { x: number; y: number; habitat: HabitatKind } | null {
    const dirVec = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[facing];
    for (let step = 1.0; step <= maxDist; step += 0.35) {
      const wx = px + dirVec[0] * step;
      const wy = py + dirVec[1] * step;
      const hab = this.getHabitatAt(wx, wy);
      if (hab) return { x: wx, y: wy, habitat: hab };
    }
    return null;
  }

  isNearExit(px: number, py: number, maxDist = 2.2): boolean {
    return Math.hypot(px - this.exitPos.x, py - this.exitPos.y) <= maxDist;
  }
}
