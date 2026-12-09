import { useEffect } from 'react';
import { useCounts, useMe, usePlayersBySeat } from '../hooks/useGame';
import type { Lang } from '../i18n';
import { playVictory } from '../sound';
import { useStore } from '../store';
import { ColorDot } from './PlayerName';

function duration(ms: number, lang: Lang) {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  if (lang === 'tr') return m ? `${m} dk ${s % 60} sn` : `${s} sn`;
  return m ? `${m}m ${s % 60}s` : `${s}s`;
}

export function GameOver({ onHide }: { onHide: () => void }) {
  const room = useStore((s) => s.room)!;
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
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
        <h2>
          {iWon
            ? tr
              ? 'Haritanın hakimi sensin!'
              : 'You conquered the map!'
            : winner
              ? tr
                ? `${winner.name} kazandı!`
                : `${winner.name} wins!`
              : tr
                ? 'Oyun sona erdi'
                : 'Match over'}
        </h2>
        <p className="muted">
          {game.turnNumber} {tr ? 'tur' : 'turns'} · {duration((game.endedAt ?? Date.now()) - game.startedAt, lang)} ·{' '}
          {attacks.length} {tr ? 'saldırı' : 'attacks'}
          {biggest && biggest.kind === 'attack' && (
            <>
              {' '}
              · {tr ? 'En büyük hamle:' : 'Biggest swing:'} {biggest.a.name} ({biggest.success ? '+' : '−'}
              {biggest.amount})
            </>
          )}
        </p>

        <div className="table-wrap">
          <table className="stats">
            <thead>
              <tr>
                <th>#</th>
                <th>{tr ? 'Oyuncu' : 'Player'}</th>
                <th title={tr ? 'Oyun sonu kare sayısı' : 'Final cell count'}>{tr ? 'Kare' : 'Cells'}</th>
                <th title={tr ? 'Kazanılan / toplam saldırı' : 'Attacks won / total'}>{tr ? 'Saldırı' : 'Attack'}</th>
                <th title={tr ? 'Kazanılan / toplam savunma' : 'Defenses won / total'}>{tr ? 'Savunma' : 'Defend'}</th>
                <th title={tr ? 'En yüksek galibiyet serisi' : 'Best win streak'}>{tr ? 'En İyi Seri' : 'Best Streak'}</th>
                <th title={tr ? 'Kullanılan özel güç sayısı' : 'Special powers used'}>{tr ? 'Güç' : 'Powers'}</th>
                <th title={tr ? 'Kazanılan − kaybedilen kare' : 'Cells gained − lost'}>+/−</th>
                <th title={tr ? 'Ulaşılan en yüksek kare sayısı' : 'Peak territory size'}>{tr ? 'Zirve' : 'Peak'}</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((p) => (
                <tr key={p.id} className={p.id === me?.id ? 'is-me' : ''}>
                  <td>
                    {p.stats.placement === 1
                      ? '🥇'
                      : p.stats.placement === 2
                        ? '🥈'
                        : p.stats.placement === 3
                          ? '🥉'
                          : p.stats.placement}
                  </td>
                  <td className="stats__name">
                    <ColorDot seat={p.seat} /> {p.botDifficulty ? '🤖 ' : ''}
                    {p.name}
                    {p.left && <span className="tag tag--warn">{tr ? 'ayrıldı' : 'left'}</span>}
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
                    <span className="win">+{p.stats.cellsGained}</span>{' '}
                    <span className="lose">−{p.stats.cellsLost}</span>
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
              {tr ? 'Tekrar oyna (lobiye dön)' : 'Play again (back to lobby)'}
            </button>
          ) : (
            <span className="muted small">
              {tr ? 'Kurucunun yeni oyun başlatması bekleniyor…' : 'Waiting for host to start a new match…'}
            </span>
          )}
          <div className="row gap">
            <button className="btn btn--ghost" onClick={onHide}>
              {tr ? 'Haritayı gör' : 'View map'}
            </button>
            <button className="btn btn--ghost" onClick={leaveRoom}>
              {tr ? 'Ana menü' : 'Main menu'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
