import { describe, expect, it } from 'vitest';
import {
  CELLS_PER_PLAYER_OPTIONS,
  MAP_PRESET_OPTIONS,
  adjacentSeats,
  applyTransfer,
  articulationPoints,
  cellsOf,
  computeWinOdds,
  countCells,
  generateMap,
  isConnected,
  maxRequest,
  planAttack,
  planTransfer,
  shuffle,
  validateSelection,
} from '../src';

/** Basit, tohumlanabilir rastgele sayı üreteci (mulberry32) */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertAllContiguous(owners: number[], w: number, h: number, seats: number[]) {
  for (const s of seats) {
    expect(isConnected(cellsOf(owners, s), w, h), `koltuk ${s} bölünmüş`).toBe(true);
  }
}

describe('generateMap', () => {
  for (let n = 2; n <= 8; n++) {
    for (const cpp of CELLS_PER_PLAYER_OPTIONS) {
      it(`${n} oyuncu, ${cpp} kare: eşit, tek parça, birleşik`, () => {
        const seats = Array.from({ length: n }, (_, i) => i);
        const { width, height, owners } = generateMap(shuffle(seats, rng(n * 100 + cpp)), cpp);
        for (const s of seats) expect(countCells(owners, s)).toBe(cpp);
        assertAllContiguous(owners, width, height, seats);
        const land = owners.map((o, i) => (o >= 0 ? i : -1)).filter((i) => i >= 0);
        expect(isConnected(land, width, height)).toBe(true);
        for (const s of seats) expect(adjacentSeats(owners, width, height, s).length).toBeGreaterThan(0);
      });
    }
  }
});

describe('articulationPoints', () => {
  it('kaba kuvvet ile aynı sonucu verir', () => {
    const r = rng(7);
    for (let trial = 0; trial < 200; trial++) {
      const w = 6;
      const h = 6;
      const set = new Set<number>();
      for (let i = 0; i < w * h; i++) if (r() < 0.6) set.add(i);
      const fast = articulationPoints(set, w, h);
      // kaba kuvvet: kareyi çıkarınca, kendi bileşenindeki kalan kareler bölünüyor mu?
      for (const c of set) {
        const rest = new Set(set);
        rest.delete(c);
        const before = countComponents(set, w, h);
        const after = countComponents(rest, w, h);
        const isCut = after > before;
        expect(fast.has(c), `kare ${c}`).toBe(isCut);
      }
    }
  });
});

function countComponents(set: Set<number>, w: number, h: number) {
  const seen = new Set<number>();
  let n = 0;
  for (const s of set) {
    if (seen.has(s)) continue;
    n++;
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const c = stack.pop()!;
      const x = c % w;
      const nb = [c - w, c + w, x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1];
      for (const v of nb) if (v >= 0 && v < w * h && set.has(v) && !seen.has(v)) (seen.add(v), stack.push(v));
    }
  }
  return n;
}

describe('maxRequest (kapasite + son şans)', () => {
  it('normalde kendi kare sayısı kadar', () => {
    expect(maxRequest(20, 30)).toBe(20);
    expect(maxRequest(25, 12)).toBe(12);
  });
  it("10'dan az karesi olan 10 isteyebilir", () => {
    expect(maxRequest(3, 30)).toBe(10);
    expect(maxRequest(9, 30)).toBe(10);
    expect(maxRequest(3, 6)).toBe(6);
  });
});

describe('rastgele oyun simülasyonu: bölgeler asla bölünmez', () => {
  for (let seed = 1; seed <= 40; seed++) {
    it(`tohum ${seed}`, () => {
      const r = rng(seed);
      const n = 2 + Math.floor(r() * 7);
      const cpp = CELLS_PER_PLAYER_OPTIONS[Math.floor(r() * CELLS_PER_PLAYER_OPTIONS.length)];
      const seats = Array.from({ length: n }, (_, i) => i);
      const map = generateMap(shuffle(seats, r), cpp);
      const { width: w, height: h } = map;
      let owners = map.owners;
      const total = n * cpp;

      for (let step = 0; step < 400; step++) {
        const alive = seats.filter((s) => countCells(owners, s) > 0);
        if (alive.length <= 1) break;
        const attacker = alive[Math.floor(r() * alive.length)];
        const targets = adjacentSeats(owners, w, h, attacker);
        expect(targets.length).toBeGreaterThan(0);
        const defender = targets[Math.floor(r() * targets.length)];
        const cap = maxRequest(countCells(owners, attacker), countCells(owners, defender));
        const amount = 1 + Math.floor(r() * cap);

        const plan = planAttack(owners, w, h, attacker, { defenderSeat: defender, amount });
        if (!plan.ok) continue;
        expect(plan.winCells.length).toBeLessThanOrEqual(amount);
        expect(plan.lossCells.length).toBeLessThanOrEqual(plan.winCells.length);
        for (const c of plan.winCells) expect(owners[c]).toBe(defender);
        for (const c of plan.lossCells) expect(owners[c]).toBe(attacker);

        // İki olası sonucun ikisi de geçerli olmalı
        assertAllContiguous(applyTransfer(owners, plan.winCells, attacker), w, h, seats);
        assertAllContiguous(applyTransfer(owners, plan.lossCells, defender), w, h, seats);

        owners = r() < 0.5 ? applyTransfer(owners, plan.winCells, attacker) : applyTransfer(owners, plan.lossCells, defender);
        expect(owners.filter((o) => o >= 0).length).toBe(total);
      }
    });
  }
});

