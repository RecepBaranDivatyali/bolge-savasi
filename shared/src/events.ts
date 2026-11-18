import type { AttackRequest, BotDifficulty, CoinSide, PowerId, RoomSettings, RoomView } from './types';

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface SessionInfo {
  code: string;
  playerId: string;
  token: string;
}

export interface ClientToServerEvents {
  'room:create': (p: { name: string }, ack: Ack<SessionInfo>) => void;
  'room:join': (p: { code: string; name: string }, ack: Ack<SessionInfo>) => void;
  'room:rejoin': (p: SessionInfo, ack: Ack) => void;
  'room:leave': () => void;
  'room:backToLobby': (ack: Ack) => void;
  /** Kurucu bir oyuncuyu odadan atar (oyun sırasında: oyuncu ayrılmış sayılır). */
  'room:kick': (p: { playerId: string }, ack: Ack) => void;

  'lobby:ready': (p: { ready: boolean }) => void;
  'lobby:settings': (p: Partial<RoomSettings>, ack: Ack) => void;
  'lobby:start': (ack: Ack) => void;
  /** Aynı cihazdan oynayacak ek oyuncu ekler (hamlelerini ekleyen oyuncunun bağlantısı yapar). */
  'lobby:addLocal': (p: { name: string }, ack: Ack) => void;
  'lobby:removeLocal': (p: { playerId: string }, ack: Ack) => void;
  /** Yapay zeka (bot) oyuncu ekler veya çıkarır. */
  'lobby:addBot': (p: { difficulty: BotDifficulty }, ack: Ack) => void;
  'lobby:removeBot': (p: { playerId: string }, ack: Ack) => void;

  'game:draft': (p: AttackRequest | null) => void;
  'game:propose': (p: AttackRequest, ack: Ack) => void;
  'game:cancel': (ack: Ack) => void;
  'game:call': (p: { call: CoinSide }, ack: Ack) => void;
  'game:pass': (ack: Ack) => void;
  'game:power': (p: { power: PowerId; targetSeat?: number }, ack: Ack) => void;
}

export interface ServerToClientEvents {
  'room:state': (view: RoomView) => void;
  'room:kicked': (p: { reason: string }) => void;
}
