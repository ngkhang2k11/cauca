import test from 'node:test';
import assert from 'node:assert/strict';
import { hashSeed, sanitizeSeed, generateRandomSeed, mulberry32 } from './rng';
import {
  CHUNK_SIZE,
  CaveWorldGenerator,
  POND_CELL_SIZE,
  SeededWorldGenerator,
  SPAWN_POINT,
  isWaterTile,
} from './worldGen';
import {
  buildCatchRecord,
  computeBiteDelaySeconds,
  computeCastDistance,
  rollFishForHabitat,
  sanitizeCaughtMap,
  stepReelSimulation,
} from './fishingLogic';
import { FISH_SPECIES, ROD_TIERS } from './fishCatalog';
import {
  advanceCultivation,
  computePlayerPower,
  formatBigNumber,
  getRadiationLakePower,
  getXpRequiredForStage,
} from './cultivation';
import { createInitialRpgState } from './citySystems';
import {
  TOURNAMENT_RIVALS,
  TOURNAMENT_TIERS,
  recordPlayerContestCatch,
  startTournamentSession,
  tickTournamentState,
} from './tournament';
import {
  buildSaveSignature,
  chunkIceCandidates,
  packSaveBlob,
  parseIcePayload,
  unpackSaveBlob,
  utf8ByteLength,
} from './syncHelpers';
import {
  CULTIVATION_SKILLS,
  PET_COMPANIONS,
  WEATHER_LIST,
  breedMutantFish,
  computePondPassiveStones,
  createAuctionSession,
  createDuelState,
  createRoamingAiMasters,
  createTribulation,
  getLiveBaitBonus,
  getSkillForPath,
  getWeatherDef,
  pickAiCoachTip,
  pickNextWeather,
  rollFishSkillCast,
  rollRelicLoot,
  tickAuctionLots,
  tickDuelState,
} from './advancedSystems';
import type { BiomeKind, CultivationPathId } from './types';

test('seed sanitization and deterministic hashing produce repeatable worlds', () => {
  assert.equal(sanitizeSeed('  suoi-ab12!  '), 'SUOI-AB12');
  assert.equal(sanitizeSeed(''), 'SUOI-7K4M');
  assert.equal(hashSeed('SUOI-7K4M'), hashSeed('SUOI-7K4M'));
  assert.notEqual(hashSeed('SUOI-7K4M'), hashSeed('SUOI-9X2P'));

  const rnd = mulberry32(42);
  const generated = generateRandomSeed(rnd);
  assert.match(generated, /^[A-Z]+-[A-Z0-9]{4}$/);
});

test('spawn clearing overlooks signature pond, hidden pond is concealed, and forest has dense towering canopies', () => {
  const gen = new SeededWorldGenerator('SUOI-7K4M');
  assert.equal(gen.isWalkable(SPAWN_POINT.x, SPAWN_POINT.y), true);

  const target = gen.findNearbyWaterTarget(SPAWN_POINT.x, SPAWN_POINT.y, 'right', 6.5);
  assert.ok(target !== null, 'Expected water directly east of spawn dock');

  const pondCenterTile = gen.getTileAt(15, 14);
  assert.equal(isWaterTile(pondCenterTile.kind), true);
  assert.ok(
    gen.isPointUnderCanopy(14.0, 9.0) || gen.getTileAt(14, 10).shade > 0.25,
    'Expected ancient tree canopy shading over the north rim of the signature pond'
  );

  // Check guaranteed completely hidden canopy pond west of spawn
  const hiddenPond = gen.getPondAtCell(-1, 0);
  assert.ok(hiddenPond !== null && hiddenPond.isHiddenCanopy, 'Expected guaranteed hidden canopy pond at (-1,0)');
  assert.equal(gen.getHabitatAt(hiddenPond.cx, hiddenPond.cy), 'hidden_canopy_pond');

  const cx = Math.floor(hiddenPond.cx / CHUNK_SIZE);
  const cy = Math.floor(hiddenPond.cy / CHUNK_SIZE);
  const chunk = gen.getChunk(cx, cy);
  const veilCover = chunk.props.find((p) => p.isHiddenCover && p.solidRadius === 0);
  assert.ok(veilCover !== undefined, 'Expected non-solid overhead veil canopy concealing the hidden pond');

  // Verify deep forest chunks are densely filled with wide canopy scale variance (including giant crowns > 1.9!)
  let totalTrees = 0;
  let minScale = Infinity;
  let maxScale = 0;
  for (let fy = 4; fy <= 6; fy++) {
    for (let fx = 4; fx <= 6; fx++) {
      const fchunk = gen.getChunk(fx, fy);
      for (const t of fchunk.canopyProps) {
        totalTrees++;
        minScale = Math.min(minScale, t.scale);
        maxScale = Math.max(maxScale, t.scale);
      }
    }
  }
  assert.ok(totalTrees >= 45, `Expected dense canopy-dominated forest chunks, got ${totalTrees} trees across 9 chunks`);
  assert.ok(maxScale >= 1.9, `Expected colossal emergent tree canopies (>=1.9), got maxScale=${maxScale}`);
  assert.ok(maxScale - minScale >= 0.9, `Expected wide canopy scale range, got ${minScale.toFixed(2)}..${maxScale.toFixed(2)}`);
});

