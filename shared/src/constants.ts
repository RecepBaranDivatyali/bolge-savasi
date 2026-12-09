export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

/** Davet kodu: karışıklık yaratan karakterler (0/O, 1/I/L) yok. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export const NAME_MAX_LENGTH = 16;

/** Son Şans kuralı: bu sayının altına düşen oyuncu COMEBACK_AMOUNT kadar isteyebilir. */
export const COMEBACK_THRESHOLD = 10;
export const COMEBACK_AMOUNT = 10;

export const CELLS_PER_PLAYER_OPTIONS = [12, 20, 30, 40, 50, 60] as const;
export const DEFAULT_CELLS_PER_PLAYER = 20;

/** 0 = süre sınırı yok */
export const TURN_SECONDS_OPTIONS = [0, 30, 45, 60, 90] as const;
export const DEFAULT_TURN_SECONDS = 30;

export const MAP_PRESET_OPTIONS = ['classic', 'lakes', 'bridges', 'islands', 'fortress'] as const;
export const DEFAULT_MAP_PRESET = 'classic';

export const MAP_PRESET_LABELS = {
  classic: { name: 'Klasik Kıta', desc: 'Tek parça bitişik ana kara' },
  lakes: { name: 'Göller Bölgesi', desc: 'İç denizler ve dar geçitler' },
  bridges: { name: 'Boğazlar & Köprüler', desc: 'Kanallarla ayrılmış stratejik boğazlar' },
  islands: { name: 'Takımadalar', desc: 'Kıyıları oyulmuş yarımadalar ve ince geçitler' },
  fortress: { name: 'Kale Surları', desc: 'Hendeklerle çevrili merkez kale ve dar kapılar' },
} as const;

export const BOT_DIFFICULTY_LABELS = {
  easy: 'Kolay',
  normal: 'Normal',
  hard: 'Agresif',
} as const;

/** Dinamik Yazı-Tura İhtimali Sabitleri */
export const BASE_WIN_ODDS = 50;
export const MAX_UNDERDOG_BONUS = 12;
export const STREAK_BONUS_PER_WIN = 4;
export const MAX_STREAK_BONUS = 12;
export const MAX_NATURAL_ODDS = 70;
export const MIN_WIN_ODDS = 20;
export const MAX_TOTAL_ODDS = 85;

/** Enerji ve Özel Güç Sabitleri */
export const INITIAL_ENERGY = 1;
export const MAX_ENERGY = 10;
export const LUCKY_POWER_BONUS = 15;
export const SHIELD_ODDS_PENALTY = 10;

export const POWER_CONFIG = {
  lucky: {
    id: 'lucky',
    name: 'Keskin Göz',
    icon: '🎯',
    cost: 2,
    desc: 'Bu turdaki saldırında kazanma şansını +%15 artırır.',
  },
  shield: {
    id: 'shield',
    name: 'Demir Kalkan',
    icon: '🛡️',
    cost: 2,
    desc: 'Sana yapılacak ilk saldırıda rakibin şansını -%10 düşürür ve olası kare kaybını yarıya indirir.',
  },
  double: {
    id: 'double',
    name: 'Çift Taarruz',
    icon: '⚡',
    cost: 3,
    desc: 'Bu turdaki saldırından sonra sıra geçmez, 1 ekstra saldırı hakkı kazanırsın.',
  },
  sabotage: {
    id: 'sabotage',
    name: 'Sabotaj',
    icon: '💣',
    cost: 3,
    desc: 'Seçili komşunun kalkanını ve serisini sıfırlar, sınırından anında 1 kare koparır.',
  },
} as const;

/** Sunucunun yazı-tura sonucunu uygulamadan önce beklediği süre (istemci animasyonu bu sürede oynar). */
export const FLIP_DURATION_MS = 2800;
/** İstemcide paranın dönme animasyonu süresi (FLIP_DURATION_MS'ten kısa olmalı). */
export const COIN_SPIN_MS = 2000;

/** Sırası gelen oyuncu bağlantısını kaybederse sıranın atlanmasından önceki bekleme. */
export const DISCONNECT_TURN_GRACE_MS = 20_000;
/** Lobide bağlantısı kopan oyuncunun odadan çıkarılmasından önceki bekleme. */
export const LOBBY_DISCONNECT_REMOVE_MS = 60_000;
/** Kimse bağlı değilse odanın silinmesinden önceki bekleme. */
export const EMPTY_ROOM_TTL_MS = 10 * 60_000;

export const LOG_LIMIT = 80;

/** Koyu arka plan üzerinde birbirinden kolay ayrılan canlı renkler (koltuk sırasına göre). */
export const PLAYER_COLORS = [
  '#ef4444', // kırmızı
  '#3b82f6', // mavi
  '#22c55e', // yeşil
  '#facc15', // sarı
  '#a855f7', // mor
  '#06b6d4', // camgöbeği
  '#ec4899', // pembe
  '#f97316', // turuncu
] as const;

export const COIN_LABELS = { yazi: 'Yazı', tura: 'Tura' } as const;
