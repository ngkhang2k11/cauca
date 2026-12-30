export type Facing = 'up' | 'down' | 'left' | 'right';

export type GameScreenState = 'title' | 'playing' | 'paused';

export type WorldLayer = 'surface' | 'cave' | 'city' | 'ocean' | 'radiation';

export type BiomeKind =
  | 'ancient_forest'
  | 'bamboo_forest'
  | 'pine_highland'
  | 'autumn_maple'
  | 'willow_wetland'
  | 'grassland'
  | 'highland'
  | 'sakura_valley'
  | 'cave'
  | 'ocean'
  | 'radiation';

export type TileKind =
  | 'grass'
  | 'grass_lush'
  | 'grass_moss'
  | 'grass_autumn'
  | 'grass_pine'
  | 'grass_bamboo'
  | 'grass_meadow'
  | 'grass_highland'
  | 'grass_sakura'
  | 'world_border'
  | 'dirt'
  | 'sand'
  | 'pebble'
  | 'pond_shallow'
  | 'pond_mid'
  | 'pond_deep'
  | 'pond_hidden'
  | 'stream_shallow'
  | 'stream_deep'
  | 'dock'
  | 'cave_wall'
  | 'cave_floor'
  | 'cave_moss'
  | 'cave_water'
  | 'cave_deep_water'
  | 'cave_crystal_water'
  | 'city_stone'
  | 'city_plaza'
  | 'city_road'
  | 'ocean_shallow'
  | 'ocean_mid'
  | 'ocean_deep'
  | 'rad_soil'
  | 'rad_ash'
  | 'rad_water_low'
  | 'rad_water_high'
  | 'rad_water_core';

export type PropKind =
  | 'ancient_oak'
  | 'ancient_banyan'
  | 'willow'
  | 'pine'
  | 'bamboo'
  | 'maple'
  | 'bush'
  | 'fern'
  | 'flower_white'
  | 'flower_gold'
  | 'reed'
  | 'lily_pad'
  | 'lotus'
  | 'rock'
  | 'moss_log'
  | 'stepping_stone'
  | 'stump'
  | 'lantern'
  | 'cave_entrance'
  | 'cave_exit'
  | 'crystal_cluster'
  | 'glow_mushroom'
  | 'stalagmite'
  | 'cave_lantern'
  | 'city_shop'
  | 'city_inn'
  | 'city_market'
  | 'city_arena'
  | 'city_pavilion'
  | 'city_arch'
  | 'city_barrel'
  | 'rad_crystal'
  | 'rad_sign'
  | 'buoy';

export type HabitatKind =
  | 'pond'
  | 'deep_pond'
  | 'shaded_pond'
  | 'lily_pond'
  | 'hidden_canopy_pond'
  | 'stream'
  | 'cave_pool'
  | 'cave_river'
  | 'crystal_cavern'
  | 'ocean_shallow'
  | 'ocean_deep'
  | 'radiation_lake';

export type FishRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface FishSpecies {
  id: string;
  name: string;
  rarity: FishRarity;
  rarityLabel: string;
  habitats: HabitatKind[];
  biomes: BiomeKind[]; // STRICT explicit biome list — no cross-biome leakage!
  minWeightKg: number;
  maxWeightKg: number;
  minLengthCm: number;
  maxLengthCm: number;
  baseValue: number;
  pullStrength: number;
  burstRate: number;
  bodyColor: string;
  bellyColor: string;
  finColor: string;
  stripeColor?: string;
  description: string;
  isRaidBoss?: boolean;
  minAnglersRequired?: number; // 2..5 anglers recommended for Vạn Cân raid bosses
}

export interface RodTier {
  level: number;
  name: string;
  cost: number;
  power: number; // Base power multiplier for huge radiation lake scaling
  castBonus: number;
  biteSpeedMult: number;
  rareBonus: number;
  tensionControl: number;
  description: string;
}

export interface BoatTier {
  level: number;
  name: string;
  cost: number;
  speedMult: number;
  deepOceanAccess: boolean;
  luckBonus: number;
  description: string;
}