test('world generates all 5 surface biomes, sparse ponds, cave entrances, and non-blocking rocks', () => {
  const genA = new SeededWorldGenerator('ALPHA-1234');
  const genB = new SeededWorldGenerator('BETA-9876');

  const biomesSeen = new Set<BiomeKind>();
  let diffs = 0;
  for (let x = -450; x <= 450; x += 25) {
    for (let y = -450; y <= 450; y += 25) {
      const a = genA.getTileAt(x, y);
      biomesSeen.add(a.biome);
      if (a.kind !== genB.getTileAt(x, y).kind) diffs++;
    }
  }
  assert.equal(biomesSeen.size, 5, `Expected all 5 surface biomes across world, saw: ${[...biomesSeen].join(', ')}`);
  assert.ok(diffs > 20, `Expected distinct world tiles across seeds, got ${diffs}`);

  let ponds = 0;
  let cells = 0;
  for (let cy = -5; cy <= 5; cy++) {
    for (let cx = -5; cx <= 5; cx++) {
      if ((cx === 0 && cy === 0) || (cx === -1 && cy === 0)) continue;
      cells++;
      if (genA.getPondAtCell(cx, cy)) ponds++;
    }
  }
  assert.ok(POND_CELL_SIZE >= 70, `Expected very spacious pond grid, got ${POND_CELL_SIZE}`);
  assert.ok(ponds / cells < 0.48, `Expected sparse pond ratio, got ${ponds}/${cells}`);

  // Verify guaranteed cave entrance near spawn
  const starterCave = genA.findNearbyPortal(-3.5, 22.5, 2.0);
  assert.ok(starterCave !== null && starterCave.caveId === 'cave_0_0', 'Expected starter cave entrance near spawn');

  // Verify rocks and lanterns do not block walking paths
  for (let cy = -1; cy <= 1; cy++) {
    for (let cx = -1; cx <= 1; cx++) {
      const chunk = genA.getChunk(cx, cy);
      for (const prop of chunk.props) {
        if (prop.kind === 'rock' || prop.kind === 'lantern') {
          assert.equal(prop.solidRadius, 0, `Expected ${prop.kind} to be non-blocking`);
        }
      }
    }
  }
});

test('CaveWorldGenerator creates walkable entrance hall, exit ladder, crystal cavern lake, and underground river', () => {
  const cave = new CaveWorldGenerator('SUOI-7K4M', 'cave_0_0');
  assert.equal(cave.isWalkable(cave.spawnPos.x, cave.spawnPos.y), true);
  assert.equal(cave.isNearExit(cave.spawnPos.x, cave.spawnPos.y, 2.6), true);

  assert.equal(cave.getHabitatAt(13.5, 8.5), 'crystal_cavern');

  let foundRiver = false;
  for (let x = -18; x <= -6; x++) {
    if (cave.getHabitatAt(x, 0.5) === 'cave_river') {
      foundRiver = true;
      break;
    }
  }
  assert.equal(foundRiver, true, 'Expected subterranean river west of entrance hall');
});

