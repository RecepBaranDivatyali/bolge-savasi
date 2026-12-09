import type { BotDifficulty, CoinSide, MapPreset, PowerId } from '@bolge/shared';

export type Lang = 'en' | 'tr';

const LANG_KEY = 'bolge:lang';

export function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  try {
    const q = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (q === 'en' || q === 'tr') {
      localStorage.setItem(LANG_KEY, q);
      return q;
    }
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
    const nav = (navigator.language || '').toLowerCase();
    if (nav.startsWith('tr')) return 'tr';
  } catch {
    /* ignore */
  }
  return 'en';
}

export function applyDocumentLang(lang: Lang) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

export function saveLang(lang: Lang) {
  applyDocumentLang(lang);
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
}

export const MAP_PRESET_TEXT: Record<Lang, Record<MapPreset, { name: string; desc: string }>> = {
  en: {
    classic: { name: 'Classic Continent', desc: 'Single connected mainland' },
    lakes: { name: 'Lake District', desc: 'Inland seas and narrow passes' },
    bridges: { name: 'Straits & Bridges', desc: 'Strategic channels and chokepoints' },
    islands: { name: 'Archipelago', desc: 'Carved coastlines and thin causeways' },
    fortress: { name: 'Citadel Walls', desc: 'Moated central keep with narrow gates' },
  },
  tr: {
    classic: { name: 'Klasik Kıta', desc: 'Tek parça bitişik ana kara' },
    lakes: { name: 'Göller Bölgesi', desc: 'İç denizler ve dar geçitler' },
    bridges: { name: 'Boğazlar & Köprüler', desc: 'Kanallarla ayrılmış stratejik boğazlar' },
    islands: { name: 'Takımadalar', desc: 'Kıyıları oyulmuş yarımadalar ve ince geçitler' },
    fortress: { name: 'Kale Surları', desc: 'Hendeklerle çevrili merkez kale ve dar kapılar' },
  },
};

export const BOT_DIFFICULTY_TEXT: Record<Lang, Record<BotDifficulty, string>> = {
  en: { easy: 'Easy', normal: 'Normal', hard: 'Aggressive' },
  tr: { easy: 'Kolay', normal: 'Normal', hard: 'Agresif' },
};

export const POWER_TEXT: Record<Lang, Record<PowerId, { name: string; desc: string }>> = {
  en: {
    lucky: {
      name: 'Keen Eye',
      desc: 'Boosts your coin-flip win odds by +15% for this turn.',
    },
    shield: {
      name: 'Iron Shield',
      desc: 'Cuts the next incoming attacker’s odds by -10% and halves your potential cell loss.',
    },
    double: {
      name: 'Double Strike',
      desc: 'Keep your turn after attacking to launch 1 extra attack.',
    },
    sabotage: {
      name: 'Sabotage',
      desc: 'Breaks a neighbor’s shield & streak and instantly steals 1 border cell.',
    },
  },
  tr: {
    lucky: {
      name: 'Keskin Göz',
      desc: 'Bu turdaki saldırında kazanma şansını +%15 artırır.',
    },
    shield: {
      name: 'Demir Kalkan',
      desc: 'Sana yapılacak ilk saldırıda rakibin şansını -%10 düşürür ve olası kare kaybını yarıya indirir.',
    },
    double: {
      name: 'Çift Taarruz',
      desc: 'Bu turdaki saldırından sonra sıra geçmez, 1 ekstra saldırı hakkı kazanırsın.',
    },
    sabotage: {
      name: 'Sabotaj',
      desc: 'Seçili komşunun kalkanını ve serisini sıfırlar, sınırından anında 1 kare koparır.',
    },
  },
};

export const COIN_TEXT: Record<Lang, Record<CoinSide, string>> = {
  en: { yazi: 'Heads', tura: 'Tails' },
  tr: { yazi: 'Yazı', tura: 'Tura' },
};

export const COIN_FACE_TEXT: Record<Lang, { yazi: string; tura: string }> = {
  en: { yazi: 'HEADS', tura: 'TAILS' },
  tr: { yazi: 'YAZI', tura: 'TURA' },
};

