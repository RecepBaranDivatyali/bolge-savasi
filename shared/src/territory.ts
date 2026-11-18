import {
  BASE_WIN_ODDS,
  COMEBACK_AMOUNT,
  COMEBACK_THRESHOLD,
  LUCKY_POWER_BONUS,
  MAX_NATURAL_ODDS,
  MAX_STREAK_BONUS,
  MAX_TOTAL_ODDS,
  MAX_UNDERDOG_BONUS,
  MIN_WIN_ODDS,
  SHIELD_ODDS_PENALTY,
  STREAK_BONUS_PER_WIN,
} from './constants';
import { articulationPoints, components, isConnected, neighbors } from './grid';
import type { AttackRequest, WinOddsBreakdown } from './types';

/**
 * TEMEL DEĞİŞMEZ (invariant): her oyuncunun bölgesi her zaman tek parçadır.
 * Bu dosyadaki tüm transfer hesapları bunu korur:
 *   - Alınan kareler alıcının bölgesine bitişik büyür  → alıcı tek parça kalır
 *   - Veren bölgeden eklem noktası (bölgeyi bölen kare) asla tek başına koparılmaz → veren tek parça kalır
 */

export function cellsOf(owners: readonly number[], seat: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < owners.length; i++) if (owners[i] === seat) out.push(i);
  return out;
}

export function countCells(owners: readonly number[], seat: number): number {
  let n = 0;
  for (let i = 0; i < owners.length; i++) if (owners[i] === seat) n++;
  return n;
}

export function countAll(owners: readonly number[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const o of owners) if (o >= 0) m.set(o, (m.get(o) ?? 0) + 1);
  return m;
}

