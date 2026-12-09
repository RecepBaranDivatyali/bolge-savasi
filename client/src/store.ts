import { create } from 'zustand';
import type {
  AttackRequest,
  BotDifficulty,
  CoinSide,
  PowerId,
  RoomSettings,
  RoomView,
  SessionInfo,
} from '@bolge/shared';
import { applyDocumentLang, detectInitialLang, saveLang, translateServerError, type Lang } from './i18n';
import { socket } from './socket';
import { isSoundMuted, playPowerSound, playSabotageSound, setSoundMuted } from './sound';

const SESSION_KEY = 'bolge:session';
const NAME_KEY = 'bolge:name';

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* gizli sekme vb. */
  }
}

export interface Toast {
  id: number;
  text: string;
  tone: 'error' | 'info';
}

type AckResult = { ok: true } | { ok: false; error: string };

interface Store {
  connected: boolean;
  /** Sayfa açılışında eski oturuma yeniden bağlanılıyor mu */
  restoring: boolean;
  session: SessionInfo | null;
  room: RoomView | null;
  /** sunucuSaati - istemciSaati (ms) */
  clockOffset: number;
  savedName: string;
  lang: Lang;
  soundMuted: boolean;
  toasts: Toast[];

  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  setLang: (lang: Lang) => void;
  toggleSound: () => void;

  createRoom: (name: string) => Promise<boolean>;
  joinRoom: (code: string, name: string) => Promise<boolean>;
  leaveRoom: () => void;
  backToLobby: () => Promise<boolean>;
  setReady: (ready: boolean) => void;
  updateSettings: (patch: Partial<RoomSettings>) => Promise<boolean>;
  startGame: () => Promise<boolean>;
  addLocal: (name: string) => Promise<boolean>;
  kick: (playerId: string) => Promise<boolean>;
  removeLocal: (playerId: string) => Promise<boolean>;
  addBot: (difficulty: BotDifficulty) => Promise<boolean>;
  removeBot: (playerId: string) => Promise<boolean>;
  sendDraft: (req: AttackRequest | null) => void;
  propose: (req: AttackRequest) => Promise<boolean>;
  cancelAttack: () => Promise<boolean>;
  callCoin: (call: CoinSide) => Promise<boolean>;
  pass: () => Promise<boolean>;
  usePower: (power: PowerId, targetSeat?: number) => Promise<boolean>;
}

let toastSeq = 0;
/** Oda kurma/katılma isteği yanıt bekliyor mu (oda durumu ack'ten önce gelebilir) */
let entering = false;

const initialLang = detectInitialLang();
applyDocumentLang(initialLang);