describe('planTransfer', () => {
  it('ortak sınırdan başlar ve tam istenen sayıda kare verir (kompakt bölgeler)', () => {
    const { width: w, height: h, owners } = generateMap([0, 1], 20);
    for (let k = 1; k <= 19; k++) {
      const t = planTransfer(owners, w, h, 1, 0, k);
      expect(t.length).toBe(k);
      expect(isConnected([...cellsOf(owners, 0), ...t], w, h)).toBe(true);
    }
  });

  it('k >= toplam ise tüm kareleri verir', () => {
    const { width: w, height: h, owners } = generateMap([0, 1], 12);
    expect(planTransfer(owners, w, h, 1, 0, 50).length).toBe(12);
  });

  it('ince boğazda bölgeyi bölmek yerine küçük parçayı birlikte alır', () => {
    // 5x3 ızgara. Oyuncu 1 bir "halter" şeklinde: iki blok ince bir boğazla bağlı.
    // 0 0 0 0 0
    // 1 1 1 1 1   ← orta kare (7) eklem noktası
    // 1 . . . 1
    const w = 5;
    const h = 3;
    const owners = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, -1, -1, -1, 1];
    // Sınırdaki her kare bölgeyi bölüyor → tek kare alınamaz
    expect(planTransfer(owners, w, h, 1, 0, 1)).toEqual([]);
    // 2 kare: köşe kare + ona bağlı uç birlikte alınır
    const t = planTransfer(owners, w, h, 1, 0, 2);
    expect(t).toEqual([5, 10]);
    expect(isConnected(cellsOf(applyTransfer(owners, t, 0), 1), w, h)).toBe(true);
    expect(isConnected(cellsOf(applyTransfer(owners, t, 0), 0), w, h)).toBe(true);
  });
});

describe('validateSelection', () => {
  const { width: w, height: h, owners } = generateMap([0, 1], 20);
  const border = cellsOf(owners, 1).filter((c) => [c - 1, c + 1, c - w, c + w].some((n) => owners[n] === 0 && Math.abs((n % w) - (c % w)) <= 1));

  it('sınırdaki tek kare geçerli', () => {
    expect(validateSelection(owners, w, h, 0, 1, [border[0]]).ok).toBe(true);
  });
  it('kendi bölgesine bitişik olmayan kare geçersiz', () => {
    const far = cellsOf(owners, 1).find((c) => !border.includes(c) && ![c - 1, c + 1, c - w, c + w].some((n) => border.includes(n)))!;
    expect(validateSelection(owners, w, h, 0, 1, [far]).ok).toBe(false);
  });
  it('rakibin karesi olmayan kare geçersiz', () => {
    expect(validateSelection(owners, w, h, 0, 1, [cellsOf(owners, 0)[0]]).ok).toBe(false);
  });
  it('kapasiteyi aşan seçim geçersiz', () => {
    const small = applyTransfer(owners, cellsOf(owners, 0).slice(0, 8), 1); // 0 artık 12 kare
    const res = validateSelection(small, w, h, 0, 1, cellsOf(small, 1).slice(0, 13));
    expect(res.ok).toBe(false);
  });
});

describe('computeWinOdds (küçüklük + streak + özel güçler)', () => {
  it('eşit kare ve sıfır streak ile %50 döner', () => {
    const odds = computeWinOdds({ attackerCells: 20, defenderCells: 20 });
    expect(odds.total).toBe(50);
    expect(odds.underdogBonus).toBe(0);
    expect(odds.streakBonus).toBe(0);
  });

  it('küçük oyuncuya mazlum bonusu verir, büyük oyuncuya vermez', () => {
    const small = computeWinOdds({ attackerCells: 10, defenderCells: 40 });
    const big = computeWinOdds({ attackerCells: 40, defenderCells: 10 });
    expect(small.underdogBonus).toBeGreaterThan(0);
    expect(small.total).toBeGreaterThan(50);
    expect(big.underdogBonus).toBe(0);
    expect(big.total).toBe(50);
  });

  it('streak bonusu her galibiyette +%4 ekler ve doğal tavan %70 i aşmaz', () => {
    const s2 = computeWinOdds({ attackerCells: 20, defenderCells: 20, attackerStreak: 2 });
    expect(s2.streakBonus).toBe(8);
    expect(s2.total).toBe(58);

    const capped = computeWinOdds({ attackerCells: 4, defenderCells: 60, attackerStreak: 5 });
    expect(capped.total).toBe(70);
  });

  it('Keskin Göz (+%15) ve Demir Kalkan (-%10) doğru uygulanır', () => {
    const lucky = computeWinOdds({ attackerCells: 20, defenderCells: 20, attackerLucky: true });
    expect(lucky.total).toBe(65);
    const shielded = computeWinOdds({ attackerCells: 20, defenderCells: 20, defenderShielded: true });
    expect(shielded.total).toBe(40);
  });
});

describe('generateMap presets (lakes, bridges, islands, fortress)', () => {
  for (const preset of MAP_PRESET_OPTIONS) {
    if (preset === 'classic') continue;
    for (const n of [2, 3, 4, 6, 8]) {
      for (const cpp of [12, 20]) {
        it(`${preset} - ${n} oyuncu, ${cpp} kare: eşit kare, tek parça ve bağlı kara`, () => {
          const seats = Array.from({ length: n }, (_, i) => i);
          const { width, height, owners } = generateMap(seats, cpp, preset);
          for (const s of seats) expect(countCells(owners, s)).toBe(cpp);
          assertAllContiguous(owners, width, height, seats);
          const land = owners.map((o, i) => (o >= 0 ? i : -1)).filter((i) => i >= 0);
          expect(isConnected(land, width, height)).toBe(true);
          for (const s of seats) expect(adjacentSeats(owners, width, height, s).length).toBeGreaterThan(0);
        });
      }
    }
  }
});
