import { articulationPoints, isConnected, neighbors } from './grid';
import { adjacentSeats, cellsOf } from './territory';
import type { MapPreset } from './types';

export interface GeneratedMap {
  width: number;
  height: number;
  owners: number[];
}

/**
 * Harita üretimi.
 *
 * Oyuncular satır "bantlarına" yerleştirilir. Her bant içinde kareler sütun sütun yılankavi
 * (boustrophedon) sırayla gezilir ve her oyuncuya ardışık kareler verilir.
 *
 * Preset'ler:
 *   - 'classic': Klasik tek parça bitişik kıta
 *   - 'lakes':   İç göller ve engellerle oyulmuş harita
 *   - 'bridges': Bölgeler arası su kanalları ve dar boğazlar/köprüler
 *
 * Tüm preset'lerde şu değişmezler garanti edilir:
 *   - Her oyuncu tam olarak `cellsPerPlayer` kare alır,
 *   - Her oyuncunun bölgesi tek parçadır,
 *   - Tüm oyuncu kareleri birleşik tek bir kara parçasıdır → herkesin en az bir komşusu vardır.
 */
export function generateMap(
  seats: readonly number[],
  cellsPerPlayer: number,
  preset: MapPreset = 'classic',
): GeneratedMap {
  const n = seats.length;
  if (n < 1) throw new Error('En az bir oyuncu gerekli');

  const extra =
    preset === 'classic'
      ? 0
      : preset === 'lakes'
        ? Math.max(2, Math.round(cellsPerPlayer * 0.2))
        : preset === 'islands'
          ? Math.max(4, Math.round(cellsPerPlayer * 0.3))
          : Math.max(3, Math.round(cellsPerPlayer * 0.25));

  const allocPerPlayer = cellsPerPlayer + extra;

  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  // Oyuncuları bantlara olabildiğince eşit dağıt (ör. 7 → 3,2,2)
  const bandSizes = Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
  const maxBand = Math.max(...bandSizes);

  // Haritanın kareye yakın olması için bant yüksekliği: maxBand * cpp / h ≈ rows * h
  const bandHeight = Math.max(2, Math.round(Math.sqrt((maxBand * allocPerPlayer) / rows)));
  const bandWidths = bandSizes.map((m) => Math.ceil((m * allocPerPlayer) / bandHeight));

  const width = Math.max(...bandWidths);
  const height = rows * bandHeight;
  const owners = new Array<number>(width * height).fill(-1);

  let p = 0;
  bandSizes.forEach((m, b) => {
    const bw = bandWidths[b];
    const x0 = Math.floor((width - bw) / 2);
    const y0 = b * bandHeight;
    const path: number[] = [];
    for (let j = 0; j < bw; j++) {
      for (let t = 0; t < bandHeight; t++) {
        const y = y0 + (j % 2 === 0 ? t : bandHeight - 1 - t);
        path.push(y * width + x0 + j);
      }
    }
    for (let q = 0; q < m; q++) {
      const seat = seats[p++];
      for (let s = 0; s < allocPerPlayer; s++) owners[path[q * allocPerPlayer + s]] = seat;
    }
  });

  if (extra > 0) {
    carveObstacles(owners, width, height, seats, extra, bandHeight, preset);
  }

  return { width, height, owners };
}

function carveObstacles(
  owners: number[],
  w: number,
  h: number,
  seats: readonly number[],
  extraPerPlayer: number,
  bandHeight: number,
  preset: MapPreset,
) {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;

  for (let step = 0; step < extraPerPlayer; step++) {
    for (const seat of seats) {
      const myCells = new Set(cellsOf(owners, seat));
      const myCut = articulationPoints(myCells, w, h);

      const candidates = [...myCells].filter((c) => !myCut.has(c));
      if (candidates.length === 0) continue;

      // Preset'e göre aday kareleri puanla (yüksek puanlı önce oyulur)
      candidates.sort((a, b) => {
        const scoreDiff =
          scoreCarveCandidate(b, owners, w, h, seat, cx, cy, bandHeight, preset) -
          scoreCarveCandidate(a, owners, w, h, seat, cx, cy, bandHeight, preset);
        return scoreDiff !== 0 ? scoreDiff : a - b;
      });

      for (const c of candidates) {
        owners[c] = -1;
        const land = owners.map((o, idx) => (o >= 0 ? idx : -1)).filter((idx) => idx >= 0);
        const allConnected =
          isConnected(land, w, h) &&
          seats.every((s) => adjacentSeats(owners, w, h, s).length > 0);
        if (allConnected) {
          break;
        }
        // Bağlantıyı bozduysa geri al ve sıradaki adayı dene
        owners[c] = seat;
      }
    }
  }
}

function scoreCarveCandidate(
  c: number,
  owners: readonly number[],
  w: number,
  h: number,
  seat: number,
  cx: number,
  cy: number,
  bandHeight: number,
  preset: MapPreset,
): number {
  const x = c % w;
  const y = (c - x) / w;
  const nbrs = neighbors(c, w, h);

  const waterNeighbors = nbrs.filter((n) => owners[n] === -1).length;
  const enemyNeighbors = nbrs.filter((n) => owners[n] >= 0 && owners[n] !== seat).length;

  if (preset === 'lakes') {
    // Göller: merkeze yakın, mevcut göl karelerine komşu ama çok fazla kenarda olmayan kareler
    const distCenter = Math.hypot(x - cx, y - cy);
    const onOuterRim = x === 0 || x === w - 1 || y === 0 || y === h - 1 ? -4 : 2;
    const lakeCluster = waterNeighbors >= 1 && waterNeighbors <= 2 ? 5 : 0;
    return onOuterRim + lakeCluster + enemyNeighbors * 2 - distCenter * 0.35;
  }

  if (preset === 'islands') {
    // Takımadalar: dış kenarlardan içeri koylar oyar, bölgeleri yarımada/ada zincirine dönüştürür
    const onOuterRim = x === 0 || x === w - 1 || y === 0 || y === h - 1 ? 6 : 0;
    const cornerBoost = (x <= 1 || x >= w - 2) && (y <= 1 || y >= h - 2) ? 4 : 0;
    const bayGrow = waterNeighbors >= 1 && waterNeighbors <= 2 ? 5 : waterNeighbors >= 3 ? -2 : 0;
    const wave = (x + y) % 2 === 0 ? 1.5 : 0;
    return onOuterRim + cornerBoost + bayGrow + enemyNeighbors * 3 + wave;
  }

  if (preset === 'fortress') {
    // Kale Surları: merkezin etrafında dairesel hendek halkası oyarak merkez kaleyi dış halkadan ayırır
    const distCenter = Math.hypot(x - cx, y - cy);
    const ringRadius = Math.max(1.8, Math.min(w, h) * 0.29);
    const ringProximity = Math.max(0, 8 - Math.abs(distCenter - ringRadius) * 3.2);
    const moatChain = waterNeighbors >= 1 && waterNeighbors <= 2 ? 4 : 0;
    return ringProximity + moatChain + enemyNeighbors * 2.5;
  }

  // 'bridges' (Boğazlar & Köprüler): oyuncular arası sınırları oyarak dar geçitler/köprüler bırakır
  const onBandSeam = y % bandHeight === 0 || y % bandHeight === bandHeight - 1 ? 4 : 0;
  return enemyNeighbors * 6 + onBandSeam + (waterNeighbors === 1 ? 3 : 0);
}

/** Fisher–Yates karıştırma (rastgelelik kaynağı enjekte edilebilir). */
export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