/** seat oyuncusuyla sınır komşusu olan diğer oyuncular (artan sıralı). */
export function adjacentSeats(owners: readonly number[], w: number, h: number, seat: number): number[] {
  const out = new Set<number>();
  for (let i = 0; i < owners.length; i++) {
    if (owners[i] !== seat) continue;
    for (const n of neighbors(i, w, h)) {
      const o = owners[n];
      if (o >= 0 && o !== seat) out.add(o);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function areAdjacent(owners: readonly number[], w: number, h: number, a: number, b: number): boolean {
  for (let i = 0; i < owners.length; i++) {
    if (owners[i] !== a) continue;
    for (const n of neighbors(i, w, h)) if (owners[n] === b) return true;
  }
  return false;
}

/**
 * Kapasite kuralı: normalde kendi toplam karen kadar isteyebilirsin.
 * Son Şans: 10'dan az karen varsa 10 kare isteyebilirsin.
 * Her durumda rakibin sahip olduğundan fazlası istenemez.
 */
export function maxRequest(attackerCount: number, defenderCount: number): number {
  const own = attackerCount < COMEBACK_THRESHOLD ? COMEBACK_AMOUNT : attackerCount;
  return Math.max(0, Math.min(own, defenderCount));
}

export function isComeback(attackerCount: number): boolean {
  return attackerCount > 0 && attackerCount < COMEBACK_THRESHOLD;
}

export interface OddsParams {
  attackerCells: number;
  defenderCells: number;
  attackerStreak?: number;
  defenderStreak?: number;
  attackerLucky?: boolean;
  defenderShielded?: boolean;
}

/**
 * Dinamik yazı-tura kazanma ihtimalini hesaplar (%20..%85).
 * - Taban: %50
 * - Küçüklük (Mazlum) bonusu: Saldıran savunandan küçükse büyüklük farkına göre +%1..+%12
 *   (Son Şans durumunda en az +%6 garanti)
 * - Streak bonusu: Üst üste kazanılan her savaş için saldırana +%4 (en fazla +%12)
 * - Savunan Streak direnci: Savunanın aktif serisi varsa her seri başına saldırana -%3 (en fazla -%9)
 * - Doğal tavan (taban + mazlum + streak): en fazla %70
 * - Özel güçler: Keskin Göz (+%15), Demir Kalkan (-%10)
 */
export function computeWinOdds(params: OddsParams): WinOddsBreakdown {
  const {
    attackerCells,
    defenderCells,
    attackerStreak = 0,
    defenderStreak = 0,
    attackerLucky = false,
    defenderShielded = false,
  } = params;

  const base = BASE_WIN_ODDS;

  let underdogBonus = 0;
  if (attackerCells > 0 && defenderCells > 0 && attackerCells < defenderCells) {
    const ratioDiff = (defenderCells - attackerCells) / defenderCells;
    underdogBonus = Math.min(MAX_UNDERDOG_BONUS, Math.max(2, Math.round(ratioDiff * 14)));
  }
  if (isComeback(attackerCells)) {
    underdogBonus = Math.max(underdogBonus, 6);
  }

  const rawStreakBonus = Math.min(MAX_STREAK_BONUS, Math.max(0, attackerStreak) * STREAK_BONUS_PER_WIN);
  // Doğal tavan %70'i aşmasın
  const naturalTotal = Math.min(MAX_NATURAL_ODDS, base + underdogBonus + rawStreakBonus);
  const streakBonus = Math.max(0, naturalTotal - base - underdogBonus);

  const defenderStreakPenalty = Math.min(9, Math.max(0, defenderStreak) * 3);
  const luckyBonus = attackerLucky ? LUCKY_POWER_BONUS : 0;
  const shieldPenalty = defenderShielded ? SHIELD_ODDS_PENALTY : 0;

  const total = Math.max(
    MIN_WIN_ODDS,
    Math.min(MAX_TOTAL_ODDS, naturalTotal - defenderStreakPenalty + luckyBonus - shieldPenalty),
  );

  return {
    base,
    underdogBonus,
    streakBonus,
    defenderStreakPenalty,
    luckyBonus,
    shieldPenalty,
    total,
  };
}

/**
 * `from` oyuncusundan `to` oyuncusuna geçecek en fazla k kareyi seçer.
 * - Transfer `to` ile olan ortak sınırdan başlar ve içeri doğru, olabildiğince derli toplu ilerler.
 * - `from` bölgesinin kalanı daima tek parça kalır.
 * - k >= from'un tüm kareleri ise hepsini döndürür.
 * Şekil izin vermiyorsa k'dan az kare döndürebilir (asla fazla değil).
 * Deterministiktir: istemcideki önizleme ile sunucunun uyguladığı hamle aynıdır.
 */
export function planTransfer(
  owners: readonly number[],
  w: number,
  h: number,
  from: number,
  to: number,
  k: number,
): number[] {
  const remaining = new Set(cellsOf(owners, from));
  if (k <= 0 || remaining.size === 0) return [];
  if (k >= remaining.size) return [...remaining].sort((a, b) => a - b);

  const target = new Set(cellsOf(owners, to));
  const taken: number[] = [];
  const takenSet = new Set<number>();

  // Ortak sınıra uzaklık: transferin sınırdan sığ ve geniş bir "ısırık" olması için.
  const dist = new Map<number, number>();
  const queue: number[] = [];
  for (const c of remaining) {
    if (neighbors(c, w, h).some((n) => target.has(n))) {
      dist.set(c, 0);
      queue.push(c);
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi];
    for (const n of neighbors(c, w, h)) {
      if (remaining.has(n) && !dist.has(n)) {
        dist.set(n, dist.get(c)! + 1);
        queue.push(n);
      }
    }
  }

  const contacts = (c: number) =>
    neighbors(c, w, h).reduce((s, n) => s + (target.has(n) || takenSet.has(n) ? 1 : 0), 0);

  const take = (c: number) => {
    taken.push(c);
    takenSet.add(c);
    remaining.delete(c);
  };

  while (taken.length < k) {
    const frontier: number[] = [];
    for (const c of remaining) if (contacts(c) > 0) frontier.push(c);
    if (frontier.length === 0) break;

    frontier.sort(
      (a, b) =>
        contacts(b) - contacts(a) || (dist.get(a) ?? 1e9) - (dist.get(b) ?? 1e9) || a - b,
    );

    const cut = articulationPoints(remaining, w, h);
    const safe = frontier.find((c) => !cut.has(c));
    if (safe !== undefined) {
      take(safe);
      continue;
    }

    // Sınırdaki tüm kareler bölgeyi bölüyor (ör. ince bir boğaz).
    // Bu durumda kare + koparacağı küçük parçalar birlikte alınır; en büyük parça veren oyuncuda kalır.
    let best: number[] | null = null;
    for (const c of frontier) {
      const rest = new Set(remaining);
      rest.delete(c);
      const comps = components(rest, w, h).sort((a, b) => b.length - a.length || a[0] - b[0]);
      const bundle = [c, ...comps.slice(1).flat()];
      if (taken.length + bundle.length <= k && (!best || bundle.length < best.length)) best = bundle;
    }
    if (!best) break;
    for (const c of best) take(c);
  }

  return taken.sort((a, b) => a - b);
}

export type SelectionCheck = { ok: true } | { ok: false; reason: string };

/** Haritadan elle seçilen karelerin geçerliliği. */
export function validateSelection(
  owners: readonly number[],
  w: number,
  h: number,
  attacker: number,
  defender: number,
  cells: readonly number[],
): SelectionCheck {
  if (cells.length === 0) return { ok: false, reason: 'En az bir kare seçmelisin.' };
  const sel = new Set(cells);
  if (sel.size !== cells.length) return { ok: false, reason: 'Aynı kare birden fazla seçilmiş.' };
  for (const c of sel) {
    if (!Number.isInteger(c) || c < 0 || c >= owners.length || owners[c] !== defender) {
      return { ok: false, reason: 'Seçilen kareler hedef oyuncuya ait olmalı.' };
    }
  }
  const aCells = cellsOf(owners, attacker);
  const dCells = cellsOf(owners, defender);
  const cap = maxRequest(aCells.length, dCells.length);
  if (sel.size > cap) return { ok: false, reason: `En fazla ${cap} kare isteyebilirsin.` };

  if (!isConnected([...aCells, ...sel], w, h)) {
    return { ok: false, reason: 'Seçim kendi bölgene bitişik ve tek parça olmalı.' };
  }
  const defenderRest = dCells.filter((c) => !sel.has(c));
  if (!isConnected(defenderRest, w, h)) {
    return { ok: false, reason: 'Bu seçim rakibin bölgesini ikiye bölüyor.' };
  }
  return { ok: true };
}

export interface AttackPlanOptions {
  attackerStreak?: number;
  defenderStreak?: number;
  attackerLucky?: boolean;
  defenderShielded?: boolean;
}

export interface AttackPlan {
  ok: true;
  cap: number;
  requested: number;
  winCells: number[];
  lossCells: number[];
  odds: WinOddsBreakdown;
  shieldTriggered: boolean;
}

export type AttackPlanResult = AttackPlan | { ok: false; error: string };

/**
 * Bir saldırının tüm sonuçlarını hesaplar. Sunucu otoriter olarak bunu kullanır,
 * istemci de aynı fonksiyonla canlı önizleme gösterir.
 */
export function planAttack(
  owners: readonly number[],
  w: number,
  h: number,
  attacker: number,
  req: AttackRequest,
  options?: AttackPlanOptions,
): AttackPlanResult {
  const defender = req.defenderSeat;
  if (!Number.isInteger(defender) || defender < 0 || defender === attacker) {
    return { ok: false, error: 'Geçersiz hedef.' };
  }
  const aCount = countCells(owners, attacker);
  const dCount = countCells(owners, defender);
  if (aCount === 0) return { ok: false, error: 'Hiç karen yok.' };
  if (dCount === 0) return { ok: false, error: 'Hedef oyuncunun karesi yok.' };
  if (!areAdjacent(owners, w, h, attacker, defender)) {
    return { ok: false, error: 'Sadece sınır komşun olan bir rakibe saldırabilirsin.' };
  }

  const cap = maxRequest(aCount, dCount);
  const shieldTriggered = !!options?.defenderShielded;
  let winCells: number[];
  let requested: number;

  if (req.cells) {
    const check = validateSelection(owners, w, h, attacker, defender, req.cells);
    if (!check.ok) return { ok: false, error: check.reason };
    requested = req.cells.length;
    if (shieldTriggered && requested > 1) {
      const reducedGoal = Math.max(1, Math.ceil(requested / 2));
      winCells = planTransfer(owners, w, h, defender, attacker, reducedGoal);
      if (winCells.length === 0) winCells = [...req.cells].sort((a, b) => a - b);
    } else {
      winCells = [...req.cells].sort((a, b) => a - b);
    }
  } else {
    requested = req.amount;
    if (!Number.isInteger(requested) || requested < 1) return { ok: false, error: 'Geçersiz miktar.' };
    if (requested > cap) return { ok: false, error: `En fazla ${cap} kare isteyebilirsin.` };
    const effectiveGoal = shieldTriggered ? Math.max(1, Math.ceil(requested / 2)) : requested;
    winCells = planTransfer(owners, w, h, defender, attacker, effectiveGoal);
    if (winCells.length === 0) {
      return { ok: false, error: 'Bu miktarda kare, rakibin bölgesi bölünmeden alınamıyor. Miktarı değiştir.' };
    }
  }

  // Kaybederse: kalkan yoksa kazanacağı kadar, kalkan varsa istediği miktar kadar kareyi riske atar!
  const lossGoal = shieldTriggered ? Math.min(requested, aCount) : winCells.length;
  const lossCells = planTransfer(owners, w, h, attacker, defender, lossGoal);

  const odds = computeWinOdds({
    attackerCells: aCount,
    defenderCells: dCount,
    attackerStreak: options?.attackerStreak ?? 0,
    defenderStreak: options?.defenderStreak ?? 0,
    attackerLucky: options?.attackerLucky ?? false,
    defenderShielded: shieldTriggered,
  });

  return { ok: true, cap, requested, winCells, lossCells, odds, shieldTriggered };
}

/** Kareleri yeni sahibine geçirir (yerinde değil, yeni dizi döner). */
export function applyTransfer(owners: readonly number[], cells: readonly number[], newOwner: number): number[] {
  const next = owners.slice();
  for (const c of cells) next[c] = newOwner;
  return next;
}
