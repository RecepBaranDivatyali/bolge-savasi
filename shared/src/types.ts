export type RoomPhase = 'lobby' | 'playing' | 'finished';

/**
 * planning: sırası gelen oyuncu hedef + miktar seçiyor
 * calling:  saldırı onaylandı, oyuncu Yazı/Tura seçiyor
 * flipping: para atıldı, animasyon oynuyor; sonuç birazdan uygulanacak
 */
export type TurnStage = 'planning' | 'calling' | 'flipping';

export type CoinSide = 'yazi' | 'tura';

export type MapPreset = 'classic' | 'lakes' | 'bridges' | 'islands' | 'fortress';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type PowerId = 'lucky' | 'shield' | 'double' | 'sabotage';

export interface WinOddsBreakdown {
  base: number;
  underdogBonus: number;
  streakBonus: number;
  defenderStreakPenalty: number;
  luckyBonus: number;
  shieldPenalty: number;
  total: number;
}

export interface RoomSettings {
  cellsPerPlayer: number;
  /** 0 = süre sınırı yok */
  turnSeconds: number;
  mapPreset: MapPreset;
}

export interface PlayerStats {
  attacks: number;
  attackWins: number;
  defends: number;
  defendWins: number;
  cellsGained: number;
  cellsLost: number;
  peakCells: number;
  bestStreak: number;
  powersUsed: number;
  eliminatedAtTurn: number | null;
  /** Oyun bitince doldurulur (1 = kazanan) */
  placement: number | null;
}

export interface PlayerView {
  id: string;
  name: string;
  seat: number;
  color: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  eliminated: boolean;
  /** Oyun sırasında odadan ayrıldı: sırası atlanır ama bölgesi haritada kalır, saldırıya açıktır. */
  left: boolean;
  /** Yerel (aynı cihazdaki) oyuncuysa onu yöneten oyuncunun id'si */
  controllerId: string | null;
  /** Bot oyuncuysa zorluk seviyesi, insan ise null */
  botDifficulty: BotDifficulty | null;
  /** Üst üste kazanılan saldırı sayısı */
  streak: number;
  /** Özel güçler için savaş enerjisi (0..MAX_ENERGY) */
  energy: number;
  /** Aktif Demir Kalkan var mı */
  shielded: boolean;
  /** Bu tur için Keskin Göz (+%15 şans) aktif mi */
  luckyActive: boolean;
  /** Bu tur için Çift Taarruz aktif mi */
  doubleAttackActive: boolean;
  stats: PlayerStats;
}

export interface PendingAttack {
  attackerSeat: number;
  defenderSeat: number;
  mode: 'amount' | 'cells';
  /** Oyuncunun istediği miktar */
  requested: number;
  /** Kazanırsa saldırana geçecek kareler (bölge bütünlüğü korunarak hesaplanır) */
  winCells: number[];
  /** Kaybederse savunana geçecek kareler */
  lossCells: number[];
  /** Hesaplanan kazanma ihtimali ve dökümü (%20..%85) */
  odds: WinOddsBreakdown;
  /** Savunanın kalkanı bu saldırıda devreye girdi mi */
  shieldTriggered: boolean;
  call: CoinSide | null;
  result: CoinSide | null;
  success: boolean | null;
}

export interface GameState {
  width: number;
  height: number;
  /** owners[y * width + x] = koltuk numarası, -1 = sahipsiz (oyun dışı / engel) kare */
  owners: number[];
  turnSeat: number;
  turnNumber: number;
  stage: TurnStage;
  /** Sunucu saatine göre (ms). null = süre yok */
  turnEndsAt: number | null;
  /** Planlama aşamasında sıradaki oyuncunun (veya botun) haritada canlı seçtiği taslak saldırı */
  draft: PendingAttack | null;
  pending: PendingAttack | null;
  /** Sırası gelen oyuncu pas geçebilir mi (üst üste iki pas yasak) */
  canPass: boolean;
  winnerSeat: number | null;
  startedAt: number;
  endedAt: number | null;
  /** Son el değiştiren kareler (animasyon için) */
  lastChanged: number[];
  changeId: number;
}

export interface LogActor {
  seat: number;
  name: string;
}

export type LogEntry =
  | {
      id: number;
      ts: number;
      kind: 'attack';
      a: LogActor;
      d: LogActor;
      requested: number;
      amount: number;
      call: CoinSide;
      result: CoinSide;
      success: boolean;
      odds: number;
      streak: number;
      shielded?: boolean;
    }
  | { id: number; ts: number; kind: 'power'; a: LogActor; power: PowerId; target?: LogActor; stolenCells?: number }
  | { id: number; ts: number; kind: 'eliminated'; a: LogActor }
  | { id: number; ts: number; kind: 'timeout'; a: LogActor }
  | { id: number; ts: number; kind: 'pass'; a: LogActor }
  | { id: number; ts: number; kind: 'left'; a: LogActor }
  | { id: number; ts: number; kind: 'kicked'; a: LogActor }
  | { id: number; ts: number; kind: 'disconnect-skip'; a: LogActor }
  | { id: number; ts: number; kind: 'winner'; a: LogActor }
  | { id: number; ts: number; kind: 'start'; a: LogActor };

export interface RoomView {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: RoomSettings;
  players: PlayerView[];
  game: GameState | null;
  log: LogEntry[];
  /** Saat farkını hesaplamak için sunucunun gönderim anındaki saati */
  serverNow: number;
}

export type AttackRequest =
  | { defenderSeat: number; amount: number; cells?: undefined }
  | { defenderSeat: number; cells: number[]; amount?: undefined };
