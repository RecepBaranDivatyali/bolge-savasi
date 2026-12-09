import { memo, useMemo, useState, type CSSProperties } from 'react';
import { PLAYER_COLORS, type GameState, type PlayerView } from '@bolge/shared';
import { useStore } from '../store';

export interface BoardProps {
  game: GameState;
  mySeat: number | null;
  /** Tıklanabilir (hedef alınabilir) oyuncular */
  targetableSeats: ReadonlySet<number>;
  /** Doluysa sadece bu oyuncular parlak, diğerleri soluk gösterilir */
  focusSeats: ReadonlySet<number> | null;
  /** Kazanılırsa saldırana geçecek kareler */
  winCells: ReadonlySet<number>;
  /** Kaybedilirse savunana geçecek kareler */
  lossCells: ReadonlySet<number>;
  /** Saldıranın koltuğu (önizleme renklendirmesi için) */
  attackerSeat: number | null;
  defenderSeat: number | null;
  /** Para havadayken önizleme yanıp söner */
  suspense: boolean;
  names: ReadonlyMap<number, string>;
  playersBySeat?: ReadonlyMap<number, PlayerView>;
  onCellClick?: (index: number) => void;
}

const color = (seat: number) => PLAYER_COLORS[seat % PLAYER_COLORS.length];
const EDGE = 'rgba(5, 8, 20, 0.85)';

/** Her karenin, sahibi farklı olan komşularına doğru kalın sınır gölgesi. */
function useEdges(owners: number[], w: number, h: number) {
  return useMemo(() => {
    const out: string[] = new Array(owners.length);
    for (let i = 0; i < owners.length; i++) {
      const o = owners[i];
      if (o < 0) {
        out[i] = '';
        continue;
      }
      const x = i % w;
      const y = (i - x) / w;
      const parts: string[] = [];
      if (y === 0 || owners[i - w] !== o) parts.push(`inset 0 2px 0 ${EDGE}`);
      if (x === w - 1 || owners[i + 1] !== o) parts.push(`inset -2px 0 0 ${EDGE}`);
      if (y === h - 1 || owners[i + w] !== o) parts.push(`inset 0 -2px 0 ${EDGE}`);
      if (x === 0 || owners[i - 1] !== o) parts.push(`inset 2px 0 0 ${EDGE}`);
      out[i] = parts.join(', ');
    }
    return out;
  }, [owners, w, h]);
}

/** Her bölgenin ağırlık merkezine en yakın (bölge içindeki) kare — etiket konumu. */
function useLabels(owners: number[], w: number) {
  return useMemo(() => {
    const acc = new Map<number, { sx: number; sy: number; cells: number[] }>();
    owners.forEach((o, i) => {
      if (o < 0) return;
      const a = acc.get(o) ?? { sx: 0, sy: 0, cells: [] };
      a.sx += i % w;
      a.sy += Math.floor(i / w);
      a.cells.push(i);
      acc.set(o, a);
    });
    const labels: { seat: number; x: number; y: number; count: number }[] = [];
    for (const [seat, a] of acc) {
      const cx = a.sx / a.cells.length;
      const cy = a.sy / a.cells.length;
      let best = a.cells[0];
      let bd = Infinity;
      for (const c of a.cells) {
        const d = (c % w - cx) ** 2 + (Math.floor(c / w) - cy) ** 2;
        if (d < bd) (bd = d), (best = c);
      }
      labels.push({ seat, x: best % w, y: Math.floor(best / w), count: a.cells.length });
    }
    return labels;
  }, [owners, w]);
}

