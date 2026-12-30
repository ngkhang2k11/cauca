import Peer, { type DataConnection, type PeerJSOption } from 'peerjs';
import { sanitizeSeed } from '../game/rng';
import type { Facing, FishingPhase, P2PStatusInfo, P2PTradeOffer, RemotePeerState, WorldLayer } from '../game/types';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_ID_PREFIX = 'suoilang-p2p-';
const JOIN_TIMEOUT_MS = 18000;
const CREATE_MAX_RETRIES = 5;

function makeRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)] ?? 'A';
  }
  return code;
}

function makePeerId(roomId: string): string {
  return `${PEER_ID_PREFIX}${roomId}`;
}

export type PeerPacketType =
  | 'state'
  | 'catch'
  | 'wave'
  | 'clash_invite'
  | 'clash_accept'
  | 'clash_decline'
  | 'clash_start'
  | 'clash_state'
  | 'clash_pull'
  | 'clash_skill'
  | 'clash_end'
  | 'trade_offer'
  | 'trade_lock'
  | 'trade_confirm'
  | 'trade_cancel';

export interface PeerSyncPacket {
  type: PeerPacketType;
  seq?: number;
  ts?: number;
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
  name: string;
  colorVariant: number;
  catchName?: string;
  // Tug-of-war clash payload
  clashId?: string;
  knotX?: number;
  knotY?: number;
  /** Progress from host perspective: -1 = host wins, +1 = guest wins */
  clashProgress?: number;
  clashTension?: number;
  stakeStones?: number;
  skillName?: string;
  skillColor?: string;
  winnerRole?: 'host' | 'guest' | 'draw';
  clashReason?: string;
  // P2P direct trade payload
  tradeOffer?: P2PTradeOffer;
  tradeLocked?: boolean;
}

interface InternalControlPacket {
  __ctrl: 'hello' | 'welcome' | 'welcome_ack' | 'room_full' | 'goodbye' | 'ping' | 'pong';
  worldSeed?: string;
  name?: string;
  ts?: number;
}

export interface P2PCallbacks {
  onStatus: (status: P2PStatusInfo) => void;
  onPeerPacket: (peerId: string, packet: PeerSyncPacket) => void;
  onPeerLeft: (peerId: string) => void;
  onWorldSeedSync: (seed: string) => void;
}

const iceServers: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
];

if (import.meta.env.VITE_TURN_URL) {
  iceServers.push({
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USERNAME || undefined,
    credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
  });
}

function buildPeerOptions(): PeerJSOption {
  const options: PeerJSOption = {
    config: { iceServers },
    debug: 0,
  };
  const customHost = import.meta.env.VITE_PEERJS_HOST;
  if (customHost) {
    options.host = String(customHost);
    options.port = import.meta.env.VITE_PEERJS_PORT ? Number(import.meta.env.VITE_PEERJS_PORT) : 443;
    options.path = import.meta.env.VITE_PEERJS_PATH ? String(import.meta.env.VITE_PEERJS_PATH) : '/';
    options.secure = import.meta.env.VITE_PEERJS_SECURE !== 'false';
  }
  return options;
}

function isControlPacket(data: unknown): data is InternalControlPacket {
  return typeof data === 'object' && data !== null && '__ctrl' in data;
}

