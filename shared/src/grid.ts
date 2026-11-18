/**
 * Izgara üzerinde 4-komşuluk (yukarı/sağ/aşağı/sol) graf yardımcıları.
 * Kare indeksi: i = y * width + x
 */

export function neighbors(i: number, w: number, h: number): number[] {
  const x = i % w;
  const y = (i - x) / w;
  const out: number[] = [];
  if (y > 0) out.push(i - w);
  if (x < w - 1) out.push(i + 1);
  if (y < h - 1) out.push(i + w);
  if (x > 0) out.push(i - 1);
  return out;
}

/** Küme tek parça mı? (Boş ve tek elemanlı kümeler bağlı sayılır.) */
export function isConnected(cells: Iterable<number>, w: number, h: number): boolean {
  const set = cells instanceof Set ? (cells as Set<number>) : new Set(cells);
  if (set.size <= 1) return true;
  const start = set.values().next().value as number;
  const seen = new Set<number>([start]);
  const stack = [start];
  while (stack.length) {
    const c = stack.pop()!;
    for (const n of neighbors(c, w, h)) {
      if (set.has(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === set.size;
}

/** Bağlı bileşenler. Her bileşen artan sıralı döner, bileşenler ilk elemanına göre sıralıdır. */
export function components(set: Set<number>, w: number, h: number): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  const ordered = [...set].sort((a, b) => a - b);
  for (const s of ordered) {
    if (seen.has(s)) continue;
    const comp: number[] = [];
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const c = stack.pop()!;
      comp.push(c);
      for (const n of neighbors(c, w, h)) {
        if (set.has(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
    comp.sort((a, b) => a - b);
    out.push(comp);
  }
  return out;
}

/**
 * Eklem noktaları (articulation points): çıkarıldığında kümeyi ikiye bölen kareler.
 * Tarjan algoritması, özyinelemesiz (iteratif) uygulama.
 */
export function articulationPoints(set: Set<number>, w: number, h: number): Set<number> {
  const disc = new Map<number, number>();
  const low = new Map<number, number>();
  const result = new Set<number>();
  let time = 0;

  for (const root of set) {
    if (disc.has(root)) continue;
    disc.set(root, time);
    low.set(root, time);
    time++;
    let rootChildren = 0;

    // yığın elemanı: [kare, ebeveyn, komşu listesi, sıradaki komşu indeksi]
    const stack: Array<[number, number, number[], number]> = [[root, -1, neighbors(root, w, h), 0]];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const [u, parent, nbrs] = frame;
      if (frame[3] < nbrs.length) {
        const v = nbrs[frame[3]++];
        if (!set.has(v)) continue;
        if (!disc.has(v)) {
          disc.set(v, time);
          low.set(v, time);
          time++;
          if (u === root) rootChildren++;
          stack.push([v, u, neighbors(v, w, h), 0]);
        } else if (v !== parent) {
          low.set(u, Math.min(low.get(u)!, disc.get(v)!));
        }
      } else {
        stack.pop();
        if (parent !== -1) {
          low.set(parent, Math.min(low.get(parent)!, low.get(u)!));
          if (parent !== root && low.get(u)! >= disc.get(parent)!) result.add(parent);
        }
      }
    }
    if (rootChildren > 1) result.add(root);
  }
  return result;
}