test('expanded 132-species fish catalog enforces strict biome separation, ocean/radiation rolls, and reel physics', () => {
  assert.equal(FISH_SPECIES.length, 132, 'Expected 132 distinct fish species');
  assert.equal(ROD_TIERS.length, 8, 'Expected 8 rod tiers');

  const caveSpecies = FISH_SPECIES.filter((f) => f.biomes.includes('cave'));
  const oceanSpecies = FISH_SPECIES.filter((f) => f.biomes.includes('ocean'));
  const radSpecies = FISH_SPECIES.filter((f) => f.biomes.includes('radiation'));
  assert.equal(caveSpecies.length, 24, 'Expected 24 cave fish species');
  assert.equal(oceanSpecies.length, 15, 'Expected 15 ocean fish species');
  assert.equal(radSpecies.length, 12, 'Expected 12 radiation fish species');

  const ids = new Set<string>();
  for (const fish of FISH_SPECIES) {
    assert.match(fish.id, /^[a-z0-9_]+$/, `Fish id should be ASCII snake_case: ${fish.id}`);
    assert.equal(ids.has(fish.id), false, `Duplicate fish id: ${fish.id}`);
    assert.ok(fish.biomes.length > 0, `Fish must declare strict non-empty biomes: ${fish.id}`);
    ids.add(fish.id);
  }

  // Strict biome separation across cave, ocean, radiation, and bamboo_forest
  for (let i = 0; i < 10; i++) {
    const r = () => (i + 0.3) / 10;
    const bambooFish = rollFishForHabitat('pond', 2, r, 'bamboo_forest');
    assert.ok(bambooFish.biomes.includes('bamboo_forest'), `Unexpected cross-biome fish ${bambooFish.id} in bamboo_forest`);
    const oceanFish = rollFishForHabitat('ocean_deep', 4, r, 'ocean');
    assert.ok(oceanFish.biomes.includes('ocean'), `Unexpected cross-biome fish ${oceanFish.id} in ocean`);
    const radFish = rollFishForHabitat('radiation_lake', 6, r, 'radiation');
    assert.ok(radFish.biomes.includes('radiation'), `Unexpected cross-biome fish ${radFish.id} in radiation`);
    const caveFish = rollFishForHabitat('crystal_cavern', 3, r, 'cave');
    assert.ok(caveFish.biomes.includes('cave'), `Unexpected cross-biome fish ${caveFish.id} in cave`);
  }

  const caveFish = rollFishForHabitat('crystal_cavern', 3, () => 0.4, 'cave');
  assert.ok(caveFish.habitats.includes('crystal_cavern'));

  const legendaryFish = FISH_SPECIES.find((f) => f.rarity === 'legendary');
  assert.ok(legendaryFish !== undefined);

  const shortCast = computeCastDistance(0, 1);
  const fullCast = computeCastDistance(1, 8);
  assert.ok(fullCast > shortCast + 3);

  const crystalDelay = computeBiteDelaySeconds('crystal_cavern', 4, () => 0.5);
  const openDelay = computeBiteDelaySeconds('pond', 1, () => 0.5);
  assert.ok(crystalDelay < openDelay);

  const caught = buildCatchRecord(caveFish, 'crystal_cavern', {}, {}, () => 0.75, 'cave');
  assert.equal(caught.isNewSpecies, true);
  assert.equal(caught.biome, 'cave');

  const stepSafe = stepReelSimulation({
    dt: 0.1,
    reelingInput: true,
    progress: 0.4,
    tension: 0.2,
    thrashing: false,
    species: FISH_SPECIES[0],
    rodLevel: 2,
  });
  assert.ok(stepSafe.progress > 0.4);
  assert.equal(stepSafe.status, 'ongoing');

  const stepSnap = stepReelSimulation({
    dt: 0.5,
    reelingInput: true,
    progress: 0.5,
    tension: 0.85,
    thrashing: true,
    species: legendaryFish,
    rodLevel: 1,
  });
  assert.equal(stepSnap.status, 'snapped');
});

