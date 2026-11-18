import { useCounts, useMe } from '../hooks/useGame';
import { useStore } from '../store';
import { ColorDot } from './PlayerName';

export function Leaderboard() {
  const room = useStore((s) => s.room)!;
  const game = room.game!;
  const counts = useCounts();
  const me = useMe();
  const kick = useStore((s) => s.kick);
  const canKick = (p: { id: string; left: boolean; eliminated: boolean }) =>
    !!me?.isHost && room.phase === 'playing' && p.id !== me.id && !p.left && !p.eliminated;
  const total = game.owners.filter((o) => o >= 0).length;

  const rows = [...room.players].sort(
    (a, b) => (counts.get(b.seat) ?? 0) - (counts.get(a.seat) ?? 0) || a.seat - b.seat,
  );

  return (
    <section className="card leaderboard">
      <div className="card__head">
        <h2>Skor tablosu</h2>
        <span className="muted small">{total} kare</span>
      </div>
      <ol className="lb">
        {rows.map((p, i) => {
          const n = counts.get(p.seat) ?? 0;
          const turn = room.phase === 'playing' && game.turnSeat === p.seat;
          return (
            <li
              key={p.id}
              className={`lb__row ${p.eliminated ? 'is-out' : ''} ${turn ? 'is-turn' : ''} ${p.id === me?.id ? 'is-me' : ''}`}
            >
              <span className="lb__rank">{p.eliminated ? '💀' : i + 1}</span>
              <ColorDot seat={p.seat} />
              <span className="lb__name">
                {p.botDifficulty && '🤖 '}
                {p.name}
                {p.id === me?.id && <span className="tag">sen</span>}
                {me && p.controllerId === me.id && <span className="tag">bu cihaz</span>}
                {!p.eliminated && p.shielded && (
                  <span className="tag tag--shield" title="Demir Kalkan aktif">
                    🛡️
                  </span>
                )}
                {!p.eliminated && p.streak > 0 && (
                  <span className="tag tag--streak" title={`${p.streak} galibiyet serisi`}>
                    🔥{p.streak}
                  </span>
                )}
                {!p.eliminated && (
                  <span className="tag tag--energy" title={`${p.energy} enerji`}>
                    ⚡{p.energy}
                  </span>
                )}
                {p.left ? (
                  <span className="tag tag--warn">ayrıldı</span>
                ) : !p.connected ? (
                  <span className="tag tag--warn">bağlantı yok</span>
                ) : null}
              </span>
              {canKick(p) && (
                <button
                  className="lb__kick"
                  title={`${p.name} oyuncusunu at`}
                  aria-label={`${p.name} oyuncusunu at`}
                  onClick={() => confirm(`${p.name} oyundan atılsın mı? Sırası hep atlanır, bölgesi haritada kalır.`) && kick(p.id)}
                >
                  ✕
                </button>
              )}
              <span className="lb__count">{n}</span>
              <span className="lb__bar" aria-hidden>
                <span style={{ width: `${(n / total) * 100}%`, background: p.color }} />
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
