import {
  formatBigNumber,
  getCultivationPath,
  getRadiationCoinMult,
  getRadiationLakePower,
  getRadiationXpMult,
} from './cultivation';
import { getTreasureMapById } from './citySystems';
import { FISH_SPECIES, getRodTier } from './fishCatalog';
import type {
  BiomeKind,
  CatchRecord,
  FishRarity,
  FishSpecies,
  HabitatKind,
  RpgState,
} from './types';

export function computeCastDistance(charge: number, rodLevel: number): number {
  const clampedCharge = Math.max(0, Math.min(1, charge));
  const rod = getRodTier(rodLevel);
  return 1.55 + clampedCharge * (3.1 + Math.min(4.8, rod.castBonus * 0.45));
}

export function computeBiteDelaySeconds(
  habitat: HabitatKind,
  rodLevel: number,
  rand: () => number = Math.random,
  rpg?: RpgState,
  weatherBiteMult = 1
): number {
  const rod = getRodTier(rodLevel);
  const path = rpg ? getCultivationPath(rpg.cultivation.pathId) : null;
  const pathSpeedMult = path ? 1 - path.biteSpeedBonus : 1;
  const base = 2.0 + rand() * 2.8;
  let habitatMult = 1.0;
  if (habitat === 'radiation_lake') habitatMult = 0.78;
  else if (habitat === 'ocean_deep') habitatMult = 0.85;
  else if (habitat === 'ocean_shallow') habitatMult = 0.82;
  else if (habitat === 'crystal_cavern') habitatMult = 0.7;
  else if (habitat === 'hidden_canopy_pond') habitatMult = 0.72;
  else if (habitat === 'cave_river') habitatMult = 0.8;
  else if (habitat === 'shaded_pond') habitatMult = 0.78;
  else if (habitat === 'cave_pool') habitatMult = 0.84;
  else if (habitat === 'lily_pond') habitatMult = 0.82;
  else if (habitat === 'stream') habitatMult = 0.9;
  else if (habitat === 'deep_pond') habitatMult = 0.86;
  return Math.max(0.7, base * habitatMult * rod.biteSpeedMult * pathSpeedMult * weatherBiteMult);
}

const PET_RARE_BONUS: Record<string, number> = {
  pet_turtle_jade: 0.18,
  pet_koi_star: 0.32,
  pet_dragon_azure: 0.45,
  pet_phoenix_ember: 0.5,
};

function getActiveLuckLift(rpg?: RpgState, biome?: BiomeKind, weatherRareMult = 1): number {
  let lift = Math.max(1, weatherRareMult);
  if (!rpg) return lift;
  const path = getCultivationPath(rpg.cultivation.pathId);
  lift *= 1 + (path ? path.rareBonus : 0);
  if (rpg.activePetId && PET_RARE_BONUS[rpg.activePetId]) {
    lift *= 1 + PET_RARE_BONUS[rpg.activePetId];
  }
  if (rpg.liveBait && rpg.liveBait.charges > 0) {
    const r = rpg.liveBait.rarity;
    const baitMult =
      r === 'legendary' ? 2.6 : r === 'epic' ? 2.1 : r === 'rare' ? 1.65 : r === 'uncommon' ? 1.35 : 1.18;
    lift *= baitMult;
  }
  let foodBuffBonus = 0;
  for (const buff of rpg.activeBuffs) {
    if (buff.kind === 'luck' && buff.remainingCatches > 0) {
      foodBuffBonus += buff.value;
    }
  }
  if (foodBuffBonus > 0) lift *= 1 + foodBuffBonus;
  const activeMap = getTreasureMapById(rpg.activeMapId);
  if (activeMap && biome && activeMap.biome === biome && (rpg.ownedMaps[activeMap.id] ?? 0) > 0) {
    lift *= activeMap.rareLift;
  }
  return lift;
}

