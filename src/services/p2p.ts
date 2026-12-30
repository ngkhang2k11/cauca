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
import type { FishingPhase, Facing, P2PStatusInfo, RemotePeerState } from '../game/types';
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

export interface PeerSyncPacket {
  type: 'state' | 'catch' | 'wave';
  x: number;
  y: number;
  facing: Facing;
  moving: boolean;
  fishingPhase: FishingPhase;
  bobberX: number;
  bobberY: number;
  name: string;
  colorVariant: number;
  catchName?: string;
}

export interface P2PCallbacks {
  onStatus: (status: P2PStatusInfo) => void;
  onPeerPacket: (peerId: string, packet: PeerSyncPacket) => void;
  onPeerLeft: (peerId: string) => void;
  onWorldSeedSync: (seed: string) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class P2PSessionManager {
  private callbacks: P2PCallbacks;
  private roomId: string | null = null;
  private role: 'host' | 'guest' | null = null;
  private remoteUid: string | null = null;
  private peerName: string | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private unsubRoom: (() => void) | null = null;
  private unsubSignals: (() => void) | null = null;
  private seenSignalIds = new Set<string>();
  private pendingIce: RTCIceCandidateInit[] = [];
  private outgoingIceBatch: RTCIceCandidateInit[] = [];
  private iceBatchTimer: ReturnType<typeof setTimeout> | null = null;
  private offerSent = false;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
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

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && this.remoteUid) {
        this.outgoingIceBatch.push(event.candidate.toJSON());
        if (this.iceBatchTimer === null) {
          this.iceBatchTimer = setTimeout(() => this.flushOutgoingIce(), 900);
        }
      } else if (!event.candidate) {
        // Gathering complete — send all buffered candidates in one minimal batch immediately.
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
      this.dc = channel;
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
        if (this.remoteUid) {
          this.callbacks.onPeerLeft(this.remoteUid);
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
      const dc = pc.createDataChannel('fishing-sync', { ordered: false, maxRetransmits: 1 });
      bindChannel(dc);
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
    signalId: string
  ): Promise<void> {
    try {
      if (kind === 'offer') {
        this.setupPeerConnection(senderUid, false);
        if (!this.pc) return;
        const desc = JSON.parse(payload) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
        await this.flushPendingIce();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await this.sendSignal(senderUid, 'answer', JSON.stringify(answer));
      } else if (kind === 'answer') {
        if (!this.pc) return;
        const desc = JSON.parse(payload) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
        await this.flushPendingIce();
      } else if (kind === 'ice') {
        const candidates = parseIcePayload(payload);
        for (const cand of candidates) {
          if (this.pc && this.pc.remoteDescription) {
            try {
              await this.pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore stale ICE candidate
            }
          } else {
            this.pendingIce.push(cand);
          }
        }
      }
      // Intentionally omit deleteDoc here to avoid paying an extra Firestore write unit per signal.
      // Listener detaches automatically once WebRTC DataChannel opens.
    } catch {
      this.emitStatus({ mode: 'error', message: 'Không thể hoàn tất bắt tay WebRTC P2P.' });
    }
  }

  public async createRoom(worldSeed: string, hostDisplayName: string): Promise<string> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Vui lòng vào bằng thiết bị hoặc đăng nhập Google trước khi mở phòng P2P.');

    await this.leaveRoom();

    const code = makeRoomCode();
    const cleanSeed = sanitizeSeed(worldSeed);
    const cleanName = (hostDisplayName || 'Người câu').trim().slice(0, 32) || 'Người câu';

    this.roomId = code;
    this.role = 'host';
    this.peerName = null;
    this.offerSent = false;
    this.emitStatus({ mode: 'creating', message: 'Đang tạo phòng P2P...' });

    const path = `rooms/${code}`;
    try {
      await setDoc(doc(db, 'rooms', code), {
        roomId: code,
        hostUid: uid,
        hostName: cleanName,
        worldSeed: cleanSeed,
        guestUid: '',
        guestName: '',
        status: 'waiting',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      this.roomId = null;
      this.role = null;
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    this.emitStatus({
      mode: 'waiting',
      message: `Mã phòng ${code} sẵn sàng. Gửi cho bạn câu để cùng vào thế giới ${cleanSeed}.`,
    });

    this.unsubRoom = onSnapshot(
      doc(db, 'rooms', code),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const guestUid = String(data.guestUid ?? '');
        const guestName = String(data.guestName ?? '');
        const status = String(data.status ?? '');

        if (status === 'connected' && guestUid && guestUid !== uid) {
          this.peerName = guestName || 'Bạn câu';
          if (!this.offerSent) {
            this.offerSent = true;
            this.emitStatus({
              mode: 'connecting',
              message: `${this.peerName} đã vào phòng, đang thiết lập kênh P2P...`,
            });
            this.setupPeerConnection(guestUid, true);
            this.subscribeSignals();
            if (this.pc) {
              void this.pc
                .createOffer()
                .then(async (offer) => {
                  await this.pc?.setLocalDescription(offer);
                  await this.sendSignal(guestUid, 'offer', JSON.stringify(offer));
                })
                .catch(() => {
                  this.emitStatus({ mode: 'error', message: 'Lỗi tạo lời mời kết nối P2P.' });
                });
            }
          }
        } else if (status === 'waiting' && this.offerSent) {
          if (this.remoteUid) this.callbacks.onPeerLeft(this.remoteUid);
          this.offerSent = false;
          this.peerName = null;
          this.cleanupWebRTC();
          this.emitStatus({
            mode: 'waiting',
            message: `Bạn câu đã rời phòng. Mã ${code} vẫn đang mở chờ người mới.`,
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );

    return code;
  }

  public async joinRoom(rawCode: string, guestDisplayName: string): Promise<string> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Vui lòng vào bằng thiết bị hoặc đăng nhập Google trước khi vào phòng P2P.');

    const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (code.length < 4) throw new Error('Mã phòng cần ít nhất 4 ký tự.');

    await this.leaveRoom();
    this.emitStatus({ mode: 'joining', roomId: code, role: 'guest', message: `Đang tìm phòng ${code}...` });

    const roomRef = doc(db, 'rooms', code);
    const path = `rooms/${code}`;
    let snap;
    try {
      snap = await getDoc(roomRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (!snap.exists()) {
      this.emitStatus({ mode: 'error', roomId: null, role: null, message: `Không tìm thấy phòng ${code}.` });
      throw new Error(`Không tìm thấy phòng ${code}.`);
    }

    const data = snap.data();
    if (data.status === 'closed') {
      throw new Error('Phòng này đã đóng.');
    }
    if (data.hostUid === uid) {
      throw new Error('Bạn đang là chủ phòng này.');
    }
    if (data.status === 'connected' && data.guestUid && data.guestUid !== uid) {
      throw new Error('Phòng này đã đủ 2 người câu.');
    }

    const cleanName = (guestDisplayName || 'Bạn câu').trim().slice(0, 32) || 'Bạn câu';
    const seed = sanitizeSeed(String(data.worldSeed ?? 'SUOI-7K4M'));

    try {
      await updateDoc(roomRef, {
        guestUid: uid,
        guestName: cleanName,
        status: 'connected',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }

    this.roomId = code;
    this.role = 'guest';
    this.peerName = String(data.hostName ?? 'Chủ phòng');
    this.remoteUid = String(data.hostUid);
    this.callbacks.onWorldSeedSync(seed);
    this.subscribeSignals();

    this.emitStatus({
      mode: 'connecting',
      message: `Đã vào phòng ${code} (${seed}), đang kết nối P2P với ${this.peerName}...`,
    });

    this.unsubRoom = onSnapshot(
      roomRef,
      (updatedSnap) => {
        if (!updatedSnap.exists()) return;
        const r = updatedSnap.data();
        if (r.status === 'closed') {
          if (this.remoteUid) this.callbacks.onPeerLeft(this.remoteUid);
          void this.leaveRoom();
          this.emitStatus({
            mode: 'offline',
            roomId: null,
            role: null,
            peerName: null,
            message: 'Chủ phòng đã đóng phòng.',
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );

    return seed;
  }

  public sendPacket(packet: PeerSyncPacket): void {
    if (!this.dc || this.dc.readyState !== 'open') return;
    try {
      this.dc.send(JSON.stringify(packet));
    } catch {
      // ignore transient channel backpressure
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
    this.seenSignalIds.clear();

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
    if (this.dc) {
      this.dc.onmessage = null;
      this.dc.onopen = null;
      this.dc.onclose = null;
      try {
        this.dc.close();
      } catch {
        // noop
      }
      this.dc = null;
    }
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
    name: p.name.slice(0, 24),
    x: p.x,
    y: p.y,
    facing: p.facing,
    moving: p.moving,
    fishingPhase: p.fishingPhase,
    bobberX: p.bobberX,
    bobberY: p.bobberY,
    colorVariant: p.colorVariant,
    lastCatchName: p.type === 'catch' ? p.catchName : undefined,
    lastCatchAt: p.type === 'catch' ? Date.now() : undefined,
    emote: p.type === 'wave' ? 'Xin chào!' : undefined,
    emoteAt: p.type === 'wave' ? Date.now() : undefined,
    updatedAt: Date.now(),
  };
}
