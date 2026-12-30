import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sanitizeSeed } from '../game/rng';
import { chunkIceCandidates, parseIcePayload } from '../game/syncHelpers';
import type { Facing, FishingPhase, P2PStatusInfo, P2PTradeOffer, RemotePeerState, WorldLayer } from '../game/types';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)] ?? 'A';
  }
  return code;
}

function makeSignalId(): string {
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers,
};

function isReliablePacket(type: PeerPacketType): boolean {
  return type !== 'state';
}

export class P2PSessionManager {
  private callbacks: P2PCallbacks;
  private roomId: string | null = null;
  private role: 'host' | 'guest' | null = null;
  private remoteUid: string | null = null;
  private peerName: string | null = null;
  private pc: RTCPeerConnection | null = null;
  private dcState: RTCDataChannel | null = null;
  private dcEvents: RTCDataChannel | null = null;
  private unsubRoom: (() => void) | null = null;
  private unsubSignals: (() => void) | null = null;
  private seenSignalIds = new Set<string>();
  private pendingIce: RTCIceCandidateInit[] = [];
  private outgoingIceBatch: RTCIceCandidateInit[] = [];
  private iceBatchTimer: ReturnType<typeof setTimeout> | null = null;
  private offerSent = false;
  private seqCounter = 0;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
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