function rarityWeight(
  rarity: FishRarity,
  habitat: HabitatKind,
  rodLevel: number,
  rpg?: RpgState,
  biome?: BiomeKind,
  weatherRareMult = 1
): number {
  const rod = getRodTier(rodLevel);
  const luckLift = getActiveLuckLift(rpg, biome, weatherRareMult);
  const rareLift = (1 + rod.rareBonus * 2.2) * luckLift;
  const habitatLift =
    habitat === 'radiation_lake'
      ? 1.85
      : habitat === 'ocean_deep'
      ? 2.0
      : habitat === 'crystal_cavern'
      ? 2.15
      : habitat === 'hidden_canopy_pond'
      ? 1.95
      : habitat === 'cave_river'
      ? 1.45
      : habitat === 'cave_pool' || habitat === 'shaded_pond' || habitat === 'deep_pond'
      ? 1.35
      : habitat === 'stream'
      ? 1.15
      : 1.0;

  switch (rarity) {
    case 'common':
      return habitat === 'hidden_canopy_pond' || habitat === 'crystal_cavern' ? 24 : 56;
    case 'uncommon':
      return 28 * (1 + rod.rareBonus * 0.7);
    case 'rare':
      return 11.5 * rareLift * habitatLift;
    case 'epic':
      return (
        5.5 *
        rareLift *
        habitatLift *
        (habitat === 'hidden_canopy_pond' || habitat === 'crystal_cavern' || habitat === 'ocean_deep'
          ? 1.65
          : 1.0)
      );
    case 'legendary':
      return (
        2.6 *
        rareLift *
        habitatLift *
        (habitat === 'crystal_cavern' || habitat === 'ocean_deep'
          ? 2.0
          : habitat === 'hidden_canopy_pond' || habitat === 'radiation_lake'
          ? 1.8
          : 0.9)
      );
  }
}

/**
 * STRICT ecosystem rolling: ONLY fish belonging to the active biome can ever be caught.
 */
export function rollFishForHabitat(
  habitat: HabitatKind,
  rodLevel: number,
  rand: () => number = Math.random,
  biome?: BiomeKind,
  rpg?: RpgState,
  weatherRareMult = 1
): FishSpecies {
  const strictBiomePool = biome
    ? FISH_SPECIES.filter((f) => f.biomes.includes(biome) && f.habitats.includes(habitat))
    : FISH_SPECIES.filter((f) => f.habitats.includes(habitat));

  // If biome has fish but not for this exact sub-habitat (e.g. shallow vs deep), stay STRICTLY inside the biome!
  const sameBiomeFallback =
    strictBiomePool.length > 0
      ? strictBiomePool
      : biome
      ? FISH_SPECIES.filter((f) => f.biomes.includes(biome))
      : FISH_SPECIES;

  const finalPool = sameBiomeFallback.length > 0 ? sameBiomeFallback : FISH_SPECIES;

  const weights = finalPool.map((f) => rarityWeight(f.rarity, habitat, rodLevel, rpg, biome, weatherRareMult));
  const total = weights.reduce((acc, w) => acc + w, 0);
  let cursor = rand() * total;
  for (let i = 0; i < finalPool.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) return finalPool[i];
  }
  return finalPool[finalPool.length - 1];
}

export function computeFishPowerValue(species: FishSpecies, weightKg: number, radiationLevel?: number): number {
  const rarityMult: Record<FishRarity, number> = {
    common: 1,
    uncommon: 1.4,
    rare: 2.1,
    epic: 3.4,
    legendary: 6.2,
  };
  if (species.biomes.includes('radiation') && radiationLevel && radiationLevel >= 1) {
    return getRadiationLakePower(radiationLevel) * rarityMult[species.rarity] * (0.85 + Math.min(2, weightKg / 45));
  }
  if (species.biomes.includes('ocean')) {
    return 180 * rarityMult[species.rarity] * (0.8 + weightKg / 40);
  }
  if (species.biomes.includes('cave')) {
    return 48 * rarityMult[species.rarity] * (0.85 + weightKg / 12);
  }
  return 10 * rarityMult[species.rarity] * (0.85 + weightKg / 8);
}

