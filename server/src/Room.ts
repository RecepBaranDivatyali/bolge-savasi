import { randomBytes, randomInt } from 'node:crypto';
import {
  CELLS_PER_PLAYER_OPTIONS,
  DEFAULT_CELLS_PER_PLAYER,
  DEFAULT_MAP_PRESET,
  DEFAULT_TURN_SECONDS,
  DISCONNECT_TURN_GRACE_MS,
  FLIP_DURATION_MS,
  INITIAL_ENERGY,
  LOBBY_DISCONNECT_REMOVE_MS,
  LOG_LIMIT,
  MAP_PRESET_OPTIONS,
  MAX_ENERGY,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_MAX_LENGTH,
  PLAYER_COLORS,
  POWER_CONFIG,
  TURN_SECONDS_OPTIONS,
  adjacentSeats,
  applyTransfer,
  areAdjacent,
  computeWinOdds,
  countCells,
  generateMap,
  maxRequest,
  planAttack,
  planTransfer,
  shuffle,
  type AttackRequest,
  type BotDifficulty,
  type CoinSide,
  type GameState,
  type LogActor,
  type LogEntry,
  type MapPreset,
  type PlayerStats,
  type PowerId,
  type RoomPhase,
  type RoomSettings,
  type RoomView,
} from '@bolge/shared';

/** Birleşim tipine dağıtılan Omit: her log türü kendi alanlarıyla kontrol edilir. */
type LogInput = LogEntry extends infer E ? (E extends LogEntry ? Omit<E, 'id' | 'ts'> : never) : never;

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

interface ServerPlayer {
  id: string;
  token: string;
  name: string;
  seat: number;
  socketId: string | null;
  /** Yerel oyuncu: hamlelerini bu id'li oyuncunun bağlantısı yapar */
  controllerId: string | null;
  /** Yapay zeka oyuncu zorluğu (insan ise null) */
  botDifficulty: BotDifficulty | null;
  ready: boolean;
  eliminated: boolean;
  left: boolean;
  /** Son hamlesinde pas geçti mi (üst üste iki pas yasak) */
  passedLast: boolean;
  /** Üst üste kazanılan saldırı serisi */
  streak: number;
  /** Özel güç enerjisi */
  energy: number;
  shielded: boolean;
  luckyActive: boolean;
  doubleAttackActive: boolean;
  stats: PlayerStats;
  removeTimer: NodeJS.Timeout | null;
}

/** Testlerde animasyon beklemesini kısaltmak için: FLIP_MS=50 */
const FLIP_MS = Number(process.env.FLIP_MS ?? FLIP_DURATION_MS);
const BOT_STEP_MS = Number(process.env.FLIP_MS ? 30 : 750);

const BOT_NAMES: Record<BotDifficulty, readonly string[]> = {
  easy: ['Er Tayfun', 'Gözcü Mert', 'Çaylak Efe', 'Nöbetçi Alp'],
  normal: ['Yüzbaşı Bora', 'Komutan Defne', 'Taktikçi Kaan', 'Sancaktar Ela'],
  hard: ['Mareşal Demir', 'Kuzey Kurdu', 'Gölge Han', 'Fırtına Alfa'],
};

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const OK = { ok: true } as const;

function emptyStats(): PlayerStats {
  return {
    attacks: 0,
    attackWins: 0,
    defends: 0,
    defendWins: 0,
    cellsGained: 0,
    cellsLost: 0,
    peakCells: 0,
    bestStreak: 0,
    powersUsed: 0,
    eliminatedAtTurn: null,
    placement: null,
  };
}

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX_LENGTH);
  return name.length ? name : null;
}

/**
 * Tek bir oyun odası: lobi + otoriter oyun durumu.
 * Socket.io'dan bağımsızdır; her durum değişikliğinde `onChange` çağrılır.
 */
export class Room {
  phase: RoomPhase = 'lobby';
  hostId = '';
  settings: RoomSettings = {
    cellsPerPlayer: DEFAULT_CELLS_PER_PLAYER,
    turnSeconds: DEFAULT_TURN_SECONDS,
    mapPreset: DEFAULT_MAP_PRESET,
  };
  players: ServerPlayer[] = [];
  game: GameState | null = null;
  log: LogEntry[] = [];
  /** Hiç bağlı oyuncu kalmadığı an (oda temizliği için) */
  emptySince: number | null = null;

  private logSeq = 0;
  private turnTimer: NodeJS.Timeout | null = null;
  private graceTimer: NodeJS.Timeout | null = null;
  private flipTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private botTargetGoal: { defenderSeat: number; amount: number } | null = null;

  constructor(
    readonly code: string,
    private readonly onChange: (room: Room) => void,
  ) {}

  // ───────────────────────────── yardımcılar ─────────────────────────────

  getPlayer(id: string | undefined): ServerPlayer | undefined {
    return id ? this.players.find((p) => p.id === id) : undefined;
  }

  private bySeat(seat: number): ServerPlayer | undefined {
    return this.players.find((p) => p.seat === seat);
  }

  private actor(p: ServerPlayer): LogActor {
    return { seat: p.seat, name: p.name };
  }

  private pushLog(entry: LogInput) {
    this.log.push({ ...entry, id: ++this.logSeq, ts: Date.now() } as LogEntry);
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
  }