test('radiation lake power scales exponentially and cultivation breakthroughs multiply power', () => {
  const lv1 = getRadiationLakePower(1);
  const lv10 = getRadiationLakePower(10);
  const lv100 = getRadiationLakePower(100);
  assert.ok(lv10 > lv1 * 50, `Expected huge Lv1->Lv10 jump, got ${lv1} -> ${lv10}`);
  assert.ok(lv100 / lv1 > 1e18, `Expected Lv100/Lv1 > 1e18, got ${lv100 / lv1}`);
  assert.ok(formatBigNumber(lv100).length > 0);

  const rpg = createInitialRpgState();
  rpg.cultivation.pathId = 'hoa';
  const basePower = computePlayerPower(1, rpg);
  const req = getXpRequiredForStage(rpg.cultivation);
  rpg.cultivation.xp = req;
  const adv = advanceCultivation(rpg.cultivation);
  assert.equal(adv.didAdvance, true);
  assert.equal(adv.majorBreakthrough, false);
  rpg.cultivation = adv.next;
  assert.ok(computePlayerPower(1, rpg) > basePower);

  // Major realm breakthrough from Luyện Khí Tầng 9 -> Trúc Cơ Tầng 1
  rpg.cultivation = { pathId: 'hoa', realmIndex: 0, subStage: 9, xp: 999999 };
  const major = advanceCultivation(rpg.cultivation);
  assert.equal(major.didAdvance, true);
  assert.equal(major.majorBreakthrough, true);
  assert.equal(major.next.realmIndex, 1);
  assert.equal(major.next.subStage, 1);
});

test('AI tournament initializes masters, scores player catches, and finishes cleanly', () => {
  assert.equal(TOURNAMENT_RIVALS.length, 8);
  assert.equal(TOURNAMENT_TIERS.length, 3);

  let state = startTournamentSession(TOURNAMENT_TIERS[0], 'Tester', 'Luyện Khí', '#2d6a4f');
  assert.ok(state.standings.length >= 4);

  const sampleFish = FISH_SPECIES.find((f) => f.biomes.includes('ocean')) ?? FISH_SPECIES[0];
  const rec = buildCatchRecord(sampleFish, 'ocean_deep', {}, {}, () => 0.8, 'ocean');
  state = recordPlayerContestCatch(state, rec);
  const playerStanding = state.standings.find((s) => s.isPlayer);
  assert.ok(playerStanding && playerStanding.score > 0);

  state = tickTournamentState(state, 5, () => 0.05);
  assert.ok(state.remainingSec < TOURNAMENT_TIERS[0].durationSec);

  state = tickTournamentState(state, 999, () => 0.5);
  assert.equal(state.finished, true);
  assert.equal(state.remainingSec, 0);
});

test('caught map sanitization strips unknown keys and preserves all 132 valid species within 150-key limit', () => {
  const many: Record<string, number> = { hacked_species: 99 };
  for (const fish of FISH_SPECIES) {
    many[fish.id] = 2;
  }
  many.ca_chep_vang = -3;
  const cleaned = sanitizeCaughtMap(many);
  assert.equal('hacked_species' in cleaned, false);
  assert.equal('ca_chep_vang' in cleaned, false);
  assert.equal(Object.keys(cleaned).length, FISH_SPECIES.length - 1);
  assert.equal(cleaned.ca_thai_co_linh_ngam, 2);
});