export type CultivationPathId =
  | 'thuy'
  | 'moc'
  | 'hoa'
  | 'bang'
  | 'loi'
  | 'kiem'
  | 'the'
  | 'ma'
  | 'tinh'
  | 'khong';

export interface CultivationPath {
  id: CultivationPathId;
  name: string;
  elementLabel: string;
  color: string;
  auraColor: string;
  powerBonus: number; // multiplier on fishing power
  rareBonus: number;
  xpBonus: number;
  coinBonus: number;
  biteSpeedBonus: number;
  thrashSlow: number; // slows fish thrashing frequency
  tensionRelief: number; // reduces tension gain
  description: string;
}

export interface RealmDefinition {
  index: number;
  name: string;
  subStages: number;
  baseXpReq: number;
  powerMult: number; // Exponential jump between realms!
  color: string;
  description: string;
}

export interface CultivationState {
  pathId: CultivationPathId | null;
  realmIndex: number; // Infinite! 0..9 classic, 10..15 immortal, 16+ Chaos tiers
  subStage: number; // 1..9
  xp: number;
}

export interface FoodItem {
  id: string;
  name: string;
  cost: number;
  staminaRestore: number;
  foodRestore: number;
  hpRestore: number;
  buffKind: 'power' | 'weight' | 'xp' | 'coins' | 'luck';
  buffValue: number; // e.g. 0.4 = +40%
  buffCharges: number; // lasts N catches
  xpInstant: number;
  description: string;
}

export interface ActiveBuff {
  kind: FoodItem['buffKind'];
  value: number;
  remainingCatches: number;
  label: string;
}

export interface TreasureMapItem {
  id: string;
  name: string;
  biome: BiomeKind;
  cost: number;
  weightMult: number;
  rareLift: number;
  charges: number; // lasts N catches
  description: string;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  kind: 'catch_count' | 'catch_biome' | 'catch_weight' | 'radiation_level' | 'tournament_win';
  targetValue: number;
  biome?: BiomeKind;
  rewardCoins: number;
  rewardXp: number;
  rewardStones: number;
}

export interface QuestProgress {
  quest: QuestDefinition;
  current: number;
  claimed: boolean;
}

export interface FishBagEntry {
  speciesId: string;
  name: string;
  weightKg: number;
  rarity: FishRarity;
  biome: BiomeKind;
  baseValue: number;
  qty: number;
}

export interface TournamentRival {
  id: string;
  name: string;
  title: string;
  realmIndex: number;
  pathId: CultivationPathId;
  baseSkill: number;
  color: string;
}

export interface TournamentTier {
  id: 'huyen' | 'vuong_quoc' | 'thien_ha';
  name: string;
  entryFee: number;
  durationSec: number;
  rewardCoins: number;
  rewardXp: number;
  rewardStones: number;
  minScoreTarget: number;
  description: string;
}

export interface TournamentStanding {
  id: string;
  name: string;
  title: string;
  realmName: string;
  pathColor: string;
  score: number;
  biggestKg: number;
  catches: number;
  isPlayer: boolean;
}

export interface ActiveTournamentState {
  tierId: TournamentTier['id'];
  tierName: string;
  remainingSec: number;
  durationSec: number;
  standings: TournamentStanding[];
  lastEvent: string;
  finished: boolean;
  playerRank: number;
  rewardClaimed: boolean;
}

export type WeatherKind = 'clear' | 'mist' | 'meteor' | 'eclipse' | 'rad_storm';

export interface WeatherDef {
  kind: WeatherKind;
  label: string;
  rareMult: number;
  xpMult: number;
  biteSpeedMult: number;
  relicMult: number;
  overlayColor: string;
  description: string;
}

export interface LiveBaitState {
  speciesId: string;
  name: string;
  weightKg: number;
  rarity: FishRarity;
  charges: number;
}

export interface PetCompanion {
  id: string;
  name: string;
  color: string;
  glowColor: string;
  powerBonus: number;
  rareBonus: number;
  xpBonus: number;
  description: string;
}

export interface PondFishSlot {
  uid: string;
  speciesId: string;
  name: string;
  weightKg: number;
  rarity: FishRarity;
  color: string;
  placedAtMs: number;
  isMutant?: boolean;
  powerBonus?: number;
}

