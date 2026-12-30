import { FishingAudio } from './audio';
import {
  BOAT_TIERS,
  FOOD_ITEMS,
  TREASURE_MAPS,
  createInitialRpgState,
  getBoatTier,
  getMarketMultiplier,
  loadRpgState,
  saveRpgState,
} from './citySystems';
import {
  advanceCultivation,
  canBreakthrough,
  computePlayerPower,
  formatBigNumber,
  formatRealmLabel,
  formatWeightVi,
  getCultivationPath,
  getRadiationLakePower,
  getXpRequiredForStage,
} from './cultivation';
import { BIOME_LABELS, ROD_TIERS, getRodTier } from './fishCatalog';
import {
  buildCatchRecord,
  clampBobberToWater,
  computeBiteDelaySeconds,
  computeCastDistance,
  computeFishPowerValue,
  rollFishForHabitat,
  stepReelSimulation,
} from './fishingLogic';
import { getSpriteAtlas, type SpriteAtlas } from './sprites';
import {
  PET_COMPANIONS,
  breedMutantFish,
  computePondPassiveStones,
  createAuctionSession,
  createDuelState,
  createRoamingAiMasters,
  createTribulation,
  fishBagEntryToPondSlot,
  getLiveBaitBonus,
  getPetById,
  getSkillForPath,
  getWeatherDef,
  pickAiCoachTip,
  pickNextWeather,
  rollFishSkillCast,
  rollRelicLoot,
  tickAuctionLots,
  tickDuelState,
} from './advancedSystems';
import {
  TOURNAMENT_TIERS,
  computeFishContestScore,
  recordPlayerContestCatch,
  startTournamentSession,
  tickTournamentState,
} from './tournament';
import type {
  ActiveTournamentState,
  AuctionLot,
  BiomeKind,
  CampfireState,
  CatchRecord,
  CultivationPathId,
  DuelState,
  Facing,
  FishingPhase,
  FishSkillCast,
  FishSpecies,
  GameScreenState,
  HabitatKind,
  HudSnapshot,
  P2PTradeOffer,
  P2PTradeState,
  PendingClashInvite,
  RelicLootRecord,
  RemotePeerState,
  RoamingAiMaster,
  RpgState,
  SaveSlotData,
  TournamentTier,
  TribulationState,
  WeatherKind,
  WorldLayer,
  WorldProp,
} from './types';
import {
  CHUNK_SIZE,
  CaveWorldGenerator,
  CityWorldGenerator,
  RadiationWorldGenerator,
  SPAWN_POINT,
  SeededWorldGenerator,
  TILE_PX,
  isWaterTile,
} from './worldGen';
import type { PeerSyncPacket } from '../services/p2p';

interface Ripple {
  active: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

interface SkillVfx {
  x: number;
  y: number;
  color: string;
  kind: 'vortex' | 'vines' | 'fire' | 'frost' | 'lightning' | 'sword' | 'titan' | 'shadow' | 'star' | 'void' | 'fish_cast' | 'breakthrough';
  life: number;
  maxLife: number;
  label?: string;
}

interface AmbientFishShadow {
  x: number;
  y: number;
  angle: number;
  speed: number;
  scale: number;
  turnTimer: number;
  phase: number;
  chasing?: boolean;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'splash' | 'leaf' | 'firefly';
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onEmitPeerPacket: (packet: PeerSyncPacket) => void;
  onRequestSaveModal?: () => void;
  onRequestPauseToggle?: () => void;
  onOpenCityTab?: (tab: 'shop' | 'inn' | 'market' | 'maps' | 'quests' | 'cultivation') => void;
  onOpenTournamentModal?: () => void;
  onOpenSanctuaryTab?: (tab: 'pond' | 'relics' | 'auction' | 'arena') => void;
  onOpenCampfire?: () => void;
  onCatchRecord?: (record: CatchRecord, seed: string, realmLabel: string, realmIndex: number) => void;
}

const ZOOM = 3; // crisp 16x16 pixel art rendered at 48x48 screen pixels
const TILE_SCREEN = TILE_PX * ZOOM;

export class FishingWorldEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  private audio = new FishingAudio();
  private callbacks: EngineCallbacks;
  private resizeObserver: ResizeObserver | null = null;

  private gen: SeededWorldGenerator;
  private activeCave: CaveWorldGenerator | null = null;
  private cityGen: CityWorldGenerator;
  private activeRadGen: RadiationWorldGenerator | null = null;
  private worldLayer: WorldLayer = 'surface';
  private returnSurfacePos = { x: SPAWN_POINT.x, y: SPAWN_POINT.y };
  private caveBakedChunks = new Map<
    string,
    {
      canvas: HTMLCanvasElement;
      waterTiles: { tx: number; ty: number; lx: number; ly: number; isStream: boolean; flowX: number; flowY: number; variant: number }[];
    }
  >();
  private cityBakedChunks = new Map<
    string,
    {
      canvas: HTMLCanvasElement;
      waterTiles: { tx: number; ty: number; lx: number; ly: number; isStream: boolean; flowX: number; flowY: number; variant: number }[];
    }
  >();
  private radBakedChunks = new Map<
    string,
    {
      canvas: HTMLCanvasElement;
      waterTiles: { tx: number; ty: number; lx: number; ly: number; isStream: boolean; flowX: number; flowY: number; variant: number }[];
    }
  >();
  private rpg: RpgState = createInitialRpgState();
  private activeTournament: ActiveTournamentState | null = null;
  private tournamentTickAccum = 0;
  // Advanced unique systems
  private weather: WeatherKind = 'clear';
  private weatherTimer = 75;
  private skillCooldown = 0;
  private fishStunTimer = 0;
  private fishSkillCast: FishSkillCast | null = null;
  private lastRelic: RelicLootRecord | null = null;
  private secretRealmSec = 0;
  private tribulation: TribulationState | null = null;
  private tribBoltSpawnTimer = 2.4;
  private auctionLots: AuctionLot[] = createAuctionSession('SUOI-7K4M', 1);
  private auctionBucket = 1;
  private auctionTickAccum = 0;
  private roamingMasters: RoamingAiMaster[] = createRoamingAiMasters();
  private activeDuel: DuelState | null = null;
  private duelTickAccum = 0;
  private activeVfx: SkillVfx[] = [];
  private ambientShadows: AmbientFishShadow[] = [];
  private lockedShadowScale: number | null = null;
  private hookedShadowScale: number | null = null;
  private survivalTickAccum = 0;
  private starveWarnTimer = 0;
  private screen: GameScreenState = 'title';
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  // Player state
  private playerX = SPAWN_POINT.x;
  private playerY = SPAWN_POINT.y;
  private facing: Facing = 'right';
  private moving = false;
  private stepDist = 0;
  private stepFootCooldown = 0;
  private playerEmote: string | null = null;
  private playerEmoteTimer = 0;
  private localPlayerName = 'Người câu';

  // Camera
  private camX = 14.5;
  private camY = 14.2;
  private shake = 0;
  private hitstop = 0;

  // Progression
  private coins = 0;
  private rodLevel = 1;
  private totalCaught = 0;
  private timeOfDay = 0.28; // calm golden morning
  private caughtCounts: Record<string, number> = {};
  private bestWeights: Record<string, number> = {};

  // Fishing state machine
  private fishingPhase: FishingPhase = 'idle';
  private castCharge = 0;
  private chargeDir = 1;
  private castOriginX = 0;
  private castOriginY = 0;
  private bobberX = 0;
  private bobberY = 0;
  private bobberTargetX = 0;
  private bobberTargetY = 0;
  private castAnimT = 0;
  private biteTimer = 0;
  private biteWindow = 0;
  private activeHabitat: HabitatKind = 'pond';
  private activeFish: FishSpecies | null = null;
  private reelProgress = 0;
  private reelTension = 0;
  private fishThrashing = false;
  private thrashTimer = 0;
  private reelTickTimer = 0;
  private resultTimer = 0;
  private lastCatch: CatchRecord | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;
  private raidAssistCooldown = 0;

  // Input state
  private keys = new Set<string>();
  private pointerDown = false;
  private pointerWorldX = 0;
  private pointerWorldY = 0;
  private pointerActive = false;
  private spaceJustPressed = false;
  private actionHeld = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private campfire: CampfireState | null = null;
  private activeTrade: P2PTradeState | null = null;
  private sessionBestKg = 0;
  private lastSubmittedRealmIndex = -1;

