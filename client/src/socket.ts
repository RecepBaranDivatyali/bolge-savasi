import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@bolge/shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type AppPlatform = 'android' | 'ios' | 'web';

const SERVER_URL_KEY = 'bolge:serverUrl';

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

function getCap(): CapacitorGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function getSavedServerUrl(): string {
  try {
    return localStorage.getItem(SERVER_URL_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function getAppPlatform(): AppPlatform {
  const p = getCap()?.getPlatform?.();
  if (p === 'android' || p === 'ios') return p;
  if (typeof window !== 'undefined' && window.location.protocol === 'capacitor:') return 'ios';
  return 'web';
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return !!getCap()?.isNativePlatform?.() || window.location.protocol === 'capacitor:';
}

/** iPhone / iPad Safari'de PWA olarak yüklenmemiş tarayıcı oturumu mu? */
export function isIosSafariBrowser(): boolean {
  if (typeof window === 'undefined' || isNativeApp()) return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !standalone;
}

export function resolveServerUrl(): string | undefined {
  const saved = getSavedServerUrl();
  if (saved) return saved;
  const envUrl = import.meta.env.VITE_SERVER_URL?.trim();
  if (envUrl) return envUrl;
  const platform = getAppPlatform();
  // Android emülatörde ana makine 10.0.2.2, iOS simülatörde localhost'tur
  if (platform === 'android') return 'http://10.0.2.2:3001';
  if (platform === 'ios') return 'http://localhost:3001';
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