  private changed() {
    this.onChange(this);
  }

  /** Yerel oyuncular kendilerini yöneten bağlıysa, botlar ise her zaman çevrimiçi sayılır. */
  private isOnline(p: ServerPlayer): boolean {
    if (p.botDifficulty !== null) return true;
    if (p.controllerId) return (this.getPlayer(p.controllerId)?.socketId ?? null) !== null;
    return p.socketId !== null;
  }

  private controls(playerId: string, p: ServerPlayer): boolean {
    return p.id === playerId || p.controllerId === playerId;
  }

  isEmpty(): boolean {
    return this.players.filter((p) => p.botDifficulty === null).length === 0;
  }

  hasConnectedPlayers(): boolean {
    return this.players.some((p) => p.socketId !== null);
  }

  private uniqueName(name: string): string {
    const taken = new Set(this.players.map((p) => p.name.toLocaleLowerCase('tr')));
    if (!taken.has(name.toLocaleLowerCase('tr'))) return name;
    for (let i = 2; ; i++) {
      const candidate = `${name.slice(0, NAME_MAX_LENGTH - 3)} ${i}`;
      if (!taken.has(candidate.toLocaleLowerCase('tr'))) return candidate;
    }
  }

  private pickNewHost() {
    const candidates = this.players
      .filter((p) => !p.left && !p.controllerId && p.botDifficulty === null)
      .sort((a, b) => Number(b.socketId !== null) - Number(a.socketId !== null) || a.seat - b.seat);
    this.hostId = candidates[0]?.id ?? '';
  }

  private addEnergy(p: ServerPlayer, amount: number) {
    p.energy = Math.max(0, Math.min(MAX_ENERGY, p.energy + amount));
  }

  // ───────────────────────────── lobi ─────────────────────────────

  addPlayer(
    rawName: unknown,
    controllerId: string | null = null,
    botDifficulty: BotDifficulty | null = null,
  ): Result<{ player: ServerPlayer }> {
    if (this.phase !== 'lobby') return fail('Bu odada oyun zaten başladı.');
    if (this.players.length >= MAX_PLAYERS) return fail(`Oda dolu (en fazla ${MAX_PLAYERS} oyuncu).`);
    const name = sanitizeName(rawName);
    if (!name) return fail('Geçerli bir isim gir.');

    const usedSeats = new Set(this.players.map((p) => p.seat));
    let seat = 0;
    while (usedSeats.has(seat)) seat++;

    const player: ServerPlayer = {
      id: randomBytes(8).toString('hex'),
      token: randomBytes(18).toString('base64url'),
      name: this.uniqueName(name),
      seat,
      socketId: null,
      controllerId,
      botDifficulty,
      ready: controllerId !== null || botDifficulty !== null,
      eliminated: false,
      left: false,
      passedLast: false,
      streak: 0,
      energy: INITIAL_ENERGY,
      shielded: false,
      luckyActive: false,
      doubleAttackActive: false,
      stats: emptyStats(),
      removeTimer: null,
    };
    this.players.push(player);
    if (!this.hostId && botDifficulty === null) this.hostId = player.id;
    return { ok: true, player };
  }

  addLocal(playerId: string, rawName: unknown): Result {
    const owner = this.getPlayer(playerId);
    if (!owner || owner.controllerId || owner.botDifficulty) return fail('Yerel oyuncu ekleyemezsin.');
    const res = this.addPlayer(rawName, owner.id, null);
    if (!res.ok) return res;
    this.changed();
    return OK;
  }

  removeLocal(playerId: string, targetId: unknown): Result {
    const target = typeof targetId === 'string' ? this.getPlayer(targetId) : undefined;
    if (this.phase !== 'lobby') return fail('Oyun sırasında oyuncu çıkarılamaz.');
    if (!target || target.controllerId !== playerId) return fail('Bu oyuncuyu çıkaramazsın.');
    this.removePlayer(target.id);
    this.changed();
    return OK;
  }

  addBot(playerId: string, difficulty: unknown): Result {
    if (this.phase !== 'lobby') return fail('Oyun başladıktan sonra bot eklenemez.');
    if (playerId !== this.hostId) return fail('Sadece oda kurucusu bot ekleyebilir.');
    if (difficulty !== 'easy' && difficulty !== 'normal' && difficulty !== 'hard') {
      return fail('Geçersiz bot zorluğu.');
    }
    const pool = BOT_NAMES[difficulty];
    const baseName = pool[randomInt(pool.length)];
    const res = this.addPlayer(baseName, null, difficulty);
    if (!res.ok) return res;
    this.changed();
    return OK;
  }

  removeBot(playerId: string, targetId: unknown): Result {
    if (this.phase !== 'lobby') return fail('Oyun sırasında bot çıkarılamaz.');
    if (playerId !== this.hostId) return fail('Sadece oda kurucusu bot çıkarabilir.');
    const target = typeof targetId === 'string' ? this.getPlayer(targetId) : undefined;
    if (!target || target.botDifficulty === null) return fail('Geçersiz bot.');
    this.removePlayer(target.id);
    this.changed();
    return OK;
  }

  private removePlayer(id: string) {
    const p = this.getPlayer(id);
    if (!p) return;
    if (p.removeTimer) clearTimeout(p.removeTimer);
    // Oyuncuyla birlikte onun yönettiği yerel oyuncular da çıkar
    this.players = this.players.filter((x) => x.id !== id && x.controllerId !== id);
    if (this.hostId === id) this.pickNewHost();
  }