export const Board = memo(function Board(props: BoardProps) {
  const {
    game,
    mySeat,
    targetableSeats,
    focusSeats,
    winCells,
    lossCells,
    attackerSeat,
    defenderSeat,
    suspense,
    names,
    playersBySeat,
    onCellClick,
  } = props;
  const { width: w, height: h, owners } = game;
  const lang = useStore((s) => s.lang);
  const edges = useEdges(owners, w, h);
  const labels = useLabels(owners, w);
  const changed = useMemo(() => new Set(game.lastChanged), [game.lastChanged]);
  // Fareyle üzerine gelinen hedef bölgenin tamamı vurgulanır
  const [hover, setHover] = useState<number | null>(null);
  const hoverSeat = onCellClick ? hover : null;

  // Seçilen / saldırılan blokların (winCells) harita üzerindeki merkezi (canlı savaş etiketi için)
  const battleCenter = useMemo(() => {
    if (winCells.size === 0 || attackerSeat === null || defenderSeat === null) return null;
    let sx = 0;
    let sy = 0;
    for (const c of winCells) {
      sx += c % w;
      sy += Math.floor(c / w);
    }
    return {
      x: sx / winCells.size,
      y: sy / winCells.size,
      count: winCells.size,
    };
  }, [winCells, attackerSeat, defenderSeat, w]);

  return (
    <div
      className={`board ${suspense ? 'board--suspense' : ''}`}
      style={{ '--cols': w, '--rows': h, aspectRatio: `${w} / ${h}` } as CSSProperties}
    >
      <div className="board__grid" onMouseLeave={() => setHover(null)}>
        {owners.map((o, i) => {
          if (o < 0) return <div key={i} className="cell cell--void" />;
          const isWin = winCells.has(i);
          const isLoss = lossCells.has(i);
          const dim = focusSeats !== null && !focusSeats.has(o) && !isWin && !isLoss;
          const clickable = !!onCellClick && targetableSeats.has(o);
          const flash = changed.has(i);
          const cls = [
            'cell',
            o === mySeat && 'cell--mine',
            dim && 'cell--dim',
            clickable && 'cell--target',
            clickable && hoverSeat === o && 'cell--hover',
            isWin && 'cell--win',
            isLoss && 'cell--loss',
            flash && 'cell--flash',
          ]
            .filter(Boolean)
            .join(' ');
          const style = {
            '--c': color(o),
            '--to': isWin && attackerSeat !== null ? color(attackerSeat) : isLoss && defenderSeat !== null ? color(defenderSeat) : undefined,
            boxShadow: edges[i],
          } as CSSProperties;
          return (
            <div
              // Değişen kareler yeniden bağlanır → ele geçirme animasyonu her seferinde tetiklenir
              key={flash ? `${i}-${game.changeId}` : i}
              className={cls}
              style={style}
              onClick={clickable ? () => onCellClick!(i) : undefined}
              onMouseEnter={clickable ? () => setHover(o) : undefined}
            />
          );
        })}
      </div>
      <div className="board__labels" aria-hidden>
        {labels.map((l) => {
          const p = playersBySeat?.get(l.seat);
          return (
            <span
              key={l.seat}
              className={`region-label ${l.seat === mySeat ? 'is-me' : ''}`}
              style={{ left: `${((l.x + 0.5) / w) * 100}%`, top: `${((l.y + 0.5) / h) * 100}%` }}
            >
              <b>
                {l.count}
                {p?.shielded ? ' 🛡️' : ''}
                {p && p.streak >= 2 ? ` 🔥${p.streak}` : ''}
              </b>
              <small>{names.get(l.seat)?.slice(0, 8)}</small>
            </span>
          );
        })}
        {battleCenter && attackerSeat !== null && defenderSeat !== null && (
          <span
            className="battle-callout"
            style={
              {
                left: `${((battleCenter.x + 0.5) / w) * 100}%`,
                top: `${((battleCenter.y + 0.5) / h) * 100}%`,
                '--ac': color(attackerSeat),
              } as CSSProperties
            }
          >
            ⚔️ <b>{battleCenter.count}</b> {lang === 'tr' ? 'kare' : battleCenter.count === 1 ? 'cell' : 'cells'}
          </span>
        )}
      </div>
    </div>
  );
});