export interface MutantFishRecord {
  uid: string;
  name: string;
  parents: [string, string];
  color: string;
  accentColor: string;
  weightKg: number;
  powerRating: number;
  valueCoins: number;
  trait: string;
}

export interface SkillDefinition {
  pathId: CultivationPathId;
  name: string;
  cooldownSec: number;
  tensionDrop: number;
  progressBoost: number;
  stunSec: number;
  staminaGain: number;
  vfxColor: string;
  vfxKind: 'vortex' | 'vines' | 'fire' | 'frost' | 'lightning' | 'sword' | 'titan' | 'shadow' | 'star' | 'void';
  description: string;
}

export interface FishSkillCast {
  id: 'whirlpool' | 'rad_beam' | 'frost_bobber' | 'iron_scale';
  name: string;
  remainingSec: number;
  tensionPush: number;
  pullSlow: number;
}

export interface RelicLootRecord {
  kind: 'chest' | 'scroll' | 'rod_shard' | 'pet_egg' | 'secret_realm_key';
  name: string;
  detail: string;
}

export interface TribulationState {
  active: boolean;
  targetRealmIndex: number;
  remainingSec: number;
  durationSec: number;
  caughtFish: boolean;
  strikesDodged: number;
  bolts: { x: number; y: number; timer: number; maxTimer: number; hitChecked: boolean }[];
}

export interface AuctionLot {
  id: string;
  name: string;
  kind: 'rod_shards' | 'pet_egg' | 'elixir' | 'secret_key' | 'treasure_map';
  description: string;
  currentBid: number;
  bidderName: string;
  playerIsHighest: boolean;
  remainingSec: number;
  sold: boolean;
  rewardValue: string;
}

export interface DuelState {
  active: boolean;
  rivalId: string;
  rivalName: string;
  rivalColor: string;
  stakeStones: number;
  remainingSec: number;
  durationSec: number;
  playerBestScore: number;
  rivalBestScore: number;
  finished: boolean;
  winner: 'player' | 'rival' | 'draw' | null;
  rewardClaimed: boolean;
}

export type AiMasterState = 'strolling' | 'fishing' | 'fighting' | 'assisting' | 'reacting' | 'clashing';

export interface RoamingAiMaster {
  id: string;
  name: string;
  title: string;
  realmIndex: number;
  cultivation: CultivationState;
  rodLevel: number;
  pathId: CultivationPathId;
  color: string;
  layer: WorldLayer;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  facing: Facing;
  casting: boolean;
  moveTimer: number;
  targetX: number;
  targetY: number;
  bobberX?: number;
  bobberY?: number;
  // Smart AI brain
  aiState: AiMasterState;
  fishTimer: number;
  speech: string | null;
  speechTimer: number;
  catchesCount: number;
  assistActive: boolean;
  personality: 'aggressive' | 'tactician' | 'chill' | 'mentor';
  // Live AI-vs-AI Rod Tug-of-War & infinite breakthrough glow
  aiClashPartnerId?: string;
  aiClashKnotX?: number;
  aiClashKnotY?: number;
  aiClashTimer?: number;
  aiClashBalance?: number;
  aiClashCooldown?: number;
  breakthroughGlowTimer?: number;
}

export interface CampfireState {
  x: number;
  y: number;
  layer: WorldLayer;
  remainingSec: number;
}

export interface SeedBookmark {
  id: string;
  seed: string;
  label: string;
  x: number;
  y: number;
  layer: WorldLayer;
  biomeLabel: string;
  createdAtMs: number;
}

export interface LeaderboardEntry {
  ownerId: string;
  displayName: string;
  fishName: string;
  speciesId: string;
  weightKg: number;
  weightDisplay: string;
  rarity: FishRarity;
  biome: BiomeKind;
  worldSeed: string;
  realmLabel: string;
  realmIndex: number;
  isPublic: boolean;
  updatedAtMs: number;
}

export interface P2PTradeOffer {
  coins: number;
  spiritStones: number;
  rodShards: number;
  secretKeys: number;
  fishItems: { speciesId: string; name: string; qty: number; weightKg: number; rarity: FishRarity; biome: BiomeKind; baseValue: number }[];
  mutantUids: string[];
  mutants: MutantFishRecord[];
}