export function buildCatchRecord(
  species: FishSpecies,
  habitat: HabitatKind,
  existingCounts: Record<string, number>,
  existingBestWeights: Record<string, number>,
  rand: () => number = Math.random,
  biome: BiomeKind = 'ancient_forest',
  rpg?: RpgState,
  radiationLevel?: number
): CatchRecord {
  const activeMap = rpg ? getTreasureMapById(rpg.activeMapId) : null;
  const mapActiveHere =
    activeMap && activeMap.biome === biome && rpg && (rpg.ownedMaps[activeMap.id] ?? 0) > 0;

  let weightMult = mapActiveHere ? activeMap.weightMult : 1;
  let coinBuff = 1;
  let xpBuff = 1;

  if (rpg) {
    const path = getCultivationPath(rpg.cultivation.pathId);
    if (path) {
      coinBuff += path.coinBonus - 1;
      xpBuff += path.xpBonus - 1;
    }
    for (const buff of rpg.activeBuffs) {
      if (buff.remainingCatches <= 0) continue;
      if (buff.kind === 'weight') weightMult += buff.value;
      if (buff.kind === 'coins') coinBuff += buff.value;
      if (buff.kind === 'xp') xpBuff += buff.value;
    }
  }

  const roll = Math.pow(rand(), mapActiveHere ? 0.92 : 1.32);
  const baseWeight = species.minWeightKg + (species.maxWeightKg - species.minWeightKg) * roll;
  const rawW = Math.min(1e12, baseWeight * weightMult);
  const weightKg = rawW >= 1000 ? Math.round(rawW) : Number(rawW.toFixed(2));
  const lengthCm = Math.round(
    species.minLengthCm + (species.maxLengthCm - species.minLengthCm) * (0.2 + 0.8 * roll)
  );

  const sizeBonus = 0.85 + roll * 0.55;
  const radCoinMult = biome === 'radiation' && radiationLevel ? getRadiationCoinMult(radiationLevel) : 1;
  const radXpMult = biome === 'radiation' && radiationLevel ? getRadiationXpMult(radiationLevel) : 1;

  const coinsEarned = Math.max(5, Math.round(species.baseValue * sizeBonus * coinBuff * radCoinMult));
  const rarityXpBase: Record<FishRarity, number> = {
    common: 18,
    uncommon: 38,
    rare: 92,
    epic: 210,
    legendary: 560,
  };
  const biomeXpMult = biome === 'ocean' ? 2.4 : biome === 'cave' ? 1.55 : 1;
  const xpEarned = Math.max(
    10,
    Math.round(rarityXpBase[species.rarity] * sizeBonus * biomeXpMult * xpBuff * radXpMult)
  );

  const prevCount = existingCounts[species.id] ?? 0;
  const prevBest = existingBestWeights[species.id] ?? 0;
  const fishPower = computeFishPowerValue(species, weightKg, radiationLevel);

  return {
    species,
    weightKg,
    lengthCm,
    coinsEarned,
    xpEarned,
    isNewSpecies: prevCount === 0,
    isNewBest: prevBest > 0 && weightKg > prevBest,
    habitat,
    biome,
    radiationLevel: biome === 'radiation' ? radiationLevel : undefined,
    powerDisplay: formatBigNumber(fishPower),
  };
}

export interface ReelStepResult {
  progress: number;
  tension: number;
  status: 'ongoing' | 'caught' | 'snapped' | 'escaped';
}