test('sync helpers deduplicate unchanged saves and batch ICE candidates safely', () => {
  const base = {
    worldSeed: 'SUOI-7K4M',
    worldName: 'Hồ Yên',
    playerX: 10.1,
    playerY: 14.2,
    facing: 'right' as const,
    coins: 240,
    rodLevel: 2,
    totalCaught: 9,
    caughtCounts: { ca_ro_dong: 3, ca_anh_vu: 1 },
    bestWeights: { ca_anh_vu: 6.44, ca_ro_dong: 0.45 },
  };
  const sameDifferentKeyOrder = {
    ...base,
    playerX: 10.15,
    playerY: 14.18,
    caughtCounts: { ca_anh_vu: 1, ca_ro_dong: 3 },
    bestWeights: { ca_ro_dong: 0.45, ca_anh_vu: 6.44 },
  };
  assert.equal(buildSaveSignature(base), buildSaveSignature(sameDifferentKeyOrder));
  assert.notEqual(buildSaveSignature(base), buildSaveSignature({ ...base, coins: 245 }));

  const candidates = Array.from({ length: 12 }, (_, i) => ({
    candidate: `candidate:${i} 1 udp 2122260223 192.168.1.${i + 1} 50000 typ host`,
    sdpMid: '0',
    sdpMLineIndex: 0,
  }));
  const packed = chunkIceCandidates(candidates, 11500);
  assert.equal(packed.length, 1, 'Expected 12 normal ICE candidates to fit in 1 Firestore signal doc');
  assert.equal(parseIcePayload(packed[0]).length, 12);

  // Also test chunk splitting when byte budget is tiny
  const split = chunkIceCandidates(candidates, 320);
  assert.ok(split.length > 1);
  const unpackedCount = split.reduce((acc, p) => acc + parseIcePayload(p).length, 0);
  assert.equal(unpackedCount, 12);

  // Legacy single candidate object compatibility
  const legacy = parseIcePayload(JSON.stringify(candidates[0]));
  assert.equal(legacy.length, 1);
});

test('cultivation skills, fish counter-skills, weather, live bait, and relic loot behave predictably', () => {
  const paths: CultivationPathId[] = ['thuy', 'moc', 'hoa', 'bang', 'loi'];
  for (const pathId of paths) {
    const skill = CULTIVATION_SKILLS[pathId];
    assert.ok(skill && skill.cooldownSec > 0 && skill.progressBoost > 0, `Expected valid skill for ${pathId}`);
    assert.equal(getSkillForPath(pathId).pathId, pathId);
  }
  assert.equal(getSkillForPath(null).pathId, 'thuy');

  assert.equal(WEATHER_LIST.length, 5);
  assert.equal(getWeatherDef('eclipse').rareMult, 2.15);
  const nextWeather = pickNextWeather('clear', () => 0.45);
  assert.equal(nextWeather, 'mist');

  const radCast = rollFishSkillCast('common', true, () => 0.1);
  assert.ok(radCast !== null && radCast.id === 'rad_beam');
  const commonMiss = rollFishSkillCast('common', false, () => 0.99);
  assert.equal(commonMiss, null);

  const seq = [0.2, 0.7];
  let idx = 0;
  const shardLoot = rollRelicLoot('eclipse', true, () => seq[idx++]);
  assert.ok(shardLoot !== null && shardLoot.kind === 'rod_shard');
  assert.equal(rollRelicLoot('clear', false, () => 0.95), null);

  const rpg = createInitialRpgState();
  rpg.liveBait = {
    speciesId: 'ca_rong_do',
    name: 'Cá Rồng Đỏ',
    rarity: 'legendary',
    weightKg: 12,
    charges: 4,
  };
  const baitBonus = getLiveBaitBonus(rpg);
  assert.ok(baitBonus.rareLift > 2.0 && baitBonus.weightMult > 1.5);

  const basePower = computePlayerPower(2, createInitialRpgState());
  const boostedRpg = createInitialRpgState();
  boostedRpg.rodShards = 5;
  boostedRpg.activePetId = PET_COMPANIONS[3].id; // Xích Diệm Linh Điểu (x3.4)
  const boostedPower = computePlayerPower(2, boostedRpg);
  assert.ok(boostedPower > basePower * 6, `Expected strong shard + pet boost, got ${basePower} -> ${boostedPower}`);
});