export interface P2PTradeState {
  active: boolean;
  peerId: string;
  peerName: string;
  myOffer: P2PTradeOffer;
  peerOffer: P2PTradeOffer;
  myLocked: boolean;
  peerLocked: boolean;
  myConfirmed: boolean;
  peerConfirmed: boolean;
  statusMessage: string;
}

export interface RpgState {
  cultivation: CultivationState;
  stamina: number;
  maxStamina: number;
  food: number;
  maxFood: number;
  hp: number;
  maxHp: number;
  spiritStones: number;
  boatLevel: number; // 0 = no boat, 1..3 = boat tiers
  onBoat: boolean;
  radiationLevel: number; // active lake level 1..100
  maxUnlockedRadLevel: number; // 1..100
  ownedMaps: Record<string, number>; // mapId -> remaining charges
  activeMapId: string | null;
  activeBuffs: ActiveBuff[];
  quests: QuestProgress[];
  fishBag: Record<string, FishBagEntry>;
  tournamentWins: number;
  bestContestScore: number;
  // Advanced unique systems
  liveBait: LiveBaitState | null;
  rodShards: number;
  secretKeys: number;
  ownedPets: string[];
  activePetId: string | null;
  sanctuaryPond: PondFishSlot[];
  mutants: MutantFishRecord[];
  lastPondHarvestMs: number;
  duelWins: number;
}

export interface WorldProp {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  scale: number;
  variant: number;
  canopyRadius: number;
  solidRadius: number;
  swayOffset: number;
  isHiddenCover?: boolean;
  caveId?: string;
  portalTarget?: 'city' | 'surface' | 'ocean' | 'radiation' | 'shop' | 'inn' | 'market' | 'arena' | 'pavilion';
  label?: string;
}

export interface TileData {
  kind: TileKind;
  biome: BiomeKind;
  elevation: number;
  moisture: number;
  flowX: number;
  flowY: number;
  shade: number;
  hasLily: boolean;
  variant: number;
}

export interface WorldChunk {
  cx: number;
  cy: number;
  key: string;
  tiles: TileData[];
  props: WorldProp[];
  canopyProps: WorldProp[];
  lastUsed: number;
}

export interface PondFeature {
  cellX: number;
  cellY: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  phase: number;
  biome: BiomeKind;
  isSignature: boolean;
  isHiddenCanopy: boolean;
  hasDock: boolean;
  dockSide: 'west' | 'east' | 'south' | 'north';
}

export type FishingPhase =
  | 'idle'
  | 'charging'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'rod_clash'
  | 'caught'
  | 'escaped';

export interface CatchRecord {
  species: FishSpecies;
  weightKg: number;
  lengthCm: number;
  coinsEarned: number;
  xpEarned: number;
  isNewSpecies: boolean;
  isNewBest: boolean;
  habitat: HabitatKind;
  biome: BiomeKind;
  radiationLevel?: number;
  powerDisplay?: string;
}

export interface CompactRpgSave {
  pathId: CultivationPathId | null;
  realmIndex: number;
  subStage: number;
  xp: number;
  boatLevel: number;
  spiritStones: number;
  rodShards: number;
  secretKeys: number;
  duelWins: number;
  activePetId: string | null;
  ownedPets: string[];
  unlockedRadLevel: number;
  food?: number;
  hp?: number;
}

export interface SaveSlotData {
  slotId: 'slot-1' | 'slot-2' | 'slot-3';
  ownerId: string;
  worldSeed: string;
  worldName: string;
  playerX: number;
  playerY: number;
  facing: Facing;
  coins: number;
  rodLevel: number;
  totalCaught: number;
  timeOfDay: number;
  caughtCounts: Record<string, number>;
  bestWeights: Record<string, number>;
  rpgCompact?: CompactRpgSave;
  packedBytes?: number;
  savedAtMs: number;
  source: 'cloud' | 'local';
}