  connect(playerId: string, socketId: string) {
    const p = this.getPlayer(playerId);
    if (!p) return;
    p.socketId = socketId;
    if (p.removeTimer) {
      clearTimeout(p.removeTimer);
      p.removeTimer = null;
    }
    this.emptySince = null;
    const turnPlayer = this.game && this.phase === 'playing' ? this.bySeat(this.game.turnSeat) : undefined;
    if (turnPlayer && this.controls(p.id, turnPlayer)) this.clearGrace();
    this.changed();
  }

  disconnect(playerId: string) {
    const p = this.getPlayer(playerId);
    if (!p) return;
    p.socketId = null;
    if (!this.hasConnectedPlayers()) this.emptySince = Date.now();

    if (this.phase === 'lobby') {
      p.removeTimer = setTimeout(() => {
        if (p.socketId === null && this.phase === 'lobby') {
          this.removePlayer(p.id);
          this.changed();
        }
      }, LOBBY_DISCONNECT_REMOVE_MS);
    } else if (this.phase === 'playing' && this.game) {
      const turnPlayer = this.bySeat(this.game.turnSeat);
      if (turnPlayer && this.controls(p.id, turnPlayer)) this.scheduleGrace();
    }
    this.changed();
  }

  setReady(playerId: string, ready: boolean): Result {
    const p = this.getPlayer(playerId);
    if (!p || this.phase !== 'lobby') return fail('Şu anda değiştirilemez.');
    p.ready = !!ready;
    this.changed();
    return OK;
  }

  updateSettings(playerId: string, patch: Partial<RoomSettings>): Result {
    if (this.phase !== 'lobby') return fail('Oyun başladıktan sonra ayarlar değişmez.');
    if (playerId !== this.hostId) return fail('Ayarları sadece oda kurucusu değiştirebilir.');
    if (patch.cellsPerPlayer !== undefined) {
      if (!(CELLS_PER_PLAYER_OPTIONS as readonly number[]).includes(patch.cellsPerPlayer)) {
        return fail('Geçersiz kare sayısı.');
      }
      this.settings.cellsPerPlayer = patch.cellsPerPlayer;
    }
    if (patch.turnSeconds !== undefined) {
      if (!(TURN_SECONDS_OPTIONS as readonly number[]).includes(patch.turnSeconds)) {
        return fail('Geçersiz süre.');
      }
      this.settings.turnSeconds = patch.turnSeconds;
    }
    if (patch.mapPreset !== undefined) {
      if (!(MAP_PRESET_OPTIONS as readonly string[]).includes(patch.mapPreset)) {
        return fail('Geçersiz harita tipi.');
      }
      this.settings.mapPreset = patch.mapPreset as MapPreset;
    }
    this.changed();
    return OK;
  }

  start(playerId: string): Result {
    if (this.phase !== 'lobby') return fail('Oyun zaten başladı.');
    if (playerId !== this.hostId) return fail('Oyunu sadece oda kurucusu başlatabilir.');
    if (this.players.length < MIN_PLAYERS) return fail(`En az ${MIN_PLAYERS} oyuncu gerekli.`);
    if (this.players.some((p) => !this.isOnline(p))) return fail('Bağlantısı kopuk bir oyuncu var.');
    if (this.players.some((p) => p.id !== this.hostId && !p.controllerId && !p.botDifficulty && !p.ready)) {
      return fail('Tüm oyuncular hazır olmalı.');
    }

    for (const p of this.players) {
      p.stats = emptyStats();
      p.stats.peakCells = this.settings.cellsPerPlayer;
      p.eliminated = false;
      p.left = false;
      p.passedLast = false;
      p.streak = 0;
      p.energy = INITIAL_ENERGY;
      p.shielded = false;
      p.luckyActive = false;
      p.doubleAttackActive = false;
    }
    const seats = this.players.map((p) => p.seat);
    const map = generateMap(shuffle(seats), this.settings.cellsPerPlayer, this.settings.mapPreset);
    this.log = [];
    this.game = {
      width: map.width,
      height: map.height,
      owners: map.owners,
      turnSeat: -1,
      turnNumber: 0,
      stage: 'planning',
      turnEndsAt: null,
      draft: null,
      pending: null,
      canPass: true,
      winnerSeat: null,
      startedAt: Date.now(),
      endedAt: null,
      lastChanged: [],
      changeId: 0,
    };
    this.phase = 'playing';
    const first = seats[randomInt(seats.length)];
    this.pushLog({ kind: 'start', a: this.actor(this.bySeat(first)!) });
    this.startTurn(first);
    return OK;
  }

  backToLobby(playerId: string): Result {
    const anyHumanAlive = this.players.some((p) => p.botDifficulty === null && this.isActive(p));
    if (this.phase !== 'finished' && anyHumanAlive) return fail('Oyun henüz bitmedi.');
    if (playerId !== this.hostId) return fail('Sadece oda kurucusu lobiye döndürebilir.');
    this.clearTimers();
    for (const p of this.players.filter((x) => x.left || !this.isOnline(x))) this.removePlayer(p.id);
    for (const p of this.players) {
      p.ready = p.controllerId !== null || p.botDifficulty !== null;
      p.eliminated = false;
      p.streak = 0;
      p.energy = INITIAL_ENERGY;
      p.shielded = false;
      p.luckyActive = false;
      p.doubleAttackActive = false;
      p.stats = emptyStats();
    }
    this.phase = 'lobby';
    this.game = null;
    this.log = [];
    if (!this.getPlayer(this.hostId)) this.pickNewHost();
    this.changed();
    return OK;
  }