const ERROR_MAP_EN: Record<string, string> = {
  'Geçersiz hedef.': 'Invalid target.',
  'Hiç karen yok.': 'You have no cells left.',
  'Hedef oyuncunun karesi yok.': 'Target player has no cells left.',
  'Sadece sınır komşun olan bir rakibe saldırabilirsin.': 'You can only attack a bordering opponent.',
  'Geçersiz miktar.': 'Invalid amount.',
  'Sunucu hatası.': 'Server error.',
  'Bir odada değilsin.': 'You are not in a room.',
  'Bu davet koduyla bir oda bulunamadı.': 'No room found with that invite code.',
  'Oturum bulunamadı.': 'Session not found.',
  'Bu odada oyun zaten başladı.': 'The game has already started in this room.',
  'Geçerli bir isim gir.': 'Please enter a valid name.',
  'Yerel oyuncu ekleyemezsin.': 'You cannot add a local player.',
  'Oyun sırasında oyuncu çıkarılamaz.': 'Cannot remove players during a match.',
  'Bu oyuncuyu çıkaramazsın.': 'You cannot remove this player.',
  'Oyun başladıktan sonra bot eklenemez.': 'Cannot add bots after the match starts.',
  'Sadece oda kurucusu bot ekleyebilir.': 'Only the room host can add bots.',
  'Geçersiz bot zorluğu.': 'Invalid bot difficulty.',
  'Oyun sırasında bot çıkarılamaz.': 'Cannot remove bots during a match.',
  'Sadece oda kurucusu bot çıkarabilir.': 'Only the room host can remove bots.',
  'Geçersiz bot.': 'Invalid bot.',
  'Şu anda değiştirilemez.': 'Cannot change right now.',
  'Oyun başladıktan sonra ayarlar değişmez.': 'Settings cannot be changed after the match starts.',
  'Ayarları sadece oda kurucusu değiştirebilir.': 'Only the room host can change settings.',
  'Geçersiz kare sayısı.': 'Invalid cell count.',
  'Geçersiz süre.': 'Invalid turn timer.',
  'Geçersiz harita tipi.': 'Invalid map preset.',
  'Oyun zaten başladı.': 'Game has already started.',
  'Oyunu sadece oda kurucusu başlatabilir.': 'Only the room host can start the game.',
  'Bağlantısı kopuk bir oyuncu var.': 'A player is currently disconnected.',
  'Tüm oyuncular hazır olmalı.': 'All players must be ready.',
  'Oyun henüz bitmedi.': 'The match is not finished yet.',
  'Sadece oda kurucusu lobiye döndürebilir.': 'Only the room host can return to the lobby.',
  'Sadece oda kurucusu oyuncu atabilir.': 'Only the room host can kick players.',
  'Bu oyuncu atılamaz.': 'This player cannot be kicked.',
  'Oyuncu zaten ayrılmış.': 'Player has already left.',
  'Oyun devam etmiyor.': 'No active game.',
  'Sıra sende değil.': 'It is not your turn.',
  'Özel güçler sadece saldırı planlarken kullanılabilir.': 'Special powers can only be used while planning.',
  'Geçersiz özel güç.': 'Invalid special power.',
  'Keskin Göz bu tur için zaten aktif.': 'Keen Eye is already active this turn.',
  'Demir Kalkan zaten aktif.': 'Iron Shield is already active.',
  'Çift Taarruz bu tur için zaten aktif.': 'Double Strike is already active this turn.',
  'Sabotaj için bir komşu rakip seçmelisin.': 'Select a bordering opponent to sabotage.',
  'Geçersiz sabotaj hedefi.': 'Invalid sabotage target.',
  'Sadece sınır komşuna sabotaj yapabilirsin.': 'You can only sabotage a bordering opponent.',
  'Hedefin ne aktif kalkanı/serisi var ne de bölünmeden alınabilecek sınır karesi.':
    'Target has no active shield/streak and no safe border cell to steal.',
  'Bilinmeyen güç.': 'Unknown power.',
  'Önce mevcut saldırıyı tamamla.': 'Finish the current attack first.',
  'Geçersiz istek.': 'Invalid request.',
  'İptal edilecek saldırı yok.': 'No attack to cancel.',
  'Şu anda pas geçilemez.': 'Cannot pass right now.',
  'Üst üste iki kez pas geçemezsin, bu tur saldırmalısın.': 'You cannot pass twice in a row — you must attack this turn.',
  'Önce bir saldırı onayla.': 'Confirm an attack first.',
  'Yazı ya da Tura seçmelisin.': 'Choose Heads or Tails.',
};

export function translateServerError(msg: string, lang: Lang): string {
  if (lang === 'tr') return msg;
  if (ERROR_MAP_EN[msg]) return ERROR_MAP_EN[msg];
  const fullRoom = msg.match(/^Oda dolu \(en fazla (\d+) oyuncu\)\.?$/);
  if (fullRoom) return `Room is full (max ${fullRoom[1]} players).`;
  const minPlayers = msg.match(/^En az (\d+) oyuncu gerekli\.?$/);
  if (minPlayers) return `At least ${minPlayers[1]} players required.`;
  const lowEnergy = msg.match(/^Yetersiz enerji \((\d+) enerji gerekli\)\.?$/);
  if (lowEnergy) return `Not enough energy (${lowEnergy[1]} energy required).`;
  const maxReq = msg.match(/En fazla (\d+) kare/);
  if (maxReq) return `You can request at most ${maxReq[1]} cells.`;
  if (msg.includes('rakibin bölgesi bölünmeden')) {
    return 'Cannot take that many cells without splitting the opponent’s territory. Try a different amount or select cells on the map.';
  }
  if (msg.includes('bölünür') || msg.includes('tek parça')) {
    return 'Selection must stay contiguous and cannot split the opponent’s territory.';
  }
  if (msg.includes('bitişik')) {
    return 'Selected cells must border your own territory.';
  }
  return msg;
}

export function fmtPct(n: number, lang: Lang): string {
  return lang === 'tr' ? `%${n}` : `${n}%`;
}

export function fmtSignedPct(n: number, lang: Lang, sign: '+' | '−'): string {
  return lang === 'tr' ? `${sign}%${n}` : `${sign}${n}%`;
}