export class P2PSessionManager {
  private callbacks: P2PCallbacks;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private roomId: string | null = null;
  private role: 'host' | 'guest' | null = null;
  private remotePeerId: string | null = null;
  private peerName: string | null = null;
  private localName = 'Người câu';
  private worldSeed = 'SUOI-7K4M';
  private seqCounter = 0;
  private hostConnectedNotified = false;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastPongAt = 0;
  private unloadHandler: () => void;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
    this.unloadHandler = () => {
      try {
        this.sendControl({ __ctrl: 'goodbye' });
        this.destroyPeer();
      } catch {
        // noop
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.unloadHandler);
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.unloadHandler);
    }
    void this.leaveRoom();
  }

  public getRole(): 'host' | 'guest' | null {
    return this.role;
  }

  private emitStatus(status: Partial<P2PStatusInfo> & { mode: P2PStatusInfo['mode']; message: string }): void {
    this.callbacks.onStatus({
      roomId: this.roomId,
      role: this.role,
      peerName: this.peerName,
      ...status,
    });
  }

  private sendControl(pkt: InternalControlPacket): void {
    if (!this.conn || !this.conn.open) return;
    try {
      this.conn.send(pkt);
    } catch {
      // ignore transient error
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastPongAt = Date.now();
    this.heartbeatTimer = setInterval(() => {
      if (!this.conn?.open) return;
      this.sendControl({ __ctrl: 'ping', ts: Date.now() });
      if (Date.now() - this.lastPongAt > 18000 && this.remotePeerId) {
        this.handleRemoteDisconnected('Mất tín hiệu P2P (quá thời gian phản hồi).');
      }
    }, 5000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handleRemoteDisconnected(reason: string): void {
    const oldRemote = this.remotePeerId;
    this.stopHeartbeat();
    this.closeDataConnection();
    this.remotePeerId = null;
    this.peerName = null;
    this.hostConnectedNotified = false;
    if (oldRemote) {
      this.callbacks.onPeerLeft(oldRemote);
    }
    if (this.role === 'host' && this.peer && !this.peer.destroyed) {
      this.emitStatus({
        mode: 'waiting',
        peerName: null,
        message: `${reason} Phòng ${this.roomId} vẫn mở, đang chờ bạn câu vào lại.`,
      });
    } else if (this.roomId) {
      this.emitStatus({
        mode: 'error',
        peerName: null,
        message: reason,
      });
    }
  }

  private notifyHostConnected(peerId: string, name?: string): void {
    if (name) {
      this.peerName = String(name).slice(0, 24);
    }
    this.remotePeerId = peerId;
    if (!this.hostConnectedNotified) {
      this.hostConnectedNotified = true;
      this.seqCounter = 0;
    }
    this.startHeartbeat();
    this.sendControl({
      __ctrl: 'welcome',
      worldSeed: this.worldSeed,
      name: this.localName,
    });
    this.emitStatus({
      mode: 'connected',
      peerName: this.peerName ?? 'Bạn câu',
      message: `Đang câu chung P2P trực tiếp cùng ${this.peerName ?? 'bạn câu'}.`,
    });
  }

  private bindConnection(
    conn: DataConnection,
    onWelcome?: (seed: string, hostName: string) => void,
    onRoomFull?: () => void
  ): void {
    if (this.conn && this.conn !== conn) {
      this.closeDataConnection();
    }
    this.conn = conn;

    conn.on('open', () => {
      this.lastPongAt = Date.now();
      this.remotePeerId = conn.peer;
      const meta = (conn.metadata ?? {}) as { name?: string };
      if (meta.name) {
        this.peerName = String(meta.name).slice(0, 24);
      }

      if (this.role === 'host') {
        this.notifyHostConnected(conn.peer, meta.name);
      } else {
        this.seqCounter = 0;
        this.sendControl({ __ctrl: 'hello', name: this.localName });
        this.startHeartbeat();
      }
    });

    conn.on('data', (raw) => {
      this.lastPongAt = Date.now();
      if (isControlPacket(raw)) {
        if (raw.__ctrl === 'ping') {
          this.sendControl({ __ctrl: 'pong', ts: raw.ts });
        } else if (raw.__ctrl === 'pong') {
          // already updated lastPongAt
        } else if (raw.__ctrl === 'hello' && this.role === 'host') {
          // Bilateral guarantee: if host open raced, hello forces connected + welcome
          this.notifyHostConnected(conn.peer, raw.name);
        } else if (raw.__ctrl === 'welcome_ack' && this.role === 'host') {
          if (raw.name) this.peerName = String(raw.name).slice(0, 24);
          this.emitStatus({
            mode: 'connected',
            peerName: this.peerName ?? 'Bạn câu',
            message: `Đang câu chung P2P trực tiếp cùng ${this.peerName ?? 'bạn câu'}.`,
          });
        } else if (raw.__ctrl === 'welcome' && this.role === 'guest') {
          const seed = sanitizeSeed(raw.worldSeed ?? '');
          const hostName = String(raw.name ?? 'Chủ phòng').slice(0, 24);
          this.peerName = hostName;
          this.worldSeed = seed;
          this.seqCounter = 0;
          this.sendControl({ __ctrl: 'welcome_ack', name: this.localName });
          this.callbacks.onWorldSeedSync(seed);
          this.emitStatus({
            mode: 'connected',
            peerName: hostName,
            message: `Đã nối P2P với ${hostName} (Seed ${seed}).`,
          });
          onWelcome?.(seed, hostName);
        } else if (raw.__ctrl === 'room_full' && this.role === 'guest') {
          onRoomFull?.();
        } else if (raw.__ctrl === 'goodbye') {
          this.handleRemoteDisconnected('Bạn câu đã rời phòng.');
        }
        return;
      }

      try {
        const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as PeerSyncPacket;
        if (this.remotePeerId && parsed && typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          this.callbacks.onPeerPacket(this.remotePeerId, parsed);
        }
      } catch {
        // ignore malformed packet
      }
    });

    conn.on('close', () => {
      if (conn === this.conn) {
        this.handleRemoteDisconnected('Kết nối P2P đã đóng.');
      }
    });

    conn.on('error', () => {
      if (conn === this.conn && !conn.open) {
        this.handleRemoteDisconnected('Kết nối P2P bị gián đoạn.');
      }
    });
  }

  public async createRoom(worldSeed: string, playerName: string): Promise<string | null> {
    await this.leaveRoom();
    const safeSeed = sanitizeSeed(worldSeed);
    const safeName = playerName.trim().slice(0, 24) || 'Chủ phòng';
    this.worldSeed = safeSeed;
    this.localName = safeName;
    this.role = 'host';
    this.seqCounter = 0;
    this.hostConnectedNotified = false;

    this.emitStatus({ mode: 'creating', message: 'Đang mở phòng P2P (không cần Firebase)...' });

    for (let attempt = 0; attempt < CREATE_MAX_RETRIES; attempt++) {
      const roomId = makeRoomCode();
      const created = await new Promise<boolean>((resolve) => {
        const peer = new Peer(makePeerId(roomId), buildPeerOptions());
        let settled = false;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        peer.on('open', () => {
          this.peer = peer;
          this.roomId = roomId;
          this.emitStatus({
            mode: 'waiting',
            message: `Mã phòng ${roomId} đã sẵn sàng. Gửi mã cho bạn bè vào cùng (kết nối thẳng WebRTC).`,
          });

          peer.on('connection', (incoming) => {
            if (this.conn?.open && this.remotePeerId && this.remotePeerId !== incoming.peer) {
              incoming.on('open', () => {
                try {
                  incoming.send({ __ctrl: 'room_full' } satisfies InternalControlPacket);
                } catch {
                  // noop
                }
                setTimeout(() => {
                  try {
                    incoming.close();
                  } catch {
                    // noop
                  }
                }, 150);
              });
              return;
            }
            this.remotePeerId = incoming.peer;
            const meta = (incoming.metadata ?? {}) as { name?: string };
            if (meta.name) {
              this.peerName = String(meta.name).slice(0, 24);
            }
            this.emitStatus({
              mode: 'connecting',
              peerName: this.peerName ?? 'Bạn câu',
              message: `${this.peerName ?? 'Bạn câu'} đang nối thẳng vào phòng ${roomId}...`,
            });
            this.bindConnection(incoming);
          });

          peer.on('disconnected', () => {
            // Only reconnect signaling socket; never kill an active direct P2P DataChannel
            if (!peer.destroyed) {
              try {
                peer.reconnect();
              } catch {
                // ignore
              }
            }
          });

          finish(true);
        });

        // Single unified error listener: retries on unavailable-id, never destroys a live peer after startup!
        peer.on('error', (err) => {
          if (!settled) {
            if (err.type === 'unavailable-id') {
              try {
                peer.destroy();
              } catch {
                // noop
              }
              finish(false);
              return;
            }
            try {
              peer.destroy();
            } catch {
              // noop
            }
            this.roomId = null;
            this.role = null;
            this.emitStatus({
              mode: 'error',
              roomId: null,
              role: null,
              message: 'Không kết nối được máy chủ bắt tay P2P công cộng. Thử lại sau vài giây.',
            });
            finish(false);
            return;
          }

          // After startup: ignore signaling blips if DataChannel is already live
          if (this.conn?.open) return;
          if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
            this.emitStatus({
              mode: 'waiting',
              message: 'Tín hiệu phòng P2P hơi chập chờn, đang tự giữ kết nối...',
            });
          }
        });
      });

      if (created) {
        return this.roomId;
      }
      if (!this.role) {
        return null;
      }
    }

    this.roomId = null;
    this.role = null;
    this.emitStatus({
      mode: 'error',
      roomId: null,
      role: null,
      message: 'Không tìm được mã phòng trống. Hãy thử bấm Tạo phòng lần nữa.',
    });
    return null;
  }

  public async joinRoom(rawCode: string, playerName: string): Promise<string | null> {
    const roomId = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (roomId.length < 4) {
      this.emitStatus({ mode: 'error', message: 'Mã phòng gồm 4 ký tự chữ hoặc số.' });
      return null;
    }

    await this.leaveRoom();
    const safeName = playerName.trim().slice(0, 24) || 'Bạn câu';
    this.localName = safeName;
    this.roomId = roomId;
    this.role = 'guest';
    this.seqCounter = 0;

    this.emitStatus({ mode: 'joining', message: `Đang kết nối tới phòng ${roomId}...` });

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const done = (seed: string | null) => {
        if (settled) return;
        settled = true;
        if (this.joinTimer !== null) {
          clearTimeout(this.joinTimer);
          this.joinTimer = null;
        }
        resolve(seed);
      };

      this.joinTimer = setTimeout(() => {
        this.destroyPeer();
        this.roomId = null;
        this.role = null;
        this.emitStatus({
          mode: 'error',
          roomId: null,
          role: null,
          message: `Quá thời gian kết nối tới phòng ${roomId}. Kiểm tra mã phòng hoặc chủ phòng đã đóng phòng.`,
        });
        done(null);
      }, JOIN_TIMEOUT_MS);

      const peer = new Peer(buildPeerOptions());
      this.peer = peer;

      peer.on('open', () => {
        const targetId = makePeerId(roomId);
        // Single reliable WebRTC DataConnection avoids dual-offer races and host getting stuck
        const conn = peer.connect(targetId, {
          label: 'fishing-p2p',
          reliable: true,
          serialization: 'json',
          metadata: { name: safeName, role: 'guest' },
        });

        this.bindConnection(
          conn,
          (seed) => done(seed),
          () => {
            this.destroyPeer();
            this.roomId = null;
            this.role = null;
            this.emitStatus({
              mode: 'error',
              roomId: null,
              role: null,
              message: `Phòng ${roomId} đã đủ 2 người câu.`,
            });
            done(null);
          }
        );

        this.emitStatus({
          mode: 'connecting',
          message: `Đã thấy phòng ${roomId}. Đang bắt tay WebRTC...`,
        });
      });

      peer.on('error', (err) => {
        if (settled) return;
        let msg = `Không kết nối được phòng ${roomId}.`;
        if (err.type === 'peer-unavailable') {
          msg = `Không tìm thấy phòng ${roomId} (có thể chủ phòng đã đóng hoặc nhập sai mã).`;
        } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
          msg = 'Lỗi mạng khi bắt tay P2P. Hãy kiểm tra kết nối internet và thử lại.';
        }
        this.destroyPeer();
        this.roomId = null;
        this.role = null;
        this.emitStatus({
          mode: 'error',
          roomId: null,
          role: null,
          message: msg,
        });
        done(null);
      });
    });
  }

  public sendPacket(packet: PeerSyncPacket): void {
    const conn = this.conn;
    if (!conn || !conn.open) return;
    const isState = packet.type === 'state';
    // Drop queued motion packets so latency never piles up over the reliable channel
    if (isState && conn.dataChannel && conn.dataChannel.bufferedAmount > 8192) {
      return;
    }
    const seq = ++this.seqCounter;
    const payload: PeerSyncPacket = { ...packet, seq, ts: Date.now() };
    try {
      conn.send(payload);
    } catch {
      // ignore transient send error
    }
  }

  public async leaveRoom(): Promise<void> {
    if (this.joinTimer !== null) {
      clearTimeout(this.joinTimer);
      this.joinTimer = null;
    }
    this.stopHeartbeat();
    const oldRemote = this.remotePeerId;

    this.sendControl({ __ctrl: 'goodbye' });
    this.destroyPeer();

    this.roomId = null;
    this.role = null;
    this.remotePeerId = null;
    this.peerName = null;
    this.hostConnectedNotified = false;

    if (oldRemote) {
      this.callbacks.onPeerLeft(oldRemote);
    }

    this.emitStatus({
      mode: 'offline',
      roomId: null,
      role: null,
      peerName: null,
      message: 'Đang chơi một mình.',
    });
  }

  private closeDataConnection(): void {
    if (!this.conn) return;
    this.conn.removeAllListeners();
    try {
      this.conn.close();
    } catch {
      // noop
    }
    this.conn = null;
  }

  private destroyPeer(): void {
    this.closeDataConnection();
    if (this.peer) {
      this.peer.removeAllListeners();
      try {
        this.peer.destroy();
      } catch {
        // noop
      }
      this.peer = null;
    }
  }
}

export function packetToRemotePeer(id: string, p: PeerSyncPacket): RemotePeerState {
  return {
    id,
    name: String(p.name ?? 'Bạn câu').slice(0, 24),
    x: p.x,
    y: p.y,
    vx: p.vx ?? 0,
    vy: p.vy ?? 0,
    facing: p.facing,
    moving: p.moving,
    fishingPhase: p.fishingPhase,
    bobberX: p.bobberX,
    bobberY: p.bobberY,
    worldLayer: p.worldLayer,
    onBoat: p.onBoat,
    boatLevel: p.boatLevel,
    rodLevel: p.rodLevel,
    power: p.power,
    reeling: p.reeling,
    pullForce: p.pullForce,
    seq: p.seq,
    ts: p.ts,
    colorVariant: p.colorVariant,
    lastCatchName: p.type === 'catch' ? p.catchName : undefined,
    lastCatchAt: p.type === 'catch' ? Date.now() : undefined,
    emote: p.type === 'wave' ? 'Xin chào!' : undefined,
    emoteAt: p.type === 'wave' ? Date.now() : undefined,
    updatedAt: Date.now(),
  };
}
