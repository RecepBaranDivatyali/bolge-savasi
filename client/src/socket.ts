import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@bolge/shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL_KEY = 'bolge:serverUrl';

export function getSavedServerUrl(): string {
  try {
    return localStorage.getItem(SERVER_URL_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.() || window.location.protocol === 'capacitor:';
}

export function resolveServerUrl(): string | undefined {
  const saved = getSavedServerUrl();
  if (saved) return saved;
  const envUrl = import.meta.env.VITE_SERVER_URL?.trim();
  if (envUrl) return envUrl;
  // Android emülatörde varsayılan olarak ana makinenin 3001 portuna bağlan
  if (isNativeApp()) return 'http://10.0.2.2:3001';
  return undefined;
}

export function setSavedServerUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    /* ignore */
  }
  location.reload();
}

/** Geliştirmede Vite proxy'si, üretimde aynı origin veya yapılandırılan sunucu adresi kullanılır. */
export const socket: GameSocket = io(resolveServerUrl(), {
  autoConnect: true,
  transports: ['websocket', 'polling'],
});