  // Pools (Zero-GC)
  private ripples: Ripple[] = Array.from({ length: 36 }, () => ({
    active: false,
    x: 0,
    y: 0,
    r: 0,
    maxR: 1,
    alpha: 0,
    color: '#d8f3ee',
  }));
  private particles: Particle[] = Array.from({ length: 84 }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 1,
    size: 2,
    color: '#9fd48d',
    kind: 'leaf',
  }));
  private ambientTimer = 0;
  private rippleTimer = 0;

  // P2P Peers & Rod Tug-of-War Clash ("Đấu Cần")
  private remotePeers = new Map<
    string,
    RemotePeerState & {
      renderX: number;
      renderY: number;
      renderBobberX: number;
      renderBobberY: number;
      lastSeq: number;
      lastPacketAt: number;
    }
  >();
  private p2pRole: 'host' | 'guest' | null = null;
  private peerEmitTimer = 0;
  private lastEmittedPhase: FishingPhase = 'idle';
  private lastEmittedLayer: WorldLayer = 'surface';
  private playerVx = 0;
  private playerVy = 0;
  private isBeingDragged = false;
  private dragPuffTimer = 0;
  private clashTapBoost = 0;
  private clashCooldown = 0;
  private clashEmitTimer = 0;
  private pendingClashInvite: PendingClashInvite | null = null;
  private activeClashState: {
    clashId: string;
    opponentId: string;
    opponentName: string;
    knotX: number;
    knotY: number;
    /** Progress from HOST perspective: -1 = host wins, +1 = guest wins */
    progressHost: number;
    tension: number;
    localPull: number;
    opponentPull: number;
    startedAt: number;
    backstepBoost: number;
    stakeStones: number;
    isAiOpponent: boolean;
    aiMasterId?: string;
    aiSkillTimer: number;
  } | null = null;

  // Throttled HUD sync
  private hudEmitTimer = 0;
  private lastHudPhase: FishingPhase = 'idle';

  private bakedChunks = new Map<
    string,
    {
      canvas: HTMLCanvasElement;
      waterTiles: { tx: number; ty: number; lx: number; ly: number; isStream: boolean; flowX: number; flowY: number; variant: number }[];
    }
  >();
  private lanternGlowCanvas: HTMLCanvasElement;
  private crystalGlowCanvas: HTMLCanvasElement;

  private viewW = 1280;
  private viewH = 720;

  constructor(canvas: HTMLCanvasElement, initialSeed: string, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas2D context unavailable');
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.atlas = getSpriteAtlas();
    this.callbacks = callbacks;
    this.gen = new SeededWorldGenerator(initialSeed);
    this.cityGen = new CityWorldGenerator(initialSeed);
    this.rpg = loadRpgState(this.gen.seed);
    this.playerX = this.gen.spawnPoint.x;
    this.playerY = this.gen.spawnPoint.y;
    this.facing = this.gen.defaultFacing;
    this.camX = this.gen.signaturePondCenter.x;
    this.camY = this.gen.signaturePondCenter.y;
    this.anchorRoamingAiMasters();

    const glow = document.createElement('canvas');
    glow.width = 160;
    glow.height = 160;
    const gctx = glow.getContext('2d')!;
    const grad = gctx.createRadialGradient(80, 80, 6, 80, 80, 76);
    grad.addColorStop(0, 'rgba(255, 214, 122, 0.42)');
    grad.addColorStop(1, 'rgba(255, 214, 122, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 160, 160);
    this.lanternGlowCanvas = glow;

    const cglow = document.createElement('canvas');
    cglow.width = 140;
    cglow.height = 140;
    const cgctx = cglow.getContext('2d')!;
    const cgrad = cgctx.createRadialGradient(70, 70, 4, 70, 70, 66);
    cgrad.addColorStop(0, 'rgba(92, 232, 224, 0.36)');
    cgrad.addColorStop(0.55, 'rgba(130, 96, 214, 0.16)');
    cgrad.addColorStop(1, 'rgba(92, 232, 224, 0)');
    cgctx.fillStyle = cgrad;
    cgctx.fillRect(0, 0, 140, 140);
    this.crystalGlowCanvas = cglow;

    this.resize();
    this.bindEvents();
    this.seedAmbientLeaves();
    this.emitHud(true);
    this.startLoop();
  }

  private resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width ?? window.innerWidth));
    const h = Math.max(240, Math.floor(rect?.height ?? window.innerHeight));
    this.viewW = w;
    this.viewH = h;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  private bindEvents(): void {
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  }

  private onResize = (): void => this.resize();

  private onBlur = (): void => {
    this.keys.clear();
    this.pointerDown = false;
    this.actionHeld = false;
  };

  private onVisibility = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.pointerDown = false;
      this.actionHeld = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.callbacks.onRequestPauseToggle?.();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.screen !== 'playing') return;

    if (code === 'KeyE') {
      this.triggerWave();
      return;
    }

    if (code === 'KeyF' || code === 'Enter') {
      if (this.interactPortal()) {
        return;
      }
    }

    if (code === 'KeyB') {
      if (this.toggleBoat()) {
        return;
      }
    }

    if (code === 'KeyC') {
      this.callbacks.onOpenCityTab?.('shop');
      return;
    }

    if (code === 'KeyQ') {
      this.castActiveSkill();
      return;
    }

    if (code === 'KeyH') {
      this.callRaidAssist();
      return;
    }

    if (code === 'KeyK') {
      this.toggleCampfire();
      this.callbacks.onOpenCampfire?.();
      return;
    }

    if (code === 'KeyV') {
      const rival = this.findNearbyAiRival(3.2);
      if (rival && !this.activeDuel) {
        this.startDuelWithRival(rival.id, 5);
        return;
      }
      this.callbacks.onOpenSanctuaryTab?.('pond');
      return;
    }

    if (code === 'Space' && !this.keys.has('Space')) {
      this.spaceJustPressed = true;
      this.pointerActive = false;
      this.actionHeld = true;
      if (this.fishingPhase === 'rod_clash') {
        this.clashTapBoost = Math.min(1.4, this.clashTapBoost + 0.38);
      }
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.actionHeld = this.pointerDown;
      if (this.fishingPhase === 'charging' && this.screen === 'playing') {
        this.releaseCast();
      }
    }
  };

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: this.camX + (sx - this.viewW / 2) / TILE_SCREEN,
      y: this.camY + (sy - this.viewH / 2) / TILE_SCREEN,
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || this.screen !== 'playing') return;
    this.audio.unlock();
    const w = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorldX = w.x;
    this.pointerWorldY = w.y;
    this.pointerActive = true;
    this.pointerDown = true;
    this.actionHeld = true;

    // Face toward click position when idle
    if (this.fishingPhase === 'idle' || this.fishingPhase === 'caught' || this.fishingPhase === 'escaped') {
      const dx = w.x - this.playerX;
      const dy = w.y - this.playerY;
      if (Math.abs(dx) > Math.abs(dy)) {
        this.facing = dx >= 0 ? 'right' : 'left';
      } else {
        this.facing = dy >= 0 ? 'down' : 'up';
      }
    }

    if (this.fishingPhase === 'rod_clash') {
      this.clashTapBoost = Math.min(1.4, this.clashTapBoost + 0.38);
    }

    this.spaceJustPressed = true;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.screen !== 'playing') return;
    const w = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorldX = w.x;
    this.pointerWorldY = w.y;
  };

  private onPointerUp = (): void => {
    this.pointerDown = false;
    this.actionHeld = this.keys.has('Space');
    if (this.fishingPhase === 'charging' && this.screen === 'playing') {
      this.releaseCast();
    }
  };

  // --- Public Control API ---
  public setVirtualMove(dx: number, dy: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, dx));
    this.virtualMoveY = Math.max(-1, Math.min(1, dy));
  }

  public triggerTouchActionDown(): void {
    if (this.screen !== 'playing') return;
    this.audio.unlock();
    this.pointerActive = false;
    this.actionHeld = true;
    if (this.fishingPhase === 'rod_clash') {
      this.clashTapBoost = Math.min(1.4, this.clashTapBoost + 0.42);
    }
    this.spaceJustPressed = true;
  }

  public triggerTouchActionUp(): void {
    this.actionHeld = this.keys.has('Space') || this.pointerDown;
    if (this.fishingPhase === 'charging' && this.screen === 'playing') {
      this.releaseCast();
    }
  }

  public sampleMiniMapTerrain = (wx: number, wy: number): 'land' | 'water' | 'rad' | 'cave' | 'hidden' => {
    const tile = this.getActiveTileAt(Math.floor(wx), Math.floor(wy));
    if (tile.biome === 'radiation' || tile.kind.startsWith('rad_')) {
      return isWaterTile(tile.kind) ? 'rad' : 'land';
    }
    if (tile.kind === 'pond_hidden') return 'hidden';
    if (isWaterTile(tile.kind)) return 'water';
    if (this.worldLayer === 'cave' || tile.kind === 'cave_wall') return 'cave';
    return 'land';
  };

  public toggleCampfire(): CampfireState | null {
    if (this.campfire && this.campfire.layer === this.worldLayer && Math.hypot(this.campfire.x - this.playerX, this.campfire.y - this.playerY) < 4.5) {
      this.emitHud(true);
      return this.campfire;
    }
    if (this.rpg.onBoat) {
      this.showToast('Không thể nhóm lửa trên thuyền! Hãy cập bến lên bờ.');
      return this.campfire;
    }
    const [fx, fy] = this.getFacingVec();
    const candidates = [
      { x: this.playerX + fx * 1.15, y: this.playerY + fy * 1.15 },
      { x: this.playerX + 1.0, y: this.playerY },
      { x: this.playerX - 1.0, y: this.playerY },
      { x: this.playerX, y: this.playerY + 1.0 },
    ];
    let spot = { x: this.playerX, y: this.playerY };
    for (const c of candidates) {
      if (this.isActiveWalkable(c.x, c.y) && !this.isActiveWaterAt(c.x, c.y)) {
        spot = c;
        break;
      }
    }
    this.campfire = { x: spot.x, y: spot.y, layer: this.worldLayer, remainingSec: 180 };
    this.spawnSplashBurst(spot.x, spot.y, 10, '#fb923c');
    this.showToast('Đã nhóm bếp lửa dã ngoại! (Nướng cá để hồi máu & tăng Tu Vi)');
    this.emitHud(true);
    return this.campfire;
  }

  public warmUpAtCampfire(): void {
    this.rpg.hp = Math.min(this.rpg.maxHp, this.rpg.hp + 15);
    this.rpg.stamina = Math.min(this.rpg.maxStamina, this.rpg.stamina + 18);
    if (this.campfire) {
      this.campfire.remainingSec = Math.min(180, this.campfire.remainingSec + 45);
      this.spawnSplashBurst(this.campfire.x, this.campfire.y, 6, '#fde047');
    }
    this.persistRpg();
    this.showToast('Sưởi ấm bên bếp lửa (+15 Máu, +18 Thể lực)!');
    this.emitHud(true);
  }

  public cookFishAtCampfire(speciesId: string): boolean {
    const entry = this.rpg.fishBag[speciesId];
    if (!entry || entry.qty <= 0) {
      this.showToast('Không còn cá này trong túi.');
      return false;
    }
    entry.qty -= 1;
    if (entry.qty <= 0) delete this.rpg.fishBag[speciesId];
    const rarityMult =
      entry.rarity === 'legendary'
        ? 5
        : entry.rarity === 'epic'
        ? 3.2
        : entry.rarity === 'rare'
        ? 2.2
        : entry.rarity === 'uncommon'
        ? 1.5
        : 1;
    const foodGain = Math.min(100, Math.round(28 * rarityMult));
    const hpGain = Math.min(100, Math.round(22 * rarityMult));
    const stamGain = Math.min(100, Math.round(26 * rarityMult));
    const xpGain = Math.round(45 * rarityMult + Math.min(4000, entry.weightKg * 2));
    this.rpg.food = Math.min(this.rpg.maxFood, this.rpg.food + foodGain);
    this.rpg.hp = Math.min(this.rpg.maxHp, this.rpg.hp + hpGain);
    this.rpg.stamina = Math.min(this.rpg.maxStamina, this.rpg.stamina + stamGain);
    this.grantCultivationXp(xpGain);
    const buffVal = entry.rarity === 'legendary' ? 0.55 : entry.rarity === 'epic' ? 0.35 : 0.2;
    const existing = this.rpg.activeBuffs.find((b) => b.kind === 'xp');
    if (existing) {
      existing.value = Math.max(existing.value, buffVal);
      existing.remainingCatches = Math.min(10, existing.remainingCatches + 2);
      existing.label = `Cá nướng (+${Math.round(existing.value * 100)}% Tu Vi)`;
    } else {
      this.rpg.activeBuffs.push({
        kind: 'xp',
        value: buffVal,
        remainingCatches: 3,
        label: `Cá nướng (+${Math.round(buffVal * 100)}% Tu Vi)`,
      });
    }
    if (this.campfire) {
      this.campfire.remainingSec = 180;
      this.spawnSplashBurst(this.campfire.x, this.campfire.y, 10, '#fb923c');
    }
    this.audio.playCatch(false);
    this.persistRpg();
    this.showToast(`Nướng ${entry.name}! +${foodGain} ăn · +${hpGain} máu · +${formatBigNumber(xpGain)} Tu Vi!`);
    this.emitHud(true);
    return true;
  }

  public setLocalPlayerName(name: string): void {
    this.localPlayerName = name.trim().slice(0, 24) || 'Người câu';
  }

  public startGame(): void {
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.pointerDown = false;
    this.actionHeld = false;
    this.spaceJustPressed = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.camX = this.playerX + 1.2;
    this.camY = this.playerY;
    this.emitHud(true);
  }

  public setScreen(screen: GameScreenState): void {
    this.screen = screen;
    document.body.dataset.state = screen;
    if (screen !== 'playing') {
      this.keys.clear();
      this.pointerDown = false;
      this.actionHeld = false;
    }
    this.emitHud(true);
  }

  public setSeed(seed: string, resetPosition = true): void {
    this.gen = new SeededWorldGenerator(seed);
    this.cityGen = new CityWorldGenerator(seed);
    this.activeCave = null;
    this.activeRadGen = null;
    this.worldLayer = 'surface';
    this.rpg = loadRpgState(this.gen.seed);
    this.bakedChunks.clear();
    this.caveBakedChunks.clear();
    this.cityBakedChunks.clear();
    this.radBakedChunks.clear();
    if (resetPosition) {
      this.playerX = this.gen.spawnPoint.x;
      this.playerY = this.gen.spawnPoint.y;
      this.facing = this.gen.defaultFacing;
      this.camX = this.gen.signaturePondCenter.x;
      this.camY = this.gen.signaturePondCenter.y;
    }
    this.ambientShadows = [];
    this.resetFishingState();
    this.anchorRoamingAiMasters();
    this.emitHud(true);
  }

  public resetToSpawnNewWorld(seed: string): void {
    this.gen = new SeededWorldGenerator(seed);
    this.cityGen = new CityWorldGenerator(seed);
    this.activeCave = null;
    this.activeRadGen = null;
    this.worldLayer = 'surface';
    this.bakedChunks.clear();
    this.caveBakedChunks.clear();
    this.cityBakedChunks.clear();
    this.radBakedChunks.clear();
    this.playerX = this.gen.spawnPoint.x;
    this.playerY = this.gen.spawnPoint.y;
    this.facing = this.gen.defaultFacing;
    this.coins = 0;
    this.rodLevel = 1;
    this.totalCaught = 0;
    this.timeOfDay = 0.28;
    this.caughtCounts = {};
    this.bestWeights = {};
    this.lastCatch = null;
    this.rpg = createInitialRpgState();
    this.activeTournament = null;
    this.ambientShadows = [];
    saveRpgState(this.gen.seed, this.rpg);
    this.resetFishingState();
    this.anchorRoamingAiMasters();
    this.camX = this.gen.signaturePondCenter.x;
    this.camY = this.gen.signaturePondCenter.y;
    this.showToast(`Đã mở thế giới mới · ${this.gen.seed}`);
    this.emitHud(true);
  }

  public loadSaveSlot(slot: SaveSlotData): void {
    this.gen = new SeededWorldGenerator(slot.worldSeed);
    this.cityGen = new CityWorldGenerator(slot.worldSeed);
    this.activeCave = null;
    this.activeRadGen = null;
    this.worldLayer = 'surface';
    this.rpg = loadRpgState(slot.worldSeed);
    if (slot.rpgCompact) {
      const c = slot.rpgCompact;
      this.rpg.cultivation = {
        pathId: c.pathId,
        realmIndex: c.realmIndex,
        subStage: c.subStage,
        xp: c.xp,
      };
      this.rpg.boatLevel = Math.max(this.rpg.boatLevel, c.boatLevel);
      this.rpg.spiritStones = Math.max(this.rpg.spiritStones, c.spiritStones);
      this.rpg.rodShards = Math.max(this.rpg.rodShards, c.rodShards);
      this.rpg.secretKeys = Math.max(this.rpg.secretKeys, c.secretKeys);
      this.rpg.duelWins = Math.max(this.rpg.duelWins, c.duelWins);
      this.rpg.activePetId = c.activePetId ?? this.rpg.activePetId;
      for (const pet of c.ownedPets) {
        if (!this.rpg.ownedPets.includes(pet)) this.rpg.ownedPets.push(pet);
      }
      this.rpg.maxUnlockedRadLevel = Math.max(this.rpg.maxUnlockedRadLevel, c.unlockedRadLevel);
      this.rpg.food = Math.max(0, Math.min(100, c.food ?? this.rpg.food));
      this.rpg.hp = Math.max(1, Math.min(100, c.hp ?? this.rpg.hp));
    }
    this.bakedChunks.clear();
    this.caveBakedChunks.clear();
    this.cityBakedChunks.clear();
    this.radBakedChunks.clear();
    this.ambientShadows = [];
    this.playerX = slot.playerX;
    this.playerY = slot.playerY;
    this.facing = slot.facing;
    this.coins = slot.coins;
    this.rodLevel = Math.max(1, Math.min(ROD_TIERS.length, slot.rodLevel));
    this.totalCaught = slot.totalCaught;
    this.timeOfDay = slot.timeOfDay;
    this.caughtCounts = { ...slot.caughtCounts };
    this.bestWeights = { ...slot.bestWeights };
    this.lastCatch = null;
    this.resetFishingState();
    if (!this.gen.isWalkable(this.playerX, this.playerY)) {
      this.playerX = this.gen.spawnPoint.x;
      this.playerY = this.gen.spawnPoint.y;
      this.facing = this.gen.defaultFacing;
    }
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.anchorRoamingAiMasters();
    this.showToast(`Đã quay lại ${slot.worldName}`);
    this.emitHud(true);
  }

  public travelToCity(): void {
    if (this.worldLayer === 'surface') {
      this.returnSurfacePos = { x: this.playerX, y: this.playerY };
    }
    this.activeCave = null;
    this.activeRadGen = null;
    this.rpg.onBoat = false;
    this.worldLayer = 'city';
    this.playerX = this.cityGen.spawnPos.x;
    this.playerY = this.cityGen.spawnPos.y;
    this.facing = 'right';
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.resetFishingState();
    this.showToast('Chào mừng tới Thành Phố Ngư Hải!');
    this.emitHud(true);
  }

  public travelToSurface(): void {
    this.activeCave = null;
    this.activeRadGen = null;
    this.rpg.onBoat = false;
    this.worldLayer = 'surface';
    this.playerX = this.returnSurfacePos.x;
    this.playerY = this.returnSurfacePos.y;
    this.facing = 'down';
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.resetFishingState();
    this.showToast('Đã trở lại khu rừng');
    this.emitHud(true);
  }

  public travelToOcean(): void {
    if (this.rpg.boatLevel <= 0) {
      this.showToast('Bạn cần mua thuyền tại Tiệm Cần & Thuyền trước khi ra khơi!');
      this.callbacks.onOpenCityTab?.('shop');
      return;
    }
    if (this.worldLayer === 'surface') {
      this.returnSurfacePos = { x: this.playerX, y: this.playerY };
    }
    this.activeCave = null;
    this.activeRadGen = null;
    this.worldLayer = 'ocean';
    this.rpg.onBoat = true;
    this.playerX = this.cityGen.oceanEntryPos.x;
    this.playerY = this.cityGen.oceanEntryPos.y;
    this.facing = 'right';
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.resetFishingState();
    const boat = getBoatTier(this.rpg.boatLevel);
    this.showToast(`Đã ra khơi bằng ${boat?.name ?? 'thuyền'}!`);
    this.emitHud(true);
  }

  public toggleBoat(): boolean {
    if (this.worldLayer !== 'city' && this.worldLayer !== 'ocean') return false;
    if (!this.rpg.onBoat) {
      if (!this.cityGen.isNearBoatDock(this.playerX, this.playerY)) return false;
      if (this.rpg.boatLevel <= 0) {
        this.showToast('Chưa có thuyền! Hãy mua thuyền ở Tiệm Cần & Thuyền.');
        return true;
      }
      this.rpg.onBoat = true;
      this.worldLayer = 'ocean';
      this.playerX = Math.max(20.0, this.playerX + 1.4);
      this.showToast('Đã lên thuyền ra biển! Nhấn B tại cầu cảng để lên bờ.');
    } else {
      if (this.playerX > 24.5) {
        this.showToast('Hãy chèo thuyền về gần cầu cảng (trái) để cập bến.');
        return true;
      }
      this.rpg.onBoat = false;
      this.worldLayer = 'city';
      this.playerX = this.cityGen.dockLaunchPos.x;
      this.playerY = this.cityGen.dockLaunchPos.y;
      this.showToast('Đã cập bến cảng Ngư Hải.');
    }
    this.emitHud(true);
    return true;
  }

  public interactPortal(): boolean {
    if (this.fishingPhase !== 'idle' || this.screen !== 'playing') return false;
    if (this.worldLayer === 'surface') {
      if (Math.hypot(this.playerX - this.gen.cityPortalPos.x, this.playerY - this.gen.cityPortalPos.y) <= 2.4) {
        this.travelToCity();
        return true;
      }
      const portal = this.gen.findNearbyPortal(this.playerX, this.playerY, 2.3);
      if (!portal) return false;
      this.returnSurfacePos = { x: portal.x, y: portal.y + 1.2 };
      this.activeCave = new CaveWorldGenerator(this.gen.seed, portal.caveId);
      this.caveBakedChunks.clear();
      this.worldLayer = 'cave';
      this.playerX = this.activeCave.spawnPos.x;
      this.playerY = this.activeCave.spawnPos.y;
      this.facing = 'down';
      this.camX = this.playerX;
      this.camY = this.playerY;
      this.audio.playSplash();
      this.showToast(`Đã bước vào ${portal.name}`);
      this.emitHud(true);
      return true;
    } else if (this.worldLayer === 'cave' && this.activeCave) {
      if (!this.activeCave.isNearExit(this.playerX, this.playerY, 2.3)) return false;
      this.travelToSurface();
      return true;
    } else if (this.worldLayer === 'city') {
      const spot = this.cityGen.findNearbySpot(this.playerX, this.playerY, 2.8);
      if (!spot) return false;
      if (spot.kind === 'exit_city') {
        this.travelToSurface();
      } else if (spot.kind === 'open_shop') {
        this.callbacks.onOpenCityTab?.('shop');
      } else if (spot.kind === 'open_inn') {
        this.callbacks.onOpenCityTab?.('inn');
      } else if (spot.kind === 'open_market') {
        this.callbacks.onOpenCityTab?.('market');
      } else if (spot.kind === 'open_pavilion') {
        this.callbacks.onOpenCityTab?.('cultivation');
      } else if (spot.kind === 'open_arena') {
        this.callbacks.onOpenTournamentModal?.();
      }
      return true;
    } else if (this.worldLayer === 'radiation' && this.activeRadGen) {
      if (this.activeRadGen.isNearExit(this.playerX, this.playerY, 2.6)) {
        this.travelToCity();
        return true;
      }
    }
    return false;
  }

  private getActiveBiomeAt(wx: number, wy: number): BiomeKind {
    if (this.worldLayer === 'cave') return 'cave';
    if (this.worldLayer === 'radiation') return 'radiation';
    if (this.worldLayer === 'ocean') return 'ocean';
    if (this.worldLayer === 'city') {
      const t = this.cityGen.getTileAt(Math.floor(wx), Math.floor(wy));
      return t.biome;
    }
    return this.gen.getBiomeAt(wx, wy);
  }

  private getActiveTileAt(tx: number, ty: number) {
    if (this.worldLayer === 'cave' && this.activeCave) return this.activeCave.getTileAt(tx, ty);
    if (this.worldLayer === 'radiation' && this.activeRadGen) return this.activeRadGen.getTileAt(tx, ty);
    if (this.worldLayer === 'city' || this.worldLayer === 'ocean') return this.cityGen.getTileAt(tx, ty);
    return this.gen.getTileAt(tx, ty);
  }

  private getActiveChunk(cx: number, cy: number) {
    if (this.worldLayer === 'cave' && this.activeCave) return this.activeCave.getChunk(cx, cy);
    if (this.worldLayer === 'radiation' && this.activeRadGen) return this.activeRadGen.getChunk(cx, cy);
    if (this.worldLayer === 'city' || this.worldLayer === 'ocean') return this.cityGen.getChunk(cx, cy);
    return this.gen.getChunk(cx, cy);
  }

  private isActiveWalkable(wx: number, wy: number): boolean {
    if (this.worldLayer === 'cave' && this.activeCave) return this.activeCave.isWalkable(wx, wy);
    if (this.worldLayer === 'radiation' && this.activeRadGen) return this.activeRadGen.isWalkable(wx, wy);
    if (this.worldLayer === 'city' || this.worldLayer === 'ocean') {
      const boat = getBoatTier(this.rpg.boatLevel);
      return this.cityGen.isWalkable(wx, wy, this.rpg.onBoat, Boolean(boat?.deepOceanAccess));
    }
    return this.gen.isWalkable(wx, wy);
  }

  private findActiveWaterTarget(px: number, py: number, facing: Facing, maxDist = 6.2) {
    if (this.worldLayer === 'cave' && this.activeCave) return this.activeCave.findNearbyWaterTarget(px, py, facing, maxDist);
    if (this.worldLayer === 'radiation' && this.activeRadGen) return this.activeRadGen.findNearbyWaterTarget(px, py, facing, maxDist);
    if (this.worldLayer === 'city' || this.worldLayer === 'ocean') return this.cityGen.findNearbyWaterTarget(px, py, facing, maxDist);
    return this.gen.findNearbyWaterTarget(px, py, facing, maxDist);
  }

  private getActiveHabitatAt(wx: number, wy: number) {
    if (this.worldLayer === 'cave' && this.activeCave) return this.activeCave.getHabitatAt(wx, wy);
    if (this.worldLayer === 'radiation' && this.activeRadGen) return this.activeRadGen.getHabitatAt(wx, wy);
    if (this.worldLayer === 'city' || this.worldLayer === 'ocean') return this.cityGen.getHabitatAt(wx, wy);
    return this.gen.getHabitatAt(wx, wy);
  }

  public getSavePayload(worldName: string): Omit<SaveSlotData, 'slotId' | 'ownerId' | 'savedAtMs' | 'source'> {
    // Save surface coordinates if inside cave/city/ocean/radiation so reloads always land cleanly on surface
    const savePos = this.worldLayer === 'surface' ? { x: this.playerX, y: this.playerY } : this.returnSurfacePos;
    saveRpgState(this.gen.seed, this.rpg);
    return {
      worldSeed: this.gen.seed,
      worldName: worldName.trim() || `Thế giới ${this.gen.seed}`,
      playerX: savePos.x,
      playerY: savePos.y,
      facing: this.facing,
      coins: Math.min(1e15, this.coins),
      rodLevel: Math.max(1, Math.min(ROD_TIERS.length, this.rodLevel)),
      totalCaught: this.totalCaught,
      timeOfDay: this.timeOfDay,
      caughtCounts: { ...this.caughtCounts },
      bestWeights: { ...this.bestWeights },
      rpgCompact: {
        pathId: this.rpg.cultivation.pathId,
        realmIndex: this.rpg.cultivation.realmIndex,
        subStage: this.rpg.cultivation.subStage,
        xp: this.rpg.cultivation.xp,
        boatLevel: this.rpg.boatLevel,
        spiritStones: this.rpg.spiritStones,
        rodShards: this.rpg.rodShards,
        secretKeys: this.rpg.secretKeys,
        duelWins: this.rpg.duelWins,
        activePetId: this.rpg.activePetId,
        ownedPets: [...this.rpg.ownedPets],
        unlockedRadLevel: this.rpg.maxUnlockedRadLevel,
        food: Math.round(this.rpg.food),
        hp: Math.round(this.rpg.hp),
      },
    };
  }

  private persistRpg(): void {
    saveRpgState(this.gen.seed, this.rpg);
  }

  public upgradeRod(level: number): boolean {
    const tier = getRodTier(level);
    if (level <= this.rodLevel || level > ROD_TIERS.length) return false;
    if (this.coins < tier.cost) {
      this.showToast(`Cần thêm ${formatBigNumber(tier.cost - this.coins)} xu để mua ${tier.name}.`);
      return false;
    }
    this.coins -= tier.cost;
    this.rodLevel = level;
    this.audio.playCatch(true);
    this.showToast(`Đã sở hữu ${tier.name}!`);
    this.emitHud(true);
    return true;
  }

  public buyBoat(level: number): boolean {
    const tier = BOAT_TIERS.find((b) => b.level === level);
    if (!tier || level <= this.rpg.boatLevel) return false;
    if (this.coins < tier.cost) {
      this.showToast(`Cần thêm ${formatBigNumber(tier.cost - this.coins)} xu để mua thuyền.`);
      return false;
    }
    this.coins -= tier.cost;
    this.rpg.boatLevel = level;
    this.persistRpg();
    this.audio.playCatch(true);
    this.showToast(`Đã hạ thuỷ ${tier.name}! Ra cầu cảng nhấn B để đi biển.`);
    this.emitHud(true);
    return true;
  }

  public buyFood(foodId: string): boolean {
    const item = FOOD_ITEMS.find((f) => f.id === foodId);
    if (!item) return false;
    if (this.coins < item.cost) {
      this.showToast('Không đủ xu để mua món này.');
      return false;
    }
    this.coins -= item.cost;
    this.rpg.stamina = Math.min(this.rpg.maxStamina, this.rpg.stamina + item.staminaRestore);
    this.rpg.food = Math.min(this.rpg.maxFood, this.rpg.food + item.foodRestore);
    this.rpg.hp = Math.min(this.rpg.maxHp, this.rpg.hp + item.hpRestore);
    this.grantCultivationXp(item.xpInstant);
    const existing = this.rpg.activeBuffs.find((b) => b.kind === item.buffKind);
    if (existing) {
      existing.value = Math.max(existing.value, item.buffValue);
      existing.remainingCatches = Math.max(existing.remainingCatches, item.buffCharges);
      existing.label = item.name;
    } else {
      this.rpg.activeBuffs.push({
        kind: item.buffKind,
        value: item.buffValue,
        remainingCatches: item.buffCharges,
        label: item.name,
      });
    }
    this.persistRpg();
    this.audio.playCatch(false);
    this.showToast(`Đã dùng ${item.name}! (+${item.foodRestore} thức ăn, +${item.hpRestore} máu, +${formatBigNumber(item.xpInstant)} Tu Vi)`);
    this.emitHud(true);
    return true;
  }

  public sellFishFromBag(speciesId: string, sellAll = true): boolean {
    const entry = this.rpg.fishBag[speciesId];
    if (!entry || entry.qty <= 0) return false;
    const dayBucket = Math.floor(Date.now() / (1000 * 60 * 60));
    const mult = getMarketMultiplier(speciesId, this.gen.seed, dayBucket);
    const qty = sellAll ? entry.qty : 1;
    const earned = Math.round(entry.baseValue * mult * qty);
    this.coins += earned;
    entry.qty -= qty;
    if (entry.qty <= 0) {
      delete this.rpg.fishBag[speciesId];
    }
    this.persistRpg();
    this.audio.playCatch(false);
    this.showToast(`Đã bán ${qty} ${entry.name} thu về +${formatBigNumber(earned)} xu!`);
    this.emitHud(true);
    return true;
  }

  public buyTreasureMap(mapId: string): boolean {
    const map = TREASURE_MAPS.find((m) => m.id === mapId);
    if (!map) return false;
    if (this.coins < map.cost) {
      this.showToast(`Cần thêm ${formatBigNumber(map.cost - this.coins)} xu để mua bản đồ.`);
      return false;
    }
    this.coins -= map.cost;
    this.rpg.ownedMaps[map.id] = (this.rpg.ownedMaps[map.id] ?? 0) + map.charges;
    this.rpg.activeMapId = map.id;
    this.persistRpg();
    this.audio.playCatch(true);
    this.showToast(`Đã kích hoạt ${map.name} (${map.charges} lượt)!`);
    this.emitHud(true);
    return true;
  }

  public activateTreasureMap(mapId: string): void {
    if ((this.rpg.ownedMaps[mapId] ?? 0) <= 0) return;
    this.rpg.activeMapId = this.rpg.activeMapId === mapId ? null : mapId;
    this.persistRpg();
    this.emitHud(true);
  }

  public claimQuest(questId: string): boolean {
    const qp = this.rpg.quests.find((q) => q.quest.id === questId);
    if (!qp || qp.claimed || qp.current < qp.quest.targetValue) return false;
    qp.claimed = true;
    this.coins += qp.quest.rewardCoins;
    this.grantCultivationXp(qp.quest.rewardXp);
    this.rpg.spiritStones += qp.quest.rewardStones;
    this.persistRpg();
    this.audio.playCatch(true);
    this.showToast(`Hoàn thành "${qp.quest.title}": +${formatBigNumber(qp.quest.rewardCoins)} xu, +${qp.quest.rewardStones} Linh Thạch!`);
    this.emitHud(true);
    return true;
  }

  public selectCultivationPath(pathId: CultivationPathId): boolean {
    const path = getCultivationPath(pathId);
    if (!path) return false;
    if (this.rpg.cultivation.pathId && this.rpg.cultivation.pathId !== pathId) {
      const fee = 250;
      if (this.coins < fee) {
        this.showToast(`Cần ${fee} xu để chuyển hệ công pháp.`);
        return false;
      }
      this.coins -= fee;
    }
    this.rpg.cultivation.pathId = pathId;
    this.persistRpg();
    this.audio.playCatch(true);
    this.showToast(`Đã nhập môn ${path.name} (${path.elementLabel})!`);
    this.emitHud(true);
    return true;
  }

  private grantCultivationXp(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.rpg.cultivation.xp += amount;
    const res = advanceCultivation(this.rpg.cultivation);
    if (res.didAdvance) {
      this.rpg.cultivation = res.next;
      this.rpg.hp = Math.min(this.rpg.maxHp, this.rpg.hp + (res.majorBreakthrough ? 45 : 15));
      this.shake = res.majorBreakthrough ? 0.55 : 0.25;
      this.activeVfx.push({
        x: this.playerX,
        y: this.playerY,
        color: res.majorBreakthrough ? '#fde047' : '#86efac',
        kind: 'breakthrough',
        life: 0,
        maxLife: res.majorBreakthrough ? 1.8 : 1.1,
        label: res.majorBreakthrough ? `ĐỘT PHÁ: ${formatRealmLabel(this.rpg.cultivation)}!` : `↑ ${formatRealmLabel(this.rpg.cultivation)}`,
      });
      this.audio.playCatch(true);
      const label = formatRealmLabel(this.rpg.cultivation);
      this.showToast(
        res.majorBreakthrough
          ? `TỰ ĐỘNG ĐỘT PHÁ ĐẠI CẢNH GIỚI! Đạt ${label}!`
          : `Tự động thăng cấp: ${label}!`
      );
    }
  }

  private damageAnglerHp(amount: number, reason: string): void {
    if (amount <= 0) return;
    this.rpg.hp = Math.max(0, this.rpg.hp - amount);
    if (this.rpg.hp <= 0) {
      this.resetFishingState();
      this.activeCave = null;
      this.activeRadGen = null;
      this.rpg.onBoat = false;
      this.worldLayer = 'city';
      this.playerX = this.cityGen.spawnPos.x;
      this.playerY = this.cityGen.spawnPos.y;
      this.camX = this.playerX;
      this.camY = this.playerY;
      this.rpg.hp = 60;
      this.rpg.food = Math.max(45, this.rpg.food);
      this.rpg.stamina = Math.max(60, this.rpg.stamina);
      this.showToast(`Kiệt sức (${reason})! Đã được đưa về Thành Phố Ngư Hải dưỡng thương.`);
      this.persistRpg();
      this.emitHud(true);
    }
  }

  public meditateCultivation(): boolean {
    // Removed -15 TL meditation button per user request; cultivation now auto-breaks through via fishing & elixirs.
    return false;
  }

  public breakthroughCultivation(): boolean {
    if (!canBreakthrough(this.rpg.cultivation)) {
      this.showToast('Chưa đủ Tu Vi để đột phá cảnh giới.');
      return false;
    }
    const res = advanceCultivation(this.rpg.cultivation);
    if (!res.didAdvance) return false;
    this.rpg.cultivation = res.next;
    this.persistRpg();
    this.audio.playCatch(true);
    this.shake = res.majorBreakthrough ? 0.55 : 0.3;
    const label = formatRealmLabel(this.rpg.cultivation);
    this.showToast(
      res.majorBreakthrough ? `ĐỘT PHÁ ĐẠI CẢNH GIỚI! Đạt ${label}!` : `Thăng cấp thành công: ${label}!`
    );
    this.emitHud(true);
    return true;
  }

  public startTournament(tierId: TournamentTier['id']): boolean {
    const tier = TOURNAMENT_TIERS.find((t) => t.id === tierId);
    if (!tier) return false;
    if (this.coins < tier.entryFee) {
      this.showToast(`Cần ${formatBigNumber(tier.entryFee)} xu để đăng ký ${tier.name}.`);
      return false;
    }
    this.coins -= tier.entryFee;
    const path = getCultivationPath(this.rpg.cultivation.pathId);
    this.activeTournament = startTournamentSession(
      tier,
      this.localPlayerName,
      formatRealmLabel(this.rpg.cultivation),
      path?.color ?? '#2d6a4f'
    );
    this.tournamentTickAccum = 0;
    this.audio.playCatch(false);
    this.showToast(`Đã vào ${tier.name}! Hãy câu cá ngay để ghi điểm!`);
    this.emitHud(true);
    return true;
  }

  public claimTournamentReward(): boolean {
    const t = this.activeTournament;
    if (!t || !t.finished || t.rewardClaimed) return false;
    const tier = TOURNAMENT_TIERS.find((x) => x.id === t.tierId);
    if (!tier) return false;
    const mult = t.playerRank === 1 ? 1 : t.playerRank === 2 ? 0.5 : t.playerRank === 3 ? 0.25 : 0.1;
    const coins = Math.round(tier.rewardCoins * mult);
    const xp = Math.round(tier.rewardXp * mult);
    const stones = Math.round(tier.rewardStones * mult);
    this.coins += coins;
    this.grantCultivationXp(xp);
    this.rpg.spiritStones += stones;
    if (t.playerRank === 1) {
      this.rpg.tournamentWins += 1;
      for (const qp of this.rpg.quests) {
        if (qp.quest.kind === 'tournament_win' && !qp.claimed) {
          qp.current = Math.max(qp.current, this.rpg.tournamentWins);
        }
      }
    }
    const playerScore = t.standings.find((s) => s.isPlayer)?.score ?? 0;
    this.rpg.bestContestScore = Math.max(this.rpg.bestContestScore, playerScore);
    t.rewardClaimed = true;
    this.persistRpg();
    this.audio.playCatch(true);
    this.showToast(`Nhận thưởng Hạng #${t.playerRank}: +${formatBigNumber(coins)} xu, +${formatBigNumber(xp)} Tu Vi!`);
    this.emitHud(true);
    return true;
  }

  public closeTournament(): void {
    this.activeTournament = null;
    this.emitHud(true);
  }

  // --- Advanced Unique Systems Public API ---
  public castActiveSkill(): boolean {
    if (this.fishingPhase !== 'reeling' && this.fishingPhase !== 'rod_clash') {
      this.showToast('Chỉ dùng tuyệt chiêu Công Pháp [Q] khi đang kéo cá hoặc Đấu Cần!');
      return false;
    }
    if (this.skillCooldown > 0) {
      this.showToast(`Chiêu thức đang hồi (${Math.ceil(this.skillCooldown)}s)...`);
      return false;
    }
    const skill = getSkillForPath(this.rpg.cultivation.pathId);
    this.skillCooldown = skill.cooldownSec;

    if (this.fishingPhase === 'rod_clash' && this.activeClashState) {
      const clash = this.activeClashState;
      this.clashTapBoost = Math.min(2.2, this.clashTapBoost + 1.15);
      clash.localPull += 1.6;
      const iAmHost = clash.isAiOpponent || this.p2pRole === 'host' || this.p2pRole === null;
      if (iAmHost) {
        clash.progressHost = Math.max(-0.98, clash.progressHost - 0.24);
        clash.tension = Math.min(1, clash.tension + 0.22);
      }
      if (!clash.isAiOpponent) {
        this.emitP2PEvent('clash_skill', {
          clashId: clash.clashId,
          skillName: skill.name,
          skillColor: skill.vfxColor,
          pullForce: Number((clash.localPull + 1.2).toFixed(2)),
        });
      }
      this.shake = 0.42;
      this.activeVfx.push({
        x: clash.knotX,
        y: clash.knotY,
        color: skill.vfxColor,
        kind: skill.vfxKind,
        life: 0,
        maxLife: 1.05,
        label: skill.name,
      });
      this.spawnRipple(clash.knotX, clash.knotY, 2.5, skill.vfxColor);
      this.spawnSplashBurst(clash.knotX, clash.knotY, 20, skill.vfxColor);
      this.audio.playCatch(false);
      this.showToast(`PHẢN ĐÒN ĐẤU CẦN: ${skill.name}!`);
      this.emitHud(true);
      return true;
    }

    if (!this.activeFish) return false;
    this.reelTension = Math.max(0.05, this.reelTension - skill.tensionDrop);
    this.reelProgress = Math.min(0.99, this.reelProgress + skill.progressBoost);
    this.fishStunTimer = Math.max(this.fishStunTimer, skill.stunSec);
    this.fishThrashing = false;
    this.fishSkillCast = null; // break fish's counter-skill!
    if (skill.staminaGain > 0) {
      this.rpg.stamina = Math.min(this.rpg.maxStamina, this.rpg.stamina + skill.staminaGain);
    }
    this.shake = 0.36;
    this.activeVfx.push({
      x: this.bobberX,
      y: this.bobberY,
      color: skill.vfxColor,
      kind: skill.vfxKind,
      life: 0,
      maxLife: 1.05,
      label: skill.name,
    });
    this.spawnRipple(this.bobberX, this.bobberY, 2.2, skill.vfxColor);
    this.spawnSplashBurst(this.bobberX, this.bobberY, 18, skill.vfxColor);
    this.audio.playCatch(false);
    this.showToast(`Xuất chiêu ${skill.name}!`);
    this.emitHud(true);
    return true;
  }

  public equipLiveBait(speciesId: string): boolean {
    const entry = this.rpg.fishBag[speciesId];
    if (!entry || entry.qty <= 0) return false;
    entry.qty -= 1;
    if (entry.qty <= 0) delete this.rpg.fishBag[speciesId];
    this.rpg.liveBait = {
      speciesId: entry.speciesId,
      name: entry.name,
      weightKg: entry.weightKg,
      rarity: entry.rarity,
      charges: 4,
    };
    this.persistRpg();
    this.showToast(`Đã móc mồi sống: ${entry.name} (4 lượt)!`);
    this.emitHud(true);
    return true;
  }

  public clearLiveBait(): void {
    this.rpg.liveBait = null;
    this.persistRpg();
    this.emitHud(true);
  }

  public enterSecretRealm(): boolean {
    if (this.rpg.secretKeys <= 0) {
      this.showToast('Chưa có Lệnh Bài Bí Cảnh. Hãy câu dị vật hoặc mua ở Đấu Giá Đêm!');
      return false;
    }
    this.rpg.secretKeys -= 1;
    this.secretRealmSec = 90;
    this.weather = 'eclipse';
    this.weatherTimer = 90;
    this.persistRpg();
    this.audio.playCatch(true);
    this.shake = 0.4;
    this.showToast('Đã mở Bí Cảnh Ngầm (90s)! x3 Tu Vi & tăng mạnh cá huyền thoại!');
    this.emitHud(true);
    return true;
  }

  public selectPet(petId: string | null): void {
    if (petId && !this.rpg.ownedPets.includes(petId)) return;
    this.rpg.activePetId = petId;
    this.persistRpg();
    const pet = getPetById(petId);
    this.showToast(pet ? `${pet.name} đã bay ra đồng hành cùng bạn!` : 'Đã thu hồi Linh Thú.');
    this.emitHud(true);
  }

  public addFishToPond(speciesId: string): boolean {
    const entry = this.rpg.fishBag[speciesId];
    if (!entry || entry.qty <= 0) return false;
    if (this.rpg.sanctuaryPond.length >= 6) {
      this.showToast('Linh Trì đã đầy (tối đa 6 con). Hãy thu hồi hoặc lai tạo bớt.');
      return false;
    }
    entry.qty -= 1;
    if (entry.qty <= 0) delete this.rpg.fishBag[speciesId];
    const palette = ['#2d8a68', '#d97a29', '#3a88d8', '#8e54c4', '#c94a29', '#4e8a1c'];
    const color = palette[this.rpg.sanctuaryPond.length % palette.length];
    this.rpg.sanctuaryPond.push(fishBagEntryToPondSlot(entry, color));
    this.persistRpg();
    this.showToast(`Đã thả ${entry.name} vào Linh Trì!`);
    this.emitHud(true);
    return true;
  }

  public removeFishFromPond(uid: string): void {
    this.rpg.sanctuaryPond = this.rpg.sanctuaryPond.filter((f) => f.uid !== uid);
    this.persistRpg();
    this.emitHud(true);
  }

  public harvestPondStones(): boolean {
    const now = Date.now();
    const gain = computePondPassiveStones(this.rpg.sanctuaryPond, this.rpg.lastPondHarvestMs, now);
    if (gain <= 0) {
      this.showToast('Cá trong Linh Trì đang tụ khí — chờ thêm chút nhé.');
      return false;
    }
    this.rpg.spiritStones += gain;
    this.rpg.lastPondHarvestMs = now;
    this.persistRpg();
    this.audio.playCatch(false);
    this.showToast(`Thu hoạch +${gain} linh thạch từ Linh Trì!`);
    this.emitHud(true);
    return true;
  }

  public breedMutants(uidA: string, uidB: string): boolean {
    if (uidA === uidB) return false;
    const cost = 15;
    if (this.rpg.spiritStones < cost) {
      this.showToast(`Cần ${cost} linh thạch để lai tạo đột biến.`);
      return false;
    }
    const a = this.rpg.sanctuaryPond.find((f) => f.uid === uidA);
    const b = this.rpg.sanctuaryPond.find((f) => f.uid === uidB);
    if (!a || !b) return false;
    this.rpg.spiritStones -= cost;
    const mutant = breedMutantFish(a, b, this.gen.seed, this.rpg.mutants.length + 1);
    this.rpg.mutants.unshift(mutant);
    this.persistRpg();
    this.audio.playCatch(true);
    this.shake = 0.35;
    this.showToast(`Lai tạo thành công: ${mutant.name}!`);
    this.emitHud(true);
    return true;
  }

  public sellMutant(uid: string): void {
    const target = this.rpg.mutants.find((m) => m.uid === uid);
    if (!target) return;
    this.coins += target.valueCoins;
    this.rpg.mutants = this.rpg.mutants.filter((m) => m.uid !== uid);
    this.persistRpg();
    this.audio.playCatch(false);
    this.showToast(`Đã bán ${target.name} thu về ${formatBigNumber(target.valueCoins)} xu!`);
    this.emitHud(true);
  }

  public startTribulation(): boolean {
    if (!canBreakthrough(this.rpg.cultivation)) {
      this.showToast('Cần tích đủ Tu Vi mới có thể gọi Thiên Kiếp Độ Kiếp.');
      return false;
    }
    if (this.tribulation?.active) return false;
    this.tribulation = createTribulation(this.rpg.cultivation.realmIndex + 1);
    this.weather = 'eclipse';
    this.weatherTimer = 50;
    this.tribBoltSpawnTimer = 2.0;
    this.shake = 0.45;
    this.showToast('THIÊN KIẾP GIÁNG LÂM! Né sét trên mặt đất & câu 1 con cá trong 45s!');
    this.emitHud(true);
    return true;
  }

  public cycleWeatherNow(): void {
    this.weather = pickNextWeather(this.weather);
    this.weatherTimer = 75;
    this.showToast(`Thời tiết chuyển sang: ${getWeatherDef(this.weather).label}!`);
    this.emitHud(true);
  }

  public refreshAuction(): void {
    this.auctionBucket += 1;
    this.auctionLots = createAuctionSession(this.gen.seed, this.auctionBucket);
    this.showToast('Phiên Đấu Giá Đêm mới đã khai mạc!');
    this.emitHud(true);
  }

  public placeAuctionBid(lotId: string): boolean {
    const lot = this.auctionLots.find((l) => l.id === lotId);
    if (!lot || lot.sold) return false;
    const bidAmount = Math.round(lot.currentBid * 1.15);
    if (this.coins < bidAmount) {
      this.showToast(`Cần ${formatBigNumber(bidAmount)} xu để trả giá cao hơn.`);
      return false;
    }
    lot.currentBid = bidAmount;
    lot.bidderName = this.localPlayerName;
    lot.playerIsHighest = true;
    this.audio.playCatch(false);
    this.showToast(`Bạn đã dẫn đầu giá ${lot.name} (${formatBigNumber(bidAmount)} xu)!`);
    this.emitHud(true);
    return true;
  }

  public claimAuctionLot(lotId: string): boolean {
    const lot = this.auctionLots.find((l) => l.id === lotId);
    if (!lot || !lot.sold || !lot.playerIsHighest) return false;
    if (this.coins < lot.currentBid) {
      this.showToast('Không đủ xu để thanh toán vật phẩm trúng đấu giá.');
      return false;
    }
    this.coins -= lot.currentBid;
    if (lot.kind === 'rod_shards') {
      const n = Number(lot.rewardValue) || 3;
      this.rpg.rodShards += n;
      this.showToast(`Nhận +${n} Mảnh Cần Thần (+${n * 18}% lực vĩnh viễn)!`);
    } else if (lot.kind === 'secret_key') {
      const n = Number(lot.rewardValue) || 2;
      this.rpg.secretKeys += n;
      this.showToast(`Nhận +${n} Lệnh Bài Bí Cảnh Ngầm!`);
    } else if (lot.kind === 'pet_egg') {
      const petId = lot.rewardValue;
      if (!this.rpg.ownedPets.includes(petId)) {
        this.rpg.ownedPets.push(petId);
      }
      this.rpg.activePetId = petId;
      this.showToast(`Ấp nở thành công ${getPetById(petId)?.name ?? 'Linh Thú'}!`);
    }
    this.auctionLots = this.auctionLots.filter((l) => l.id !== lotId);
    this.persistRpg();
    this.audio.playCatch(true);
    this.emitHud(true);
    return true;
  }

  private isLayerWalkable(layer: WorldLayer, wx: number, wy: number): boolean {
    if (layer === 'city' || layer === 'ocean') return this.cityGen.isWalkable(wx, wy, false, false);
    if (layer === 'cave' && this.activeCave) return this.activeCave.isWalkable(wx, wy);
    if (layer === 'radiation' && this.activeRadGen) return this.activeRadGen.isWalkable(wx, wy);
    return this.gen.isWalkable(wx, wy);
  }

  private anchorRoamingAiMasters(): void {
    const fresh = createRoamingAiMasters();
    const dirs: Facing[] = ['right', 'left', 'down', 'up'];
    const placed: { layer: WorldLayer; x: number; y: number }[] = [];

    for (const m of fresh) {
      const worldGen = m.layer === 'city' || m.layer === 'ocean' ? this.cityGen : this.gen;
      if (m.casting) {
        let found: { x: number; y: number; facing: Facing; bx: number; by: number } | null = null;
        for (let r = 0; r <= 24 && !found; r++) {
          for (let dy = -r; dy <= r && !found; dy++) {
            for (let dx = -r; dx <= r && !found; dx++) {
              if (r > 0 && Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
              const tx = Math.floor(m.homeX) + dx + 0.5;
              const ty = Math.floor(m.homeY) + dy + 0.5;
              if (!this.isLayerWalkable(m.layer, tx, ty)) continue;
              if (m.layer === 'surface' && Math.hypot(tx - this.gen.spawnPoint.x, ty - this.gen.spawnPoint.y) < 2.4) continue;
              if (placed.some((p) => p.layer === m.layer && Math.hypot(p.x - tx, p.y - ty) < 2.6)) continue;

              for (const f of dirs) {
                const water = worldGen.findNearbyWaterTarget(tx, ty, f, 4.8);
                if (!water) continue;
                const d = Math.hypot(water.x - tx, water.y - ty);
                if (d >= 1.5 && isWaterTile(worldGen.getTileAt(Math.floor(water.x), Math.floor(water.y)).kind)) {
                  found = { x: tx, y: ty, facing: f, bx: water.x, by: water.y };
                  break;
                }
              }
            }
          }
        }
        if (found) {
          m.x = found.x;
          m.y = found.y;
          m.homeX = found.x;
          m.homeY = found.y;
          m.targetX = found.x;
          m.targetY = found.y;
          m.facing = found.facing;
          m.bobberX = found.bx;
          m.bobberY = found.by;
          placed.push({ layer: m.layer, x: found.x, y: found.y });
        } else {
          m.casting = false;
          m.bobberX = undefined;
          m.bobberY = undefined;
        }
      } else {
        // Ensure strolling AI starts on a walkable spot
        if (!this.isLayerWalkable(m.layer, m.homeX, m.homeY)) {
          for (let r = 1; r <= 12; r++) {
            const tx = Math.floor(m.homeX) + r + 0.5;
            const ty = Math.floor(m.homeY) + 0.5;
            if (this.isLayerWalkable(m.layer, tx, ty)) {
              m.x = tx;
              m.y = ty;
              m.homeX = tx;
              m.homeY = ty;
              m.targetX = tx;
              m.targetY = ty;
              break;
            }
          }
        }
        placed.push({ layer: m.layer, x: m.x, y: m.y });
      }
    }
    this.roamingMasters = fresh;
  }

  public callRaidAssist(): void {
    if (this.fishingPhase !== 'reeling' || !this.activeFish) {
      this.showToast('Chỉ gọi trợ lực [H] khi đang kéo cá!');
      return;
    }
    if (this.raidAssistCooldown > 0) {
      this.showToast(`Đợi ${Math.ceil(this.raidAssistCooldown)}s mới gọi thêm trợ lực được.`);
      return;
    }
    const need = Math.max(1, (this.activeFish.minAnglersRequired ?? 2) - 1);
    const sameLayer = this.roamingMasters.filter((m) => m.layer === this.worldLayer);
    const candidates = sameLayer.length > 0 ? sameLayer : this.roamingMasters.slice(0, 4);
    let recruited = 0;
    for (const m of candidates) {
      if (recruited >= Math.max(2, need)) break;
      if (m.assistActive) continue;
      // If an AI master is on another layer (e.g. cave/radiation), teleport them to support!
      if (m.layer !== this.worldLayer) {
        m.layer = this.worldLayer;
        m.x = this.playerX + (recruited % 2 === 0 ? -1.8 : 1.8) + (recruited >= 2 ? 0.9 : 0);
        m.y = this.playerY + (recruited >= 2 ? 1.1 : -0.8);
      }
      m.assistActive = true;
      m.aiState = 'assisting';
      m.speech = m.personality === 'aggressive' ? 'Ta giữ dây!' : m.personality === 'mentor' ? 'Bình tĩnh kéo!' : 'Tới giúp đây!';
      m.speechTimer = 3.2;
      m.facing = Math.abs(this.bobberX - m.x) > Math.abs(this.bobberY - m.y)
        ? (this.bobberX > m.x ? 'right' : 'left')
        : (this.bobberY > m.y ? 'down' : 'up');
      recruited++;
    }
    this.raidAssistCooldown = 3.5;
    if (recruited > 0) {
      this.audio.playCatch(false);
      this.spawnRipple(this.bobberX, this.bobberY, 1.5, '#ffdf7e');
      this.showToast(`Đã gọi ${recruited} cao thủ AI tới kéo phụ ${this.activeFish.name}!`);
    } else {
      this.showToast('Tất cả cao thủ xung quanh đang hợp lực kéo cùng bạn rồi!');
    }
    this.emitHud(true);
  }

  private getAssistingAnglers(): { count: number; names: string[] } {
    const names: string[] = [];
    for (const m of this.roamingMasters) {
      if (m.assistActive && m.layer === this.worldLayer) {
        names.push(m.name);
      }
    }
    for (const peer of this.remotePeers.values()) {
      if (peer.fishingPhase === 'reeling' && Math.hypot(peer.x - this.playerX, peer.y - this.playerY) < 22) {
        names.push(peer.name);
      }
    }
    return { count: 1 + names.length, names };
  }

  public findNearbyAiRival(radius: number): RoamingAiMaster | null {
    let best: RoamingAiMaster | null = null;
    let bestDist = radius;
    for (const m of this.roamingMasters) {
      if (m.layer !== this.worldLayer) continue;
      const d = Math.hypot(m.x - this.playerX, m.y - this.playerY);
      if (d <= bestDist) {
        bestDist = d;
        best = m;
      }
    }
    return best;
  }

  public startDuelWithRival(rivalId: string, stakeStones = 5): boolean {
    if (this.activeDuel && !this.activeDuel.finished) {
      this.showToast('Bạn đang trong một trận thách đấu 1v1!');
      return false;
    }
    const rival = this.roamingMasters.find((r) => r.id === rivalId);
    if (!rival) return false;
    if (this.rpg.spiritStones < stakeStones) {
      this.showToast(`Cần ${stakeStones} linh thạch để cược solo 1v1 với ${rival.name}.`);
      return false;
    }
    this.rpg.spiritStones -= stakeStones;
    this.activeDuel = createDuelState(rival, stakeStones);
    this.duelTickAccum = 0;
    this.persistRpg();
    this.showToast(`Thách đấu 1v1 với ${rival.name}! Câu cá to nhất trong 45 giây!`);
    this.emitHud(true);
    return true;
  }

  public claimDuelReward(): boolean {
    const d = this.activeDuel;
    if (!d || !d.finished || d.rewardClaimed) return false;
    if (d.winner === 'player') {
      this.rpg.spiritStones += d.stakeStones * 2 + 6;
      this.rpg.duelWins += 1;
      this.grantCultivationXp(350);
      this.showToast(`CHIẾN THẮNG ${d.rivalName}! Nhận +${d.stakeStones * 2 + 6} linh thạch & +350 Tu Vi!`);
      this.audio.playCatch(true);
    } else if (d.winner === 'draw') {
      this.rpg.spiritStones += d.stakeStones;
      this.showToast(`Hoà với ${d.rivalName}! Hoàn lại ${d.stakeStones} linh thạch.`);
    } else {
      this.showToast(`${d.rivalName} thắng lượt này. Luyện thêm công pháp rồi tái đấu nhé!`);
    }
    d.rewardClaimed = true;
    this.activeDuel = null;
    this.persistRpg();
    this.emitHud(true);
    return true;
  }

  public toggleMute(): void {
    this.audio.setMuted(!this.audio.muted);
    this.emitHud(true);
  }

  public triggerWave(): void {
    this.audio.playWave();
    this.playerEmote = 'Xin chào!';
    this.playerEmoteTimer = 2.4;
    this.emitP2PEvent('wave');
  }

  public dismissCatch(): void {
    if (this.fishingPhase === 'caught' || this.fishingPhase === 'escaped') {
      this.resetFishingState();
      this.emitHud(true);
    }
  }

  public getWorldSeed(): string {
    return this.gen.seed;
  }

  public setP2PRole(role: 'host' | 'guest' | null): void {
    this.p2pRole = role;
    if (role) {
      // Force immediate position/state broadcast so both anglers appear even while standing still
      this.peerEmitTimer = 999;
    } else {
      this.pendingClashInvite = null;
      if (this.activeClashState) {
        this.endRodClash('draw', 'Mất kết nối P2P', false);
      }
    }
  }

  private getLayerDisplayLabel(layer: WorldLayer): string {
    if (layer === 'cave') return 'Hang động';
    if (layer === 'city') return 'Thành Phố';
    if (layer === 'ocean') return 'Biển khơi';
    if (layer === 'radiation') return 'Hồ Phóng Xạ';
    return 'Mặt đất';
  }

  private findNearestPeer(): { id: string; name: string; distance: number; sameLayer: boolean; layerLabel: string; x: number; y: number } | null {
    let best: { id: string; name: string; distance: number; sameLayer: boolean; layerLabel: string; x: number; y: number } | null = null;
    for (const peer of this.remotePeers.values()) {
      const sameLayer = (peer.worldLayer ?? 'surface') === this.worldLayer;
      const dist = Math.hypot(peer.renderX - this.playerX, peer.renderY - this.playerY);
      if (!best || (sameLayer && !best.sameLayer) || (sameLayer === best.sameLayer && dist < best.distance)) {
        best = {
          id: peer.id,
          name: peer.name,
          distance: dist,
          sameLayer,
          layerLabel: this.getLayerDisplayLabel(peer.worldLayer ?? 'surface'),
          x: peer.renderX,
          y: peer.renderY,
        };
      }
    }
    return best;
  }

  public invitePeerToClash(stakeStones = 0): void {
    const peerEntry = Array.from(this.remotePeers.values())[0];
    if (!peerEntry) {
      this.showToast('Chưa có bạn câu nào đang nối P2P.');
      return;
    }
    if ((peerEntry.worldLayer ?? 'surface') !== this.worldLayer) {
      this.showToast(`${peerEntry.name} đang ở ${this.getLayerDisplayLabel(peerEntry.worldLayer ?? 'surface')} — hãy gặp nhau cùng khu vực trước!`);
      return;
    }
    if (this.activeClashState) {
      this.showToast('Đang trong trận đấu cần!');
      return;
    }
    const cleanStake = Math.max(0, Math.floor(stakeStones));
    if (cleanStake > this.rpg.spiritStones) {
      this.showToast(`Bạn không đủ ${cleanStake} linh thạch để đặt cược!`);
      return;
    }
    const target = this.findActiveWaterTarget(this.playerX, this.playerY, this.facing, 6.2);
    if (!target) {
      this.showToast('Hãy đứng gần bờ hồ/suối để thách đấu cần!');
      return;
    }
    this.emitP2PEvent('clash_invite', { stakeStones: cleanStake });
    this.showToast(`Đã gửi lời thách đấu cần${cleanStake > 0 ? ` (Cược ${cleanStake} LT)` : ''} tới ${peerEntry.name}!`);
    this.emitHud(true);
  }

  public startAiRodClash(aiId: string, stakeStones = 0): boolean {
    const ai = this.roamingMasters.find((m) => m.id === aiId);
    if (!ai) {
      this.showToast('Không tìm thấy cao thủ AI gần đây.');
      return false;
    }
    if (ai.layer !== this.worldLayer) {
      this.showToast(`${ai.name} đang ở khu vực khác.`);
      return false;
    }
    if (this.activeClashState) {
      this.showToast('Đang trong trận đấu cần!');
      return false;
    }
    const cleanStake = Math.max(0, Math.floor(stakeStones));
    if (cleanStake > this.rpg.spiritStones) {
      this.showToast(`Không đủ ${cleanStake} linh thạch để cược đấu cần!`);
      return false;
    }
    const midX = (this.playerX + ai.x) * 0.5;
    const midY = (this.playerY + ai.y) * 0.5;
    const safeKnot = this.findNearestWaterPoint(midX, midY, 8) ?? this.findActiveWaterTarget(this.playerX, this.playerY, this.facing, 6.2);
    if (!safeKnot) {
      this.showToast('Hãy đứng gần mặt nước để đấu cần cùng cao thủ AI!');
      return false;
    }
    if (cleanStake > 0) this.rpg.spiritStones -= cleanStake;
    // Release any AI-vs-AI pairing cleanly
    if (ai.aiClashPartnerId) {
      const p = this.roamingMasters.find((x) => x.id === ai.aiClashPartnerId);
      if (p) {
        p.aiClashPartnerId = undefined;
        p.aiState = 'strolling';
      }
      ai.aiClashPartnerId = undefined;
    }
    ai.casting = true;
    ai.aiState = 'fighting';
    ai.bobberX = safeKnot.x;
    ai.bobberY = safeKnot.y;
    ai.speech = 'Tới luôn! Xem ai kéo khỏe hơn!';
    ai.speechTimer = 2.6;
    const clashId = `ai_${Date.now().toString(36)}`;
    this.startRodClash(ai.id, `${ai.name} (AI)`, clashId, safeKnot.x, safeKnot.y, false, cleanStake, true, ai.id);
    return true;
  }

  public acceptPeerClash(): void {
    const invite = this.pendingClashInvite;
    if (!invite) return;
    const peer = this.remotePeers.get(invite.peerId);
    this.pendingClashInvite = null;
    if (!peer) {
      this.showToast('Không tìm thấy bạn câu.');
      this.emitHud(true);
      return;
    }
    const cleanStake = Math.max(0, Math.floor(invite.stakeStones ?? 0));
    if (cleanStake > this.rpg.spiritStones) {
      this.emitP2PEvent('clash_decline');
      this.showToast(`Không đủ ${cleanStake} linh thạch để nhận lời thách đấu!`);
      this.emitHud(true);
      return;
    }
    const midX = (this.playerX + peer.x) * 0.5;
    const midY = (this.playerY + peer.y) * 0.5;
    const safeKnot = this.findNearestWaterPoint(midX, midY, 8);
    if (!safeKnot) {
      this.showToast('Cần đứng ở hai đầu mặt nước để đấu cần!');
      this.emitHud(true);
      return;
    }
    if (cleanStake > 0) this.rpg.spiritStones -= cleanStake;
    const clashId = `c_${Date.now().toString(36)}`;
    this.emitP2PEvent('clash_accept', { clashId, knotX: safeKnot.x, knotY: safeKnot.y, stakeStones: cleanStake });
    this.startRodClash(peer.id, peer.name, clashId, safeKnot.x, safeKnot.y, true, cleanStake, false);
  }

  public declinePeerClash(): void {
    if (!this.pendingClashInvite) return;
    this.pendingClashInvite = null;
    this.emitP2PEvent('clash_decline');
    this.showToast('Đã từ chối lời mời đấu cần.');
    this.emitHud(true);
  }

  public cancelPeerClash(): void {
    if (!this.activeClashState) return;
    this.endRodClash('draw', 'Đã thu dây dừng đấu cần.', !this.activeClashState.isAiOpponent);
  }

  // --- P2P Direct Trade API ---
  private makeEmptyTradeOffer(): P2PTradeOffer {
    return { coins: 0, spiritStones: 0, rodShards: 0, secretKeys: 0, fishItems: [], mutantUids: [], mutants: [] };
  }

  public openTradeWithPeer(): boolean {
    const peer = Array.from(this.remotePeers.values())[0];
    if (!peer) {
      this.showToast('Chưa có bạn câu nào đang nối P2P.');
      return false;
    }
    if (!this.activeTrade) {
      this.activeTrade = {
        active: true,
        peerId: peer.id,
        peerName: peer.name,
        myOffer: this.makeEmptyTradeOffer(),
        peerOffer: this.makeEmptyTradeOffer(),
        myLocked: false,
        peerLocked: false,
        myConfirmed: false,
        peerConfirmed: false,
        statusMessage: 'Chọn vật phẩm rồi nhấn Khoá đề nghị.',
      };
      this.emitP2PEvent('trade_offer', { tradeOffer: this.activeTrade.myOffer });
    }
    this.emitHud(true);
    return true;
  }

  public updateMyTradeOffer(offer: P2PTradeOffer): void {
    if (!this.activeTrade || this.activeTrade.myLocked) return;
    this.activeTrade.myOffer = {
      coins: Math.max(0, Math.min(this.coins, Math.floor(offer.coins))),
      spiritStones: Math.max(0, Math.min(this.rpg.spiritStones, Math.floor(offer.spiritStones))),
      rodShards: Math.max(0, Math.min(this.rpg.rodShards, Math.floor(offer.rodShards))),
      secretKeys: Math.max(0, Math.min(this.rpg.secretKeys, Math.floor(offer.secretKeys))),
      fishItems: offer.fishItems.slice(0, 8),
      mutantUids: offer.mutantUids.slice(0, 4),
      mutants: offer.mutants.slice(0, 4),
    };
    this.activeTrade.myConfirmed = false;
    this.activeTrade.peerConfirmed = false;
    this.emitP2PEvent('trade_offer', { tradeOffer: this.activeTrade.myOffer });
    this.emitHud(true);
  }

  public toggleTradeLock(): void {
    if (!this.activeTrade) return;
    this.activeTrade.myLocked = !this.activeTrade.myLocked;
    this.activeTrade.myConfirmed = false;
    this.activeTrade.peerConfirmed = false;
    this.activeTrade.statusMessage =
      this.activeTrade.myLocked && this.activeTrade.peerLocked
        ? 'Cả hai đã khoá! Hãy nhấn Xác nhận trao đổi.'
        : this.activeTrade.myLocked
        ? `Đã khoá! Chờ ${this.activeTrade.peerName} khoá...`
        : 'Đang chỉnh sửa đề nghị...';
    this.emitP2PEvent('trade_lock', { tradeLocked: this.activeTrade.myLocked });
    this.emitHud(true);
  }

  public confirmTrade(): void {
    if (!this.activeTrade || !this.activeTrade.myLocked || !this.activeTrade.peerLocked) return;
    this.activeTrade.myConfirmed = true;
    this.activeTrade.statusMessage = this.activeTrade.peerConfirmed
      ? 'Đang hoàn tất trao đổi...'
      : `Đã xác nhận! Chờ ${this.activeTrade.peerName} xác nhận...`;
    this.emitP2PEvent('trade_confirm');
    if (this.activeTrade.peerConfirmed) {
      this.executeTradeSwap();
    } else {
      this.emitHud(true);
    }
  }

  public cancelTrade(): void {
    if (!this.activeTrade) return;
    this.emitP2PEvent('trade_cancel');
    this.activeTrade = null;
    this.showToast('Đã huỷ giao dịch P2P.');
    this.emitHud(true);
  }

  private executeTradeSwap(): void {
    const trade = this.activeTrade;
    if (!trade) return;
    const { myOffer, peerOffer } = trade;
    // Validate local assets atomically before mutating
    if (
      myOffer.coins > this.coins ||
      myOffer.spiritStones > this.rpg.spiritStones ||
      myOffer.rodShards > this.rpg.rodShards ||
      myOffer.secretKeys > this.rpg.secretKeys
    ) {
      this.activeTrade = null;
      this.emitP2PEvent('trade_cancel');
      this.showToast('Giao dịch thất bại: không đủ tài nguyên.');
      this.emitHud(true);
      return;
    }
    for (const f of myOffer.fishItems) {
      if ((this.rpg.fishBag[f.speciesId]?.qty ?? 0) < f.qty) {
        this.activeTrade = null;
        this.emitP2PEvent('trade_cancel');
        this.showToast(`Giao dịch thất bại: thiếu ${f.name}.`);
        this.emitHud(true);
        return;
      }
    }

    // Deduct my offer
    this.coins -= myOffer.coins;
    this.rpg.spiritStones -= myOffer.spiritStones;
    this.rpg.rodShards -= myOffer.rodShards;
    this.rpg.secretKeys -= myOffer.secretKeys;
    for (const f of myOffer.fishItems) {
      const entry = this.rpg.fishBag[f.speciesId];
      if (entry) {
        entry.qty -= f.qty;
        if (entry.qty <= 0) delete this.rpg.fishBag[f.speciesId];
      }
    }
    if (myOffer.mutantUids.length > 0) {
      this.rpg.mutants = this.rpg.mutants.filter((m) => !myOffer.mutantUids.includes(m.uid));
    }

    // Grant peer offer
    this.coins += Math.max(0, Math.floor(peerOffer.coins || 0));
    this.rpg.spiritStones += Math.max(0, Math.floor(peerOffer.spiritStones || 0));
    this.rpg.rodShards += Math.max(0, Math.floor(peerOffer.rodShards || 0));
    this.rpg.secretKeys += Math.max(0, Math.floor(peerOffer.secretKeys || 0));
    for (const f of peerOffer.fishItems ?? []) {
      const ex = this.rpg.fishBag[f.speciesId];
      if (ex) {
        ex.qty += f.qty;
        ex.weightKg = Math.max(ex.weightKg, f.weightKg);
        ex.baseValue = Math.max(ex.baseValue, f.baseValue);
      } else {
        this.rpg.fishBag[f.speciesId] = {
          speciesId: f.speciesId,
          name: f.name,
          weightKg: f.weightKg,
          rarity: f.rarity,
          biome: f.biome,
          baseValue: f.baseValue,
          qty: f.qty,
        };
      }
    }
    for (const m of peerOffer.mutants ?? []) {
      if (!this.rpg.mutants.some((x) => x.uid === m.uid)) {
        this.rpg.mutants.push(m);
      }
    }

    this.activeTrade = null;
    this.audio.playCatch(true);
    this.persistRpg();
    this.showToast(`Giao dịch P2P với ${trade.peerName} thành công!`);
    this.emitHud(true);
  }

  private findNearestWaterPoint(cx: number, cy: number, maxRadius: number): { x: number; y: number } | null {
    if (this.isActiveWaterAt(cx, cy)) return { x: cx, y: cy };
    for (let r = 0.5; r <= maxRadius; r += 0.5) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const tx = cx + Math.cos(a) * r;
        const ty = cy + Math.sin(a) * r;
        if (this.isActiveWaterAt(tx, ty)) return { x: tx, y: ty };
      }
    }
    return null;
  }

  private emitP2PEvent(type: PeerSyncPacket['type'], extra?: Partial<PeerSyncPacket>): void {
    this.callbacks.onEmitPeerPacket({
      type,
      x: Number(this.playerX.toFixed(2)),
      y: Number(this.playerY.toFixed(2)),
      vx: Number(this.playerVx.toFixed(2)),
      vy: Number(this.playerVy.toFixed(2)),
      facing: this.facing,
      moving: this.moving,
      fishingPhase: this.fishingPhase,
      bobberX: Number(this.bobberX.toFixed(2)),
      bobberY: Number(this.bobberY.toFixed(2)),
      worldLayer: this.worldLayer,
      onBoat: this.rpg.onBoat,
      boatLevel: this.rpg.boatLevel,
      rodLevel: this.rodLevel,
      power: computePlayerPower(this.rodLevel, this.rpg),
      reeling: this.actionHeld,
      name: this.localPlayerName,
      colorVariant: 0,
      ...extra,
    });
  }

  private startRodClash(
    opponentId: string,
    opponentName: string,
    clashId: string,
    knotX: number,
    knotY: number,
    broadcast: boolean,
    stakeStones = 0,
    isAiOpponent = false,
    aiMasterId?: string
  ): void {
    const safe = clampBobberToWater(knotX, knotY, knotX, knotY, this.isActiveWaterAt);
    this.fishingPhase = 'rod_clash';
    this.activeFish = null;
    this.fishSkillCast = null;
    this.castCharge = 0;
    this.bobberX = safe.x;
    this.bobberY = safe.y;
    this.clashTapBoost = 0;
    this.activeClashState = {
      clashId,
      opponentId,
      opponentName,
      knotX: safe.x,
      knotY: safe.y,
      progressHost: 0,
      tension: 0.35,
      localPull: 0,
      opponentPull: 0,
      startedAt: Date.now(),
      backstepBoost: 0,
      stakeStones: Math.max(0, Math.floor(stakeStones)),
      isAiOpponent,
      aiMasterId,
      aiSkillTimer: 4.5 + Math.random() * 2.5,
    };
    this.pendingClashInvite = null;
    this.spawnRipple(safe.x, safe.y, 1.8, '#ffdf7e');
    this.spawnSplashBurst(safe.x, safe.y, 12, '#ffdf7e');
    this.audio.playBite();
    this.shake = 0.25;
    this.showToast(
      `ĐẤU CẦN với ${opponentName}${stakeStones > 0 ? ` (Cược ${stakeStones} LT)` : ''}! Giữ Space + [Q] phản đòn + lùi chân!`
    );
    if (broadcast && !isAiOpponent) {
      this.emitP2PEvent('clash_start', {
        clashId,
        knotX: Number(safe.x.toFixed(2)),
        knotY: Number(safe.y.toFixed(2)),
        clashProgress: 0,
        clashTension: 0.35,
        stakeStones,
      });
    }
    this.emitHud(true);
  }

  private endRodClash(winnerRole: 'host' | 'guest' | 'draw', reason: string, broadcast: boolean): void {
    const clash = this.activeClashState;
    if (!clash) return;
    if (broadcast && !clash.isAiOpponent) {
      this.emitP2PEvent('clash_end', {
        clashId: clash.clashId,
        winnerRole,
        clashReason: reason,
        knotX: Number(clash.knotX.toFixed(2)),
        knotY: Number(clash.knotY.toFixed(2)),
      });
    }
    if (clash.isAiOpponent && clash.aiMasterId) {
      const ai = this.roamingMasters.find((m) => m.id === clash.aiMasterId);
      if (ai) {
        ai.casting = false;
        ai.aiState = 'strolling';
        ai.bobberX = undefined;
        ai.bobberY = undefined;
        if (winnerRole === 'guest') {
          this.grantAiMasterXp(ai, 240 + ai.realmIndex * 90);
          ai.speech = 'Hảo công lực, đa tạ chỉ giáo!';
          ai.speechTimer = 3.2;
        } else if (winnerRole === 'host') {
          ai.speech = 'Bái phục! Tay cần đạo hữu thật lợi hại!';
          ai.speechTimer = 3.2;
        }
      }
    }
    this.spawnSplashBurst(clash.knotX, clash.knotY, 16, winnerRole === 'draw' ? '#e2f5f2' : '#ffdf7e');
    if (winnerRole === 'draw') {
      if (clash.stakeStones > 0) this.rpg.spiritStones += clash.stakeStones;
      this.showToast(reason || 'Trận đấu cần kết thúc hoà.');
    } else {
      const iAmHost = clash.isAiOpponent || this.p2pRole === 'host';
      const iWon = (winnerRole === 'host' && iAmHost) || (winnerRole === 'guest' && !iAmHost);
      if (iWon) {
        const bonusCoins = 120 + this.rodLevel * 45;
        const stakeWon = clash.stakeStones > 0 ? clash.stakeStones * 2 : 0;
        const baseStones = clash.isAiOpponent ? 6 : 8;
        this.coins += bonusCoins;
        this.rpg.spiritStones += baseStones + stakeWon;
        this.rpg.duelWins += 1;
        this.grantCultivationXp(clash.isAiOpponent ? 280 : 320);
        this.audio.playCatch(true);
        this.shake = 0.45;
        this.showToast(
          `THẮNG ĐẤU CẦN trước ${clash.opponentName}! +${bonusCoins} xu · +${baseStones + stakeWon} linh thạch!`
        );
      } else {
        this.audio.playSnap();
        this.shake = 0.3;
        this.showToast(`${clash.opponentName} kéo thắng! Thử nhấn Space nhanh, [Q] phản đòn & lùi chân nhé!`);
      }
      this.persistRpg();
    }
    this.activeClashState = null;
    this.isBeingDragged = false;
    this.clashCooldown = 3.2;
    this.resetFishingState();
    this.emitHud(true);
  }

  public applyRemotePacket(peerId: string, packet: PeerSyncPacket): void {
    const now = Date.now();
    const existing = this.remotePeers.get(peerId);
    const incomingSeq = packet.seq ?? 0;

    // Ignore out-of-order unreliable state frames within an active stream,
    // while allowing seq resets after a peer reconnect (>2s gap).
    if (
      packet.type === 'state' &&
      existing &&
      incomingSeq > 0 &&
      incomingSeq <= existing.lastSeq &&
      now - existing.lastPacketAt < 2000
    ) {
      return;
    }

    if (existing) {
      existing.name = String(packet.name ?? existing.name).slice(0, 24);
      existing.x = packet.x;
      existing.y = packet.y;
      existing.vx = packet.vx ?? 0;
      existing.vy = packet.vy ?? 0;
      existing.facing = packet.facing;
      existing.moving = packet.moving;
      existing.fishingPhase = packet.fishingPhase;
      existing.bobberX = packet.bobberX;
      existing.bobberY = packet.bobberY;
      existing.worldLayer = packet.worldLayer ?? existing.worldLayer ?? 'surface';
      if (packet.onBoat !== undefined) existing.onBoat = packet.onBoat;
      if (packet.boatLevel !== undefined) existing.boatLevel = packet.boatLevel;
      existing.rodLevel = packet.rodLevel ?? existing.rodLevel;
      existing.power = packet.power ?? existing.power;
      existing.reeling = packet.reeling ?? existing.reeling;
      existing.pullForce = packet.pullForce ?? existing.pullForce;
      existing.colorVariant = packet.colorVariant;
      if (incomingSeq > existing.lastSeq) existing.lastSeq = incomingSeq;
      existing.lastPacketAt = now;
      existing.updatedAt = now;
      if (packet.type === 'catch' && packet.catchName) {
        existing.lastCatchName = packet.catchName;
        existing.lastCatchAt = now;
        this.showToast(`${existing.name} vừa câu được ${packet.catchName}!`);
      }
      if (packet.type === 'wave') {
        existing.emote = 'Xin chào!';
        existing.emoteAt = now;
        this.audio.playWave();
      }
    } else {
      this.remotePeers.set(peerId, {
        id: peerId,
        name: String(packet.name ?? 'Bạn câu').slice(0, 24),
        x: packet.x,
        y: packet.y,
        vx: packet.vx ?? 0,
        vy: packet.vy ?? 0,
        renderX: packet.x,
        renderY: packet.y,
        renderBobberX: packet.bobberX,
        renderBobberY: packet.bobberY,
        facing: packet.facing,
        moving: packet.moving,
        fishingPhase: packet.fishingPhase,
        bobberX: packet.bobberX,
        bobberY: packet.bobberY,
        worldLayer: packet.worldLayer ?? 'surface',
        onBoat: packet.onBoat,
        boatLevel: packet.boatLevel,
        rodLevel: packet.rodLevel,
        power: packet.power,
        reeling: packet.reeling,
        pullForce: packet.pullForce,
        colorVariant: packet.colorVariant,
        lastSeq: incomingSeq,
        lastPacketAt: now,
        updatedAt: now,
      });
    }

    const peerName = String(packet.name ?? 'Bạn câu').slice(0, 24);
    if (packet.type === 'clash_invite') {
      if (!this.activeClashState) {
        const stakeStones = Math.max(0, Math.floor(packet.stakeStones ?? 0));
        this.pendingClashInvite = { peerId, peerName, stakeStones, receivedAt: now };
        this.audio.playBite();
        this.showToast(
          `${peerName} thách bạn Đấu Cần${stakeStones > 0 ? ` (Cược ${stakeStones} LT)` : ''}! Nhấn Nhận trên màn hình.`
        );
        this.emitHud(true);
      }
    } else if (packet.type === 'clash_accept') {
      if (!this.activeClashState && packet.clashId && typeof packet.knotX === 'number' && typeof packet.knotY === 'number') {
        const stakeStones = Math.max(0, Math.floor(packet.stakeStones ?? 0));
        if (stakeStones > this.rpg.spiritStones) {
          this.emitP2PEvent('clash_decline');
          this.showToast(`Không đủ ${stakeStones} linh thạch để nhận đấu cần.`);
          this.emitHud(true);
          return;
        }
        if (stakeStones > 0) this.rpg.spiritStones -= stakeStones;
        this.startRodClash(peerId, peerName, packet.clashId, packet.knotX, packet.knotY, false, stakeStones, false);
      }
    } else if (packet.type === 'clash_decline') {
      this.showToast(`${peerName} tạm từ chối lời mời đấu cần.`);
      this.emitHud(true);
    } else if (packet.type === 'clash_start') {
      if (
        !this.activeClashState &&
        packet.clashId &&
        typeof packet.knotX === 'number' &&
        typeof packet.knotY === 'number' &&
        this.clashCooldown <= 0
      ) {
        const stakeStones = Math.max(0, Math.floor(packet.stakeStones ?? 0));
        this.startRodClash(peerId, peerName, packet.clashId, packet.knotX, packet.knotY, false, stakeStones, false);
      }
    } else if (packet.type === 'clash_pull') {
      if (this.activeClashState && typeof packet.pullForce === 'number') {
        this.activeClashState.opponentPull = packet.pullForce;
      }
    } else if (packet.type === 'clash_skill') {
      if (this.activeClashState) {
        const c = this.activeClashState;
        const skillColor = packet.skillColor ?? '#facc15';
        const skillLabel = packet.skillName ?? 'Tuyệt Chiêu';
        if (this.p2pRole === 'host') {
          c.progressHost = Math.min(0.98, c.progressHost + 0.24);
          c.tension = Math.min(1, c.tension + 0.24);
        }
        c.opponentPull += 1.6;
        this.applyAnglerDrag(c.knotX, c.knotY, 3.2, 0.25);
        this.shake = 0.45;
        this.activeVfx.push({ x: c.knotX, y: c.knotY, color: skillColor, kind: 'lightning', life: 0, maxLife: 0.95, label: skillLabel });
        this.spawnSplashBurst(c.knotX, c.knotY, 18, skillColor);
        this.showToast(`${peerName} tung chiêu phản đòn: ${skillLabel}!`);
      }
    } else if (packet.type === 'clash_state') {
      // Host is authoritative for knot position & clashProgress
      if (this.activeClashState && this.p2pRole === 'guest' && packet.clashId === this.activeClashState.clashId) {
        if (typeof packet.knotX === 'number' && typeof packet.knotY === 'number') {
          this.activeClashState.knotX = packet.knotX;
          this.activeClashState.knotY = packet.knotY;
          this.bobberX = packet.knotX;
          this.bobberY = packet.knotY;
        }
        if (typeof packet.clashProgress === 'number') {
          this.activeClashState.progressHost = packet.clashProgress;
        }
        if (typeof packet.clashTension === 'number') {
          this.activeClashState.tension = packet.clashTension;
        }
        if (typeof packet.pullForce === 'number') {
          this.activeClashState.opponentPull = packet.pullForce;
        }
      }
    } else if (packet.type === 'clash_end') {
      if (this.activeClashState && (!packet.clashId || packet.clashId === this.activeClashState.clashId)) {
        this.endRodClash(packet.winnerRole ?? 'draw', packet.clashReason ?? 'Trận đấu cần kết thúc.', false);
      }
    } else if (packet.type === 'trade_offer') {
      if (!this.activeTrade) {
        this.activeTrade = {
          active: true,
          peerId,
          peerName,
          myOffer: this.makeEmptyTradeOffer(),
          peerOffer: packet.tradeOffer ?? this.makeEmptyTradeOffer(),
          myLocked: false,
          peerLocked: false,
          myConfirmed: false,
          peerConfirmed: false,
          statusMessage: `${peerName} đã mở bàn giao dịch P2P!`,
        };
        this.showToast(`${peerName} muốn giao dịch vật phẩm P2P với bạn!`);
      } else {
        this.activeTrade.peerOffer = packet.tradeOffer ?? this.makeEmptyTradeOffer();
        this.activeTrade.myLocked = false;
        this.activeTrade.peerLocked = false;
        this.activeTrade.myConfirmed = false;
        this.activeTrade.peerConfirmed = false;
        this.activeTrade.statusMessage = `${peerName} vừa sửa đề nghị — hai bên vui lòng khoá lại.`;
      }
      this.emitHud(true);
    } else if (packet.type === 'trade_lock') {
      if (this.activeTrade) {
        this.activeTrade.peerLocked = Boolean(packet.tradeLocked);
        this.activeTrade.myConfirmed = false;
        this.activeTrade.peerConfirmed = false;
        this.activeTrade.statusMessage =
          this.activeTrade.myLocked && this.activeTrade.peerLocked
            ? 'Cả hai đã khoá! Hãy nhấn Xác nhận trao đổi.'
            : this.activeTrade.peerLocked
            ? `${peerName} đã khoá đề nghị.`
            : `${peerName} đang chỉnh sửa đề nghị...`;
        this.emitHud(true);
      }
    } else if (packet.type === 'trade_confirm') {
      if (this.activeTrade && this.activeTrade.myLocked && this.activeTrade.peerLocked) {
        this.activeTrade.peerConfirmed = true;
        if (this.activeTrade.myConfirmed) {
          this.executeTradeSwap();
        } else {
          this.activeTrade.statusMessage = `${peerName} đã xác nhận! Chờ bạn bấm Xác nhận.`;
          this.emitHud(true);
        }
      }
    } else if (packet.type === 'trade_cancel') {
      if (this.activeTrade) {
        this.activeTrade = null;
        this.showToast(`${peerName} đã huỷ giao dịch.`);
        this.emitHud(true);
      }
    }
  }

  public applyRemotePeer(peer: RemotePeerState): void {
    this.applyRemotePacket(peer.id, {
      type: peer.lastCatchName ? 'catch' : peer.emote ? 'wave' : 'state',
      seq: peer.seq,
      ts: peer.ts,
      x: peer.x,
      y: peer.y,
      vx: peer.vx,
      vy: peer.vy,
      facing: peer.facing,
      moving: peer.moving,
      fishingPhase: peer.fishingPhase,
      bobberX: peer.bobberX,
      bobberY: peer.bobberY,
      worldLayer: peer.worldLayer,
      onBoat: peer.onBoat,
      boatLevel: peer.boatLevel,
      rodLevel: peer.rodLevel,
      power: peer.power,
      reeling: peer.reeling,
      pullForce: peer.pullForce,
      name: peer.name,
      colorVariant: peer.colorVariant,
      catchName: peer.lastCatchName,
    });
  }

  public removeRemotePeer(peerId: string): void {
    if (this.activeClashState?.opponentId === peerId) {
      this.endRodClash('draw', 'Bạn câu đã rời phòng.', false);
    }
    if (this.pendingClashInvite?.peerId === peerId) {
      this.pendingClashInvite = null;
    }
    if (this.activeTrade?.peerId === peerId) {
      this.activeTrade = null;
      this.showToast('Bạn câu đã rời phòng, phiên giao dịch đã đóng.');
    }
    this.remotePeers.delete(peerId);
    this.emitHud(true);
  }

  // --- Helpers ---
  private resetFishingState(): void {
    this.fishingPhase = 'idle';
    this.castCharge = 0;
    this.activeFish = null;
    this.reelProgress = 0;
    this.reelTension = 0;
    this.fishThrashing = false;
    this.lockedShadowScale = null;
    this.hookedShadowScale = null;
    this.isBeingDragged = false;
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 2.6;
  }

  private spawnRipple(x: number, y: number, maxR = 1.0, color = '#e3f7f4'): void {
    for (const rp of this.ripples) {
      if (!rp.active) {
        rp.active = true;
        rp.x = x;
        rp.y = y;
        rp.r = 0.08;
        rp.maxR = maxR;
        rp.alpha = 0.9;
        rp.color = color;
        return;
      }
    }
  }

  private spawnSplashBurst(x: number, y: number, count: number, color = '#dff7f4'): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.6;
      p.active = true;
      p.kind = 'splash';
      p.x = x;
      p.y = y;
      p.z = 0.05;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.vz = 1.8 + Math.random() * 1.5;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.25;
      p.size = 2 + Math.floor(Math.random() * 2);
      p.color = color;
      spawned++;
      if (spawned >= count) return;
    }
  }

  private seedAmbientLeaves(): void {
    for (let i = 0; i < 18; i++) {
      const p = this.particles[i];
      p.active = true;
      p.kind = 'leaf';
      p.x = this.camX + (Math.random() - 0.5) * 26;
      p.y = this.camY + (Math.random() - 0.5) * 16;
      p.z = 1.2 + Math.random() * 2.2;
      p.vx = 0.35 + Math.random() * 0.28;
      p.vy = 0.16 + Math.random() * 0.18;
      p.vz = -0.18;
      p.life = Math.random() * 4;
      p.maxLife = 5 + Math.random() * 4;
      p.size = 3;
      p.color = i % 3 === 0 ? '#a8cc78' : i % 3 === 1 ? '#f0ced6' : '#7ea85d';
    }
  }

  private getFacingVec(): [number, number] {
    switch (this.facing) {
      case 'up':
        return [0, -1];
      case 'down':
        return [0, 1];
      case 'left':
        return [-1, 0];
      case 'right':
        return [1, 0];
    }
  }

  private beginCastCharge(): void {
    const dir = this.getFacingVec();
    const nearby = this.findActiveWaterTarget(this.playerX, this.playerY, this.facing, 6.2);
    if (!nearby) {
      this.showToast('Hãy bước tới gần bờ hồ, dòng suối hoặc mặt nước trong hang.');
      return;
    }
    this.fishingPhase = 'charging';
    this.castCharge = 0.18;
    this.chargeDir = 1;
    this.castOriginX = this.playerX + dir[0] * 0.45;
    this.castOriginY = this.playerY + dir[1] * 0.45;
    this.emitHud(true);
  }

  private releaseCast(): void {
    const dist = computeCastDistance(this.castCharge, this.rodLevel);
    let tx: number;
    let ty: number;

    if (this.pointerActive) {
      const dx = this.pointerWorldX - this.playerX;
      const dy = this.pointerWorldY - this.playerY;
      const len = Math.hypot(dx, dy) || 1;
      const clampedDist = Math.min(dist, Math.max(1.4, len));
      tx = this.playerX + (dx / len) * clampedDist;
      ty = this.playerY + (dy / len) * clampedDist;
    } else {
      const [dx, dy] = this.getFacingVec();
      tx = this.playerX + dx * dist;
      ty = this.playerY + dy * dist;
    }

    // If charged point overshot slightly onto land, pull back along ray to find actual water
    let hab = this.getActiveHabitatAt(tx, ty);
    if (!hab) {
      const fallback = this.findActiveWaterTarget(this.playerX, this.playerY, this.facing, 6.2);
      if (fallback) {
        tx = fallback.x;
        ty = fallback.y;
        hab = fallback.habitat;
      }
    }

    if (!hab) {
      this.resetFishingState();
      this.showToast('Phao rơi vào bờ đá/cây rồi — thử quay mặt ra mặt nước nhé.');
      this.emitHud(true);
      return;
    }

    const clampedLand = clampBobberToWater(tx, ty, tx, ty, this.isActiveWaterAt);
    this.bobberTargetX = clampedLand.x;
    this.bobberTargetY = clampedLand.y;
    this.bobberX = this.castOriginX;
    this.bobberY = this.castOriginY;
    this.castAnimT = 0;
    this.activeHabitat = hab;
    this.fishingPhase = 'casting';
    this.audio.playCast();
    this.emitHud(true);
  }

  private hookFish(): void {
    const biome = this.getActiveBiomeAt(this.bobberX, this.bobberY);
    const wDef = getWeatherDef(this.secretRealmSec > 0 ? 'eclipse' : this.weather);
    const targetScale = this.lockedShadowScale;
    let fish = rollFishForHabitat(this.activeHabitat, this.rodLevel, Math.random, biome, this.rpg, wDef.rareMult);
    if (targetScale !== null) {
      // Cast directly into a shadow: bias candidate selection toward a fish matching that shadow's size!
      const attempts = targetScale >= 2.1 ? 6 : targetScale >= 1.35 ? 3 : 2;
      for (let i = 1; i < attempts; i++) {
        const cand = rollFishForHabitat(this.activeHabitat, this.rodLevel, Math.random, biome, this.rpg, wDef.rareMult);
        if (targetScale >= 1.35) {
          if (cand.maxWeightKg > fish.maxWeightKg) fish = cand;
        } else if (targetScale < 0.85) {
          if (cand.maxWeightKg < fish.maxWeightKg) fish = cand;
        }
      }
      this.hookedShadowScale = targetScale;
    } else {
      this.hookedShadowScale = null;
    }
    this.activeFish = fish;
    this.fishingPhase = 'reeling';
    this.reelProgress = 0.28;
    this.reelTension = 0.2;
    this.fishThrashing = false;
    this.fishStunTimer = 0;
    this.fishSkillCast = rollFishSkillCast(fish.rarity, biome === 'radiation', Math.random);
    if (this.fishSkillCast) {
      this.activeVfx.push({
        x: this.bobberX,
        y: this.bobberY,
        color: this.fishSkillCast.id === 'rad_beam' ? '#84cc16' : '#f43f5e',
        kind: 'fish_cast',
        life: 0,
        maxLife: 1.15,
        label: this.fishSkillCast.name,
      });
      this.damageAnglerHp(biome === 'radiation' ? 5 : 2, this.fishSkillCast.name);
      this.showToast(`Cảnh báo! Cá tung chiêu ${this.fishSkillCast.name} — nhấn [Q] phản công!`);
    }
    const path = getCultivationPath(this.rpg.cultivation.pathId);
    const slowMult = path ? 1 + path.thrashSlow : 1;
    this.thrashTimer = (0.8 + Math.random() * 0.9) * slowMult;
    this.shake = 0.25;
    this.spawnRipple(this.bobberX, this.bobberY, 1.35, '#ffffff');
    this.spawnSplashBurst(this.bobberX, this.bobberY, 9, '#e7faf6');
    this.audio.playSplash();
    this.emitHud(true);
  }

  private completeCatch(): void {
    if (!this.activeFish) return;
    const biome = this.getActiveBiomeAt(this.bobberX, this.bobberY);
    const radLv =
      this.worldLayer === 'radiation'
        ? this.rpg.radiationLevel
        : biome === 'radiation'
        ? this.gen.getRadiationIntensityAt(this.bobberX, this.bobberY)
        : undefined;
    const record = buildCatchRecord(
      this.activeFish,
      this.activeHabitat,
      this.caughtCounts,
      this.bestWeights,
      Math.random,
      biome,
      this.rpg,
      radLv
    );
    if (this.lockedShadowScale !== null && this.lockedShadowScale >= 1.6) {
      const shadowMult = Math.min(2.2, 1 + (this.lockedShadowScale - 1.3) * 0.4);
      const scaled = Math.min(record.species.maxWeightKg, record.weightKg * shadowMult);
      record.weightKg = scaled >= 1000 ? Math.round(scaled) : Number(scaled.toFixed(2));
    }
    this.coins += record.coinsEarned;
    this.totalCaught += 1;
    this.caughtCounts[record.species.id] = (this.caughtCounts[record.species.id] ?? 0) + 1;
    const prevBest = this.bestWeights[record.species.id] ?? 0;
    if (record.weightKg > prevBest) {
      this.bestWeights[record.species.id] = record.weightKg;
    }

    // Add to fishBag for market trading
    const existingBag = this.rpg.fishBag[record.species.id];
    if (existingBag) {
      existingBag.qty += 1;
      existingBag.weightKg = Math.max(existingBag.weightKg, record.weightKg);
      existingBag.baseValue = Math.max(existingBag.baseValue, Math.round(record.coinsEarned));
    } else {
      this.rpg.fishBag[record.species.id] = {
        speciesId: record.species.id,
        name: record.species.name,
        weightKg: record.weightKg,
        rarity: record.species.rarity,
        biome,
        baseValue: Math.round(record.coinsEarned),
        qty: 1,
      };
    }

    // Grant Tu Vi XP with automatic infinite breakthrough!
    this.grantCultivationXp(record.xpEarned);
    // Consume 1 charge from active food buffs & active matching treasure map
    this.rpg.activeBuffs = this.rpg.activeBuffs
      .map((b) => ({ ...b, remainingCatches: b.remainingCatches - 1 }))
      .filter((b) => b.remainingCatches > 0);
    if (this.rpg.activeMapId) {
      const activeMap = TREASURE_MAPS.find((m) => m.id === this.rpg.activeMapId);
      if (activeMap && activeMap.biome === biome && (this.rpg.ownedMaps[activeMap.id] ?? 0) > 0) {
        this.rpg.ownedMaps[activeMap.id] -= 1;
        if (this.rpg.ownedMaps[activeMap.id] <= 0) {
          delete this.rpg.ownedMaps[activeMap.id];
          this.rpg.activeMapId = null;
        }
      }
    }

    // Unlock higher Radiation Lakes on successful catch!
    if (radLv && radLv >= this.rpg.maxUnlockedRadLevel && this.rpg.maxUnlockedRadLevel < 100) {
      this.rpg.maxUnlockedRadLevel = Math.min(100, radLv + 2);
      this.showToast(`Đã mở khoá Hồ Phóng Xạ đến Cấp ${this.rpg.maxUnlockedRadLevel}!`);
    }

    // Advance quests
    for (const qp of this.rpg.quests) {
      if (qp.claimed) continue;
      if (qp.quest.kind === 'catch_count') qp.current += 1;
      else if (qp.quest.kind === 'catch_biome' && qp.quest.biome === biome) qp.current += 1;
      else if (qp.quest.kind === 'catch_weight') qp.current = Math.max(qp.current, Math.floor(record.weightKg));
      else if (qp.quest.kind === 'radiation_level') qp.current = Math.max(qp.current, this.rpg.maxUnlockedRadLevel);
    }

    // Record live AI Tournament score if active
    if (this.activeTournament && !this.activeTournament.finished) {
      this.activeTournament = recordPlayerContestCatch(this.activeTournament, record);
    }

    // Apply weather, Secret Realm, Live Bait, and Pet XP multipliers!
    const wDef = getWeatherDef(this.weather);
    const pet = getPetById(this.rpg.activePetId);
    const secretMult = this.secretRealmSec > 0 ? 3 : 1;
    const bonusXp = Math.round(record.xpEarned * (wDef.xpMult * secretMult * (pet?.xpBonus ?? 1) - 1));
    if (bonusXp > 0) {
      this.grantCultivationXp(bonusXp);
      record.xpEarned += bonusXp;
    }
    const baitBonus = getLiveBaitBonus(this.rpg);
    if (this.rpg.liveBait && this.rpg.liveBait.charges > 0) {
      const boosted = record.weightKg * baitBonus.weightMult;
      record.weightKg = boosted >= 1000 ? Math.round(boosted) : Number(boosted.toFixed(2));
      this.rpg.liveBait.charges -= 1;
      if (this.rpg.liveBait.charges <= 0) this.rpg.liveBait = null;
    }

    // Check Relic / Mystery Catch!
    const relic = rollRelicLoot(this.weather, this.secretRealmSec > 0 || this.activeHabitat === 'hidden_canopy_pond');
    this.lastRelic = relic;
    if (relic) {
      if (relic.kind === 'chest') {
        const bonusCoins = 120 + Math.round(record.coinsEarned * 1.4);
        this.coins += bonusCoins;
        this.rpg.spiritStones += 8;
      } else if (relic.kind === 'scroll') {
        this.grantCultivationXp(320);
      } else if (relic.kind === 'rod_shard') {
        this.rpg.rodShards += 1;
      } else if (relic.kind === 'secret_realm_key') {
        this.rpg.secretKeys += 1;
      } else if (relic.kind === 'pet_egg') {
        const unowned = PET_COMPANIONS.filter((p) => !this.rpg.ownedPets.includes(p.id));
        const pick = unowned[0] ?? PET_COMPANIONS[0];
        if (!this.rpg.ownedPets.includes(pick.id)) {
          this.rpg.ownedPets.push(pick.id);
        }
        this.rpg.activePetId = pick.id;
      }
      this.showToast(`VỚT TRÚNG DỊ VẬT: ${relic.name}! ${relic.detail}`);
    }

    // Check 1v1 Duel score update
    if (this.activeDuel && !this.activeDuel.finished) {
      const score = computeFishContestScore(record);
      this.activeDuel.playerBestScore = Math.max(this.activeDuel.playerBestScore, score);
    }

    // Check Tribulation completion!
    if (this.tribulation?.active) {
      this.tribulation.caughtFish = true;
      const adv = advanceCultivation(this.rpg.cultivation);
      if (adv.didAdvance) {
        this.rpg.cultivation = adv.next;
      }
      this.rpg.spiritStones += 25;
      this.tribulation = null;
      this.audio.playCatch(true);
      this.shake = 0.6;
      this.showToast(`VƯỢT THIÊN KIẾP THÀNH CÔNG! Đạt ${formatRealmLabel(this.rpg.cultivation)} (+25 linh thạch)!`);
    }

    // Bonus rewards for conquering a Vạn Cân multi-angler Raid Boss!
    if (record.species.isRaidBoss) {
      const teamStones = (record.species.minAnglersRequired ?? 2) * 14;
      this.rpg.spiritStones += teamStones;
      this.rpg.rodShards += 1;
      for (const m of this.roamingMasters) {
        if (m.assistActive) {
          m.speech = 'Tuyệt đỉnh! Vạn cân lên bờ!';
          m.speechTimer = 4.2;
          m.assistActive = false;
          m.aiState = m.casting ? 'fishing' : 'strolling';
        }
      }
      this.showToast(`CHINH PHỤC VẠN CÂN! ${record.species.name} (${formatWeightVi(record.weightKg)}) · +${teamStones} linh thạch & +1 Mảnh Cần!`);
    } else {
      // Nearby AI reacts to big catches!
      for (const m of this.roamingMasters) {
        if (m.layer === this.worldLayer && !m.assistActive && Math.hypot(m.x - this.playerX, m.y - this.playerY) < 12) {
          if (record.species.rarity === 'epic' || record.species.rarity === 'legendary') {
            m.speech = 'Cá to quá, bái phục!';
            m.speechTimer = 3.0;
          }
        }
      }
      for (const m of this.roamingMasters) {
        if (m.assistActive) {
          m.assistActive = false;
          m.aiState = m.casting ? 'fishing' : 'strolling';
        }
      }
    }

    this.fishSkillCast = null;
    this.persistRpg();
    this.lastCatch = record;
    this.fishingPhase = 'caught';
    this.resultTimer = 0;
    const isHighTier =
      record.species.rarity === 'legendary' ||
      record.species.rarity === 'epic' ||
      record.species.rarity === 'rare';
    this.hitstop = isHighTier ? 0.065 : 0.03;
    this.shake = record.species.rarity === 'legendary' ? 0.5 : record.species.rarity === 'epic' ? 0.38 : 0.28;
    this.audio.playCatch(isHighTier);
    this.spawnSplashBurst(this.bobberX, this.bobberY, 14, biome === 'radiation' ? '#9aff54' : '#fef3c7');

    this.emitP2PEvent('catch', {
      fishingPhase: 'caught',
      moving: false,
      catchName: `${record.species.name} (${formatWeightVi(record.weightKg)})`,
    });
    const curRealmIndex = this.rpg.cultivation.realmIndex;
    if (record.weightKg > this.sessionBestKg || curRealmIndex > this.lastSubmittedRealmIndex) {
      this.sessionBestKg = Math.max(this.sessionBestKg, record.weightKg);
      this.lastSubmittedRealmIndex = Math.max(this.lastSubmittedRealmIndex, curRealmIndex);
      this.callbacks.onCatchRecord?.(
        record,
        this.gen.seed,
        formatRealmLabel(this.rpg.cultivation),
        curRealmIndex
      );
    }
    this.emitHud(true);
  }

  private grantAiMasterXp(m: RoamingAiMaster, amount: number): void {
    m.cultivation.xp += Math.max(0, Math.round(amount));
    let leveled = false;
    let safety = 0;
    while (safety < 8) {
      const req = getXpRequiredForStage(m.cultivation);
      if (m.cultivation.xp < req) break;
      m.cultivation.xp -= req;
      if (m.cultivation.subStage < 9) {
        m.cultivation.subStage += 1;
      } else {
        m.cultivation.subStage = 1;
        m.cultivation.realmIndex += 1; // Infinite realm ascension for AI masters too!
        leveled = true;
      }
      safety += 1;
    }
    m.realmIndex = m.cultivation.realmIndex;
    m.rodLevel = Math.min(8, 1 + Math.floor(m.realmIndex / 2));
    m.title = formatRealmLabel(m.cultivation);
    if (leveled) {
      m.breakthroughGlowTimer = 3.2;
      m.speech = `Đột phá ${m.title}!`;
      m.speechTimer = 3.6;
      if (m.layer === this.worldLayer) {
        this.activeVfx.push({
          x: m.x,
          y: m.y,
          color: '#ffdf7e',
          kind: 'breakthrough',
          life: 0,
          maxLife: 1.5,
          label: `${m.name} đột phá!`,
        });
        this.spawnRipple(m.x, m.y, 2.4, '#ffdf7e');
      }
    }
  }

  // --- Main Loop ---
  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.screen === 'paused') {
      return;
    }

    // Gentle day/dusk/dawn cycle (full cycle ~8 minutes)
    this.timeOfDay = (this.timeOfDay + dt * 0.0018) % 1;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    if (this.playerEmoteTimer > 0) {
      this.playerEmoteTimer -= dt;
      if (this.playerEmoteTimer <= 0) this.playerEmote = null;
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.9);
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateParticles(dt * 0.25);
      return;
    }

    if (this.screen === 'title') {
      // Serene scenic camera glide over the seed's signature pond & overhanging banyan canopy
      this.camX = this.gen.signaturePondCenter.x + Math.sin(this.elapsed * 0.17) * 2.8;
      this.camY = this.gen.signaturePondCenter.y + Math.cos(this.elapsed * 0.13) * 1.45;
      this.updateAmbientWaterAndParticles(dt);
      this.updateAmbientShadows(dt);
      return;
    }

    // Unlocked Movement: allowed while idle AND while fishing (waiting/bite/reeling/rod_clash)!
    // Only constrained by line length when bobber is in water.
    this.moving = false;
    this.isBeingDragged = false;
    if (this.clashCooldown > 0) this.clashCooldown = Math.max(0, this.clashCooldown - dt);
    if (this.pendingClashInvite && Date.now() - this.pendingClashInvite.receivedAt > 20000) {
      this.pendingClashInvite = null;
    }
    const prevPx = this.playerX;
    const prevPy = this.playerY;
    const canMove =
      this.fishingPhase === 'idle' ||
      this.fishingPhase === 'waiting' ||
      this.fishingPhase === 'bite' ||
      this.fishingPhase === 'reeling' ||
      this.fishingPhase === 'rod_clash';

    if (canMove) {
      let mx = this.virtualMoveX;
      let my = this.virtualMoveY;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

      if (Math.abs(mx) > 0.08 || Math.abs(my) > 0.08) {
        const len = Math.hypot(mx, my);
        mx /= len;
        my /= len;
        if (this.fishingPhase === 'idle') {
          if (Math.abs(mx) > Math.abs(my)) {
            this.facing = mx > 0 ? 'right' : 'left';
          } else {
            this.facing = my > 0 ? 'down' : 'up';
          }
        } else {
          // Keep facing toward bobber/knot while actively fishing/reeling/clashing
          const dxB = this.bobberX - this.playerX;
          const dyB = this.bobberY - this.playerY;
          if (Math.abs(dxB) > Math.abs(dyB)) {
            this.facing = dxB >= 0 ? 'right' : 'left';
          } else {
            this.facing = dyB >= 0 ? 'down' : 'up';
          }
        }

        const boatTier = this.rpg.onBoat ? getBoatTier(this.rpg.boatLevel) : null;
        const speedMult =
          this.fishingPhase === 'rod_clash'
            ? 0.68
            : this.fishingPhase === 'reeling'
            ? this.fishThrashing
              ? 0.56
              : 0.78
            : this.fishingPhase === 'waiting' || this.fishingPhase === 'bite'
            ? 0.88
            : 1;
        const speed = 3.85 * (boatTier ? boatTier.speedMult : 1) * speedMult;
        let nx = this.playerX + mx * speed * dt;
        let ny = this.playerY + my * speed * dt;

        // Soft line-length leash while bobber/knot is deployed in water
        if (
          this.fishingPhase === 'waiting' ||
          this.fishingPhase === 'bite' ||
          this.fishingPhase === 'reeling' ||
          this.fishingPhase === 'rod_clash'
        ) {
          const anchorX = this.activeClashState ? this.activeClashState.knotX : this.bobberX;
          const anchorY = this.activeClashState ? this.activeClashState.knotY : this.bobberY;
          const maxLineDist = computeCastDistance(1, this.rodLevel) + (this.activeClashState ? 4.8 : 3.4);
          const distNext = Math.hypot(nx - anchorX, ny - anchorY);
          const distNow = Math.hypot(this.playerX - anchorX, this.playerY - anchorY);
          if (distNext > maxLineDist && distNext > distNow) {
            const ang = Math.atan2(ny - anchorY, nx - anchorX);
            nx = anchorX + Math.cos(ang) * Math.max(maxLineDist, distNow);
            ny = anchorY + Math.sin(ang) * Math.max(maxLineDist, distNow);
          }
          // Track backstep leverage boost during rod clash
          if (this.activeClashState) {
            const dotAway = (mx * (this.playerX - anchorX) + my * (this.playerY - anchorY)) / Math.max(0.5, distNow);
            this.activeClashState.backstepBoost = Math.max(0, dotAway);
          }
        }

        if (this.isActiveWalkable(nx, this.playerY)) {
          this.playerX = nx;
          this.moving = true;
        }
        if (this.isActiveWalkable(this.playerX, ny)) {
          this.playerY = ny;
          this.moving = true;
        }
        if (this.moving) {
          this.stepDist += speed * dt;
          this.stepFootCooldown -= dt;
          if (this.stepFootCooldown <= 0) {
            if (this.rpg.onBoat) {
              this.spawnRipple(this.playerX, this.playerY + 0.15, 0.9, 'rgba(215, 244, 255, 0.65)');
            } else {
              this.audio.playFootstep();
            }
            this.stepFootCooldown = this.rpg.onBoat ? 0.22 : 0.28;
          }
        }
      } else if (this.activeClashState) {
        this.activeClashState.backstepBoost = 0;
      }
    }

    // Live AI Tournament ticker (updates ~2Hz)
    if (this.activeTournament && !this.activeTournament.finished) {
      this.tournamentTickAccum += dt;
      if (this.tournamentTickAccum >= 0.5) {
        const step = this.tournamentTickAccum;
        this.tournamentTickAccum = 0;
        this.activeTournament = tickTournamentState(this.activeTournament, step);
      }
    }

    // Dynamic Weather cycle, Skill Cooldown, Secret Realm timer
    if (this.skillCooldown > 0) this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    if (this.fishStunTimer > 0) this.fishStunTimer = Math.max(0, this.fishStunTimer - dt);
    if (this.secretRealmSec > 0) {
      this.secretRealmSec = Math.max(0, this.secretRealmSec - dt);
      if (this.secretRealmSec === 0) {
        this.showToast('Bí Cảnh Ngầm đã khép lại, bạn quay về thế giới thực.');
      }
    }
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0 && !this.tribulation?.active && this.secretRealmSec <= 0) {
      this.weather = pickNextWeather(this.weather);
      this.weatherTimer = 65 + Math.random() * 45;
      this.showToast(`Linh triều biến đổi: ${getWeatherDef(this.weather).label}!`);
    }

    // Survival: Food/Hunger drain, Starvation HP drain, and gentle resting recovery
    this.survivalTickAccum += dt;
    if (this.starveWarnTimer > 0) this.starveWarnTimer = Math.max(0, this.starveWarnTimer - dt);
    if (this.survivalTickAccum >= 1.0) {
      const sDt = this.survivalTickAccum;
      this.survivalTickAccum = 0;
      const foodDrainRate =
        this.fishingPhase === 'reeling' ? 0.52 : this.moving ? 0.34 : 0.18;
      this.rpg.food = Math.max(0, this.rpg.food - foodDrainRate * sDt);
      if (this.rpg.food <= 0) {
        if (this.starveWarnTimer <= 0) {
          this.starveWarnTimer = 9;
          this.showToast('Đói quá! Hãy vào Quán Ăn hồi thức ăn kẻo tụt máu!');
        }
        this.damageAnglerHp(1.8 * sDt, 'Đói kiệt sức');
      } else if (this.rpg.food >= 60 && this.fishingPhase === 'idle' && !this.tribulation?.active) {
        this.rpg.hp = Math.min(this.rpg.maxHp, this.rpg.hp + 0.65 * sDt);
        this.rpg.stamina = Math.min(this.rpg.maxStamina, this.rpg.stamina + 1.2 * sDt);
      }
    }

    // Tick Skill & Breakthrough VFX
    this.updateSkillVfx(dt);

    // Live Night Auction ticker
    this.auctionTickAccum += dt;
    if (this.auctionTickAccum >= 0.5) {
      const step = this.auctionTickAccum;
      this.auctionTickAccum = 0;
      this.auctionLots = tickAuctionLots(this.auctionLots, step);
    }

    // Live 1v1 Duel ticker
    if (this.activeDuel && !this.activeDuel.finished) {
      this.duelTickAccum += dt;
      if (this.duelTickAccum >= 0.5) {
        const step = this.duelTickAccum;
        this.duelTickAccum = 0;
        this.activeDuel = tickDuelState(this.activeDuel, step);
      }
    }

    // Campfire lifetime & cozy ambient sparks
    if (this.campfire) {
      this.campfire.remainingSec -= dt;
      if (this.campfire.layer === this.worldLayer && Math.random() < dt * 4.5) {
        this.spawnSplashBurst(this.campfire.x, this.campfire.y - 0.15, 1, Math.random() < 0.5 ? '#fb923c' : '#fde047');
      }
      if (this.campfire.remainingSec <= 0) {
        this.campfire = null;
      }
    }

    // Smart AI Masters brain: ambient fishing cycle, infinite cultivation, AI-vs-AI Rod Tug-of-War, co-op assisting
    if (this.raidAssistCooldown > 0) this.raidAssistCooldown = Math.max(0, this.raidAssistCooldown - dt);
    const isReelingBoss = this.fishingPhase === 'reeling' && Boolean(this.activeFish?.isRaidBoss);
    for (const m of this.roamingMasters) {
      if (m.speechTimer > 0) {
        m.speechTimer -= dt;
        if (m.speechTimer <= 0) m.speech = null;
      }
      if (m.breakthroughGlowTimer && m.breakthroughGlowTimer > 0) {
        m.breakthroughGlowTimer = Math.max(0, m.breakthroughGlowTimer - dt);
      }
      if (m.aiClashCooldown && m.aiClashCooldown > 0) {
        m.aiClashCooldown = Math.max(0, m.aiClashCooldown - dt);
      }

      // Skip AI currently clashing with local player (handled by updateRodClash)
      if (this.activeClashState?.isAiOpponent && this.activeClashState.aiMasterId === m.id) {
        continue;
      }

      // Live AI-vs-AI Rod Tug-of-War Clash!
      if (m.aiState === 'clashing' && m.aiClashPartnerId) {
        const partner = this.roamingMasters.find((p) => p.id === m.aiClashPartnerId);
        if (!partner || partner.aiState !== 'clashing') {
          m.aiState = 'strolling';
          m.aiClashPartnerId = undefined;
          continue;
        }
        // Only the lower-id AI updates the shared clash state to avoid double-ticking
        if (m.id < partner.id) {
          m.aiClashTimer = (m.aiClashTimer ?? 8) - dt;
          const mStr = 1 + m.realmIndex * 0.15 + Math.random() * 1.4;
          const pStr = 1 + partner.realmIndex * 0.15 + Math.random() * 1.4;
          m.aiClashBalance = Math.max(-1, Math.min(1, (m.aiClashBalance ?? 0) + (mStr - pStr) * dt * 0.35));
          const t = ((m.aiClashBalance ?? 0) + 1) * 0.5;
          const kx = partner.x + (m.x - partner.x) * (0.25 + t * 0.5);
          const ky = partner.y + (m.y - partner.y) * (0.25 + t * 0.5);
          m.aiClashKnotX = kx;
          m.aiClashKnotY = ky;
          partner.aiClashKnotX = kx;
          partner.aiClashKnotY = ky;
          if (m.layer === this.worldLayer && Math.random() < dt * 5) {
            this.spawnSplashBurst(kx, ky, 2, '#ffdf7e');
            this.spawnRipple(kx, ky, 0.85, '#ffdf7e');
          }
          if ((m.aiClashTimer ?? 0) <= 0 || Math.abs(m.aiClashBalance ?? 0) >= 0.96) {
            const winner = (m.aiClashBalance ?? 0) >= 0 ? m : partner;
            const loser = winner === m ? partner : m;
            this.grantAiMasterXp(winner, 260 + winner.realmIndex * 110);
            winner.speech = `Thắng đấu cần ${loser.name}!`;
            winner.speechTimer = 3.2;
            loser.speech = 'Hảo công lực!';
            loser.speechTimer = 2.6;
            for (const x of [m, partner]) {
              x.aiState = 'strolling';
              x.casting = false;
              x.bobberX = undefined;
              x.bobberY = undefined;
              x.aiClashPartnerId = undefined;
              x.aiClashCooldown = 28 + Math.random() * 20;
            }
          }
        }
        continue;
      }

      if (m.assistActive) {
        if (this.fishingPhase !== 'reeling') {
          m.assistActive = false;
          m.aiState = m.casting ? 'fishing' : 'strolling';
          continue;
        }
        // Smart contextual shout during raid / intense reeling
        if (!m.speech && Math.random() < dt * 0.4) {
          const team = this.getAssistingAnglers();
          const required = this.activeFish?.minAnglersRequired ?? 1;
          m.speech = pickAiCoachTip({
            thrashing: this.fishThrashing,
            tension: this.reelTension,
            hasFishSkill: Boolean(this.fishSkillCast),
            skillReady: this.skillCooldown <= 0,
            stunned: this.fishStunTimer > 0,
            missingAnglers: Math.max(0, required - team.count),
          });
          m.speechTimer = 2.2;
        }
        m.facing = Math.abs(this.bobberX - m.x) > Math.abs(this.bobberY - m.y)
          ? (this.bobberX > m.x ? 'right' : 'left')
          : (this.bobberY > m.y ? 'down' : 'up');
        if (Math.random() < dt * 1.4 && this.worldLayer === m.layer) {
          this.spawnRipple(this.bobberX, this.bobberY, 0.78, '#ffe7a0');
        }
        continue;
      }

      // Auto-warn when player hooks a Vạn Cân boss solo nearby!
      if (
        isReelingBoss &&
        m.layer === this.worldLayer &&
        !m.speech &&
        Math.hypot(m.x - this.playerX, m.y - this.playerY) < 16 &&
        Math.random() < dt * 0.35
      ) {
        m.speech = 'Bấm [H] gọi ta kéo phụ!';
        m.speechTimer = 2.6;
      }

      if (m.casting) {
        m.fishTimer -= dt;
        m.moveTimer -= dt;
        if (m.fishTimer <= 0) {
          if (m.aiState === 'fishing') {
            m.aiState = 'fighting';
            m.fishTimer = 2.6 + Math.random() * 2.2;
            if (m.layer === this.worldLayer && m.bobberX !== undefined && m.bobberY !== undefined) {
              this.spawnRipple(m.bobberX, m.bobberY, 1.05, '#ffe7a0');
            }
            if (Math.random() < 0.55) {
              m.speech = 'Cắn câu rồi!';
              m.speechTimer = 2.0;
            }
          } else {
            m.aiState = 'fishing';
            m.catchesCount += 1;
            const kg = 0.8 + Math.random() * (m.realmIndex * 2.4 + 4.5);
            const gainedXp = Math.round(65 + kg * 18 + m.realmIndex * 35);
            this.grantAiMasterXp(m, gainedXp);
            if (!m.speech) {
              m.speech = `+${formatWeightVi(kg)}!`;
              m.speechTimer = 2.4;
            }
            m.fishTimer = 5.5 + Math.random() * 4.5;
            if (m.layer === this.worldLayer && m.bobberX !== undefined && m.bobberY !== undefined) {
              this.spawnSplashBurst(m.bobberX, m.bobberY, 6, '#e2f5f2');
            }
            // Periodically pack up and relocate to another shore spot so AIs walk around naturally!
            if (m.moveTimer <= 0 || m.catchesCount % 2 === 0) {
              m.casting = false;
              m.aiState = 'strolling';
              m.bobberX = undefined;
              m.bobberY = undefined;
              m.moveTimer = 0.4;
            }
          }
        }
        continue;
      }

      m.moveTimer -= dt;
      if (m.moveTimer <= 0) {
        m.moveTimer = 4.0 + Math.random() * 4.5;
        const roamRadius = m.layer === 'city' ? 11.0 : 18.0;
        const candX = m.homeX + (Math.random() - 0.5) * roamRadius;
        const candY = m.homeY + (Math.random() - 0.5) * roamRadius * 0.8;
        if (this.isLayerWalkable(m.layer, candX, candY)) {
          m.targetX = candX;
          m.targetY = candY;
        }
      }
      const dx = m.targetX - m.x;
      const dy = m.targetY - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.18) {
        const sp = 1.65 * dt;
        const nx = m.x + (dx / dist) * sp;
        const ny = m.y + (dy / dist) * sp;
        if (this.isLayerWalkable(m.layer, nx, ny)) {
          m.x = nx;
          m.y = ny;
          m.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        } else {
          m.targetX = m.x;
          m.targetY = m.y;
          m.moveTimer = Math.min(m.moveTimer, 0.5);
        }
      } else if (m.layer !== 'city' && Math.random() < dt * 0.9) {
        // When arriving near water, face it and cast a line for a while before roaming again
        const aiGen = m.layer === 'ocean' ? this.cityGen : this.gen;
        const dirs: Facing[] = ['right', 'left', 'down', 'up'];
        for (const f of dirs) {
          const w = aiGen.findNearbyWaterTarget(m.x, m.y, f, 4.6);
          if (w && Math.hypot(w.x - m.x, w.y - m.y) >= 1.4 && isWaterTile(aiGen.getTileAt(Math.floor(w.x), Math.floor(w.y)).kind)) {
            m.facing = f;
            m.casting = true;
            m.aiState = 'fishing';
            m.bobberX = w.x;
            m.bobberY = w.y;
            m.fishTimer = 4.5 + Math.random() * 4.5;
            m.moveTimer = 14 + Math.random() * 12;
            break;
          }
        }
      }
    }

    // Periodically pair two nearby roaming AI masters into a live AI-vs-AI Rod Tug-of-War!
    if (Math.random() < dt * 0.45) {
      for (let i = 0; i < this.roamingMasters.length; i++) {
        const a = this.roamingMasters[i];
        if (a.layer === 'city' || a.aiState === 'clashing' || a.assistActive || (a.aiClashCooldown ?? 0) > 0) continue;
        if (this.activeClashState?.aiMasterId === a.id) continue;
        for (let j = i + 1; j < this.roamingMasters.length; j++) {
          const b = this.roamingMasters[j];
          if (b.layer !== a.layer || b.aiState === 'clashing' || b.assistActive || (b.aiClashCooldown ?? 0) > 0) continue;
          if (this.activeClashState?.aiMasterId === b.id) continue;
          if (Math.hypot(a.x - b.x, a.y - b.y) <= 11.5) {
            const mx = (a.x + b.x) * 0.5;
            const my = (a.y + b.y) * 0.5;
            const aiGen = a.layer === 'ocean' ? this.cityGen : this.gen;
            const w = aiGen.findNearbyWaterTarget(mx, my, 'down', 6.5);
            if (w && isWaterTile(aiGen.getTileAt(Math.floor(w.x), Math.floor(w.y)).kind)) {
              a.aiState = 'clashing';
              b.aiState = 'clashing';
              a.casting = true;
              b.casting = true;
              a.aiClashPartnerId = b.id;
              b.aiClashPartnerId = a.id;
              a.aiClashKnotX = w.x;
              a.aiClashKnotY = w.y;
              b.aiClashKnotX = w.x;
              b.aiClashKnotY = w.y;
              a.aiClashTimer = 8.5 + Math.random() * 4.5;
              a.aiClashBalance = 0;
              a.speech = `Đấu cần nào ${b.name}!`;
              a.speechTimer = 2.6;
              b.speech = 'Tới luôn!';
              b.speechTimer = 2.4;
              break;
            }
          }
        }
      }
    }

    // Tribulation lightning bolts!
    if (this.tribulation?.active) {
      const tr = this.tribulation;
      tr.remainingSec = Math.max(0, tr.remainingSec - dt);
      this.tribBoltSpawnTimer -= dt;
      if (this.tribBoltSpawnTimer <= 0) {
        this.tribBoltSpawnTimer = 2.0 + Math.random() * 1.4;
        tr.bolts.push({
          x: this.playerX + (Math.random() - 0.5) * 4.5,
          y: this.playerY + (Math.random() - 0.5) * 3.5,
          timer: 1.4,
          maxTimer: 1.4,
          hitChecked: false,
        });
      }
      for (const b of tr.bolts) {
        b.timer -= dt;
        if (b.timer <= 0.18 && !b.hitChecked) {
          b.hitChecked = true;
          this.shake = 0.45;
          this.spawnSplashBurst(b.x, b.y, 12, '#fef08a');
          if (Math.hypot(this.playerX - b.x, this.playerY - b.y) < 1.15) {
            this.rpg.stamina = Math.max(5, this.rpg.stamina - 22);
            this.damageAnglerHp(18, 'Thiên Lôi');
            this.showToast('Trúng Thiên Lôi (-18 Máu, -22 TL)! Di chuyển né vòng sét đỏ!');
          } else {
            tr.strikesDodged += 1;
          }
        }
      }
      tr.bolts = tr.bolts.filter((b) => b.timer > 0);
      if (tr.remainingSec <= 0) {
        this.tribulation = null;
        this.showToast('Thiên Kiếp thất bại vì hết giờ — hãy thử lại khi sẵn sàng!');
      }
    }

    // Handle fishing actions
    if (this.spaceJustPressed) {
      this.spaceJustPressed = false;
      if (this.fishingPhase === 'idle') {
        this.beginCastCharge();
      } else if (this.fishingPhase === 'waiting') {
        // Pull back line early
        this.resetFishingState();
        this.emitHud(true);
      } else if (this.fishingPhase === 'bite') {
        this.hookFish();
      } else if (this.fishingPhase === 'caught' || this.fishingPhase === 'escaped') {
        this.resetFishingState();
        this.emitHud(true);
      }
    }

    // Advance fishing state machine
    if (this.fishingPhase === 'charging') {
      this.castCharge += this.chargeDir * dt * 1.15;
      if (this.castCharge >= 1) {
        this.castCharge = 1;
        this.chargeDir = -1;
      } else if (this.castCharge <= 0.14) {
        this.castCharge = 0.14;
        this.chargeDir = 1;
      }
    } else if (this.fishingPhase === 'casting') {
      this.castAnimT += dt * 2.1;
      const t = Math.min(1, this.castAnimT);
      this.bobberX = this.castOriginX + (this.bobberTargetX - this.castOriginX) * t;
      this.bobberY = this.castOriginY + (this.bobberTargetY - this.castOriginY) * t;
      if (t >= 1) {
        this.fishingPhase = 'waiting';
        const wDef = getWeatherDef(this.secretRealmSec > 0 ? 'eclipse' : this.weather);
        this.biteTimer = computeBiteDelaySeconds(this.activeHabitat, this.rodLevel, Math.random, this.rpg, wDef.biteSpeedMult);
        // Check if cast landed directly onto or very close to a visible fish shadow!
        let directHit: AmbientFishShadow | null = null;
        let bestDist = 2.4;
        let hitIdx = -1;
        for (let i = 0; i < this.ambientShadows.length; i++) {
          const s = this.ambientShadows[i];
          const d = Math.hypot(s.x - this.bobberX, s.y - this.bobberY);
          if (d < bestDist) {
            bestDist = d;
            directHit = s;
            hitIdx = i;
          }
        }
        if (directHit) {
          this.lockedShadowScale = directHit.scale;
          if (bestDist < 1.25) {
            this.ambientShadows.splice(hitIdx, 1);
            this.biteTimer = Math.min(this.biteTimer, 0.28);
            this.spawnRipple(this.bobberX, this.bobberY, 1.4, '#ffe7a0');
            this.showToast(directHit.scale >= 1.8 ? 'Trúng bóng cá khổng lồ!' : 'Trúng bóng cá!');
          } else {
            directHit.chasing = true;
            this.biteTimer = Math.min(this.biteTimer, 1.2);
            this.spawnRipple(directHit.x, directHit.y, 1.0, '#ffe7a0');
          }
        }
        this.spawnRipple(this.bobberX, this.bobberY, 1.15, '#dff7f4');
        this.spawnSplashBurst(this.bobberX, this.bobberY, 7, '#dff7f4');
        this.audio.playSplash();
        this.checkBobberClashTrigger();
        this.emitHud(true);
      }
    } else if (this.fishingPhase === 'waiting') {
      // Gentle bobber drift along stream current, strictly clamped to water
      const tile = this.getActiveTileAt(Math.floor(this.bobberX), Math.floor(this.bobberY));
      if (tile.flowX !== 0 || tile.flowY !== 0) {
        const nextX = this.bobberX + tile.flowX * dt * 0.25;
        const nextY = this.bobberY + tile.flowY * dt * 0.25;
        const clamped = clampBobberToWater(this.bobberX, this.bobberY, nextX, nextY, this.isActiveWaterAt);
        this.bobberX = clamped.x;
        this.bobberY = clamped.y;
      }
      this.checkBobberClashTrigger();
      this.biteTimer -= dt;
      if (this.biteTimer <= 0) {
        this.fishingPhase = 'bite';
        this.biteWindow = 2.0;
        this.audio.playBite();
        this.spawnRipple(this.bobberX, this.bobberY, 1.45, '#ffe7a0');
        this.spawnSplashBurst(this.bobberX, this.bobberY, 8, '#fff2c2');
        this.emitHud(true);
      }
    } else if (this.fishingPhase === 'bite') {
      this.biteWindow -= dt;
      if (this.biteWindow <= 0) {
        this.fishingPhase = 'escaped';
        this.resultTimer = 0;
        this.showToast('Cá nhả mồi mất rồi — giật cần sớm hơn khi thấy dấu ! nhé.');
        this.emitHud(true);
      }
    } else if (this.fishingPhase === 'reeling' && this.activeFish) {
      if (this.fishStunTimer > 0) {
        this.fishThrashing = false;
      } else {
        this.thrashTimer -= dt;
        if (this.thrashTimer <= 0) {
          this.fishThrashing = !this.fishThrashing;
          this.thrashTimer = this.fishThrashing
            ? 0.45 + Math.random() * 0.55 * (1 + this.activeFish.burstRate)
            : 0.8 + Math.random() * 0.9;
          if (this.fishThrashing) {
            this.spawnRipple(this.bobberX, this.bobberY, 1.25, '#f29b7a');
            this.spawnSplashBurst(this.bobberX, this.bobberY, 6, '#e2f5f2');
          }
        }
      }

      if (this.fishSkillCast) {
        this.fishSkillCast.remainingSec -= dt;
        if (this.fishSkillCast.remainingSec <= 0) this.fishSkillCast = null;
      }

      const activeBiome = this.getActiveBiomeAt(this.bobberX, this.bobberY);
      const radLv =
        this.worldLayer === 'radiation'
          ? this.rpg.radiationLevel
          : activeBiome === 'radiation'
          ? this.gen.getRadiationIntensityAt(this.bobberX, this.bobberY)
          : undefined;
      const fishPower = computeFishPowerValue(this.activeFish, this.activeFish.minWeightKg * 1.4, radLv);
      const playerPower = computePlayerPower(this.rodLevel, this.rpg);
      const path = getCultivationPath(this.rpg.cultivation.pathId);
      const skillSlow = this.fishSkillCast ? this.fishSkillCast.pullSlow : 1;
      const team = this.getAssistingAnglers();
      const sim = stepReelSimulation({
        dt: dt * skillSlow,
        reelingInput: this.actionHeld,
        progress: this.reelProgress,
        tension: Math.min(1, this.reelTension + (this.fishSkillCast ? this.fishSkillCast.tensionPush * dt * 0.45 : 0)),
        thrashing: this.fishThrashing,
        species: this.activeFish,
        rodLevel: this.rodLevel,
        powerRatio: fishPower / playerPower,
        tensionRelief: path?.tensionRelief ?? 0,
        activeAnglers: team.count,
        requiredAnglers: this.activeFish.minAnglersRequired ?? 1,
      });
      this.reelProgress = sim.progress;
      this.reelTension = sim.tension;

      if (this.actionHeld) {
        this.reelTickTimer -= dt;
        if (this.reelTickTimer <= 0) {
          this.audio.playReelTick(this.reelTension);
          this.reelTickTimer = 0.095;
          this.spawnRipple(this.bobberX, this.bobberY, 0.72, '#e2f5f2');
        }
      }

      // Real tug-of-war bobber physics: fish pulls bobber back outward & sideways, clamped strictly to water!
      const dxB = this.bobberX - this.playerX;
      const dyB = this.bobberY - this.playerY;
      const curDist = Math.hypot(dxB, dyB) || 1;
      const dirX = dxB / curDist;
      const dirY = dyB / curDist;
      const perpX = -dirY;
      const perpY = dirX;
      const powerFactor = Math.min(2.2, Math.max(0.1, fishPower / Math.max(1, playerPower)));
      const fishPullStrength = this.fishStunTimer > 0 ? 0.15 : this.activeFish.pullStrength;
      const maxLineDist = computeCastDistance(1, this.rodLevel) + 2.4;
      const minWaterDist = 1.15;

      let radialVel = 0;
      let lateralVel = 0;
      if (this.fishThrashing) {
        // Fish actively surges outward and shakes sideways!
        radialVel = (1.65 + fishPullStrength * 1.45) * powerFactor - (this.actionHeld ? 0.55 : 0);
        lateralVel = Math.sin(this.elapsed * 9.5) * (1.7 + fishPullStrength * 1.0);
        if (Math.random() < dt * 6) {
          this.spawnSplashBurst(this.bobberX, this.bobberY, 2, '#f8fafc');
        }
      } else if (this.actionHeld) {
        // Player reels fish smoothly inward toward shore (respecting minimum water standoff)
        if (curDist > minWaterDist) {
          radialVel = -(1.45 - Math.min(0.85, fishPullStrength * 0.42));
        }
        lateralVel = Math.sin(this.elapsed * 4.8) * (0.45 + fishPullStrength * 0.35);
      } else {
        // Slack line: fish slowly drags bobber back out away from the angler
        radialVel = (0.75 + fishPullStrength * 0.85) * powerFactor;
        lateralVel = Math.sin(this.elapsed * 3.6) * 0.75;
      }

      if (curDist >= maxLineDist && radialVel > 0) {
        radialVel = 0;
      }
      const nextBobberX = this.bobberX + (dirX * radialVel + perpX * lateralVel) * dt;
      const nextBobberY = this.bobberY + (dirY * radialVel + perpY * lateralVel) * dt;
      const safeBobber = clampBobberToWater(this.bobberX, this.bobberY, nextBobberX, nextBobberY, this.isActiveWaterAt);
      this.bobberX = safeBobber.x;
      this.bobberY = safeBobber.y;

      // Physical angler drag: strong / thrashing fish pulls the angler forward across shore!
      const dragThreshold = this.fishThrashing ? 0.55 : 0.92;
      if (this.fishStunTimer <= 0 && powerFactor > dragThreshold && curDist > 1.35) {
        const dragStrength =
          (this.fishThrashing ? 1.55 : 0.58) *
          Math.min(2.0, powerFactor - dragThreshold * 0.5) *
          (0.65 + fishPullStrength * 0.45);
        this.applyAnglerDrag(this.bobberX, this.bobberY, dragStrength, dt);
      }

      if (sim.status === 'caught') {
        this.completeCatch();
      } else if (sim.status === 'snapped') {
        this.fishingPhase = 'escaped';
        this.resultTimer = 0;
        this.audio.playSnap();
        this.shake = 0.35;
        this.showToast('Đứt dây câu rồi! Hãy thả tay khi mặt nước cuộn đỏ.');
        this.emitHud(true);
      } else if (sim.status === 'escaped') {
        this.fishingPhase = 'escaped';
        this.resultTimer = 0;
        this.audio.playSnap();
        this.showToast('Cá thoát mất khi dây chùng quá lâu.');
        this.emitHud(true);
      }
    } else if (this.fishingPhase === 'rod_clash' && this.activeClashState) {
      this.updateRodClash(dt);
    } else if (this.fishingPhase === 'escaped') {
      this.resultTimer += dt;
      if (this.resultTimer >= 1.2) {
        this.resetFishingState();
        this.emitHud(true);
      }
    }

    // Track real player velocity for dead-reckoning sync to peer
    const safeDt = Math.max(0.008, dt);
    this.playerVx = (this.playerX - prevPx) / safeDt;
    this.playerVy = (this.playerY - prevPy) / safeDt;

    // Smooth camera follow with gentle look-ahead
    const lookBias = this.fishingPhase === 'idle' ? 0.5 : 1.05;
    const targetCamX =
      this.fishingPhase !== 'idle' && this.fishingPhase !== 'charging'
        ? this.playerX * 0.68 + this.bobberX * 0.32
        : this.playerX + this.getFacingVec()[0] * lookBias;
    const targetCamY =
      this.fishingPhase !== 'idle' && this.fishingPhase !== 'charging'
        ? this.playerY * 0.68 + this.bobberY * 0.32
        : this.playerY + this.getFacingVec()[1] * lookBias;

    const damp = 1 - Math.exp(-5.8 * dt);
    this.camX += (targetCamX - this.camX) * damp;
    this.camY += (targetCamY - this.camY) * damp;

    // Smooth remote peer interpolation with light velocity dead-reckoning (player + bobber)
    const nowMs = Date.now();
    const peerDamp = 1 - Math.exp(-15 * dt);
    const bobberDamp = 1 - Math.exp(-18 * dt);
    for (const peer of this.remotePeers.values()) {
      const leadSec = Math.min(0.11, Math.max(0, (nowMs - peer.lastPacketAt) * 0.001));
      const predX = peer.x + (peer.vx ?? 0) * leadSec;
      const predY = peer.y + (peer.vy ?? 0) * leadSec;
      if (Math.hypot(predX - peer.renderX, predY - peer.renderY) > 7) {
        // Snap on teleport / layer transition
        peer.renderX = predX;
        peer.renderY = predY;
      } else {
        peer.renderX += (predX - peer.renderX) * peerDamp;
        peer.renderY += (predY - peer.renderY) * peerDamp;
      }
      if (Math.hypot(peer.bobberX - peer.renderBobberX, peer.bobberY - peer.renderBobberY) > 9) {
        peer.renderBobberX = peer.bobberX;
        peer.renderBobberY = peer.bobberY;
      } else {
        peer.renderBobberX += (peer.bobberX - peer.renderBobberX) * bobberDamp;
        peer.renderBobberY += (peer.bobberY - peer.renderBobberY) * bobberDamp;
      }
    }

    this.updateAmbientWaterAndParticles(dt);
    this.updateAmbientShadows(dt);

    // Adaptive P2P state sync: ~25Hz while moving/fishing/clashing, ~5Hz heartbeat when stationary & idle
    this.peerEmitTimer += dt;
    const activeMotion =
      this.moving ||
      this.isBeingDragged ||
      this.fishingPhase === 'casting' ||
      this.fishingPhase === 'reeling' ||
      this.fishingPhase === 'rod_clash' ||
      this.fishingPhase !== this.lastEmittedPhase ||
      this.worldLayer !== this.lastEmittedLayer;
    const emitInterval = activeMotion ? 0.04 : 0.2;
    if (this.peerEmitTimer >= emitInterval) {
      this.peerEmitTimer = 0;
      this.lastEmittedPhase = this.fishingPhase;
      this.lastEmittedLayer = this.worldLayer;
      this.callbacks.onEmitPeerPacket({
        type: 'state',
        x: Number(this.playerX.toFixed(2)),
        y: Number(this.playerY.toFixed(2)),
        vx: Number(this.playerVx.toFixed(2)),
        vy: Number(this.playerVy.toFixed(2)),
        facing: this.facing,
        moving: this.moving,
        fishingPhase: this.fishingPhase,
        bobberX: Number(this.bobberX.toFixed(2)),
        bobberY: Number(this.bobberY.toFixed(2)),
        worldLayer: this.worldLayer,
        onBoat: this.rpg.onBoat,
        boatLevel: this.rpg.boatLevel,
        rodLevel: this.rodLevel,
        power: computePlayerPower(this.rodLevel, this.rpg),
        reeling: this.actionHeld,
        pullForce: this.activeClashState ? Number(this.activeClashState.localPull.toFixed(2)) : undefined,
        name: this.localPlayerName,
        colorVariant: 0,
      });
    }

    // Throttled HUD snapshot update (fast during charge/reel/clash, slower while strolling)
    this.hudEmitTimer += dt;
    const hudInterval =
      this.fishingPhase === 'charging' ||
      this.fishingPhase === 'reeling' ||
      this.fishingPhase === 'rod_clash'
        ? 0.055
        : 0.16;
    if (this.hudEmitTimer >= hudInterval || this.lastHudPhase !== this.fishingPhase) {
      this.hudEmitTimer = 0;
      this.lastHudPhase = this.fishingPhase;
      this.emitHud(false);
    }
  }

  private applyAnglerDrag(targetX: number, targetY: number, speed: number, dt: number): void {
    const dx = targetX - this.playerX;
    const dy = targetY - this.playerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.75) return;
    const step = Math.min(dist - 0.65, speed * dt);
    if (step <= 0.001) return;
    const nx = this.playerX + (dx / dist) * step;
    const ny = this.playerY + (dy / dist) * step;
    let moved = false;
    if (this.isActiveWalkable(nx, this.playerY)) {
      this.playerX = nx;
      moved = true;
    }
    if (this.isActiveWalkable(this.playerX, ny)) {
      this.playerY = ny;
      moved = true;
    }
    if (moved) {
      this.isBeingDragged = true;
      this.dragPuffTimer -= dt;
      if (this.dragPuffTimer <= 0) {
        this.dragPuffTimer = 0.18;
        this.spawnRipple(this.playerX, this.playerY + 0.18, 0.65, this.rpg.onBoat ? '#e2f5f2' : '#d6c4a5');
      }
    }
  }

  private checkBobberClashTrigger(): void {
    if (this.activeClashState || this.clashCooldown > 0) return;
    if (this.fishingPhase !== 'waiting' && this.fishingPhase !== 'bite') return;
    for (const peer of this.remotePeers.values()) {
      if ((peer.worldLayer ?? 'surface') !== this.worldLayer) continue;
      if (peer.fishingPhase !== 'waiting' && peer.fishingPhase !== 'bite' && peer.fishingPhase !== 'reeling') continue;
      const dist = Math.hypot(peer.renderBobberX - this.bobberX, peer.renderBobberY - this.bobberY);
      if (dist <= 2.65) {
        // Host initiates automatically to avoid duplicate clash_start races
        if (this.p2pRole === 'host' || this.p2pRole === null) {
          const midX = (this.bobberX + peer.renderBobberX) * 0.5;
          const midY = (this.bobberY + peer.renderBobberY) * 0.5;
          const clashId = `c_${Date.now().toString(36)}`;
          this.startRodClash(peer.id, peer.name, clashId, midX, midY, true, 0, false);
          return;
        }
      }
    }
    // Also trigger live AI-vs-Player rod tug-of-war if player casts right on an AI's bobber!
    for (const m of this.roamingMasters) {
      if (m.layer !== this.worldLayer || !m.casting || m.aiState === 'clashing' || m.bobberX === undefined || m.bobberY === undefined) continue;
      if (Math.hypot(m.bobberX - this.bobberX, m.bobberY - this.bobberY) <= 2.2) {
        this.startAiRodClash(m.id, 0);
        return;
      }
    }
  }

  private updateRodClash(dt: number): void {
    const clash = this.activeClashState;
    if (!clash) return;
    const aiOpp = clash.isAiOpponent && clash.aiMasterId ? this.roamingMasters.find((m) => m.id === clash.aiMasterId) : null;
    const opp = !clash.isAiOpponent ? this.remotePeers.get(clash.opponentId) : null;
    if (!clash.isAiOpponent && !opp) {
      this.endRodClash('draw', 'Bạn câu đã ngắt kết nối.', false);
      return;
    }
    if (clash.isAiOpponent && !aiOpp) {
      this.endRodClash('draw', 'Cao thủ AI đã rời khỏi bờ hồ.', false);
      return;
    }

    const oppX = clash.isAiOpponent ? (aiOpp?.x ?? clash.knotX) : (opp?.renderX ?? clash.knotX);
    const oppY = clash.isAiOpponent ? (aiOpp?.y ?? clash.knotY) : (opp?.renderY ?? clash.knotY);

    // Decay tap rhythm surge
    this.clashTapBoost = Math.max(0, this.clashTapBoost - dt * 1.45);

    // Compute local pull force using log-scaled player power so battles stay dramatic & fair
    const localPower = Math.max(10, computePlayerPower(this.rodLevel, this.rpg));
    const baseStr = 1 + Math.log10(localPower) * 0.28 + this.rodLevel * 0.14;
    const inputMult = this.actionHeld ? 1.0 : 0.22;
    const moveLeverage = 1 + clash.backstepBoost * 0.45;
    clash.localPull = baseStr * (inputMult + this.clashTapBoost * 0.55) * moveLeverage;

    // AI Opponent dynamic pulling & counter-skill!
    if (clash.isAiOpponent && aiOpp) {
      const aiBase = 1 + aiOpp.realmIndex * 0.16 + aiOpp.rodLevel * 0.12;
      const rhythm = 0.72 + Math.abs(Math.sin(this.elapsed * 4.5 + aiOpp.realmIndex)) * 0.65;
      clash.opponentPull = aiBase * rhythm;
      clash.aiSkillTimer -= dt;
      if (clash.aiSkillTimer <= 0) {
        clash.aiSkillTimer = 4.6 + Math.random() * 2.8;
        clash.opponentPull += 1.45;
        clash.progressHost = Math.min(0.95, clash.progressHost + 0.14);
        this.applyAnglerDrag(clash.knotX, clash.knotY, 2.8, 0.22);
        this.shake = 0.36;
        aiOpp.speech = 'Tuyệt chiêu giật cần!';
        aiOpp.speechTimer = 2.0;
        this.activeVfx.push({ x: clash.knotX, y: clash.knotY, color: aiOpp.color, kind: 'lightning', life: 0, maxLife: 0.85, label: 'AI Phản Đòn' });
        this.spawnSplashBurst(clash.knotX, clash.knotY, 14, aiOpp.color);
      }
      aiOpp.facing = Math.abs(clash.knotX - aiOpp.x) > Math.abs(clash.knotY - aiOpp.y)
        ? (clash.knotX >= aiOpp.x ? 'right' : 'left')
        : (clash.knotY >= aiOpp.y ? 'down' : 'up');
      aiOpp.bobberX = clash.knotX;
      aiOpp.bobberY = clash.knotY;
    }

    // Face the contested knot
    const dxK = clash.knotX - this.playerX;
    const dyK = clash.knotY - this.playerY;
    if (Math.abs(dxK) > Math.abs(dyK)) {
      this.facing = dxK >= 0 ? 'right' : 'left';
    } else {
      this.facing = dyK >= 0 ? 'down' : 'up';
    }

    // Physical drag! If opponent pulls harder, get pulled toward the contested knot!
    if (clash.opponentPull > clash.localPull * 0.92) {
      const pullDiff = clash.opponentPull - clash.localPull * 0.78;
      this.applyAnglerDrag(clash.knotX, clash.knotY, Math.min(2.6, 0.55 + pullDiff * 0.85), dt);
    }

    // Host (or local AI duel) reconciles shared contested knot & authoritative winner
    const iAmHost = clash.isAiOpponent || this.p2pRole === 'host';
    if (iAmHost) {
      const oppPull = Math.max(0.1, clash.opponentPull);
      const netHost = clash.localPull - oppPull; // >0 = host winning (progressHost -> -1)
      clash.progressHost = Math.max(-1, Math.min(1, clash.progressHost - netHost * dt * 0.34));
      clash.tension = Math.min(1, Math.max(0.28, (clash.localPull + oppPull) / 6.5));

      const hostDist = Math.hypot(this.playerX - oppX, this.playerY - oppY) || 1;
      const t = (clash.progressHost + 1) * 0.5; // 0 = near host, 1 = near guest
      const targetX = this.playerX + (oppX - this.playerX) * (0.18 + t * 0.64);
      const targetY = this.playerY + (oppY - this.playerY) * (0.18 + t * 0.64);
      const clamped = clampBobberToWater(clash.knotX, clash.knotY, targetX, targetY, this.isActiveWaterAt);
      clash.knotX = clamped.x;
      clash.knotY = clamped.y;
      this.bobberX = clash.knotX;
      this.bobberY = clash.knotY;

      if (hostDist > 26) {
        this.endRodClash('draw', 'Hai người đứng quá xa nhau, dây đã tuột.', !clash.isAiOpponent);
        return;
      }

      if (clash.progressHost <= -0.98) {
        this.endRodClash('host', `${this.localPlayerName} kéo thắng!`, !clash.isAiOpponent);
        return;
      }
      if (clash.progressHost >= 0.98) {
        this.endRodClash('guest', `${clash.opponentName} kéo thắng!`, !clash.isAiOpponent);
        return;
      }

      if (!clash.isAiOpponent) {
        this.clashEmitTimer += dt;
        if (this.clashEmitTimer >= 0.04) {
          this.clashEmitTimer = 0;
          this.emitP2PEvent('clash_state', {
            clashId: clash.clashId,
            knotX: Number(clash.knotX.toFixed(2)),
            knotY: Number(clash.knotY.toFixed(2)),
            clashProgress: Number(clash.progressHost.toFixed(3)),
            clashTension: Number(clash.tension.toFixed(2)),
            pullForce: Number(clash.localPull.toFixed(2)),
          });
        }
      }
    } else {
      // Guest immediately streams pull inputs to Host
      this.clashEmitTimer += dt;
      if (this.clashEmitTimer >= 0.045) {
        this.clashEmitTimer = 0;
        this.emitP2PEvent('clash_pull', {
          clashId: clash.clashId,
          pullForce: Number(clash.localPull.toFixed(2)),
        });
      }
    }

    // Water spray & electric sparks around contested knot
    if ((this.actionHeld || clash.tension > 0.72) && Math.random() < dt * 10) {
      this.spawnSplashBurst(clash.knotX, clash.knotY, 2, clash.tension > 0.72 ? '#fde047' : '#ffdf7e');
      this.spawnRipple(clash.knotX, clash.knotY, 0.95, clash.tension > 0.72 ? '#fef08a' : '#ffdf7e');
    }
    this.reelTickTimer -= dt;
    if (this.reelTickTimer <= 0) {
      this.audio.playReelTick(clash.tension);
      this.reelTickTimer = 0.11;
    }
  }

  private updateAmbientWaterAndParticles(dt: number): void {
    this.rippleTimer += dt;
    if (this.rippleTimer >= 0.65) {
      this.rippleTimer = 0;
      const rx = this.camX + (Math.random() - 0.5) * 20;
      const ry = this.camY + (Math.random() - 0.5) * 12;
      if (isWaterTile(this.getActiveTileAt(Math.floor(rx), Math.floor(ry)).kind)) {
        this.spawnRipple(rx, ry, 0.72, this.worldLayer === 'cave' ? 'rgba(130, 240, 232, 0.6)' : 'rgba(220, 248, 242, 0.6)');
      }
    }

    for (const rp of this.ripples) {
      if (!rp.active) continue;
      rp.r += dt * 0.92;
      rp.alpha = Math.max(0, 1 - rp.r / rp.maxR);
      if (rp.r >= rp.maxR) rp.active = false;
    }

    this.ambientTimer += dt;
    const isCave = this.worldLayer === 'cave';
    const isEvening = isCave || this.timeOfDay > 0.62 || this.timeOfDay < 0.12;
    if (this.ambientTimer >= 0.38) {
      this.ambientTimer = 0;
      for (const p of this.particles) {
        if (p.active) continue;
        p.active = true;
        p.kind = isEvening ? 'firefly' : 'leaf';
        p.x = this.camX + (Math.random() - 0.5) * 26;
        p.y = this.camY + (Math.random() - 0.5) * 16;
        p.z = isEvening ? 0.6 + Math.random() * 1.4 : 2.6 + Math.random() * 1.2;
        p.vx = isEvening ? (Math.random() - 0.5) * 0.4 : 0.42 + Math.random() * 0.3;
        p.vy = isEvening ? (Math.random() - 0.5) * 0.3 : 0.18 + Math.random() * 0.2;
        p.vz = isEvening ? (Math.random() - 0.5) * 0.18 : -0.22;
        p.life = 0;
        p.maxLife = isEvening ? 3.5 + Math.random() * 3 : 5 + Math.random() * 3;
        p.size = 3;
        const biome = this.getActiveBiomeAt(this.camX, this.camY);
        const leafPalette =
          biome === 'autumn_maple'
            ? ['#c44d34', '#dc8732', '#e8b954']
            : biome === 'bamboo_forest'
            ? ['#8cc279', '#b5d694', '#6da162']
            : biome === 'pine_highland'
            ? ['#4a785c', '#699973', '#b8cbb5']
            : biome === 'willow_wetland'
            ? ['#92ba82', '#d7e8d0', '#f0ced6']
            : ['#98c273', '#b5d48a', '#f0ced6'];
        p.color = isCave
          ? Math.random() > 0.45
            ? '#7cf2e8'
            : '#c7a4f7'
          : isEvening
          ? '#ffe582'
          : leafPalette[Math.floor(Math.random() * leafPalette.length)];
        break;
      }
    }

    this.updateParticles(dt);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      if (p.kind === 'splash') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vz -= 7.2 * dt;
        p.z += p.vz * dt;
        if (p.z < 0) {
          p.active = false;
        }
      } else if (p.kind === 'leaf') {
        p.x += (p.vx + Math.sin(this.elapsed * 1.8 + p.y) * 0.25) * dt;
        p.y += p.vy * dt;
        p.z = Math.max(0.1, p.z + p.vz * dt);
      } else {
        p.x += (p.vx + Math.sin(this.elapsed * 2.5 + p.life) * 0.35) * dt;
        p.y += (p.vy + Math.cos(this.elapsed * 2.2 + p.life) * 0.25) * dt;
      }
    }
  }

  private emitHud(force: boolean): void {
    if (!force && !this.callbacks.onHudUpdate) return;
    const nearby = this.findActiveWaterTarget(this.playerX, this.playerY, this.facing, 6.2);
    const biome = this.getActiveBiomeAt(this.playerX, this.playerY);
    const zoneLabel =
      this.worldLayer === 'cave' && this.activeCave
        ? this.activeCave.getZoneLabelAt(this.playerX, this.playerY)
        : this.worldLayer === 'radiation' && this.activeRadGen
        ? this.activeRadGen.getZoneLabelAt(this.playerX, this.playerY)
        : this.worldLayer === 'city' || this.worldLayer === 'ocean'
        ? this.cityGen.getZoneLabelAt(this.playerX, this.playerY)
        : this.gen.getZoneLabelAt(this.playerX, this.playerY);

    let nearPortal: HudSnapshot['nearPortal'] = null;
    if (this.worldLayer === 'surface') {
      if (Math.hypot(this.playerX - this.gen.cityPortalPos.x, this.playerY - this.gen.cityPortalPos.y) <= 2.4) {
        nearPortal = { kind: 'enter_city', caveId: 'city', label: 'Thành Phố Ngư Hải' };
      } else {
        const cv = this.gen.findNearbyPortal(this.playerX, this.playerY, 2.3);
        if (cv) nearPortal = { kind: 'enter_cave', caveId: cv.caveId, label: cv.name };
      }
    } else if (this.worldLayer === 'cave' && this.activeCave && this.activeCave.isNearExit(this.playerX, this.playerY, 2.3)) {
      nearPortal = { kind: 'exit_cave', caveId: this.activeCave.caveId, label: 'Lối lên khu rừng' };
    } else if (this.worldLayer === 'city') {
      const spot = this.cityGen.findNearbySpot(this.playerX, this.playerY, 2.8);
      if (spot) {
        nearPortal = { kind: spot.kind, caveId: spot.id, label: spot.label };
      }
    } else if (this.worldLayer === 'radiation' && this.activeRadGen && this.activeRadGen.isNearExit(this.playerX, this.playerY, 2.6)) {
      nearPortal = { kind: 'exit_city', caveId: 'rad_exit', label: 'Về Thành Phố Ngư Hải' };
    }

    const pPower = computePlayerPower(this.rodLevel, this.rpg);
    const radLv = this.rpg.radiationLevel;
    const bobberBiome = this.getActiveBiomeAt(this.bobberX, this.bobberY);
    const activeFishPower = this.activeFish
      ? formatBigNumber(
          computeFishPowerValue(
            this.activeFish,
            this.activeFish.minWeightKg * 1.4,
            this.worldLayer === 'radiation'
              ? radLv
              : bobberBiome === 'radiation'
              ? this.gen.getRadiationIntensityAt(this.bobberX, this.bobberY)
              : undefined
          )
        )
      : null;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      worldSeed: this.gen.seed,
      playerX: this.playerX,
      playerY: this.playerY,
      worldLayer: this.worldLayer,
      nearPortal,
      biome,
      biomeLabel: BIOME_LABELS[biome],
      zoneLabel,
      underCanopy: this.worldLayer === 'surface' && this.gen.isPointUnderCanopy(this.playerX, this.playerY),
      coins: this.coins,
      rodLevel: this.rodLevel,
      totalCaught: this.totalCaught,
      timeOfDay: this.timeOfDay,
      fishingPhase: this.fishingPhase,
      nearWater: nearby !== null,
      habitatHint: nearby?.habitat ?? null,
      castCharge: this.castCharge,
      reelProgress: this.reelProgress,
      reelTension: this.reelTension,
      fishThrashing: this.fishThrashing,
      lastCatch: this.lastCatch,
      toastText: this.toastText,
      caughtCounts: { ...this.caughtCounts },
      bestWeights: { ...this.bestWeights },
      muted: this.audio.muted,
      rpg: {
        ...this.rpg,
        cultivation: { ...this.rpg.cultivation },
        ownedMaps: { ...this.rpg.ownedMaps },
        activeBuffs: this.rpg.activeBuffs.map((b) => ({ ...b })),
        quests: this.rpg.quests.map((q) => ({ ...q })),
        fishBag: { ...this.rpg.fishBag },
        ownedPets: [...this.rpg.ownedPets],
        sanctuaryPond: [...this.rpg.sanctuaryPond],
        mutants: [...this.rpg.mutants],
      },
      playerPowerDisplay: formatBigNumber(pPower),
      radFishPowerDisplay: formatBigNumber(getRadiationLakePower(radLv)),
      activeFishPowerDisplay: activeFishPower,
      realmLabel: formatRealmLabel(this.rpg.cultivation),
      nextXpReq: getXpRequiredForStage(this.rpg.cultivation),
      activeTournament: this.activeTournament ? { ...this.activeTournament, standings: [...this.activeTournament.standings] } : null,
      onBoat: this.rpg.onBoat,
      nearBoatDock: (this.worldLayer === 'city' || this.worldLayer === 'ocean') && this.cityGen.isNearBoatDock(this.playerX, this.playerY),
      weather: this.weather,
      weatherLabel: getWeatherDef(this.weather).label,
      skillName: getSkillForPath(this.rpg.cultivation.pathId).name,
      skillCooldown: this.skillCooldown,
      skillMaxCooldown: getSkillForPath(this.rpg.cultivation.pathId).cooldownSec,
      fishSkillCast: this.fishSkillCast ? { ...this.fishSkillCast } : null,
      lastRelic: this.lastRelic,
      secretRealmSec: this.secretRealmSec,
      tribulation: this.tribulation ? { ...this.tribulation, bolts: [...this.tribulation.bolts] } : null,
      auctionLots: this.auctionLots.map((l) => ({ ...l })),
      nearAiRival: this.findNearbyAiRival(3.4),
      activeDuel: this.activeDuel ? { ...this.activeDuel } : null,
      activeRaidInfo: this.fishingPhase === 'reeling' && this.activeFish
        ? (() => {
            const team = this.getAssistingAnglers();
            const minReq = this.activeFish.minAnglersRequired ?? 1;
            const estWeightKg = Math.round((this.activeFish.minWeightKg + this.activeFish.maxWeightKg) * 0.5);
            const coachTip = pickAiCoachTip({
              thrashing: this.fishThrashing,
              tension: this.reelTension,
              hasFishSkill: Boolean(this.fishSkillCast),
              skillReady: this.skillCooldown <= 0,
              stunned: this.fishStunTimer > 0,
              missingAnglers: Math.max(0, minReq - team.count),
            });
            return {
              fishName: this.activeFish.name,
              isRaidBoss: Boolean(this.activeFish.isRaidBoss),
              minAnglersRequired: minReq,
              activeAnglers: team.count,
              helperNames: team.names,
              estWeightKg,
              coachTip,
              assistCooldown: this.raidAssistCooldown,
            };
          })()
        : null,
      activeClash: this.activeClashState
        ? (() => {
            const c = this.activeClashState;
            const localProgress = !c.isAiOpponent && this.p2pRole === 'guest' ? -c.progressHost : c.progressHost;
            return {
              clashId: c.clashId,
              opponentId: c.opponentId,
              opponentName: c.opponentName,
              progressPct: Math.round(((localProgress + 1) * 0.5) * 100),
              tension: c.tension,
              localPullDisplay: c.localPull.toFixed(1),
              opponentPullDisplay: c.opponentPull.toFixed(1),
              isBeingDragged: this.isBeingDragged,
              distanceToKnot: Number(Math.hypot(this.playerX - c.knotX, this.playerY - c.knotY).toFixed(1)),
              stakeStones: c.stakeStones,
              isAiOpponent: c.isAiOpponent,
              skillCooldown: this.skillCooldown,
              skillName: getSkillForPath(this.rpg.cultivation.pathId).name,
            };
          })()
        : null,
      isBeingDragged: this.isBeingDragged,
      nearPeer: this.findNearestPeer(),
      pendingClashInvite: this.pendingClashInvite,
      campfire: this.campfire ? { ...this.campfire } : null,
      aiMastersSummary: this.roamingMasters.map((m) => ({
        id: m.id,
        name: m.name,
        realmLabel: formatRealmLabel(m.cultivation),
        realmIndex: m.cultivation.realmIndex,
        color: m.color,
        x: m.x,
        y: m.y,
        layer: m.layer,
        clashing: m.aiState === 'clashing',
      })),
      activeTrade: this.activeTrade ? { ...this.activeTrade } : null,
    });
  }

  // --- Rendering ---
  private worldToScreen(wx: number, wy: number, shakeX: number, shakeY: number): [number, number] {
    return [
      (wx - this.camX) * TILE_SCREEN + this.viewW / 2 + shakeX,
      (wy - this.camY) * TILE_SCREEN + this.viewH / 2 + shakeY,
    ];
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.worldLayer === 'cave' ? '#12111a' : '#18241d';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const shakeMag = this.shake * this.shake * 10;
    const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * shakeMag : 0;

    const halfTilesX = this.viewW / (2 * TILE_SCREEN) + 2;
    const halfTilesY = this.viewH / (2 * TILE_SCREEN) + 2;
    const minTX = Math.floor(this.camX - halfTilesX);
    const maxTX = Math.ceil(this.camX + halfTilesX);
    const minTY = Math.floor(this.camY - halfTilesY);
    const maxTY = Math.ceil(this.camY + halfTilesY);

    // Extra wide canopy margin so colossal emergent crowns (scale ~2.5) never pop out!
    const minCX = Math.floor((minTX - 10) / CHUNK_SIZE);
    const maxCX = Math.floor((maxTX + 10) / CHUNK_SIZE);
    const minCY = Math.floor((minTY - 10) / CHUNK_SIZE);
    const maxCY = Math.floor((maxTY + 10) / CHUNK_SIZE);

    const drawChunkMinCX = Math.floor(minTX / CHUNK_SIZE);
    const drawChunkMaxCX = Math.floor(maxTX / CHUNK_SIZE);
    const drawChunkMinCY = Math.floor(minTY / CHUNK_SIZE);
    const drawChunkMaxCY = Math.floor(maxTY / CHUNK_SIZE);

    // 1. Pre-baked 16x16 Ground & Water Chunks + Animated Water Shimmers
    const chunkScreenPx = CHUNK_SIZE * TILE_SCREEN;
    for (let cy = drawChunkMinCY; cy <= drawChunkMaxCY; cy++) {
      for (let cx = drawChunkMinCX; cx <= drawChunkMaxCX; cx++) {
        const baked = this.getBakedChunk(cx, cy);
        const [csx, csy] = this.worldToScreen(cx * CHUNK_SIZE, cy * CHUNK_SIZE, shakeX, shakeY);
        ctx.drawImage(baked.canvas, Math.floor(csx), Math.floor(csy), chunkScreenPx + 1, chunkScreenPx + 1);

        // Animated water shimmer & directional stream currents (only actual water tiles)
        for (const wt of baked.waterTiles) {
          const sx = csx + wt.lx * TILE_SCREEN;
          const sy = csy + wt.ly * TILE_SCREEN;
          if (wt.isStream) {
            const phase = (this.elapsed * 1.4 + wt.tx * 0.4 + wt.ty * 0.3) % 1;
            const fx = wt.flowX || 0.7;
            const fy = wt.flowY || 0.4;
            const lx = sx + TILE_SCREEN * (0.2 + phase * 0.6 * Math.sign(fx || 1));
            const ly = sy + TILE_SCREEN * (0.3 + phase * 0.4 * Math.sign(fy || 1));
            ctx.fillStyle = this.worldLayer === 'cave' ? 'rgba(130, 232, 238, 0.38)' : 'rgba(220, 248, 245, 0.34)';
            ctx.fillRect(Math.floor(lx), Math.floor(ly), Math.max(4, Math.abs(fx) * 14), 3);
          } else {
            const glint = Math.sin(this.elapsed * 1.8 + wt.tx * 1.3 + wt.ty * 0.9);
            if (glint > 0.78) {
              ctx.fillStyle = this.worldLayer === 'cave' ? 'rgba(135, 245, 240, 0.34)' : 'rgba(218, 245, 238, 0.3)';
              ctx.fillRect(
                Math.floor(sx + 10 + wt.variant * 8),
                Math.floor(sy + 14 + wt.variant * 6),
                10,
                3
              );
            }
          }
        }
      }
    }

    // 1.5 Dynamic weight-scaled ambient & hooked fish shadows swimming under water surface
    this.drawAmbientShadows(shakeX, shakeY);
    this.drawHookedFishShadow(shakeX, shakeY);

    // 2. Water Ripples
    for (const rp of this.ripples) {
      if (!rp.active) continue;
      const [sx, sy] = this.worldToScreen(rp.x, rp.y, shakeX, shakeY);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = rp.alpha * 0.75;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rp.r * TILE_SCREEN * 0.68, rp.r * TILE_SCREEN * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 3. Collect Props + Trunks + Characters for Y-sorting
    const drawItems: { y: number; draw: () => void }[] = [];
    const overheadCanopies: WorldProp[] = [];

    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const chunk = this.getActiveChunk(cx, cy);
        for (const p of chunk.props) {
          if (p.x < minTX - 9 || p.x > maxTX + 9 || p.y < minTY - 9 || p.y > maxTY + 9) {
            continue;
          }
          if (p.canopyRadius > 0) {
            overheadCanopies.push(p);
          }

          // Water-surface props stay flat under characters
          const isFlat = p.kind === 'lily_pad' || p.kind === 'lotus' || p.kind === 'stepping_stone';
          drawItems.push({
            y: isFlat ? p.y - 10 : p.y,
            draw: () => this.drawWorldProp(p, shakeX, shakeY),
          });
        }
      }
    }

    // Local Player
    drawItems.push({
      y: this.playerY,
      draw: () =>
        this.drawAngler(
          this.playerX,
          this.playerY,
          this.facing,
          this.moving,
          0,
          this.screen === 'playing' && this.remotePeers.size > 0 ? this.localPlayerName : null,
          this.fishingPhase,
          this.bobberX,
          this.bobberY,
          this.playerEmote,
          shakeX,
          shakeY,
          true,
          this.rpg.onBoat,
          this.rpg.boatLevel
        ),
    });

    // Remote P2P Players (same worldLayer only, smoothly interpolated bobber + shared clash knot!)
    for (const peer of this.remotePeers.values()) {
      if ((peer.worldLayer ?? 'surface') !== this.worldLayer) continue;
      const drawBobX = this.activeClashState?.opponentId === peer.id ? this.activeClashState.knotX : peer.renderBobberX;
      const drawBobY = this.activeClashState?.opponentId === peer.id ? this.activeClashState.knotY : peer.renderBobberY;
      const peerOnBoat = peer.onBoat ?? this.worldLayer === 'ocean';
      const peerBoatLevel = peer.boatLevel && peer.boatLevel > 0 ? peer.boatLevel : peerOnBoat ? 1 : 0;
      drawItems.push({
        y: peer.renderY,
        draw: () =>
          this.drawAngler(
            peer.renderX,
            peer.renderY,
            peer.facing,
            peer.moving,
            (peer.colorVariant % 3) + 1,
            peer.name,
            peer.fishingPhase,
            drawBobX,
            drawBobY,
            peer.emoteAt && Date.now() - peer.emoteAt < 2500 ? peer.emote ?? null : null,
            shakeX,
            shakeY,
            false,
            peerOnBoat,
            peerBoatLevel
          ),
      });
    }

    // Cozy Outdoor Campfire on current layer
    if (this.campfire && this.campfire.layer === this.worldLayer) {
      const cf = this.campfire;
      drawItems.push({
        y: cf.y,
        draw: () => {
          const [fx, fy] = this.worldToScreen(cf.x, cf.y, shakeX, shakeY);
          const flicker = 0.85 + Math.sin(this.elapsed * 14) * 0.15;
          ctx.drawImage(this.lanternGlowCanvas, Math.floor(fx - 95 * flicker), Math.floor(fy - 95 * flicker), Math.floor(190 * flicker), Math.floor(190 * flicker));
          // Stone ring + crossed logs
          ctx.fillStyle = '#4e4842';
          ctx.beginPath();
          ctx.ellipse(fx, fy + 4, 18, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#5c3a21';
          ctx.fillRect(Math.floor(fx - 12), Math.floor(fy - 2), 24, 6);
          ctx.fillStyle = '#3d2514';
          ctx.fillRect(Math.floor(fx - 10), Math.floor(fy + 3), 20, 5);
          // Pixel flames
          const fH = 12 + Math.sin(this.elapsed * 18) * 3;
          ctx.fillStyle = '#ea580c';
          ctx.fillRect(Math.floor(fx - 7), Math.floor(fy - fH), 14, fH + 2);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(Math.floor(fx - 4), Math.floor(fy - fH + 4), 8, fH - 2);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(Math.floor(fx - 2), Math.floor(fy - 4), 4, 5);
        },
      });
    }

    // Roaming AI Masters in current world layer (verified water bobber + smart speech + breakthrough aura + AI-vs-AI clash!)
    for (const m of this.roamingMasters) {
      if (m.layer !== this.worldLayer) continue;
      const isAssistingPlayer = m.assistActive && this.fishingPhase === 'reeling';
      const isClashingPlayer = Boolean(this.activeClashState?.isAiOpponent && this.activeClashState.aiMasterId === m.id);
      const isAiClashing = m.aiState === 'clashing' && m.aiClashKnotX !== undefined && m.aiClashKnotY !== undefined;
      const validBobber =
        isAssistingPlayer ||
        isClashingPlayer ||
        isAiClashing ||
        (m.casting &&
          m.bobberX !== undefined &&
          m.bobberY !== undefined &&
          isWaterTile(this.getActiveTileAt(Math.floor(m.bobberX), Math.floor(m.bobberY)).kind));
      const bx = isClashingPlayer && this.activeClashState
        ? this.activeClashState.knotX
        : isAiClashing
        ? (m.aiClashKnotX as number)
        : isAssistingPlayer
        ? this.bobberX
        : (m.bobberX as number);
      const by = isClashingPlayer && this.activeClashState
        ? this.activeClashState.knotY
        : isAiClashing
        ? (m.aiClashKnotY as number)
        : isAssistingPlayer
        ? this.bobberY
        : (m.bobberY as number);
      drawItems.push({
        y: m.y,
        draw: () => {
          if (m.breakthroughGlowTimer && m.breakthroughGlowTimer > 0) {
            const [ax, ay] = this.worldToScreen(m.x, m.y, shakeX, shakeY);
            const pulse = 1 + Math.sin(this.elapsed * 9) * 0.14;
            ctx.strokeStyle = 'rgba(255, 223, 126, 0.9)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.ellipse(ax, ay + 6, 26 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          this.drawAngler(
            m.x,
            m.y,
            m.facing,
            !m.casting && !isAssistingPlayer && !isAiClashing && Math.hypot(m.targetX - m.x, m.targetY - m.y) > 0.2,
            (m.realmIndex % 3) + 1,
            `${m.name}`,
            isClashingPlayer || isAiClashing
              ? 'rod_clash'
              : isAssistingPlayer
              ? 'reeling'
              : validBobber
              ? m.aiState === 'fighting'
                ? 'reeling'
                : 'waiting'
              : 'idle',
            validBobber ? bx : m.x,
            validBobber ? by : m.y,
            m.speech,
            shakeX,
            shakeY,
            false
          );
        },
      });
    }

    drawItems.sort((a, b) => a.y - b.y);
    for (const item of drawItems) {
      item.draw();
    }

    // Active Pet Companion orbiting gently beside local player
    const activePet = getPetById(this.rpg.activePetId);
    if (activePet) {
      const px = this.playerX - 0.85 + Math.cos(this.elapsed * 2.2) * 0.25;
      const py = this.playerY - 0.55 + Math.sin(this.elapsed * 3.1) * 0.2;
      const [sx, sy] = this.worldToScreen(px, py, shakeX, shakeY);
      ctx.fillStyle = activePet.glowColor;
      ctx.beginPath();
      ctx.arc(sx, sy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = activePet.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(sx - 2, sy - 2, 2, 2);
      ctx.fillRect(sx + 2, sy - 2, 2, 2);
    }

    // Tribulation warning rings & lightning strikes
    if (this.tribulation?.active) {
      for (const b of this.tribulation.bolts) {
        const [bx, by] = this.worldToScreen(b.x, b.y, shakeX, shakeY);
        const pct = 1 - b.timer / b.maxTimer;
        ctx.strokeStyle = 'rgba(255, 84, 66, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(bx, by, 44, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 110, 60, ${0.15 + pct * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, 44 * pct, 22 * pct, 0, 0, Math.PI * 2);
        ctx.fill();
        if (b.timer < 0.22) {
          ctx.fillStyle = 'rgba(255, 250, 180, 0.95)';
          ctx.fillRect(bx - 10, by - 460, 20, 460);
        }
      }
    }

    // 4. Overhead Ancient Tree Canopies (softly fade when player walks underneath!)
    for (const tree of overheadCanopies) {
      this.drawCanopy(tree, shakeX, shakeY);
    }

    // 5. Fishing World-Space UI (cast arc & charge/bite/reel bar right beside bobber/player)
    if (this.screen === 'playing') {
      this.drawFishingWorldCues(shakeX, shakeY);
    }

    // 5.5 Animated Skill, Fish Counter-Skill & Breakthrough VFX
    this.drawSkillVfx(shakeX, shakeY);

    // 6. Ambient Particles (splash droplets, drifting petals/leaves, evening fireflies)
    for (const p of this.particles) {
      if (!p.active) continue;
      const [sx, sy] = this.worldToScreen(p.x, p.y - p.z * 0.65, shakeX, shakeY);
      const fade = p.kind === 'firefly'
        ? 0.45 + 0.55 * Math.sin(this.elapsed * 5 + p.life * 3)
        : Math.min(1, (1 - p.life / p.maxLife) * 1.4);
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(sx), Math.floor(sy), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 7. Gentle Sunlight & Day/Dusk Atmospheric Tint
    this.drawAtmosphere();

    // 8. Dynamic Weather Overlay (Sương mù, Mưa sao băng, Nhật thực, Bão phóng xạ)
    const wDef = getWeatherDef(this.weather);
    if (this.weather !== 'clear') {
      ctx.fillStyle = wDef.overlayColor;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      if (this.weather === 'meteor') {
        ctx.strokeStyle = 'rgba(255, 244, 175, 0.72)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const sx = ((this.elapsed * 260 + i * 240) % (this.viewW + 180)) - 90;
          const sy = ((this.elapsed * 180 + i * 165) % (this.viewH + 120)) - 60;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 26, sy - 18);
          ctx.stroke();
        }
      }
    }
  }

  private isActiveWaterAt = (x: number, y: number): boolean => {
    return isWaterTile(this.getActiveTileAt(Math.floor(x), Math.floor(y)).kind);
  };

  private updateSkillVfx(dt: number): void {
    if (this.activeVfx.length === 0) return;
    for (const v of this.activeVfx) {
      v.life += dt;
    }
    this.activeVfx = this.activeVfx.filter((v) => v.life < v.maxLife);
  }

  private drawSkillVfx(shakeX: number, shakeY: number): void {
    if (this.activeVfx.length === 0) return;
    const ctx = this.ctx;
    for (const v of this.activeVfx) {
      const t = Math.min(1, v.life / Math.max(0.01, v.maxLife));
      const inv = 1 - t;
      const [sx, sy] = this.worldToScreen(v.x, v.y, shakeX, shakeY);
      ctx.save();
      ctx.globalAlpha = inv;
      ctx.strokeStyle = v.color;
      ctx.fillStyle = v.color;

      if (v.kind === 'vortex') {
        for (let i = 0; i < 3; i++) {
          const r = 16 + t * (48 + i * 22);
          const a0 = this.elapsed * 9 + i * 2.1;
          ctx.lineWidth = 4 - i * 0.8;
          ctx.beginPath();
          ctx.arc(sx, sy, r, a0, a0 + Math.PI * 1.1);
          ctx.stroke();
        }
      } else if (v.kind === 'vines') {
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + t * 1.4;
          const len = 24 + t * 62;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(
            sx + Math.cos(ang + 0.4) * len * 0.5,
            sy + Math.sin(ang + 0.4) * len * 0.5,
            sx + Math.cos(ang) * len,
            sy + Math.sin(ang) * len
          );
          ctx.stroke();
        }
      } else if (v.kind === 'fire') {
        ctx.globalAlpha = inv * 0.45;
        ctx.beginPath();
        ctx.arc(sx, sy, 14 + t * 68, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = inv;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sx, sy, 20 + t * 76, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === 'frost') {
        ctx.lineWidth = 3;
        const r = 18 + t * 58;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6 + t * 0.8;
          const px = sx + Math.cos(a) * r;
          const py = sy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      } else if (v.kind === 'lightning') {
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx + Math.sin(this.elapsed * 40) * 14, sy - 190);
        for (let s = 1; s <= 5; s++) {
          ctx.lineTo(sx + (Math.random() - 0.5) * 32, sy - 190 + (190 * s) / 5);
        }
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 12 + t * 60, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === 'sword') {
        ctx.lineWidth = 5;
        const r = 24 + t * 56;
        ctx.beginPath();
        ctx.moveTo(sx - r, sy - r * 0.7);
        ctx.lineTo(sx + r, sy + r * 0.7);
        ctx.moveTo(sx + r, sy - r * 0.7);
        ctx.lineTo(sx - r, sy + r * 0.7);
        ctx.stroke();
      } else if (v.kind === 'titan' || v.kind === 'breakthrough') {
        ctx.globalAlpha = inv * 0.36;
        ctx.fillRect(sx - 24 * inv - 6, sy - 260, 48 * inv + 12, 270);
        ctx.globalAlpha = inv;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 22 + t * 72, 12 + t * 34, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.kind === 'star') {
        for (let i = 0; i < 4; i++) {
          const ox = (i - 1.5) * 26;
          const dropY = sy - 120 * inv + i * 14;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sx + ox - 18, dropY - 24);
          ctx.lineTo(sx + ox, dropY);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx + ox, dropY, 4 + inv * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (v.kind === 'shadow' || v.kind === 'void') {
        ctx.globalAlpha = inv * 0.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 10 + t * 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = inv;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 20 + t * 66, 12 + t * 40, t * 2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // fish_cast warning pulse
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 18 + t * 62, 10 + t * 34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (v.label) {
        ctx.font = 'bold 13px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 22, 18, 0.85)';
        ctx.strokeText(v.label, sx, sy - 38 - t * 36);
        ctx.fillStyle = '#fffdf5';
        ctx.fillText(v.label, sx, sy - 38 - t * 36);
      }
      ctx.restore();
    }
  }

  private updateAmbientShadows(dt: number): void {
    const targetCount = this.worldLayer === 'ocean' ? 18 : this.worldLayer === 'radiation' ? 14 : 13;
    const maxDist = 18;

    // Identify closest fish shadow to chase the player's bobber while waiting
    let chaserIdx = -1;
    if (this.fishingPhase === 'waiting') {
      let bestD = 5.6;
      for (let i = 0; i < this.ambientShadows.length; i++) {
        const s = this.ambientShadows[i];
        const d = Math.hypot(s.x - this.bobberX, s.y - this.bobberY);
        if (s.chasing && d < bestD + 1.5) {
          chaserIdx = i;
          bestD = d;
          break;
        }
        if (d < bestD) {
          bestD = d;
          chaserIdx = i;
        }
      }
    }

    // Move existing shadows inside water, steering chaser toward bobber!
    for (let i = this.ambientShadows.length - 1; i >= 0; i--) {
      const s = this.ambientShadows[i];
      if (Math.hypot(s.x - this.camX, s.y - this.camY) > maxDist + 4 || !this.isActiveWaterAt(s.x, s.y)) {
        this.ambientShadows.splice(i, 1);
        continue;
      }

      if (i === chaserIdx && this.fishingPhase === 'waiting') {
        s.chasing = true;
        const dx = this.bobberX - s.x;
        const dy = this.bobberY - s.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.85) {
          // Fish shadow reached the bobber -> lock its size & trigger immediate bite!
          this.lockedShadowScale = s.scale;
          this.ambientShadows.splice(i, 1);
          this.biteTimer = Math.min(this.biteTimer, 0.08);
          this.spawnRipple(this.bobberX, this.bobberY, 1.35, '#ffe7a0');
          continue;
        }
        const targetAngle = Math.atan2(dy, dx);
        s.angle = targetAngle;
        const chaseSpeed = Math.max(1.5, s.speed * 2.5);
        const nx = s.x + (dx / d) * chaseSpeed * dt;
        const ny = s.y + (dy / d) * chaseSpeed * dt;
        if (this.isActiveWaterAt(nx, ny)) {
          s.x = nx;
          s.y = ny;
        }
        s.phase += dt * 7.5;
        continue;
      } else {
        s.chasing = false;
      }

      s.turnTimer -= dt;
      if (s.turnTimer <= 0) {
        s.turnTimer = 1.6 + Math.random() * 2.8;
        s.angle += (Math.random() - 0.5) * 1.6;
      }
      const nx = s.x + Math.cos(s.angle) * s.speed * dt;
      const ny = s.y + Math.sin(s.angle) * s.speed * dt;
      if (this.isActiveWaterAt(nx, ny)) {
        s.x = nx;
        s.y = ny;
      } else {
        s.angle += Math.PI * 0.75 + (Math.random() - 0.5) * 0.6;
      }
      s.phase += dt * (2.6 + s.speed * 1.8);
    }

    // Spawn new shadows proportional to the biome's fish sizes (tiny -> giant leviathan shadows!)
    let tries = 0;
    while (this.ambientShadows.length < targetCount && tries < 22) {
      tries += 1;
      const rx = this.camX + (Math.random() - 0.5) * maxDist * 1.9;
      const ry = this.camY + (Math.random() - 0.5) * maxDist * 1.3;
      if (!this.isActiveWaterAt(rx, ry)) continue;
      const biome = this.getActiveBiomeAt(rx, ry);
      const roll = Math.random();
      let scale = 0.6 + Math.random() * 0.8;
      if (biome === 'ocean') {
        scale = roll > 0.82 ? 2.4 + Math.random() * 1.8 : 0.9 + Math.random() * 1.3;
      } else if (biome === 'radiation') {
        scale = roll > 0.78 ? 2.2 + Math.random() * 1.7 : 0.85 + Math.random() * 1.25;
      } else if (biome === 'highland' || biome === 'cave') {
        scale = roll > 0.88 ? 1.9 + Math.random() * 1.1 : 0.7 + Math.random() * 0.95;
      } else {
        scale = roll > 0.92 ? 1.65 + Math.random() * 0.85 : 0.55 + Math.random() * 0.8;
      }
      this.ambientShadows.push({
        x: rx,
        y: ry,
        angle: Math.random() * Math.PI * 2,
        speed: Math.max(0.32, 0.95 / Math.sqrt(scale)),
        scale,
        turnTimer: 1.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        chasing: false,
      });
    }
  }

  private drawAmbientShadows(shakeX: number, shakeY: number): void {
    const ctx = this.ctx;
    ctx.save();
    for (const s of this.ambientShadows) {
      const [sx, sy] = this.worldToScreen(s.x, s.y, shakeX, shakeY);
      const tailWag = Math.sin(s.phase) * 0.18;
      const bodyLen = 11 * s.scale;
      const bodyWid = 4.6 * s.scale;
      ctx.save();
      ctx.translate(sx, sy);
      if (s.chasing) {
        // Subtle golden ripple indicator so player clearly sees the fish shadow locking onto the bobber!
        ctx.strokeStyle = 'rgba(255, 234, 150, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, bodyLen * 1.15, bodyWid * 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(s.angle);
      const isRad = this.worldLayer === 'radiation' || this.getActiveBiomeAt(s.x, s.y) === 'radiation';
      ctx.fillStyle = s.chasing
        ? 'rgba(18, 42, 46, 0.48)'
        : isRad
        ? 'rgba(10, 26, 8, 0.38)'
        : 'rgba(8, 22, 26, 0.30)';
      // Torso ellipse
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyLen, bodyWid, 0, 0, Math.PI * 2);
      ctx.fill();
      // Swaying tail fin
      ctx.beginPath();
      ctx.moveTo(-bodyLen * 0.75, 0);
      ctx.lineTo(-bodyLen * 1.48, -bodyWid * (0.95 + tailWag));
      ctx.lineTo(-bodyLen * 1.48, bodyWid * (0.95 - tailWag));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawHookedFishShadow(shakeX: number, shakeY: number): void {
    if ((this.fishingPhase !== 'bite' && this.fishingPhase !== 'reeling') || !this.activeFish) return;
    const ctx = this.ctx;
    const [sx, sy] = this.worldToScreen(this.bobberX, this.bobberY, shakeX, shakeY);
    const weightRef = Math.max(0.5, this.activeFish.maxWeightKg);
    // Use the exact shadow scale the player hooked when available, else derive from fish weight!
    const weightScale = Math.min(4.8, Math.max(0.75, 0.65 + Math.log10(weightRef + 1) * 0.42));
    const scale = this.hookedShadowScale ? Math.max(this.hookedShadowScale, weightScale * 0.75) : weightScale;
    const angle = Math.atan2(this.bobberY - this.playerY, this.bobberX - this.playerX) + Math.sin(this.elapsed * 9) * (this.fishThrashing ? 0.55 : 0.22);
    const bodyLen = 12 * scale;
    const bodyWid = 5 * scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.fillStyle = this.fishThrashing ? 'rgba(120, 22, 22, 0.42)' : 'rgba(6, 18, 22, 0.44)';
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyLen, bodyWid, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-bodyLen * 0.72, 0);
    ctx.lineTo(-bodyLen * 1.45, -bodyWid * 1.05);
    ctx.lineTo(-bodyLen * 1.45, bodyWid * 1.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawWorldProp(p: WorldProp, shakeX: number, shakeY: number): void {
    const ctx = this.ctx;
    const [sx, sy] = this.worldToScreen(p.x, p.y, shakeX, shakeY);

    if (p.canopyRadius > 0) {
      // Overhead veil tree concealing a hidden pond has no trunk in the water!
      if (p.isHiddenCover && p.solidRadius === 0) return;
      const style =
        p.kind === 'ancient_banyan'
          ? 'banyan'
          : p.kind === 'willow'
          ? 'willow'
          : p.kind === 'pine'
          ? 'pine'
          : p.kind === 'bamboo'
          ? 'bamboo'
          : p.kind === 'maple'
          ? 'maple'
          : 'oak';
      const trunk = this.atlas.trunks.get(style);
      if (!trunk) return;
      const w = trunk.width * ZOOM * p.scale * 0.72;
      const h = trunk.height * ZOOM * p.scale * 0.72;
      ctx.drawImage(trunk, Math.floor(sx - w / 2), Math.floor(sy - h + 10), Math.floor(w), Math.floor(h));
      return;
    }

    const sprite = this.atlas.props.get(p.kind);
    if (!sprite) return;
    const sway =
      p.kind === 'reed' || p.kind === 'fern' || p.kind === 'bush'
        ? Math.sin(this.elapsed * 2.1 + p.swayOffset) * 2
        : p.kind === 'lily_pad' || p.kind === 'lotus'
        ? Math.sin(this.elapsed * 1.4 + p.swayOffset) * 1.5
        : 0;
    const w = sprite.width * ZOOM * p.scale * 0.86;
    const h = sprite.height * ZOOM * p.scale * 0.86;
    ctx.drawImage(sprite, Math.floor(sx - w / 2 + sway), Math.floor(sy - h / 2), Math.floor(w), Math.floor(h));

    // Warm cached lantern & crystal glow
    if (p.kind === 'lantern' || p.kind === 'cave_lantern') {
      ctx.globalAlpha = this.worldLayer === 'cave' || this.timeOfDay > 0.58 || this.timeOfDay < 0.16 ? 0.9 : 0.35;
      ctx.drawImage(this.lanternGlowCanvas, Math.floor(sx - 80), Math.floor(sy - 86));
      ctx.globalAlpha = 1;
    } else if (p.kind === 'crystal_cluster' || p.kind === 'glow_mushroom') {
      ctx.globalAlpha = p.kind === 'crystal_cluster' ? 0.72 : 0.45;
      ctx.drawImage(this.crystalGlowCanvas, Math.floor(sx - 70), Math.floor(sy - 72));
      ctx.globalAlpha = 1;
    }
  }

  private getBakedChunk(cx: number, cy: number) {
    const chunk = this.getActiveChunk(cx, cy);
    const cache =
      this.worldLayer === 'cave'
        ? this.caveBakedChunks
        : this.worldLayer === 'radiation'
        ? this.radBakedChunks
        : this.worldLayer === 'city' || this.worldLayer === 'ocean'
        ? this.cityBakedChunks
        : this.bakedChunks;
    const existing = cache.get(chunk.key);
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = CHUNK_SIZE * TILE_PX;
    c.height = CHUNK_SIZE * TILE_PX;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;

    const waterTiles: {
      tx: number;
      ty: number;
      lx: number;
      ly: number;
      isStream: boolean;
      flowX: number;
      flowY: number;
      variant: number;
    }[] = [];

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tile = chunk.tiles[ly * CHUNK_SIZE + lx];
        const sprite = this.atlas.tiles.get(`${tile.kind}_${tile.variant}`);
        if (sprite) {
          g.drawImage(sprite, lx * TILE_PX, ly * TILE_PX);
        }
        if (tile.shade > 0.06) {
          g.fillStyle = `rgba(14, 30, 20, ${(tile.shade * 0.34).toFixed(3)})`;
          g.fillRect(lx * TILE_PX, ly * TILE_PX, TILE_PX, TILE_PX);
        }
        if (isWaterTile(tile.kind)) {
          waterTiles.push({
            tx: cx * CHUNK_SIZE + lx,
            ty: cy * CHUNK_SIZE + ly,
            lx,
            ly,
            isStream:
              tile.kind === 'stream_shallow' ||
              tile.kind === 'stream_deep' ||
              tile.kind === 'cave_deep_water',
            flowX: tile.flowX,
            flowY: tile.flowY,
            variant: tile.variant,
          });
        }
      }
    }

    const baked = { canvas: c, waterTiles };
    cache.set(chunk.key, baked);
    if (cache.size > 96) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    return baked;
  }

  private drawCanopy(tree: WorldProp, shakeX: number, shakeY: number): void {
    const ctx = this.ctx;
    const style =
      tree.kind === 'ancient_banyan'
        ? 'banyan'
        : tree.kind === 'willow'
        ? 'willow'
        : tree.kind === 'pine'
        ? 'pine'
        : tree.kind === 'bamboo'
        ? 'bamboo'
        : tree.kind === 'maple'
        ? 'maple'
        : 'oak';
    const canopy = this.atlas.canopies.get(`${style}_${tree.variant}`);
    if (!canopy) return;

    const yLift = tree.isHiddenCover && tree.solidRadius === 0 ? 0.25 : 1.35;
    const [sx, sy] = this.worldToScreen(tree.x, tree.y - yLift, shakeX, shakeY);
    const swayMult = tree.isHiddenCover ? 1.5 : style === 'pine' ? 2 : style === 'bamboo' ? 5 : 4;
    const swayX = Math.sin(this.elapsed * 0.85 + tree.swayOffset) * swayMult;
    const sizeMult = tree.isHiddenCover ? 1.12 : 0.88;
    const w = canopy.width * ZOOM * tree.scale * sizeMult;
    const h = canopy.height * ZOOM * tree.scale * sizeMult;

    // Fade canopy gently when the player walks underneath.
    // Extra-dense hidden pond cover stays fully opaque from afar so secret ponds stay truly concealed!
    const distToPlayer = Math.hypot(
      this.playerX - tree.x,
      this.playerY - (tree.y - (tree.isHiddenCover ? 0.1 : 1.0))
    );
    const revealRadius = tree.isHiddenCover ? tree.canopyRadius * 1.05 : tree.canopyRadius * 0.92;
    const playerUnder = distToPlayer < revealRadius;
    ctx.globalAlpha = tree.isHiddenCover
      ? playerUnder
        ? 0.2
        : 0.99
      : playerUnder
      ? 0.4
      : 0.94;
    ctx.drawImage(canopy, Math.floor(sx - w / 2 + swayX), Math.floor(sy - h / 2), Math.floor(w), Math.floor(h));
    ctx.globalAlpha = 1;
  }

  private drawAngler(
    wx: number,
    wy: number,
    facing: Facing,
    moving: boolean,
    outfit: number,
    label: string | null,
    phase: FishingPhase,
    bobberX: number,
    bobberY: number,
    emote: string | null,
    shakeX: number,
    shakeY: number,
    isLocal: boolean,
    onBoat = false,
    boatLevel = 0
  ): void {
    const ctx = this.ctx;
    const [sx, sy] = this.worldToScreen(wx, wy, shakeX, shakeY);
    const stepFrame = moving ? (Math.floor(this.elapsed * 7) % 2) + 1 : 0;
    const sprite = this.atlas.anglers.get(`${outfit}_${facing}_${stepFrame}`);
    const w = 20 * ZOOM * 0.92;
    const h = 24 * ZOOM * 0.92;

    // Cultivation aura ring under local player
    if (isLocal && this.rpg.cultivation.pathId) {
      const p = getCultivationPath(this.rpg.cultivation.pathId);
      if (p) {
        const pulse = 1 + Math.sin(this.elapsed * 3.2) * 0.08;
        ctx.strokeStyle = p.auraColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 6, 20 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Pixel boat beneath player (local or remote P2P peer) when sailing on the ocean!
    const drawOnBoat = onBoat && boatLevel > 0;
    if (drawOnBoat) {
      const boat = this.atlas.boats.get(boatLevel) ?? this.atlas.boats.get(1);
      if (boat) {
        const bob = Math.sin(this.elapsed * 2.8) * 2.5;
        const bw = boat.width * ZOOM * 0.92;
        const bh = boat.height * ZOOM * 0.92;
        ctx.drawImage(boat, Math.floor(sx - bw / 2), Math.floor(sy - bh + 22 + bob), Math.floor(bw), Math.floor(bh));
      }
    }

    if (sprite) {
      ctx.drawImage(sprite, Math.floor(sx - w / 2), Math.floor(sy - h + (drawOnBoat ? 2 : 14)), Math.floor(w), Math.floor(h));
    }

    // Fishing rod & taut line
    if (phase !== 'idle') {
      const rodColor = isLocal && this.rodLevel === 4 ? '#c79a4b' : isLocal && this.rodLevel === 3 ? '#3b4f58' : '#6e4d2e';
      const dir =
        facing === 'left'
          ? [-1, -0.35]
          : facing === 'right'
          ? [1, -0.35]
          : facing === 'up'
          ? [0.45, -1]
          : [0.5, 0.4];
      const rodPull = phase === 'reeling' && this.fishThrashing ? -4 : phase === 'charging' ? -this.castCharge * 10 : 0;
      const tipX = sx + dir[0] * 38;
      const tipY = sy - 16 + dir[1] * 30 + rodPull;

      ctx.strokeStyle = rodColor;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + dir[0] * 6, sy - 10);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      if (phase === 'casting' || phase === 'waiting' || phase === 'bite' || phase === 'reeling' || phase === 'rod_clash') {
        const [bx, by] = this.worldToScreen(bobberX, bobberY, shakeX, shakeY);
        const bobDip =
          phase === 'bite'
            ? Math.sin(this.elapsed * 26) * 6 + 4
            : phase === 'reeling' || phase === 'rod_clash'
            ? Math.sin(this.elapsed * (phase === 'rod_clash' ? 28 : 18)) * 3
            : Math.sin(this.elapsed * 3) * 2;
        const castArc = phase === 'casting' ? Math.sin(this.castAnimT * Math.PI) * 64 : 0;

        ctx.strokeStyle =
          phase === 'rod_clash'
            ? '#ffe066'
            : phase === 'reeling' && this.reelTension > 0.72
            ? '#ff8a73'
            : 'rgba(244, 248, 244, 0.85)';
        ctx.lineWidth = phase === 'rod_clash' ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        const midX = (tipX + bx) / 2;
        const midY = (tipY + by) / 2 + (phase === 'reeling' || phase === 'rod_clash' ? 0 : 12) - castArc * 0.6;
        ctx.quadraticCurveTo(midX, midY, bx, by + bobDip - castArc);
        ctx.stroke();

        // Electric lightning arc sparks along high-tension tug-of-war clash lines!
        if (phase === 'rod_clash' && (this.activeClashState?.tension ?? 0.65) > 0.62) {
          ctx.strokeStyle = 'rgba(255, 252, 180, 0.9)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          const steps = 6;
          for (let s = 1; s < steps; s++) {
            const frac = s / steps;
            const lx = tipX + (bx - tipX) * frac + (Math.random() - 0.5) * 14;
            const ly = tipY + (by + bobDip - tipY) * frac + (Math.random() - 0.5) * 14;
            ctx.lineTo(lx, ly);
          }
          ctx.lineTo(bx, by + bobDip);
          ctx.stroke();
        }

        // Bobber cork float or glowing clash knot
        const byFinal = by + bobDip - castArc;
        if (phase === 'rod_clash') {
          const pulse = 1 + Math.sin(this.elapsed * 20) * 0.25;
          ctx.fillStyle = 'rgba(255, 224, 102, 0.35)';
          ctx.beginPath();
          ctx.arc(bx, byFinal, 13 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#241b14';
          ctx.fillRect(Math.floor(bx - 6), Math.floor(byFinal - 6), 12, 12);
          ctx.fillStyle = '#ffdf7e';
          ctx.fillRect(Math.floor(bx - 4), Math.floor(byFinal - 4), 8, 8);
        } else {
          ctx.fillStyle = '#1f241d';
          ctx.fillRect(Math.floor(bx - 5), Math.floor(byFinal - 5), 10, 10);
          ctx.fillStyle = '#d9534f';
          ctx.fillRect(Math.floor(bx - 4), Math.floor(byFinal - 4), 8, 4);
          ctx.fillStyle = '#f8f5ec';
          ctx.fillRect(Math.floor(bx - 4), Math.floor(byFinal), 8, 4);
        }
      }
    }

    if (label) {
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(24, 34, 27, 0.78)';
      ctx.fillRect(Math.floor(sx - tw / 2 - 6), Math.floor(sy - h - 10), Math.floor(tw + 12), 18);
      ctx.fillStyle = '#f4eee1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, sy - h - 1);
    }

    if (emote) {
      ctx.font = '600 12px "Be Vietnam Pro", sans-serif';
      const tw = ctx.measureText(emote).width;
      ctx.fillStyle = '#f4eee1';
      ctx.strokeStyle = '#3c2f23';
      ctx.lineWidth = 2;
      const ex = sx - tw / 2 - 8;
      const ey = sy - h - 34;
      ctx.fillRect(Math.floor(ex), Math.floor(ey), Math.floor(tw + 16), 22);
      ctx.strokeRect(Math.floor(ex), Math.floor(ey), Math.floor(tw + 16), 22);
      ctx.fillStyle = '#21261e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emote, sx, ey + 11);
    }
  }

  private drawFishingWorldCues(shakeX: number, shakeY: number): void {
    const ctx = this.ctx;

    if (this.fishingPhase === 'charging') {
      const [sx, sy] = this.worldToScreen(this.playerX, this.playerY, shakeX, shakeY);
      const barW = 54;
      const barH = 8;
      ctx.fillStyle = '#21261e';
      ctx.fillRect(sx - barW / 2 - 2, sy - 68, barW + 4, barH + 4);
      ctx.fillStyle = '#3d4a3f';
      ctx.fillRect(sx - barW / 2, sy - 66, barW, barH);
      ctx.fillStyle = this.castCharge > 0.78 ? '#f0b84b' : '#79c484';
      ctx.fillRect(sx - barW / 2, sy - 66, barW * this.castCharge, barH);
      return;
    }

    if (this.fishingPhase === 'bite') {
      const [bx, by] = this.worldToScreen(this.bobberX, this.bobberY, shakeX, shakeY);
      const hop = Math.abs(Math.sin(this.elapsed * 18)) * 8;
      ctx.fillStyle = '#241b14';
      ctx.fillRect(bx - 12, by - 48 - hop, 24, 24);
      ctx.fillStyle = '#f2c15b';
      ctx.fillRect(bx - 10, by - 46 - hop, 20, 20);
      ctx.fillStyle = '#241b14';
      ctx.font = '800 16px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', bx, by - 35 - hop);
    }
  }

  private drawAtmosphere(): void {
    const ctx = this.ctx;
    if (this.worldLayer === 'cave') {
      // Cozy subterranean cavern vignette + warm soft lantern halo around the player
      const [px, py] = this.worldToScreen(this.playerX, this.playerY, 0, 0);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.lanternGlowCanvas, Math.floor(px - 110), Math.floor(py - 110), 220, 220);
      ctx.globalAlpha = 1;

      const rad = ctx.createRadialGradient(px, py, Math.min(this.viewW, this.viewH) * 0.16, px, py, Math.max(this.viewW, this.viewH) * 0.68);
      rad.addColorStop(0, 'rgba(12, 16, 28, 0)');
      rad.addColorStop(1, 'rgba(8, 10, 20, 0.58)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      return;
    }

    // Soft sunbeams in morning/afternoon
    if (this.timeOfDay > 0.14 && this.timeOfDay < 0.68) {
      const grad = ctx.createLinearGradient(0, 0, this.viewW * 0.55, this.viewH * 0.75);
      grad.addColorStop(0, 'rgba(255, 242, 198, 0.14)');
      grad.addColorStop(1, 'rgba(255, 242, 198, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // Gentle dusk/dawn warm amber or cool twilight overlay
    if (this.timeOfDay >= 0.58 && this.timeOfDay < 0.76) {
      const a = Math.sin(((this.timeOfDay - 0.58) / 0.18) * Math.PI) * 0.18;
      ctx.fillStyle = `rgba(196, 112, 54, ${a.toFixed(3)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    } else if (this.timeOfDay >= 0.76 || this.timeOfDay < 0.12) {
      ctx.fillStyle = 'rgba(18, 32, 46, 0.28)';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }
}