test('sanctuary pond breeding, passive stones, auction ticking, tribulation, and 1v1 duels work correctly', () => {
  const parentA = {
    uid: 'p1',
    speciesId: 'ca_chep_vang',
    name: 'Cá Chép Vàng',
    weightKg: 3.5,
    rarity: 'rare' as const,
    color: '#d9982c',
    placedAtMs: 0,
  };
  const parentB = {
    uid: 'p2',
    speciesId: 'ca_ngoc_lam',
    name: 'Cá Ngọc Lam',
    weightKg: 4.2,
    rarity: 'epic' as const,
    color: '#3488a8',
    placedAtMs: 0,
  };
  const mutant = breedMutantFish(parentA, parentB, 'SUOI-7K4M', 1);
  assert.ok(mutant.name.includes('·') && mutant.weightKg > 0 && mutant.valueCoins > 0);

  const stones = computePondPassiveStones([parentA, parentB], 0, 5 * 60000);
  assert.ok(stones >= 20, `Expected passive spirit stones after 5 min, got ${stones}`);
  assert.equal(computePondPassiveStones([parentA], 0, 5000), 0);

  const lots = createAuctionSession('SUOI-7K4M', 1);
  assert.equal(lots.length, 3);
  const ticked = tickAuctionLots(lots, 10, () => 0.01);
  assert.ok(ticked[0].remainingSec < lots[0].remainingSec);
  const ended = tickAuctionLots(lots, 999, () => 0.9);
  assert.ok(ended.every((l) => l.sold));

  const trib = createTribulation(1);
  assert.equal(trib.active, true);
  assert.equal(trib.targetRealmIndex, 1);

  const masters = createRoamingAiMasters();
  assert.equal(masters.length, 8);
  let duel = createDuelState(masters[0], 20);
  duel.playerBestScore = 400;
  duel = tickDuelState(duel, 5, () => 0.05);
  assert.ok(duel.remainingSec < 45);
  duel = tickDuelState(duel, 999, () => 0.5);
  assert.equal(duel.finished, true);
  assert.equal(duel.winner, 'player');

  // Verify weather speeds up bite delay and boosts rare rolls without crossing biomes
  const clearDelay = computeBiteDelaySeconds('pond', 2, () => 0.5, createInitialRpgState(), 1.0);
  const eclipseDelay = computeBiteDelaySeconds('pond', 2, () => 0.5, createInitialRpgState(), 0.78);
  assert.ok(eclipseDelay < clearDelay, 'Expected eclipse weather to speed up bite delay');

  const boostedRpg = createInitialRpgState();
  boostedRpg.activePetId = PET_COMPANIONS[3].id;
  boostedRpg.liveBait = {
    speciesId: 'ca_rong_do',
    name: 'Cá Rồng Đỏ',
    rarity: 'legendary',
    weightKg: 10,
    charges: 4,
  };
  let raresWithBoost = 0;
  let raresWithoutBoost = 0;
  for (let i = 0; i < 40; i++) {
    const r = () => (i + 0.1) / 40;
    const f1 = rollFishForHabitat('ocean_deep', 2, r, 'ocean', createInitialRpgState(), 1.0);
    const f2 = rollFishForHabitat('ocean_deep', 2, r, 'ocean', boostedRpg, 2.15);
    assert.ok(f2.biomes.includes('ocean'));
    if (f1.rarity === 'rare' || f1.rarity === 'epic' || f1.rarity === 'legendary') raresWithoutBoost++;
    if (f2.rarity === 'rare' || f2.rarity === 'epic' || f2.rarity === 'legendary') raresWithBoost++;
  }
  assert.ok(raresWithBoost > raresWithoutBoost, `Expected weather+bait+pet to increase rare catches (${raresWithoutBoost} -> ${raresWithBoost})`);
});