  private async sendSignal(targetUid: string, kind: 'offer' | 'answer' | 'ice', payload: string): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid || !this.roomId) return;
    if (payload.length > 11900) return;
    const signalId = makeSignalId();
    const path = `rooms/${this.roomId}/signals/${signalId}`;
    try {
      await setDoc(doc(db, 'rooms', this.roomId, 'signals', signalId), {
        roomId: this.roomId,
        senderUid: uid,
        targetUid,
        kind,
        payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  private setupPeerConnection(remoteUid: string, isInitiator: boolean): void {
    this.cleanupWebRTC();
    this.remoteUid = remoteUid;
    this.pendingIce = [];
    this.seqCounter = 0;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && this.remoteUid) {
        this.outgoingIceBatch.push(event.candidate.toJSON());
        if (this.iceBatchTimer === null) {
          this.iceBatchTimer = setTimeout(() => this.flushOutgoingIce(), 700);
        }
      } else if (!event.candidate) {
        this.flushOutgoingIce();
      }
    };

    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') {
        this.flushOutgoingIce();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.emitStatus({
          mode: 'connected',
          message: `Đã kết nối P2P với ${this.peerName ?? 'bạn câu'}.`,
        });
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        if (this.remoteUid) {
          this.callbacks.onPeerLeft(this.remoteUid);
        }
        this.emitStatus({
          mode: this.role === 'host' ? 'waiting' : 'error',
          message:
            this.role === 'host'
              ? 'Kết nối P2P tạm gián đoạn, đang chờ bạn quay lại.'
              : 'Mất kết nối P2P tới chủ phòng.',
        });
      }
    };

    const bindChannel = (channel: RTCDataChannel) => {
      const isEvents = channel.label === 'fishing-events';
      if (isEvents) {
        this.dcEvents = channel;
      } else {
        this.dcState = channel;
      }

      channel.onopen = () => {
        // Detach Firestore signal listener once direct WebRTC DataChannel is live (0 ongoing Firestore ops).
        if (this.unsubSignals) {
          this.unsubSignals();
          this.unsubSignals = null;
        }
        this.emitStatus({
          mode: 'connected',
          message: `Đang câu chung P2P cùng ${this.peerName ?? 'bạn câu'}.`,
        });
      };

      channel.onclose = () => {
        if (this.dcState?.readyState !== 'open' && this.dcEvents?.readyState !== 'open') {
          if (this.remoteUid) {
            this.callbacks.onPeerLeft(this.remoteUid);
          }
        }
      };

      channel.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as PeerSyncPacket;
          if (this.remoteUid && parsed && typeof parsed.x === 'number' && typeof parsed.y === 'number') {
            this.callbacks.onPeerPacket(this.remoteUid, parsed);
          }
        } catch {
          // ignore malformed packet
        }
      };
    };

    if (isInitiator) {
      // Fast unordered channel for continuous motion & bobber sync (no head-of-line blocking!)
      const fast = pc.createDataChannel('fishing-sync', { ordered: false, maxRetransmits: 0 });
      bindChannel(fast);
      // Reliable ordered channel for catches, waves, clash invites & authoritative tug-of-war events
      const reliable = pc.createDataChannel('fishing-events', { ordered: true });
      bindChannel(reliable);
    } else {
      pc.ondatachannel = (event) => bindChannel(event.channel);
    }
  }

  private flushOutgoingIce(): void {
    if (this.iceBatchTimer !== null) {
      clearTimeout(this.iceBatchTimer);
      this.iceBatchTimer = null;
    }
    if (!this.remoteUid || this.outgoingIceBatch.length === 0) return;
    const batch = this.outgoingIceBatch.splice(0, this.outgoingIceBatch.length);
    const payloads = chunkIceCandidates(batch);
    for (const payload of payloads) {
      void this.sendSignal(this.remoteUid, 'ice', payload);
    }
  }

  private async flushPendingIce(): Promise<void> {
    if (!this.pc || !this.pc.remoteDescription) return;
    while (this.pendingIce.length > 0) {
      const cand = this.pendingIce.shift();
      if (!cand) continue;
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  private subscribeSignals(): void {
    const uid = auth.currentUser?.uid;
    if (!uid || !this.roomId) return;
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }

    const path = `rooms/${this.roomId}/signals`;
    const q = query(collection(db, path), where('targetUid', '==', uid), limit(20));
    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const id = change.doc.id;
          if (this.seenSignalIds.has(id)) continue;
          this.seenSignalIds.add(id);

          const data = change.doc.data();
          const kind = String(data.kind ?? '');
          const senderUid = String(data.senderUid ?? '');
          const payload = String(data.payload ?? '');
          if (!senderUid || !payload) continue;

          void this.handleIncomingSignal(senderUid, kind, payload, id);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  }

  private async handleIncomingSignal(
    senderUid: string,
    kind: string,
    payload: string,
    _signalId: string
  ): Promise<void> {
    try {
      if (kind === 'offer') {
        if (this.role !== 'guest') return;
        if (!this.pc) this.setupPeerConnection(senderUid, false);
        const pc = this.pc;
        if (!pc) return;
        const offer = JSON.parse(payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await this.flushPendingIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(senderUid, 'answer', JSON.stringify(answer));
      } else if (kind === 'answer') {
        if (this.role !== 'host' || !this.pc) return;
        const answer = JSON.parse(payload) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
        await this.flushPendingIce();
      } else if (kind === 'ice') {
        const candidates = parseIcePayload(payload) as RTCIceCandidateInit[];
        for (const cand of candidates) {
          if (!cand || typeof cand !== 'object') continue;
          if (this.pc && this.pc.remoteDescription) {
            try {
              await this.pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore stale ICE
            }
          } else {
            this.pendingIce.push(cand);
          }
        }
      }
    } catch {
      this.emitStatus({
        mode: 'error',
        message: 'Không hoàn tất bắt tay WebRTC. Hãy thử tạo/vào lại phòng.',
      });
    }
  }

  public async createRoom(worldSeed: string, playerName: string): Promise<string | null> {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      this.emitStatus({
        mode: 'error',
        message: 'Vui lòng bấm Chơi bằng thiết bị (hoặc Đăng nhập Google) trước khi tạo phòng P2P.',
      });
      return null;
    }

    await this.leaveRoom();
    const roomId = makeRoomCode();
    const safeSeed = sanitizeSeed(worldSeed);
    const safeName = playerName.trim().slice(0, 24) || 'Chủ phòng';
    this.roomId = roomId;
    this.role = 'host';
    this.offerSent = false;
    this.seenSignalIds.clear();

    this.emitStatus({ mode: 'creating', message: `Đang mở phòng ${roomId}...` });

    const roomPath = `rooms/${roomId}`;
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        roomId,
        hostUid: uid,
        hostName: safeName,
        guestUid: '',
        guestName: '',
        worldSeed: safeSeed,
        status: 'waiting',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      this.roomId = null;
      this.role = null;
      this.emitStatus({ mode: 'offline', roomId: null, role: null, message: 'Không thể tạo phòng P2P.' });
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }

    this.subscribeSignals();
    this.emitStatus({
      mode: 'waiting',
      message: `Mã phòng ${roomId} đã sẵn sàng. Gửi mã cho bạn bè vào cùng.`,
    });

    this.unsubRoom = onSnapshot(
      doc(db, 'rooms', roomId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const guestUid = String(data.guestUid ?? '');
        const guestName = String(data.guestName ?? '');
        if (guestUid && guestUid !== uid && !this.offerSent) {
          this.offerSent = true;
          this.peerName = guestName || 'Bạn câu';
          this.emitStatus({
            mode: 'connecting',
            message: `${this.peerName} đã vào phòng. Đang nối WebRTC...`,
          });
          this.setupPeerConnection(guestUid, true);
          void (async () => {
            if (!this.pc) return;
            const offer = await this.pc.createOffer();
            await this.pc.setLocalDescription(offer);
            await this.sendSignal(guestUid, 'offer', JSON.stringify(offer));
          })();
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, roomPath);
      }
    );

    return roomId;
  }

  public async joinRoom(rawCode: string, playerName: string): Promise<string | null> {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      this.emitStatus({
        mode: 'error',
        message: 'Vui lòng bấm Chơi bằng thiết bị (hoặc Đăng nhập Google) trước khi vào phòng P2P.',
      });
      return null;
    }

    const roomId = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (roomId.length < 4) {
      this.emitStatus({ mode: 'error', message: 'Mã phòng gồm 4 ký tự chữ hoặc số.' });
      return null;
    }

    await this.leaveRoom();
    this.roomId = roomId;
    this.role = 'guest';
    this.seenSignalIds.clear();
    this.emitStatus({ mode: 'joining', message: `Đang tìm phòng ${roomId}...` });

    const roomRef = doc(db, 'rooms', roomId);
    const roomPath = `rooms/${roomId}`;
    try {
      const snap = await getDoc(roomRef);
      if (!snap.exists()) {
        this.emitStatus({ mode: 'error', message: `Không tìm thấy phòng ${roomId}.` });
        this.roomId = null;
        this.role = null;
        return null;
      }
      const data = snap.data();
      const hostUid = String(data.hostUid ?? '');
      const hostName = String(data.hostName ?? 'Chủ phòng');
      const seed = sanitizeSeed(String(data.worldSeed ?? ''));
      const status = String(data.status ?? '');
      const existingGuest = String(data.guestUid ?? '');

      if (status === 'closed') {
        this.emitStatus({ mode: 'error', message: 'Phòng này đã đóng.' });
        this.roomId = null;
        this.role = null;
        return null;
      }
      if (existingGuest && existingGuest !== uid) {
        this.emitStatus({ mode: 'error', message: 'Phòng đã đủ 2 người câu.' });
        this.roomId = null;
        this.role = null;
        return null;
      }

      this.peerName = hostName;
      this.callbacks.onWorldSeedSync(seed);
      this.subscribeSignals();

      if (hostUid && hostUid !== uid) {
        this.setupPeerConnection(hostUid, false);
        await updateDoc(roomRef, {
          guestUid: uid,
          guestName: playerName.trim().slice(0, 24) || 'Bạn câu',
          status: 'connected',
          updatedAt: serverTimestamp(),
        });
      }

      this.emitStatus({
        mode: 'connecting',
        message: `Đã vào phòng ${roomId}. Đang nối thẳng tới ${hostName}...`,
      });
      return seed;
    } catch (error) {
      this.roomId = null;
      this.role = null;
      this.emitStatus({ mode: 'offline', roomId: null, role: null, message: 'Không thể tham gia phòng P2P.' });
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  public sendPacket(packet: PeerSyncPacket): void {
    const seq = ++this.seqCounter;
    const payload = JSON.stringify({ ...packet, seq, ts: Date.now() });
    const wantReliable = isReliablePacket(packet.type);
    const primary = wantReliable ? this.dcEvents : this.dcState;
    const fallback = wantReliable ? this.dcState : this.dcEvents;

    if (primary && primary.readyState === 'open') {
      try {
        // Drop overly queued unreliable state frames so latency never accumulates
        if (!wantReliable && primary.bufferedAmount > 8192) return;
        primary.send(payload);
      } catch {
        // ignore transient send error
      }
    } else if (fallback && fallback.readyState === 'open') {
      try {
        fallback.send(payload);
      } catch {
        // ignore transient send error
      }
    }
  }

  public async leaveRoom(): Promise<void> {
    const oldRoomId = this.roomId;
    const oldRole = this.role;
    const oldRemoteUid = this.remoteUid;

    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }
    this.cleanupWebRTC();

    this.roomId = null;
    this.role = null;
    this.remoteUid = null;
    this.peerName = null;
    this.offerSent = false;

    if (oldRemoteUid) {
      this.callbacks.onPeerLeft(oldRemoteUid);
    }

    const uid = auth.currentUser?.uid;
    if (oldRoomId && uid) {
      const roomRef = doc(db, 'rooms', oldRoomId);
      try {
        if (oldRole === 'host') {
          await updateDoc(roomRef, {
            status: 'closed',
            updatedAt: serverTimestamp(),
          });
        } else if (oldRole === 'guest') {
          await updateDoc(roomRef, {
            guestUid: '',
            guestName: '',
            status: 'waiting',
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // room may already be closed/deleted
      }
    }

    this.emitStatus({
      mode: 'offline',
      roomId: null,
      role: null,
      peerName: null,
      message: 'Đang chơi một mình.',
    });
  }

  private cleanupWebRTC(): void {
    if (this.iceBatchTimer !== null) {
      clearTimeout(this.iceBatchTimer);
      this.iceBatchTimer = null;
    }
    this.outgoingIceBatch = [];
    for (const ch of [this.dcState, this.dcEvents]) {
      if (!ch) continue;
      ch.onmessage = null;
      ch.onopen = null;
      ch.onclose = null;
      try {
        ch.close();
      } catch {
        // noop
      }
    }
    this.dcState = null;
    this.dcEvents = null;

    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.onicegatheringstatechange = null;
      this.pc.onconnectionstatechange = null;
      this.pc.ondatachannel = null;
      try {
        this.pc.close();
      } catch {
        // noop
      }
      this.pc = null;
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
