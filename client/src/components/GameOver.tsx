import { useEffect } from 'react';
import { useCounts, useMe, usePlayersBySeat } from '../hooks/useGame';
import { playVictory } from '../sound';
import { useStore } from '../store';
import { ColorDot } from './PlayerName';

function duration(ms: number) {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m} dk ${s % 60} sn` : `${s} sn`;
}

export function GameOver({ onHide }: { onHide: () => void }) {
  const room = useStore((s) => s.room)!;
  const game = room.game!;
  const { backToLobby, leaveRoom } = useStore.getState();
  const me = useMe();
  const bySeat = usePlayersBySeat();
  const counts = useCounts();
  const winner = game.winnerSeat !== null ? bySeat.get(game.winnerSeat) : undefined;
  const iWon = !!winner && winner.id === me?.id;
  const ranked = [...room.players].sort((a, b) => (a.stats.placement ?? 99) - (b.stats.placement ?? 99));
  const attacks = room.log.filter((l) => l.kind === 'attack');
  const biggest = attacks.reduce<null | (typeof attacks)[number]>(
    (best, l) => (l.kind === 'attack' && (!best || (best.kind === 'attack' && l.amount > best.amount)) ? l : best),
    null,
  );

  useEffect(() => {
    playVictory();
  }, []);

  return (
    <div className="gameover" role="dialog" aria-modal>
      <div className="gameover__card card">
        <div className="gameover__trophy" style={{ '--pc': winner?.color ?? '#fff' } as React.CSSProperties}>
          🏆
        </div>
        <h2>{iWon ? 'Haritanın hakimi sensin!' : winner ? `${winner.name} kazandı!` : 'Oyun sona erdi'}</h2>
        <p className="muted">
          {game.turnNumber} tur · {duration((game.endedAt ?? Date.now()) - game.startedAt)} · {attacks.length} saldırı
          {biggest && biggest.kind === 'attack' && (
            <>
              {' '}
              · En büyük hamle: {biggest.a.name} ({biggest.success ? '+' : '−'}
              {biggest.amount})
            </>
          )}
        </p>

        <div className="table-wrap">
          <table className="stats">
            <thead>
              <tr>
                <th>#</th>
                <th>Oyuncu</th>
                <th title="Oyun sonu kare sayısı">Kare</th>
                <th title="Kazanılan / toplam saldırı">Saldırı</th>
                <th title="Kazanılan / toplam savunma">Savunma</th>
                <th title="En yüksek galibiyet serisi">En İyi Seri</th>
                <th title="Kullanılan özel güç sayısı">Güç</th>
                <th title="Kazanılan − kaybedilen kare">+/−</th>
                <th title="Ulaşılan en yüksek kare sayısı">Zirve</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((p) => (
                <tr key={p.id} className={p.id === me?.id ? 'is-me' : ''}>
                  <td>{p.stats.placement === 1 ? '🥇' : p.stats.placement === 2 ? '🥈' : p.stats.placement === 3 ? '🥉' : p.stats.placement}</td>
                  <td className="stats__name">
                    <ColorDot seat={p.seat} /> {p.botDifficulty ? '🤖 ' : ''}{p.name}
                    {p.left && <span className="tag tag--warn">ayrıldı</span>}
                  </td>
                  <td>{counts.get(p.seat) ?? 0}</td>
                  <td>
                    {p.stats.attackWins}/{p.stats.attacks}
                  </td>
                  <td>
                    {p.stats.defendWins}/{p.stats.defends}
                  </td>
                  <td>{p.stats.bestStreak > 0 ? `🔥 ${p.stats.bestStreak}` : '—'}</td>
                  <td>{p.stats.powersUsed > 0 ? `⚡ ${p.stats.powersUsed}` : '—'}</td>
                  <td>
                    <span className="win">+{p.stats.cellsGained}</span> <span className="lose">−{p.stats.cellsLost}</span>
                  </td>
                  <td>{p.stats.peakCells}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="gameover__actions">
          {me?.isHost ? (
            <button className="btn btn--primary btn--lg" onClick={() => backToLobby()}>
              Tekrar oyna (lobiye dön)
            </button>
          ) : (
            <span className="muted small">Kurucunun yeni oyun başlatması bekleniyor…</span>
          )}
          <div className="row gap">
            <button className="btn btn--ghost" onClick={onHide}>
              Haritayı gör
            </button>
            <button className="btn btn--ghost" onClick={leaveRoom}>
              Ana menü
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
