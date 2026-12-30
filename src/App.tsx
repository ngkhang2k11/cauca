import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { CityTab } from './components/CityModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { MiniMap } from './components/MiniMap';
import { MobileControls } from './components/MobileControls';
import type { SanctuaryTab } from './components/SanctuaryModal';
import { TitleScreen } from './components/TitleScreen';

const CampfireModal = lazy(() => import('./components/CampfireModal').then((m) => ({ default: m.CampfireModal })));
const CityModal = lazy(() => import('./components/CityModal').then((m) => ({ default: m.CityModal })));
const CodexModal = lazy(() => import('./components/CodexModal').then((m) => ({ default: m.CodexModal })));
const LeaderboardModal = lazy(() => import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })));
const P2PModal = lazy(() => import('./components/P2PModal').then((m) => ({ default: m.P2PModal })));
const P2PTradeModal = lazy(() => import('./components/P2PTradeModal').then((m) => ({ default: m.P2PTradeModal })));
const SanctuaryModal = lazy(() => import('./components/SanctuaryModal').then((m) => ({ default: m.SanctuaryModal })));
const SaveSlotsModal = lazy(() => import('./components/SaveSlotsModal').then((m) => ({ default: m.SaveSlotsModal })));
const TournamentModal = lazy(() => import('./components/TournamentModal').then((m) => ({ default: m.TournamentModal })));
import { deleteBookmark, loadBookmarks, saveBookmark } from './game/bookmarks';
import { createInitialRpgState } from './game/citySystems';
import { formatBigNumber } from './game/cultivation';
import { FishingWorldEngine } from './game/engine';
import { generateRandomSeed, sanitizeSeed } from './game/rng';
import type { HudSnapshot, P2PStatusInfo, SaveSlotData, SeedBookmark } from './game/types';
import { getAccountLabel, linkDeviceToGoogle, signInWithDevice, signInWithGoogle, signOutUser, subscribeAuth } from './services/firebase';
import { submitLeaderboardRecord } from './services/leaderboard';
import { P2PSessionManager } from './services/p2p';
import {
  SAVE_SLOT_IDS,
  type SaveCloudResult,
  deleteCloudSlot,
  deleteLocalSlot,
  loadCloudSlots,
  loadLocalSlots,
  saveCloudSlot,
  saveLocalSlot,
} from './services/saves';

const EMPTY_SLOTS: Record<SaveSlotData['slotId'], SaveSlotData | null> = {
  'slot-1': null,
  'slot-2': null,
  'slot-3': null,
};

const INITIAL_HUD: HudSnapshot = {
  screen: 'title',
  worldSeed: 'SUOI-7K4M',
  playerX: 6.5,
  playerY: 14.5,
  worldLayer: 'surface',
  nearPortal: null,
  biome: 'ancient_forest',
  biomeLabel: 'Rừng Cổ Thụ',
  zoneLabel: 'Bến gỗ ven hồ',
  underCanopy: false,
  coins: 0,
  rodLevel: 1,
  totalCaught: 0,
  timeOfDay: 0.28,
  fishingPhase: 'idle',
  nearWater: true,
  habitatHint: 'pond',
  castCharge: 0,
  reelProgress: 0,
  reelTension: 0,
  fishThrashing: false,
  lastCatch: null,
  toastText: null,
  caughtCounts: {},
  bestWeights: {},
  muted: false,
  rpg: createInitialRpgState(),
  playerPowerDisplay: '14',
  radFishPowerDisplay: '12',
  activeFishPowerDisplay: null,
  realmLabel: 'Luyện Khí Tầng 1',
  nextXpReq: 60,
  activeTournament: null,
  onBoat: false,
  nearBoatDock: false,
  weather: 'clear',
  weatherLabel: 'Quang Đãng',
  skillName: 'Thủy Màn Hộ Thể',
  skillCooldown: 0,
  skillMaxCooldown: 7.5,
  fishSkillCast: null,
  lastRelic: null,
  secretRealmSec: 0,
  tribulation: null,
  auctionLots: [],
  nearAiRival: null,
  activeDuel: null,
  activeRaidInfo: null,
  activeClash: null,
  isBeingDragged: false,
  nearPeer: null,
  pendingClashInvite: null,
  campfire: null,
  aiMastersSummary: [],
  activeTrade: null,
};

function FishingGameApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FishingWorldEngine | null>(null);
  const p2pRef = useRef<P2PSessionManager | null>(null);

  const [initialSeed] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const seedParam = params.get('seed');
    return seedParam ? sanitizeSeed(seedParam) : generateRandomSeed();
  });

  const [seedInput, setSeedInput] = useState(initialSeed);
  const [hud, setHud] = useState<HudSnapshot>({ ...INITIAL_HUD, worldSeed: initialSeed });
  const [user, setUser] = useState<User | null>(null);
  const [slots, setSlots] = useState<Record<SaveSlotData['slotId'], SaveSlotData | null>>(() =>
    loadLocalSlots()
  );
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<
    'none' | 'saves' | 'codex' | 'p2p' | 'city' | 'tournament' | 'sanctuary' | 'campfire' | 'leaderboard' | 'trade'
  >('none');
  const [cityTab, setCityTab] = useState<CityTab>('shop');
  const [sanctuaryTab, setSanctuaryTab] = useState<SanctuaryTab>('pond');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<SeedBookmark[]>(() => loadBookmarks(initialSeed));
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse)').matches;
  });
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const [p2pDisplayName, setP2pDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem('suoi_lang_p2p_name') ?? '';
    } catch {
      return '';
    }
  });
  const [p2pStatus, setP2pStatus] = useState<P2PStatusInfo>({
    mode: 'offline',
    roomId: null,
    role: null,
    peerName: null,
    message: 'Đang chơi một mình.',
  });

  const openPauseToggle = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    setActiveModal((prevModal) => {
      if (prevModal !== 'none') return 'none';
      return prevModal;
    });
    setHud((prev) => {
      if (prev.screen === 'playing') {
        eng.setScreen('paused');
        return { ...prev, screen: 'paused' };
      }
      if (prev.screen === 'paused') {
        eng.setScreen('playing');
        return { ...prev, screen: 'playing' };
      }
      return prev;
    });
  }, []);

  // Initialize P2P manager once
  useEffect(() => {
    let prevMode: P2PStatusInfo['mode'] = 'offline';
    const mgr = new P2PSessionManager({
      onStatus: (status) => {
        const justConnected = prevMode !== 'connected' && status.mode === 'connected';
        prevMode = status.mode;
        setP2pStatus(status);
        engineRef.current?.setP2PRole(status.mode === 'connected' ? status.role : null);
        if (justConnected && status.role === 'host') {
          engineRef.current?.startGame();
          setActiveModal((prev) => (prev === 'p2p' ? 'none' : prev));
        }
      },
      onPeerPacket: (peerId, packet) => {
        engineRef.current?.applyRemotePacket(peerId, packet);
      },
      onPeerLeft: (peerId) => {
        engineRef.current?.removeRemotePeer(peerId);
      },
      onWorldSeedSync: (seed) => {
        setSeedInput(seed);
        engineRef.current?.setSeed(seed, true);
      },
    });
    p2pRef.current = mgr;
    return () => {
      mgr.dispose();
      p2pRef.current = null;
    };
  }, []);

  // Mount Canvas engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new FishingWorldEngine(canvas, initialSeed, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onEmitPeerPacket: (packet) => p2pRef.current?.sendPacket(packet),
      onRequestPauseToggle: openPauseToggle,
      onOpenCityTab: (tab) => {
        setCityTab(tab);
        setActiveModal('city');
      },
      onOpenTournamentModal: () => setActiveModal('tournament'),
      onOpenSanctuaryTab: (tab) => {
        setSanctuaryTab(tab);
        setActiveModal('sanctuary');
      },
      onOpenCampfire: () => setActiveModal('campfire'),
      onCatchRecord: (record, seed, realmLabel, realmIndex) => {
        const u = userRef.current;
        if (!u) return;
        void submitLeaderboardRecord({
          displayName: getAccountLabel(u),
          record,
          worldSeed: seed,
          realmLabel,
          realmIndex,
        }).catch(() => {
          // Silently ignore network/quota errors to keep gameplay uninterrupted
        });
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialSeed, openPauseToggle]);

  // Subscribe to Firebase Auth & load cloud save slots on sign-in
  useEffect(() => {
    return subscribeAuth((nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const customName = (() => {
          try {
            return localStorage.getItem('suoi_lang_p2p_name')?.trim() || '';
          } catch {
            return '';
          }
        })();
        engineRef.current?.setLocalPlayerName(customName || getAccountLabel(nextUser));
        void loadCloudSlots(nextUser.uid)
          .then((cloud) => setSlots(cloud))
          .catch(() => setSlots(loadLocalSlots()));
      } else {
        engineRef.current?.setLocalPlayerName('Người câu');
        setSlots(loadLocalSlots());
      }
    });
  }, []);

  // Refresh per-seed bookmarks whenever seed changes
  useEffect(() => {
    setBookmarks(loadBookmarks(hud.worldSeed));
  }, [hud.worldSeed]);

  // Auto-open P2P Trade Modal when a peer initiates or accepts a trade
  useEffect(() => {
    if (hud.activeTrade?.active && activeModal !== 'trade') {
      setActiveModal('trade');
    } else if (!hud.activeTrade && activeModal === 'trade') {
      setActiveModal('none');
    }
  }, [hud.activeTrade, activeModal]);

  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập không thành công.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthNotice('Không thể mở đăng nhập Google. Bạn vẫn có thể vào bằng thiết bị hoặc chơi cục bộ.');
      }
    }
  };

  const handleDeviceSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithDevice();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
        setAuthNotice('Cần bật Anonymous Sign-in trong Firebase Console -> Authentication để xác thực thiết bị đám mây.');
      } else {
        setAuthNotice('Không thể xác thực thiết bị lúc này. Dữ liệu vẫn được lưu cục bộ an toàn.');
      }
    }
  };

  const handleLinkGoogle = async () => {
    setAuthNotice(null);
    try {
      const res = await linkDeviceToGoogle();
      setUser(res.user);
      engineRef.current?.setLocalPlayerName(getAccountLabel(res.user));
      setAuthNotice(
        res.linked
          ? 'Đã liên kết Google! Toàn bộ ô lưu thiết bị đã được bảo toàn vĩnh viễn.'
          : 'Đã chuyển sang tài khoản Google có sẵn và tải lại ô lưu đám mây.'
      );
      window.setTimeout(() => setAuthNotice(null), 5000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthNotice('Không thể liên kết Google lúc này. Bạn vẫn giữ nguyên tiến trình hiện tại.');
      }
    }
  };

  const handleSignOut = async () => {
    await p2pRef.current?.leaveRoom();
    await signOutUser();
    setSlots(loadLocalSlots());
  };

  const handleSeedChange = (raw: string) => {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9\-_]/g, '');
    setSeedInput(cleaned);
    if (cleaned.length >= 2) {
      engineRef.current?.setSeed(cleaned, true);
    }
  };

  const handleRandomizeSeed = () => {
    const next = generateRandomSeed();
    setSeedInput(next);
    engineRef.current?.setSeed(next, true);
  };

  const handleStart = () => {
    const clean = sanitizeSeed(seedInput);
    setSeedInput(clean);
    if (engineRef.current?.getWorldSeed() !== clean) {
      engineRef.current?.setSeed(clean, true);
    }
    engineRef.current?.startGame();
  };

  const handleSaveSlot = async (
    slotId: SaveSlotData['slotId'],
    worldName: string
  ): Promise<SaveCloudResult | undefined> => {
    const eng = engineRef.current;
    if (!eng) return undefined;
    setBusySlot(slotId);
    try {
      const payload = eng.getSavePayload(worldName);
      let saved: SaveCloudResult;
      if (user) {
        saved = await saveCloudSlot(slotId, payload);
      } else {
        saved = saveLocalSlot(slotId, payload);
      }
      setSlots((prev) => ({ ...prev, [slotId]: saved }));
      return saved;
    } finally {
      setBusySlot(null);
    }
  };

  const handleRefreshCloudSlots = async () => {
    if (!user) return;
    setBusySlot('refresh');
    try {
      const cloud = await loadCloudSlots(user.uid, true);
      setSlots(cloud);
    } finally {
      setBusySlot(null);
    }
  };

  const handleLoadSlot = (slot: SaveSlotData) => {
    setSeedInput(slot.worldSeed);
    engineRef.current?.loadSaveSlot(slot);
    engineRef.current?.startGame();
    setActiveModal('none');
  };

  const handleDeleteSlot = async (slotId: SaveSlotData['slotId']) => {
    setBusySlot(slotId);
    try {
      if (user) {
        await deleteCloudSlot(slotId);
      } else {
        deleteLocalSlot(slotId);
      }
      setSlots((prev) => ({ ...prev, [slotId]: null }));
    } finally {
      setBusySlot(null);
    }
  };

  const handleP2pNameChange = (name: string) => {
    const clean = name.slice(0, 24);
    setP2pDisplayName(clean);
    engineRef.current?.setLocalPlayerName(clean.trim() || getAccountLabel(user));
    try {
      localStorage.setItem('suoi_lang_p2p_name', clean);
    } catch {
      // ignore storage quota errors
    }
  };

  const handleCreateRoom = async () => {
    const eng = engineRef.current;
    if (!eng || !p2pRef.current) return;
    const name = p2pDisplayName.trim() || getAccountLabel(user);
    eng.setLocalPlayerName(name);
    await p2pRef.current.createRoom(eng.getWorldSeed(), name);
  };

  const handleJoinRoom = async (code: string) => {
    if (!p2pRef.current) return;
    const name = p2pDisplayName.trim() || getAccountLabel(user);
    engineRef.current?.setLocalPlayerName(name);
    const roomSeed = await p2pRef.current.joinRoom(code, name);
    if (!roomSeed) return;
    setSeedInput(roomSeed);
    engineRef.current?.setSeed(roomSeed, true);
    engineRef.current?.startGame();
    setActiveModal('none');
  };

  const handleLeaveRoom = async () => {
    await p2pRef.current?.leaveRoom();
  };

  const savedCount = SAVE_SLOT_IDS.filter((id) => slots[id] !== null).length;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#18241d]">
      {/* Isolated live Canvas2D viewport */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="pixel-canvas block h-full w-full cursor-crosshair"
        />
      </div>

      {/* Title Screen */}
      {hud.screen === 'title' && (
        <TitleScreen
          seed={seedInput}
          user={user}
          savedCount={savedCount}
          onSeedChange={handleSeedChange}
          onRandomizeSeed={handleRandomizeSeed}
          onStart={handleStart}
          onOpenSaves={() => setActiveModal('saves')}
          onOpenP2P={() => setActiveModal('p2p')}
          onSignIn={() => void handleSignIn()}
          onDeviceSignIn={() => void handleDeviceSignIn()}
          onLinkGoogle={() => void handleLinkGoogle()}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {/* Active HUD */}
      {hud.screen !== 'title' && (
        <GameHud
          hud={hud}
          p2pStatus={p2pStatus}
          showTouchControls={showTouchControls}
          miniMapSlot={
            <MiniMap
              hud={hud}
              bookmarks={bookmarks}
              sampleTerrain={engineRef.current?.sampleMiniMapTerrain}
              onPinCurrent={(label) => {
                const updated = saveBookmark({
                  id: `bm_${Date.now().toString(36)}`,
                  seed: hud.worldSeed,
                  label,
                  x: hud.playerX,
                  y: hud.playerY,
                  layer: hud.worldLayer,
                  biomeLabel: hud.biomeLabel,
                  createdAtMs: Date.now(),
                });
                setBookmarks(updated);
              }}
              onDeleteBookmark={(id) => {
                setBookmarks(deleteBookmark(hud.worldSeed, id));
              }}
            />
          }
          onOpenSaves={() => setActiveModal('saves')}
          onOpenCodex={() => setActiveModal('codex')}
          onOpenP2P={() => setActiveModal('p2p')}
          onOpenCity={() => {
            setCityTab('shop');
            setActiveModal('city');
          }}
          onOpenTournament={() => setActiveModal('tournament')}
          onOpenSanctuary={() => {
            setSanctuaryTab('pond');
            setActiveModal('sanctuary');
          }}
          onOpenCampfire={() => {
            engineRef.current?.toggleCampfire();
            setActiveModal('campfire');
          }}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onCastSkill={() => engineRef.current?.castActiveSkill()}
          onCallRaidAssist={() => engineRef.current?.callRaidAssist()}
          onStartDuelNear={() => {
            if (hud.nearAiRival) engineRef.current?.startDuelWithRival(hud.nearAiRival.id, 5);
          }}
          onStartAiClashNear={() => {
            if (hud.nearAiRival) engineRef.current?.startAiRodClash(hud.nearAiRival.id, 0);
          }}
          onClaimDuel={() => engineRef.current?.claimDuelReward()}
          onToggleBoat={() => engineRef.current?.toggleBoat()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={openPauseToggle}
          onDismissCatch={() => engineRef.current?.dismissCatch()}
          onInteractPortal={() => engineRef.current?.interactPortal()}
          onInvitePeerClash={(stake) => engineRef.current?.invitePeerToClash(stake ?? 0)}
          onOpenTradePeer={() => {
            if (engineRef.current?.openTradeWithPeer()) {
              setActiveModal('trade');
            }
          }}
          onAcceptPeerClash={() => engineRef.current?.acceptPeerClash()}
          onDeclinePeerClash={() => engineRef.current?.declinePeerClash()}
          onCancelPeerClash={() => engineRef.current?.cancelPeerClash()}
        />
      )}

      {/* Mobile Touch Controls */}
      <MobileControls
        visible={hud.screen === 'playing' && showTouchControls && activeModal === 'none'}
        fishingPhase={hud.fishingPhase}
        skillCooldown={hud.skillCooldown}
        onMoveVector={(dx, dy) => engineRef.current?.setVirtualMove(dx, dy)}
        onActionDown={() => engineRef.current?.triggerTouchActionDown()}
        onActionUp={() => engineRef.current?.triggerTouchActionUp()}
        onCastSkill={() => engineRef.current?.castActiveSkill()}
        onCampfire={() => {
          engineRef.current?.toggleCampfire();
          setActiveModal('campfire');
        }}
        onWave={() => engineRef.current?.triggerWave()}
      />

      {/* Auth notice toast */}
      {authNotice && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded border-2 border-[#7b2421] bg-[#f8e1e0] px-4 py-2 text-xs font-medium text-[#782624]">
          {authNotice}
        </div>
      )}

      {/* Pause Modal */}
      {hud.screen === 'paused' && activeModal === 'none' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tạm dừng trò chơi"
        >
          <div className="wood-panel w-full max-w-sm rounded-lg p-6 text-center">
            <h2 className="font-display text-3xl font-bold text-[#21261e]">Tạm dừng</h2>
            <p className="mt-1 font-mono text-xs text-[#594f41] tabular-nums">
              Seed: {hud.worldSeed} · {hud.totalCaught} cá · {formatBigNumber(hud.coins)} xu
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={openPauseToggle}
                className="primary-btn w-full rounded px-4 py-2.5 text-sm font-bold"
              >
                Tiếp tục câu
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('saves')}
                className="amber-btn w-full rounded px-4 py-2.5 text-sm font-semibold"
              >
                Lưu tiến trình (1–3)
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = generateRandomSeed();
                  setSeedInput(next);
                  engineRef.current?.resetToSpawnNewWorld(next);
                  engineRef.current?.startGame();
                }}
                className="hud-btn w-full rounded px-4 py-2.5 text-sm font-semibold"
              >
                Tạo thế giới mới (Random Seed)
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setScreen('title')}
                className="hud-btn w-full rounded px-4 py-2.5 text-sm font-semibold text-[#5a4636]"
              >
                Về màn hình chính
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {/* Save Slots Modal (1–3) */}
        {activeModal === 'saves' && (
          <SaveSlotsModal
            open
            onClose={() => setActiveModal('none')}
            user={user}
            slots={slots ?? EMPTY_SLOTS}
            currentSeed={hud.worldSeed}
            currentCoords={{ x: hud.playerX, y: hud.playerY }}
            currentCoins={hud.coins}
            currentCaught={hud.totalCaught}
            isPlaying={hud.screen !== 'title'}
            busySlot={busySlot}
            onSignIn={() => void handleSignIn()}
            onDeviceSignIn={() => void handleDeviceSignIn()}
            onLinkGoogle={() => void handleLinkGoogle()}
            onSaveSlot={handleSaveSlot}
            onLoadSlot={handleLoadSlot}
            onDeleteSlot={handleDeleteSlot}
            onRefreshSlots={user ? handleRefreshCloudSlots : undefined}
          />
        )}

        {/* Codex & Rod Upgrade Modal */}
        {activeModal === 'codex' && (
          <CodexModal
            open
            onClose={() => setActiveModal('none')}
            coins={hud.coins}
            rodLevel={hud.rodLevel}
            caughtCounts={hud.caughtCounts}
            bestWeights={hud.bestWeights}
            onUpgradeRod={(lvl) => engineRef.current?.upgradeRod(lvl)}
          />
        )}

        {/* P2P Room Modal */}
        {activeModal === 'p2p' && (
          <P2PModal
            open
            onClose={() => setActiveModal('none')}
            playerName={p2pDisplayName}
            namePlaceholder={user ? getAccountLabel(user) : 'Người câu'}
            onPlayerNameChange={handleP2pNameChange}
            status={p2pStatus}
            worldSeed={hud.worldSeed}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onLeaveRoom={handleLeaveRoom}
          />
        )}

        {/* City Hub Modal */}
        {activeModal === 'city' && (
          <CityModal
            open
            initialTab={cityTab}
            hud={hud}
            onClose={() => setActiveModal('none')}
            onUpgradeRod={(lvl) => engineRef.current?.upgradeRod(lvl)}
            onBuyBoat={(lvl) => engineRef.current?.buyBoat(lvl)}
            onBuyFood={(foodId) => engineRef.current?.buyFood(foodId)}
            onSellFish={(speciesId, sellAll) => engineRef.current?.sellFishFromBag(speciesId, sellAll)}
            onBuyMap={(mapId) => engineRef.current?.buyTreasureMap(mapId)}
            onActivateMap={(mapId) => engineRef.current?.activateTreasureMap(mapId)}
            onClaimQuest={(questId) => engineRef.current?.claimQuest(questId)}
            onSelectPath={(pathId) => engineRef.current?.selectCultivationPath(pathId)}
            onTravelCity={() => engineRef.current?.travelToCity()}
            onTravelSurface={() => engineRef.current?.travelToSurface()}
            onTravelOcean={() => engineRef.current?.travelToOcean()}
          />
        )}

        {/* AI Tournament Modal */}
        {activeModal === 'tournament' && (
          <TournamentModal
            open
            hud={hud}
            onClose={() => setActiveModal('none')}
            onStartTournament={(tierId) => engineRef.current?.startTournament(tierId)}
            onClaimReward={() => engineRef.current?.claimTournamentReward()}
            onCloseTournament={() => engineRef.current?.closeTournament()}
          />
        )}

        {/* Sanctuary Pond, Relics, Live Bait, Night Auction & Tribulation Modal */}
        {activeModal === 'sanctuary' && (
          <SanctuaryModal
            open
            initialTab={sanctuaryTab}
            hud={hud}
            onClose={() => setActiveModal('none')}
            onAddFishToPond={(id) => engineRef.current?.addFishToPond(id)}
            onRemoveFishFromPond={(uid) => engineRef.current?.removeFishFromPond(uid)}
            onHarvestPond={() => engineRef.current?.harvestPondStones()}
            onBreedMutants={(a, b) => engineRef.current?.breedMutants(a, b)}
            onSellMutant={(uid) => engineRef.current?.sellMutant(uid)}
            onEquipLiveBait={(id) => engineRef.current?.equipLiveBait(id)}
            onClearLiveBait={() => engineRef.current?.clearLiveBait()}
            onEnterSecretRealm={() => engineRef.current?.enterSecretRealm()}
            onSelectPet={(petId) => engineRef.current?.selectPet(petId)}
            onRefreshAuction={() => engineRef.current?.refreshAuction()}
            onBidAuction={(lotId) => engineRef.current?.placeAuctionBid(lotId)}
            onClaimAuction={(lotId) => engineRef.current?.claimAuctionLot(lotId)}
            onStartTribulation={() => engineRef.current?.startTribulation()}
            onCycleWeather={() => engineRef.current?.cycleWeatherNow()}
            onStartDuel={(rivalId, stake) => engineRef.current?.startDuelWithRival(rivalId, stake)}
          />
        )}

        {/* Outdoor Campfire Cooking Modal */}
        {activeModal === 'campfire' && (
          <CampfireModal
            open
            hud={hud}
            onClose={() => setActiveModal('none')}
            onCookFish={(speciesId) => engineRef.current?.cookFishAtCampfire(speciesId)}
            onWarmUp={() => engineRef.current?.warmUpAtCampfire()}
          />
        )}

        {/* Global Record Fish Leaderboard & Infinite AI Cultivators Modal */}
        {activeModal === 'leaderboard' && (
          <LeaderboardModal
            open
            user={user}
            hud={hud}
            onClose={() => setActiveModal('none')}
            onSignIn={() => void handleSignIn()}
            onDeviceSignIn={() => void handleDeviceSignIn()}
          />
        )}

        {/* P2P Direct Trade Modal */}
        {activeModal === 'trade' && (
          <P2PTradeModal
            open
            hud={hud}
            onClose={() => setActiveModal('none')}
            onUpdateOffer={(offer) => engineRef.current?.updateMyTradeOffer(offer)}
            onToggleLock={() => engineRef.current?.toggleTradeLock()}
            onConfirm={() => engineRef.current?.confirmTrade()}
            onCancel={() => engineRef.current?.cancelTrade()}
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FishingGameApp />
    </ErrorBoundary>
  );
}