export function stepReelSimulation(params: {
  dt: number;
  reelingInput: boolean;
  progress: number;
  tension: number;
  thrashing: boolean;
  species: FishSpecies;
  rodLevel: number;
  powerRatio?: number; // fishPower / playerPower — dramatic gap for Radiation Lakes 1..100!
  tensionRelief?: number; // from cultivation path
  activeAnglers?: number; // player + assisting AI masters + nearby reeling P2P peers
  requiredAnglers?: number; // from species.minAnglersRequired (default 1)
}): ReelStepResult {
  const { dt, reelingInput, thrashing, species, rodLevel } = params;
  const rod = getRodTier(rodLevel);

  let progress = params.progress;
  let tension = params.tension;

  const required = Math.max(1, params.requiredAnglers ?? species.minAnglersRequired ?? 1);
  const helpers = Math.max(1, params.activeAnglers ?? 1);
  const rawRatio = params.powerRatio !== undefined ? Math.max(0.0001, Math.min(8.0, params.powerRatio)) : 1;

  // When a cultivator vastly overwhelms a fish (e.g. 29T vs 1M), solo power easily overcomes Vạn Cân boss requirements.
  const soloOverwhelm =
    rawRatio <= 0.02
      ? 0
      : rawRatio < 0.25
      ? (rawRatio - 0.02) / 0.23
      : 1;
  const rawMissingRatio = required > helpers ? required / helpers : 1;
  const missingRatio = 1 + (rawMissingRatio - 1) * soloOverwhelm;
  const teamBoost =
    helpers >= required
      ? 1 + Math.min(0.65, (helpers - required + 1) * 0.18)
      : Math.max(0.32, helpers / required) + (1 - Math.max(0.32, helpers / required)) * (1 - soloOverwhelm);

  const basePull = species.pullStrength / rod.tensionControl;
  // Scale pull realistically:
  // - fish stronger than player (>1): dramatic uphill battle
  // - player moderately stronger (0.05..1): clear satisfying advantage
  // - player overwhelmingly stronger (<=0.05): effortless reel-in!
  const dominanceMult =
    rawRatio > 1
      ? 1 + Math.log10(rawRatio + 0.01) * 1.45
      : rawRatio >= 0.05
      ? 0.22 + rawRatio * 0.78
      : Math.max(0.06, 0.22 * Math.pow(rawRatio / 0.05, 0.35));

  const pull = basePull * dominanceMult * Math.pow(missingRatio, 0.85);
  const relief = Math.max(0.45, 1 - (params.tensionRelief ?? 0) - Math.min(0.28, (helpers - 1) * 0.07));
  const thrashTensionBase = rawRatio < 1 ? 0.72 * Math.max(0.1, Math.pow(rawRatio, 0.45)) : 0.72;
  const dominateReelSpeed = rawRatio < 0.1 ? 1.85 : rawRatio < 0.5 ? 1.35 : 1.0;

  if (reelingInput) {
    if (thrashing) {
      tension += (thrashTensionBase + pull * 0.42) * relief * dt;
      progress += ((0.08 * teamBoost * dominateReelSpeed) / Math.max(0.32, Math.pow(rawRatio, 0.25))) * dt;
    } else {
      tension += (0.14 * (rawRatio < 0.1 ? 0.3 : 1) + pull * 0.14) * relief * dt;
      progress += ((0.36 * teamBoost * dominateReelSpeed) / Math.sqrt(Math.max(0.28, pull))) * dt;
    }
  } else {
    tension -= (thrashing ? 0.28 : 0.62) * dt;
    progress -= (thrashing ? 0.085 * pull : 0.045) * dt;
  }

  tension = Math.max(0, Math.min(1.05, tension));
  progress = Math.max(0, Math.min(1.0, progress));

  if (tension >= 1.0) {
    return { progress, tension: 1, status: 'snapped' };
  }
  if (progress >= 1.0) {
    return { progress: 1, tension, status: 'caught' };
  }
  if (progress <= 0) {
    return { progress: 0, tension, status: 'escaped' };
  }
  return { progress, tension, status: 'ongoing' };
}

export function clampCoord(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-999999, Math.min(999999, Number(v.toFixed(2))));
}

/**
 * Moves a bobber toward a desired point while strictly clamping it to water tiles
 * so reeling or tug-of-war pulling never drags the bobber onto land.
 */
export function clampBobberToWater(
  curX: number,
  curY: number,
  targetX: number,
  targetY: number,
  isWaterAt: (x: number, y: number) => boolean
): { x: number; y: number } {
  if (isWaterAt(targetX, targetY)) {
    return { x: targetX, y: targetY };
  }
  // Try axis slides so the bobber glides cleanly along shorelines inside water
  if (isWaterAt(targetX, curY)) {
    return { x: targetX, y: curY };
  }
  if (isWaterAt(curX, targetY)) {
    return { x: curX, y: targetY };
  }
  // Binary backoff along movement segment to stay right on the water edge
  let bestX = curX;
  let bestY = curY;
  for (let i = 1; i <= 4; i++) {
    const t = 1 - i / 5;
    const mx = curX + (targetX - curX) * t;
    const my = curY + (targetY - curY) * t;
    if (isWaterAt(mx, my)) {
      bestX = mx;
      bestY = my;
      break;
    }
  }
  return { x: bestX, y: bestY };
}

export function sanitizeCaughtMap(raw: Record<string, number>, isWeight = false): Record<string, number> {
  const allowedIds = new Set(FISH_SPECIES.map((f) => f.id));
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw || {})) {
    if (count >= 220) break;
    if (!allowedIds.has(k)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;
    out[k] = isWeight ? (v >= 1000 ? Math.min(1e12, Math.round(v)) : Number(v.toFixed(2))) : Math.min(100000, Math.round(v));
    count++;
  }
  return out;
}
