import { useCountdown, usePlayersBySeat, useSeatControl } from '../hooks/useGame';
import { useStore } from '../store';
import { PlayerName } from './PlayerName';

export function TurnBanner() {
  const room = useStore((s) => s.room)!;
  const game = room.game!;
  const { me, mine: myPlayers } = useSeatControl();
  const bySeat = usePlayersBySeat();
  const remaining = useCountdown(game.turnEndsAt);
  const current = bySeat.get(game.turnSeat);
  const mine = myPlayers.some((p) => p.seat === game.turnSeat);
  const isSelf = me?.seat === game.turnSeat;
  const total = room.settings.turnSeconds;
  const activeAttack = game.pending ?? game.draft;
  const defender = activeAttack ? bySeat.get(activeAttack.defenderSeat) : undefined;

  if (room.phase !== 'playing' || !current) return null;

  let status: React.ReactNode;
  if (game.stage === 'planning') {
    if (mine) {
      status = 'Hedefini ve miktarını seç';
    } else if (game.draft && defender) {
      status = (
        <>
          🎯 <PlayerName seat={defender.seat} name={defender.name} /> bölgesinden <b>{game.draft.winCells.length}</b> kare
          seçiyor (%{game.draft.odds.total} şans)…
        </>
      );
    } else {
      status = 'Komşularını inceliyor, hedef seçiyor…';
    }
  } else if (activeAttack && defender) {
    status = (
      <>
        ⚔️ <PlayerName seat={defender.seat} name={defender.name} /> oyuncusundan <b>{activeAttack.winCells.length}</b> kare
        istiyor (%{activeAttack.odds.total} şans)
        {game.stage === 'calling' ? ' — yazı tura seçiliyor…' : ' — para havada!'}
      </>
    );
  }

  const low = remaining !== null && remaining <= 5;

  // Sıra düzeni: şimdiki oyuncudan başlayarak koltuk sırasıyla, oyunda kalanlar
  const active = room.players.filter((p) => !p.eliminated && !p.left);
  const idx = active.findIndex((p) => p.seat === game.turnSeat);
  const order = idx >= 0 ? [...active.slice(idx), ...active.slice(0, idx)] : active;

  return (
    <div className={`turn-banner ${mine ? 'is-mine' : ''}`} style={{ '--pc': current.color } as React.CSSProperties}>
      <div className="turn-banner__who">
        <span className="turn-banner__label">Tur {game.turnNumber}</span>
        <strong>
          {isSelf ? (
            'Senin sıran!'
          ) : (
            <>
              <PlayerName seat={current.seat} name={current.name} />
              {mine && ' — sıra sende!'}
            </>
          )}
        </strong>
        <span className="turn-banner__status">{status}</span>
      </div>
      <ol className="turn-order" aria-label="Sıra düzeni">
        {order.map((p, i) => (
          <li key={p.id} className={i === 0 ? 'is-now' : ''} style={{ '--pc': p.color } as React.CSSProperties} title={p.name}>
            {p.name.slice(0, 1).toLocaleUpperCase('tr')}
          </li>
        ))}
      </ol>
      {remaining !== null && total > 0 && (
        <div className={`timer ${low ? 'is-low' : ''}`} aria-label={`${Math.ceil(remaining)} saniye kaldı`}>
          <svg viewBox="0 0 36 36">
            <circle className="timer__track" cx="18" cy="18" r="15.5" />
            <circle
              className="timer__fill"
              cx="18"
              cy="18"
              r="15.5"
              style={{ strokeDashoffset: `${97.4 * (1 - remaining / total)}` }}
            />
          </svg>
          <span>{Math.ceil(remaining)}</span>
        </div>
      )}
    </div>
  );
}