test('v2 base-36 save blob packs all 132 species + RPG state losslessly and slashes size sharply', () => {
  const caughtCounts: Record<string, number> = {};
  const bestWeights: Record<string, number> = {};
  FISH_SPECIES.forEach((f, idx) => {
    caughtCounts[f.id] = idx + 1;
    bestWeights[f.id] = Number((1.25 + (idx % 35) * 0.73).toFixed(2));
  });
  const payload = {
    worldSeed: 'SUOI-9X2K',
    worldName: 'Hồ Đại Ngàn',
    playerX: -124.5,
    playerY: 88.2,
    facing: 'left' as const,
    coins: 123456789012,
    rodLevel: 8,
    totalCaught: 7503,
    timeOfDay: 0.642,
    caughtCounts,
    bestWeights,
    rpgCompact: {
      pathId: 'loi' as const,
      realmIndex: 7,
      subStage: 5,
      xp: 987654,
      boatLevel: 3,
      spiritStones: 420,
      rodShards: 14,
      secretKeys: 6,
      duelWins: 11,
      activePetId: 'pet_phoenix_ember',
      ownedPets: ['pet_turtle_jade', 'pet_koi_star', 'pet_phoenix_ember'],
      unlockedRadLevel: 72,
    },
  };

  const legacyBytes = utf8ByteLength(JSON.stringify(payload));
  const blob = packSaveBlob(payload);
  const packedBytes = utf8ByteLength(blob);
  console.log(`Compression benchmark (132 species + RPG): legacy=${legacyBytes}B -> packed=${packedBytes}B`);

  assert.ok(packedBytes < legacyBytes * 0.2, `Expected >80% size reduction: ${legacyBytes}B -> ${packedBytes}B`);
  assert.ok(packedBytes < 1150, `Expected maxed 132-species blob < 1150B, got ${packedBytes}B`);

  const unpacked = unpackSaveBlob(blob);
  assert.ok(unpacked !== null);
  assert.equal(unpacked.worldSeed, payload.worldSeed);
  assert.equal(unpacked.worldName, payload.worldName);
  assert.equal(unpacked.playerX, payload.playerX);
  assert.equal(unpacked.playerY, payload.playerY);
  assert.equal(unpacked.facing, payload.facing);
  assert.equal(unpacked.coins, payload.coins);
  assert.equal(unpacked.rodLevel, 8);
  assert.equal(unpacked.totalCaught, 7503);
  assert.equal(Object.keys(unpacked.caughtCounts).length, FISH_SPECIES.length);
  assert.equal(unpacked.bestWeights[FISH_SPECIES[0].id], bestWeights[FISH_SPECIES[0].id]);
  assert.equal(unpacked.bestWeights[FISH_SPECIES[FISH_SPECIES.length - 1].id], bestWeights[FISH_SPECIES[FISH_SPECIES.length - 1].id]);
  assert.deepEqual(unpacked.rpgCompact, payload.rpgCompact);

  // Typical early/mid-game save (15 species) stays comfortably < 1 KiB (1 Firestore write unit!)
  const midCounts: Record<string, number> = {};
  const midWeights: Record<string, number> = {};
  FISH_SPECIES.slice(0, 15).forEach((f, idx) => {
    midCounts[f.id] = idx + 1;
    midWeights[f.id] = Number((1.5 + idx * 0.6).toFixed(2));
  });
  const midBlob = packSaveBlob({ ...payload, caughtCounts: midCounts, bestWeights: midWeights });
  const midBytes = utf8ByteLength(midBlob);
  console.log(`Compression benchmark (15 species + RPG): packed=${midBytes}B`);
  assert.ok(midBytes < 300, `Expected mid-game packed save < 300B, got ${midBytes}B`);
});