export const useStore = create<Store>((set, get) => {
  /** Ack'li bir olayı gönderir, hata varsa bildirim gösterir. */
  const run = async (fn: () => Promise<AckResult>): Promise<boolean> => {
    const lang = get().lang;
    if (!socket.connected) {
      get().toast(lang === 'tr' ? 'Sunucuya bağlı değilsin, yeniden bağlanılıyor…' : 'Not connected to server, reconnecting…');
      return false;
    }
    try {
      const res = await fn();
      if (!res.ok) get().toast(translateServerError(res.error, lang));
      return res.ok;
    } catch {
      get().toast(lang === 'tr' ? 'Sunucu yanıt vermedi.' : 'Server did not respond.');
      return false;
    }
  };

  const enterRoom = (name: string, res: ({ ok: true } & SessionInfo) | { ok: false; error: string }) => {
    if (!res.ok) {
      get().toast(translateServerError(res.error, get().lang));
      return false;
    }
    const session = { code: res.code, playerId: res.playerId, token: res.token };
    save(SESSION_KEY, session);
    save(NAME_KEY, name);
    set({ session, savedName: name });
    history.replaceState(null, '', `?oda=${res.code}`);
    return true;
  };

  return {
    connected: socket.connected,
    restoring: !!load<SessionInfo>(SESSION_KEY),
    session: load<SessionInfo>(SESSION_KEY),
    room: null,
    clockOffset: 0,
    savedName: load<string>(NAME_KEY) ?? '',
    lang: initialLang,
    soundMuted: isSoundMuted(),
    toasts: [],

    toast: (text, tone = 'error') => {
      const id = ++toastSeq;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
      setTimeout(() => get().dismissToast(id), 4000);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    setLang: (lang) => {
      saveLang(lang);
      set({ lang });
    },
    toggleSound: () => {
      const next = !get().soundMuted;
      setSoundMuted(next);
      set({ soundMuted: next });
    },

    createRoom: async (name) => {
      const lang = get().lang;
      if (!socket.connected)
        return (get().toast(lang === 'tr' ? 'Sunucuya bağlanılamadı.' : 'Could not connect to server.'), false);
      entering = true;
      const res = await socket.timeout(8000).emitWithAck('room:create', { name }).catch(() => null);
      entering = false;
      if (!res?.ok) set({ room: null });
      return res
        ? enterRoom(name, res)
        : (get().toast(lang === 'tr' ? 'Sunucu yanıt vermedi.' : 'Server did not respond.'), false);
    },
    joinRoom: async (code, name) => {
      const lang = get().lang;
      if (!socket.connected)
        return (get().toast(lang === 'tr' ? 'Sunucuya bağlanılamadı.' : 'Could not connect to server.'), false);
      entering = true;
      const res = await socket.timeout(8000).emitWithAck('room:join', { code, name }).catch(() => null);
      entering = false;
      if (!res?.ok) set({ room: null });
      return res
        ? enterRoom(name, res)
        : (get().toast(lang === 'tr' ? 'Sunucu yanıt vermedi.' : 'Server did not respond.'), false);
    },
    leaveRoom: () => {
      socket.emit('room:leave');
      save(SESSION_KEY, null);
      set({ session: null, room: null });
      history.replaceState(null, '', location.pathname);
    },
    backToLobby: () => run(() => socket.timeout(8000).emitWithAck('room:backToLobby')),
    setReady: (ready) => socket.emit('lobby:ready', { ready }),
    updateSettings: (patch) => run(() => socket.timeout(8000).emitWithAck('lobby:settings', patch)),
    startGame: () => run(() => socket.timeout(8000).emitWithAck('lobby:start')),
    kick: (playerId) => run(() => socket.timeout(8000).emitWithAck('room:kick', { playerId })),
    addLocal: (name) => run(() => socket.timeout(8000).emitWithAck('lobby:addLocal', { name })),
    removeLocal: (playerId) => run(() => socket.timeout(8000).emitWithAck('lobby:removeLocal', { playerId })),
    addBot: (difficulty) => run(() => socket.timeout(8000).emitWithAck('lobby:addBot', { difficulty })),
    removeBot: (playerId) => run(() => socket.timeout(8000).emitWithAck('lobby:removeBot', { playerId })),
    sendDraft: (req) => {
      if (socket.connected) socket.emit('game:draft', req);
    },
    propose: (req) => run(() => socket.timeout(8000).emitWithAck('game:propose', req)),
    cancelAttack: () => run(() => socket.timeout(8000).emitWithAck('game:cancel')),
    callCoin: (call) => run(() => socket.timeout(8000).emitWithAck('game:call', { call })),
    pass: () => run(() => socket.timeout(8000).emitWithAck('game:pass')),
    usePower: async (power, targetSeat) => {
      const ok = await run(() => socket.timeout(8000).emitWithAck('game:power', { power, targetSeat }));
      if (ok) {
        if (power === 'sabotage') playSabotageSound();
        else playPowerSound();
      }
      return ok;
    },
  };
});

// ───────────── soket olayları → store ─────────────

function tryRejoin() {
  const { session } = useStore.getState();
  if (!session) {
    useStore.setState({ restoring: false });
    return;
  }
  socket.emit('room:rejoin', session, (res) => {
    if (!res.ok) {
      save(SESSION_KEY, null);
      useStore.setState({ session: null, room: null });
    }
    useStore.setState({ restoring: false });
  });
}

socket.on('connect', () => {
  useStore.setState({ connected: true });
  tryRejoin();
});
socket.on('disconnect', () => useStore.setState({ connected: false }));
socket.on('connect_error', () => useStore.setState({ connected: false, restoring: false }));

socket.on('room:state', (room) => {
  // Odadan çıktıktan sonra yolda kalmış güncellemeleri yok say
  if (!useStore.getState().session && !entering) return;
  useStore.setState({ room, clockOffset: room.serverNow - Date.now() });
});

socket.on('room:kicked', ({ reason }) => {
  // Oturum diğer sekmede yaşamaya devam ediyor; localStorage'a dokunma.
  const { lang } = useStore.getState();
  useStore.setState({ session: null, room: null });
  useStore.getState().toast(translateServerError(reason, lang), 'info');
});

if (socket.connected) tryRejoin();
