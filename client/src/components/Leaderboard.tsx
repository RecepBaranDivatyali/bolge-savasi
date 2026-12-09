import { useCounts, useMe } from '../hooks/useGame';
import { useStore } from '../store';
import { ColorDot } from './PlayerName';

export function Leaderboard() {
  const room = useStore((s) => s.room)!;
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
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
        <h2>{tr ? 'Skor tablosu' : 'Leaderboard'}</h2>
        <span className="muted small">
          {total} {tr ? 'kare' : 'cells'}
        </span>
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
                {p.id === me?.id && <span className="tag">{tr ? 'sen' : 'you'}</span>}
                {me && p.controllerId === me.id && <span className="tag">{tr ? 'bu cihaz' : 'local'}</span>}
                {!p.eliminated && p.shielded && (
                  <span className="tag tag--shield" title={tr ? 'Demir Kalkan aktif' : 'Iron Shield active'}>
                    🛡️
                  </span>
                )}
                {!p.eliminated && p.streak > 0 && (
                  <span className="tag tag--streak" title={tr ? `${p.streak} galibiyet serisi` : `${p.streak} win streak`}>
                    🔥{p.streak}
                  </span>
                )}
                {!p.eliminated && (
                  <span className="tag tag--energy" title={tr ? `${p.energy} enerji` : `${p.energy} energy`}>
                    ⚡{p.energy}
                  </span>
                )}
                {p.left ? (
                  <span className="tag tag--warn">{tr ? 'ayrıldı' : 'left'}</span>
                ) : !p.connected ? (
                  <span className="tag tag--warn">{tr ? 'bağlantı yok' : 'offline'}</span>
                ) : null}
              </span>
              {canKick(p) && (
                <button
                  className="lb__kick"
                  title={tr ? `${p.name} oyuncusunu at` : `Kick ${p.name}`}
                  aria-label={tr ? `${p.name} oyuncusunu at` : `Kick ${p.name}`}
                  onClick={() =>
                    confirm(
                      tr
                        ? `${p.name} oyundan atılsın mı? Sırası hep atlanır, bölgesi haritada kalır.`
                        : `Kick ${p.name}? Their turns will be skipped while their territory remains on the map.`,
                    ) && kick(p.id)
                  }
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