  /** Oyuncunun kendi isteğiyle ayrılması. */
  leave(playerId: string) {
    const p = this.getPlayer(playerId);
    if (p) this.exit(p, 'left');
  }

  /**
   * Kurucu bir oyuncuyu atar. Lobide oyuncu silinir; oyun sırasında ayrılmış sayılır
   * (sırası atlanır, bölgesi haritada kalır). Atılan oyuncunun soket id'si döner.
   */
  kick(hostId: string, targetId: unknown): Result<{ socketId: string | null }> {
    if (hostId !== this.hostId) return fail('Sadece oda kurucusu oyuncu atabilir.');
    const target = typeof targetId === 'string' ? this.getPlayer(targetId) : undefined;
    if (!target || target.id === hostId) return fail('Bu oyuncu atılamaz.');
    if (target.left) return fail('Oyuncu zaten ayrılmış.');
    const socketId = target.socketId;
    this.exit(target, 'kicked');
    return { ok: true, socketId };
  }

  private exit(p: ServerPlayer, reason: 'left' | 'kicked') {
    p.socketId = null;
    if (p.removeTimer) clearTimeout(p.removeTimer);

    // Oyuncu, aynı cihazdan yönettiği yerel oyuncularla birlikte ayrılır
    const group = [p, ...this.players.filter((x) => x.controllerId === p.id)];
    if (this.phase === 'lobby') {
      this.removePlayer(p.id);
    } else {
      for (const q of group) {
        if (!q.left && this.phase === 'playing') this.pushLog({ kind: reason, a: this.actor(q) });
        q.left = true;
        q.ready = false;
      }
      if (this.hostId === p.id) this.pickNewHost();
    }
    if (!this.hasConnectedPlayers()) this.emptySince = Date.now();

    if (this.phase === 'playing' && this.game && !this.checkGameOver()) {
      if (group.some((q) => q.seat === this.game!.turnSeat) && this.game.stage !== 'flipping') {
        this.advance();
        return;
      }
    }
    this.changed();
  }

  // ───────────────────────────── oyun döngüsü ─────────────────────────────

  private isActive(p: ServerPlayer): boolean {
    return !p.left && !p.eliminated && !!this.game && countCells(this.game.owners, p.seat) > 0;
  }

  private startTurn(seat: number) {
    const g = this.game!;
    this.clearTurnTimers();
    g.turnSeat = seat;
    g.turnNumber++;
    g.stage = 'planning';
    g.draft = null;
    g.pending = null;
    g.turnEndsAt = null;
    if (this.settings.turnSeconds > 0) {
      g.turnEndsAt = Date.now() + this.settings.turnSeconds * 1000;
      this.turnTimer = setTimeout(() => this.onTurnTimeout(), this.settings.turnSeconds * 1000);
    }
    const turnPlayer = this.bySeat(seat);
    // Yeni tur başlarken önceki turdan kalan kullanılmamış geçici saldırı güçlerini sıfırla
    if (turnPlayer) {
      turnPlayer.luckyActive = false;
      turnPlayer.doubleAttackActive = false;
    }
    // Üst üste iki pas yok — ama yapılabilecek hiçbir saldırı yoksa oyuncu kilitlenmesin
    g.canPass = !turnPlayer?.passedLast || !this.hasAnyAttack(seat);
    if (turnPlayer && !this.isOnline(turnPlayer)) this.scheduleGrace();
    if (turnPlayer && turnPlayer.botDifficulty !== null) this.scheduleBotStep();
    this.changed();
  }

  /** Oyuncunun bölge bütünlüğünü bozmadan yapabileceği en az bir saldırı var mı? */
  private hasAnyAttack(seat: number): boolean {
    const g = this.game!;
    const own = countCells(g.owners, seat);
    for (const d of adjacentSeats(g.owners, g.width, g.height, seat)) {
      const cap = maxRequest(own, countCells(g.owners, d));
      for (let amount = 1; amount <= cap; amount++) {
        if (planAttack(g.owners, g.width, g.height, seat, { defenderSeat: d, amount }).ok) return true;
      }
    }
    return false;
  }

  private advance() {
    if (this.checkGameOver()) {
      this.changed();
      return;
    }
    const g = this.game!;
    const order = [...this.players].sort((a, b) => a.seat - b.seat);
    const idx = order.findIndex((p) => p.seat === g.turnSeat);
    for (let step = 1; step <= order.length; step++) {
      const next = order[(idx + step + order.length) % order.length];
      if (this.isActive(next)) {
        this.startTurn(next.seat);
        return;
      }
    }
    this.finish(null);
  }