test('Vạn Cân raid bosses require co-op pulling, preserve >10,000 kg records, and smart AI coaching adapts', () => {
  const bosses = FISH_SPECIES.filter((f) => f.isRaidBoss);
  assert.equal(bosses.length, 10, 'Expected 10 Vạn Cân Raid Boss species');
  for (const boss of bosses) {
    assert.ok(boss.maxWeightKg >= 4000, `Expected massive weight for ${boss.id}`);
    assert.ok((boss.minAnglersRequired ?? 0) >= 2 && (boss.minAnglersRequired ?? 0) <= 5, `Invalid minAnglersRequired on ${boss.id}`);
  }
  const topBoss = FISH_SPECIES.find((f) => f.id === 'ca_thuy_long_van_can');
  assert.ok(topBoss && topBoss.minAnglersRequired === 5);

  // Solo vs 5-angler team on a 5-angler raid boss
  const soloStep = stepReelSimulation({
    dt: 0.2,
    reelingInput: true,
    progress: 0.35,
    tension: 0.25,
    thrashing: false,
    species: topBoss,
    rodLevel: 8,
    activeAnglers: 1,
    requiredAnglers: 5,
  });
  const teamStep = stepReelSimulation({
    dt: 0.2,
    reelingInput: true,
    progress: 0.35,
    tension: 0.25,
    thrashing: false,
    species: topBoss,
    rodLevel: 8,
    activeAnglers: 5,
    requiredAnglers: 5,
  });
  const soloGain = soloStep.progress - 0.35;
  const teamGain = teamStep.progress - 0.35;
  assert.ok(teamGain > soloGain * 4, `Expected 5-angler team to pull much faster (gain ${soloGain.toFixed(4)} vs ${teamGain.toFixed(4)})`);
  assert.ok(teamStep.tension < soloStep.tension, `Expected 5-angler team to generate lower line tension (${soloStep.tension.toFixed(4)} vs ${teamStep.tension.toFixed(4)})`);

  // Smart AI coach tips adapt to state
  assert.match(pickAiCoachTip({ thrashing: false, tension: 0.3, hasFishSkill: false, skillReady: false, stunned: false, missingAnglers: 3 }), /\[H\]/);
  assert.match(pickAiCoachTip({ thrashing: false, tension: 0.3, hasFishSkill: true, skillReady: true, stunned: false, missingAnglers: 0 }), /\[Q\]/);
  assert.match(pickAiCoachTip({ thrashing: true, tension: 0.85, hasFishSkill: false, skillReady: false, stunned: false, missingAnglers: 0 }), /Thả tay/);
  assert.match(pickAiCoachTip({ thrashing: false, tension: 0.3, hasFishSkill: false, skillReady: false, stunned: true, missingAnglers: 0 }), /choáng/);

  // >10,000 kg record round-trips cleanly through catch record, sanitizer, and v2 save blob
  const radBoss = FISH_SPECIES.find((f) => f.id === 'ca_than_long_phan_xa');
  assert.ok(radBoss && radBoss.maxWeightKg === 22000);
  const record = buildCatchRecord(radBoss, 'radiation_lake', {}, {}, () => 0.2, 'radiation');
  assert.ok(record.weightKg > 10000);
  const sanitized = sanitizeCaughtMap({ [radBoss.id]: 12345.67 }, true);
  assert.equal(sanitized[radBoss.id], 12345.67);
  const packed = packSaveBlob({
    worldSeed: 'SUOI-7K4M',
    worldName: 'Hồ Vạn Cân',
    playerX: 1,
    playerY: 2,
    facing: 'down',
    coins: 50000,
    rodLevel: 8,
    totalCaught: 1,
    timeOfDay: 0.5,
    caughtCounts: { [radBoss.id]: 1 },
    bestWeights: { [radBoss.id]: 12345.67 },
  });
  const unpacked = unpackSaveBlob(packed);
  assert.ok(unpacked !== null);
  assert.equal(unpacked.bestWeights[radBoss.id], 12345.67);

  // Smart AI masters initialize with personality & fishing state fields
  const masters = createRoamingAiMasters();
  for (const m of masters) {
    assert.ok(['aggressive', 'tactician', 'chill', 'mentor'].includes(m.personality));
    assert.ok(m.aiState === 'fishing' || m.aiState === 'strolling');
    assert.equal(m.assistActive, false);
  }
});