export interface RemotePeerState {
  id: string;
  name: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  facing: Facing;
  moving: boolean;
  fishingPhase: FishingPhase;
  bobberX: number;
  bobberY: number;
  worldLayer?: WorldLayer;
  onBoat?: boolean;
  boatLevel?: number;
  rodLevel?: number;
  power?: number;
  reeling?: boolean;
  pullForce?: number;
  seq?: number;
  ts?: number;
  colorVariant: number;
  lastCatchName?: string;
  lastCatchAt?: number;
  emote?: string;
  emoteAt?: number;
  updatedAt: number;
}

export interface RodClashHudInfo {
  clashId: string;
  opponentId: string;
  opponentName: string;
  /** 0 = local wins, 50 = center, 100 = opponent wins */
  progressPct: number;
  tension: number;
  localPullDisplay: string;
  opponentPullDisplay: string;
  isBeingDragged: boolean;
  distanceToKnot: number;
  stakeStones: number;
  isAiOpponent: boolean;
  skillCooldown: number;
  skillName: string;
}

export interface PendingClashInvite {
  peerId: string;
  peerName: string;
  stakeStones: number;
  receivedAt: number;
}

export interface P2PStatusInfo {
  mode: 'offline' | 'creating' | 'waiting' | 'joining' | 'connecting' | 'connected' | 'error';
  roomId: string | null;
  role: 'host' | 'guest' | null;
  peerName: string | null;
  message: string;
}

export interface HudSnapshot {
  screen: GameScreenState;
  worldSeed: string;
  playerX: number;
  playerY: number;
  worldLayer: WorldLayer;
  nearPortal: {
    kind: 'enter_cave' | 'exit_cave' | 'enter_city' | 'exit_city' | 'open_shop' | 'open_inn' | 'open_market' | 'open_arena' | 'open_pavilion' | 'board_boat' | 'enter_rad';
    caveId: string;
    label: string;
  } | null;
  biome: BiomeKind;
  biomeLabel: string;
  zoneLabel: string;
  underCanopy: boolean;
  coins: number;
  rodLevel: number;
  totalCaught: number;
  timeOfDay: number;
  fishingPhase: FishingPhase;
  nearWater: boolean;
  habitatHint: HabitatKind | null;
  castCharge: number;
  reelProgress: number;
  reelTension: number;
  fishThrashing: boolean;
  lastCatch: CatchRecord | null;
  toastText: string | null;
  caughtCounts: Record<string, number>;
  bestWeights: Record<string, number>;
  muted: boolean;
  // Expanded RPG snapshot
  rpg: RpgState;
  playerPowerDisplay: string;
  radFishPowerDisplay: string;
  activeFishPowerDisplay: string | null;
  realmLabel: string;
  nextXpReq: number;
  activeTournament: ActiveTournamentState | null;
  onBoat: boolean;
  nearBoatDock: boolean;
  // Advanced unique systems
  weather: WeatherKind;
  weatherLabel: string;
  skillName: string;
  skillCooldown: number;
  skillMaxCooldown: number;
  fishSkillCast: FishSkillCast | null;
  lastRelic: RelicLootRecord | null;
  secretRealmSec: number;
  tribulation: TribulationState | null;
  auctionLots: AuctionLot[];
  nearAiRival: RoamingAiMaster | null;
  activeDuel: DuelState | null;
  activeRaidInfo: {
    fishName: string;
    isRaidBoss: boolean;
    minAnglersRequired: number;
    activeAnglers: number;
    helperNames: string[];
    estWeightKg: number;
    coachTip: string | null;
    assistCooldown: number;
  } | null;
  // P2P Rod Tug-of-War & drag feedback
  activeClash: RodClashHudInfo | null;
  isBeingDragged: boolean;
  nearPeer: { id: string; name: string; distance: number; sameLayer: boolean; layerLabel: string; x: number; y: number } | null;
  pendingClashInvite: PendingClashInvite | null;
  // Campfire, Mini-map AI summary, and P2P Trade
  campfire: CampfireState | null;
  aiMastersSummary: { id: string; name: string; realmLabel: string; realmIndex: number; color: string; x: number; y: number; layer: WorldLayer; clashing: boolean }[];
  activeTrade: P2PTradeState | null;
}