  /** Haritada aktif (ayrılmamış) tek oyuncu kaldıysa oyunu bitirir. */
  private checkGameOver(): boolean {
    if (this.phase !== 'playing' || !this.game) return false;
    const contenders = this.players.filter((p) => this.isActive(p));
    // Eğer oyunda hiç aktif insan kalmadıysa ve sadece botlar varsa veya tek oyuncu kaldıysa
    if (contenders.length > 1) return false;
    this.finish(contenders[0]?.seat ?? null);
    return true;
  }

  private finish(winnerSeat: number | null) {
    const g = this.game!;
    this.clearTimers();
    g.winnerSeat = winnerSeat;
    g.endedAt = Date.now();
    g.turnEndsAt = null;
    g.draft = null;
    g.pending = null;
    g.stage = 'planning';
    this.phase = 'finished';

    // Sıralama: kazanan → elenmeyenler (kare sayısına göre) → geç elenen önce
    const ranked = [...this.players].sort((a, b) => {
      if (a.seat === winnerSeat) return -1;
      if (b.seat === winnerSeat) return 1;
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (!a.eliminated) return countCells(g.owners, b.seat) - countCells(g.owners, a.seat);
      return (b.stats.eliminatedAtTurn ?? 0) - (a.stats.eliminatedAtTurn ?? 0);
    });
    ranked.forEach((p, i) => (p.stats.placement = i + 1));

    const winner = winnerSeat !== null ? this.bySeat(winnerSeat) : undefined;
    if (winner) this.pushLog({ kind: 'winner', a: this.actor(winner) });
  }

  private onTurnTimeout() {
    const g = this.game;
    if (!g || this.phase !== 'playing' || g.stage === 'flipping') return;
    const p = this.bySeat(g.turnSeat);
    if (p) {
      p.streak = 0;
      this.pushLog({ kind: 'timeout', a: this.actor(p) });
    }
    this.advance();
  }

  private scheduleGrace() {
    this.clearGrace();
    const g = this.game!;
    const seat = g.turnSeat;
    const turn = g.turnNumber;
    this.graceTimer = setTimeout(() => {
      const p = this.bySeat(seat);
      if (!this.game || this.phase !== 'playing' || g.turnNumber !== turn || g.stage === 'flipping') return;
      if (!p || this.isOnline(p)) return;
      this.pushLog({ kind: 'disconnect-skip', a: this.actor(p) });
      this.advance();
    }, DISCONNECT_TURN_GRACE_MS);
  }

  // ───────────────────────────── yapay zeka (bot) ─────────────────────────────

  private scheduleBotStep(delayMs = BOT_STEP_MS) {
    if (this.botTimer) clearTimeout(this.botTimer);
    const anyHumanAlive = this.players.some((p) => p.botDifficulty === null && this.isActive(p));
    const effectiveDelay = anyHumanAlive ? delayMs : Math.max(25, Math.round(delayMs * 0.35));
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.runBotStep();
    }, effectiveDelay);
  }

  private runBotStep() {
    const g = this.game;
    if (!g || this.phase !== 'playing') return;
    const bot = this.bySeat(g.turnSeat);
    if (!bot || bot.botDifficulty === null || !this.isActive(bot)) return;

    if (g.stage === 'planning') {
      // Adım 2: Bot ilk blokları seçmişti, şimdi hedeflediği tam blok sayısına genişletsin!
      if (this.botTargetGoal && g.draft && g.draft.attackerSeat === bot.seat) {
        const goal = this.botTargetGoal;
        this.botTargetGoal = null;
        this.draft(bot.id, { defenderSeat: goal.defenderSeat, amount: goal.amount });
        this.scheduleBotStep(Math.max(30, Math.round(BOT_STEP_MS * 1.3)));
        return;
      }

      // Adım 3: Bot haritada bloklarını seçip taslak (draft) olarak gösterdi, şimdi saldırıyı onaylasın!
      if (g.draft && g.draft.attackerSeat === bot.seat) {
        const res = this.propose(bot.id, {
          defenderSeat: g.draft.defenderSeat,
          amount: g.draft.requested,
        });
        if (res.ok) {
          this.scheduleBotStep(Math.max(30, Math.round(BOT_STEP_MS * 1.25)));
          return;
        }
      }

      const neighbors = adjacentSeats(g.owners, g.width, g.height, bot.seat).filter((s) => {
        const p = this.bySeat(s);
        return p && !p.eliminated;
      });
      if (neighbors.length === 0) {
        this.pass(bot.id);
        return;
      }

      // Bot özel güç kullanımı (Normal ve Agresif botlar akıllıca kullanır)
      if (bot.botDifficulty !== 'easy') {
        const shieldedOrStreaking = neighbors.find((s) => {
          const p = this.bySeat(s);
          return p && (p.shielded || p.streak >= 2) && countCells(g.owners, s) > 2;
        });
        if (shieldedOrStreaking !== undefined && bot.energy >= POWER_CONFIG.sabotage.cost) {
          this.usePower(bot.id, 'sabotage', shieldedOrStreaking);
        } else if (!bot.doubleAttackActive && bot.energy >= POWER_CONFIG.double.cost && bot.botDifficulty === 'hard') {
          this.usePower(bot.id, 'double');
        } else if (!bot.luckyActive && bot.energy >= POWER_CONFIG.lucky.cost) {
          this.usePower(bot.id, 'lucky');
        } else if (!bot.shielded && bot.energy >= POWER_CONFIG.shield.cost && countCells(g.owners, bot.seat) >= 25) {
          this.usePower(bot.id, 'shield');
        }
      }

      const myCells = countCells(g.owners, bot.seat);
      // Hedef seçimi
      const scoredTargets = neighbors.map((s) => {
        const def = this.bySeat(s)!;
        const dCells = countCells(g.owners, s);
        const odds = computeWinOdds({
          attackerCells: myCells,
          defenderCells: dCells,
          attackerStreak: bot.streak,
          defenderStreak: def.streak,
          attackerLucky: bot.luckyActive,
          defenderShielded: def.shielded,
        }).total;
        const canEliminate = dCells <= myCells ? 15 : 0;
        const score =
          bot.botDifficulty === 'easy'
            ? randomInt(100)
            : bot.botDifficulty === 'normal'
              ? odds + (def.shielded ? -15 : 5)
              : odds * 1.4 + canEliminate + (def.shielded ? -20 : 10);
        return { seat: s, dCells, score };
      });
      scoredTargets.sort((a, b) => b.score - a.score);

      for (const t of scoredTargets) {
        const cap = maxRequest(myCells, t.dCells);
        if (cap < 1) continue;
        const ratio =
          bot.botDifficulty === 'easy'
            ? 0.35
            : bot.botDifficulty === 'normal'
              ? 0.65
              : 0.9;
        let amount = Math.max(1, Math.min(cap, Math.round(cap * ratio)));
        while (amount >= 1) {
          // Adım 1: Eğer 3 veya daha fazla blok seçilecekse önce yarısını seçip sonra tam sayıya büyütsün
          const initialAmount = amount >= 3 ? Math.max(1, Math.floor(amount / 2)) : amount;
          const drafted = this.draft(bot.id, { defenderSeat: t.seat, amount: initialAmount });
          if (drafted) {
            if (initialAmount < amount) {
              this.botTargetGoal = { defenderSeat: t.seat, amount };
              this.scheduleBotStep(Math.max(25, Math.round(BOT_STEP_MS * 0.95)));
            } else {
              this.botTargetGoal = null;
              this.scheduleBotStep(Math.max(30, Math.round(BOT_STEP_MS * 1.4)));
            }
            return;
          }
          amount--;
        }
      }

      if (g.canPass) {
        this.pass(bot.id);
      }
      return;
    }

    if (g.stage === 'calling') {
      const side: CoinSide = randomInt(2) === 0 ? 'yazi' : 'tura';
      this.call(bot.id, side);
    }
  }

  // ───────────────────────────── hamleler & özel güçler ─────────────────────────────

  private requireTurn(playerId: string): Result<{ player: ServerPlayer; game: GameState }> {
    const g = this.game;
    if (!this.getPlayer(playerId) || !g || this.phase !== 'playing') return fail('Oyun devam etmiyor.');
    // Sırası gelen oyuncu ya isteği gönderen ya da onun aynı cihazdan yönettiği yerel oyuncu olmalı
    const p = this.bySeat(g.turnSeat);
    if (!p || !this.controls(playerId, p) || !this.isActive(p)) return fail('Sıra sende değil.');
    return { ok: true, player: p, game: g };
  }

  usePower(playerId: string, power: PowerId, targetSeat?: number): Result {
    const t = this.requireTurn(playerId);
    if (!t.ok) return t;
    const { player, game: g } = t;
    if (g.stage !== 'planning') return fail('Özel güçler sadece saldırı planlarken kullanılabilir.');
    const cfg = POWER_CONFIG[power];
    if (!cfg) return fail('Geçersiz özel güç.');
    if (player.energy < cfg.cost) return fail(`Yetersiz enerji (${cfg.cost} enerji gerekli).`);

    if (power === 'lucky') {
      if (player.luckyActive) return fail('Keskin Göz bu tur için zaten aktif.');
      player.energy -= cfg.cost;
      player.luckyActive = true;
      player.stats.powersUsed++;
      this.pushLog({ kind: 'power', a: this.actor(player), power: 'lucky' });
      if (g.draft) {
        this.draft(
          player.id,
          g.draft.mode === 'cells'
            ? { defenderSeat: g.draft.defenderSeat, cells: g.draft.winCells }
            : { defenderSeat: g.draft.defenderSeat, amount: g.draft.requested },
        );
        return OK;
      }
      this.changed();
      return OK;
    }

    if (power === 'shield') {
      if (player.shielded) return fail('Demir Kalkan zaten aktif.');
      player.energy -= cfg.cost;
      player.shielded = true;
      player.stats.powersUsed++;
      this.pushLog({ kind: 'power', a: this.actor(player), power: 'shield' });
      this.changed();
      return OK;
    }

    if (power === 'double') {
      if (player.doubleAttackActive) return fail('Çift Taarruz bu tur için zaten aktif.');
      player.energy -= cfg.cost;
      player.doubleAttackActive = true;
      player.stats.powersUsed++;
      this.pushLog({ kind: 'power', a: this.actor(player), power: 'double' });
      this.changed();
      return OK;
    }

    if (power === 'sabotage') {
      if (targetSeat === undefined || !Number.isInteger(targetSeat)) {
        return fail('Sabotaj için bir komşu rakip seçmelisin.');
      }
      const target = this.bySeat(targetSeat);
      if (!target || target.eliminated || target.seat === player.seat) {
        return fail('Geçersiz sabotaj hedefi.');
      }
      if (!areAdjacent(g.owners, g.width, g.height, player.seat, target.seat)) {
        return fail('Sadece sınır komşuna sabotaj yapabilirsin.');
      }

      const targetCells = countCells(g.owners, target.seat);
      const stolen =
        targetCells > 1 ? planTransfer(g.owners, g.width, g.height, target.seat, player.seat, 1) : [];

      if (stolen.length === 0 && !target.shielded && target.streak === 0) {
        return fail('Hedefin ne aktif kalkanı/serisi var ne de bölünmeden alınabilecek sınır karesi.');
      }

      player.energy -= cfg.cost;
      player.stats.powersUsed++;
      target.shielded = false;
      target.streak = 0;

      if (stolen.length > 0) {
        g.owners = applyTransfer(g.owners, stolen, player.seat);
        g.lastChanged = stolen;
        g.changeId++;
        player.stats.cellsGained += stolen.length;
        target.stats.cellsLost += stolen.length;
        player.stats.peakCells = Math.max(player.stats.peakCells, countCells(g.owners, player.seat));
      }

      this.pushLog({
        kind: 'power',
        a: this.actor(player),
        power: 'sabotage',
        target: this.actor(target),
        stolenCells: stolen.length,
      });
      if (g.draft) {
        const prev = g.draft;
        g.draft = null;
        this.draft(player.id, {
          defenderSeat: prev.defenderSeat,
          amount: Math.min(prev.requested, countCells(g.owners, prev.defenderSeat)),
        });
        return OK;
      }
      this.changed();
      return OK;
    }

    return fail('Bilinmeyen güç.');
  }

  /** Planlama aşamasında sıradaki oyuncunun (veya botun) haritada seçtiği blokları tüm odaya canlı yansıtır. */
  draft(playerId: string, req: AttackRequest | null): boolean {
    const t = this.requireTurn(playerId);
    if (!t.ok) return false;
    const { player, game: g } = t;
    if (g.stage !== 'planning') return false;
    if (!req || typeof req !== 'object') {
      if (g.draft !== null) {
        g.draft = null;
        this.changed();
      }
      return false;
    }

    const defender = this.bySeat(req.defenderSeat);
    if (!defender || defender.eliminated) return false;

    const clean: AttackRequest = Array.isArray(req.cells)
      ? { defenderSeat: req.defenderSeat, cells: req.cells.slice(0, 1000) }
      : { defenderSeat: req.defenderSeat, amount: Number(req.amount) };

    const plan = planAttack(g.owners, g.width, g.height, player.seat, clean, {
      attackerStreak: player.streak,
      defenderStreak: defender.streak,
      attackerLucky: player.luckyActive,
      defenderShielded: defender.shielded,
    });
    if (!plan.ok) return false;

    g.draft = {
      attackerSeat: player.seat,
      defenderSeat: defender.seat,
      mode: clean.cells ? 'cells' : 'amount',
      requested: plan.requested,
      winCells: plan.winCells,
      lossCells: plan.lossCells,
      odds: plan.odds,
      shieldTriggered: plan.shieldTriggered,
      call: null,
      result: null,
      success: null,
    };
    this.changed();
    return true;
  }

  propose(playerId: string, req: AttackRequest): Result {
    const t = this.requireTurn(playerId);
    if (!t.ok) return t;
    const { player, game: g } = t;
    if (g.stage !== 'planning') return fail('Önce mevcut saldırıyı tamamla.');
    if (!req || typeof req !== 'object') return fail('Geçersiz istek.');

    const defender = this.bySeat(req.defenderSeat);
    if (!defender || defender.eliminated) return fail('Geçersiz hedef.');

    const clean: AttackRequest = Array.isArray(req.cells)
      ? { defenderSeat: req.defenderSeat, cells: req.cells.slice(0, 1000) }
      : { defenderSeat: req.defenderSeat, amount: Number(req.amount) };

    const plan = planAttack(g.owners, g.width, g.height, player.seat, clean, {
      attackerStreak: player.streak,
      defenderStreak: defender.streak,
      attackerLucky: player.luckyActive,
      defenderShielded: defender.shielded,
    });
    if (!plan.ok) return plan;

    g.draft = null;
    g.pending = {
      attackerSeat: player.seat,
      defenderSeat: defender.seat,
      mode: clean.cells ? 'cells' : 'amount',
      requested: plan.requested,
      winCells: plan.winCells,
      lossCells: plan.lossCells,
      odds: plan.odds,
      shieldTriggered: plan.shieldTriggered,
      call: null,
      result: null,
      success: null,
    };
    g.stage = 'calling';
    this.changed();
    return OK;
  }

  cancel(playerId: string): Result {
    const t = this.requireTurn(playerId);
    if (!t.ok) return t;
    if (t.game.stage !== 'calling') return fail('İptal edilecek saldırı yok.');
    t.game.draft = t.game.pending;
    t.game.pending = null;
    t.game.stage = 'planning';
    this.changed();
    return OK;
  }

  pass(playerId: string): Result {
    const t = this.requireTurn(playerId);
    if (!t.ok) return t;
    if (t.game.stage !== 'planning') return fail('Şu anda pas geçilemez.');
    if (!t.game.canPass) return fail('Üst üste iki kez pas geçemezsin, bu tur saldırmalısın.');
    t.game.draft = null;
    t.player.passedLast = true;
    t.player.luckyActive = false;
    t.player.doubleAttackActive = false;
    this.pushLog({ kind: 'pass', a: this.actor(t.player) });
    this.advance();
    return OK;
  }

  call(playerId: string, call: CoinSide): Result {
    const t = this.requireTurn(playerId);
    if (!t.ok) return t;
    const g = t.game;
    if (g.stage !== 'calling' || !g.pending) return fail('Önce bir saldırı onayla.');
    if (call !== 'yazi' && call !== 'tura') return fail('Yazı ya da Tura seçmelisin.');

    // Kriptografik olarak güvenli dinamik olasılık hesabı (odds.total: 20..85)
    const winProb = g.pending.odds.total;
    const success = randomInt(100) < winProb;
    const opposite: CoinSide = call === 'yazi' ? 'tura' : 'yazi';
    const result: CoinSide = success ? call : opposite;

    g.pending.call = call;
    g.pending.result = result;
    g.pending.success = success;
    g.stage = 'flipping';
    g.turnEndsAt = null;
    this.clearTurnTimers();
    this.flipTimer = setTimeout(() => this.resolveFlip(), FLIP_MS);
    this.changed();
    return OK;
  }

  private resolveFlip() {
    this.flipTimer = null;
    const g = this.game;
    const pa = g?.pending;
    if (!g || !pa || this.phase !== 'playing') return;
    const attacker = this.bySeat(pa.attackerSeat)!;
    const defender = this.bySeat(pa.defenderSeat)!;
    const success = !!pa.success;
    const cells = success ? pa.winCells : pa.lossCells;
    const gainer = success ? attacker : defender;
    const loser = success ? defender : attacker;

    g.owners = applyTransfer(g.owners, cells, gainer.seat);
    g.lastChanged = cells;
    g.changeId++;

    attacker.passedLast = false;
    attacker.luckyActive = false;
    if (pa.shieldTriggered) {
      defender.shielded = false;
    }

    attacker.stats.attacks++;
    defender.stats.defends++;

    if (success) {
      attacker.stats.attackWins++;
    } else {
      defender.stats.defendWins++;
    }

    // Savaşı kazanan (ister saldıran ister savunan olsun) galibiyet serisi (streak) alır!
    gainer.streak++;
    gainer.stats.bestStreak = Math.max(gainer.stats.bestStreak, gainer.streak);
    loser.streak = 0;

    // Enerji: savaşı kazanana +1 (seri varsa +2), kaybedene +1 direniş enerjisi
    this.addEnergy(gainer, gainer.streak >= 2 ? 2 : 1);
    this.addEnergy(loser, 1);

    gainer.stats.cellsGained += cells.length;
    loser.stats.cellsLost += cells.length;
    gainer.stats.peakCells = Math.max(gainer.stats.peakCells, countCells(g.owners, gainer.seat));

    this.pushLog({
      kind: 'attack',
      a: this.actor(attacker),
      d: this.actor(defender),
      requested: pa.requested,
      amount: cells.length,
      call: pa.call!,
      result: pa.result!,
      success,
      odds: pa.odds.total,
      streak: gainer.streak,
      shielded: pa.shieldTriggered,
    });

    if (countCells(g.owners, loser.seat) === 0) {
      loser.eliminated = true;
      loser.shielded = false;
      loser.streak = 0;
      loser.stats.eliminatedAtTurn = g.turnNumber;
      this.pushLog({ kind: 'eliminated', a: this.actor(loser) });
    }

    g.pending = null;

    // Çift Taarruz aktifse ve oyun bitmediyse aynı oyuncu 1 hamle daha yapar!
    if (attacker.doubleAttackActive && this.isActive(attacker) && !this.checkGameOver()) {
      attacker.doubleAttackActive = false;
      this.startTurn(attacker.seat);
      return;
    }

    this.advance();
  }

  // ───────────────────────────── zamanlayıcılar ─────────────────────────────

  private clearGrace() {
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = null;
  }

  private clearTurnTimers() {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = null;
    this.botTargetGoal = null;
    this.clearGrace();
  }

  private clearTimers() {
    this.clearTurnTimers();
    if (this.flipTimer) clearTimeout(this.flipTimer);
    this.flipTimer = null;
  }

  dispose() {
    this.clearTimers();
    for (const p of this.players) if (p.removeTimer) clearTimeout(p.removeTimer);
  }

  // ───────────────────────────── istemci görünümü ─────────────────────────────

  toView(): RoomView {
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      settings: { ...this.settings },
      players: [...this.players]
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          id: p.id,
          name: p.name,
          seat: p.seat,
          color: PLAYER_COLORS[p.seat % PLAYER_COLORS.length],
          isHost: p.id === this.hostId,
          ready: p.ready,
          connected: this.isOnline(p),
          controllerId: p.controllerId,
          botDifficulty: p.botDifficulty,
          eliminated: p.eliminated,
          left: p.left,
          streak: p.streak,
          energy: p.energy,
          shielded: p.shielded,
          luckyActive: p.luckyActive,
          doubleAttackActive: p.doubleAttackActive,
          stats: { ...p.stats },
        })),
      game: this.game,
      log: this.log,
      serverNow: Date.now(),
    };
  }
}
