import { useCountdown, usePlayersBySeat, useSeatControl } from '../hooks/useGame';
import { fmtPct } from '../i18n';
import { useStore } from '../store';
import { PlayerName } from './PlayerName';

export function TurnBanner() {
  const room = useStore((s) => s.room)!;
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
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
      status = tr ? 'Hedefini ve miktarını seç' : 'Pick a target and claim amount';
    } else if (game.draft && defender) {
      status = tr ? (
        <>
          🎯 <PlayerName seat={defender.seat} name={defender.name} /> bölgesinden <b>{game.draft.winCells.length}</b>{' '}
          kare seçiyor ({fmtPct(game.draft.odds.total, lang)} şans)…
        </>
      ) : (
        <>
          🎯 Targeting <b>{game.draft.winCells.length}</b> {game.draft.winCells.length === 1 ? 'cell' : 'cells'} from{' '}
          <PlayerName seat={defender.seat} name={defender.name} /> ({fmtPct(game.draft.odds.total, lang)})…
        </>
      );
    } else {
      status = tr ? 'Komşularını inceliyor, hedef seçiyor…' : 'Scouting borders and choosing a target…';
    }
  } else if (activeAttack && defender) {
    status = tr ? (
      <>
        ⚔️ <PlayerName seat={defender.seat} name={defender.name} /> oyuncusundan <b>{activeAttack.winCells.length}</b>{' '}
        kare istiyor ({fmtPct(activeAttack.odds.total, lang)} şans)
        {game.stage === 'calling' ? ' — yazı tura seçiliyor…' : ' — para havada!'}
      </>
    ) : (
      <>
        ⚔️ Claiming <b>{activeAttack.winCells.length}</b> {activeAttack.winCells.length === 1 ? 'cell' : 'cells'} from{' '}
        <PlayerName seat={defender.seat} name={defender.name} /> ({fmtPct(activeAttack.odds.total, lang)})
        {game.stage === 'calling' ? ' — calling coin flip…' : ' — coin in the air!'}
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
        <span className="turn-banner__label">
          {tr ? `Tur ${game.turnNumber}` : `Turn ${game.turnNumber}`}
        </span>
        <strong>
          {isSelf ? (
            tr ? (
              'Senin sıran!'
            ) : (
              'Your turn!'
            )
          ) : (
            <>
              <PlayerName seat={current.seat} name={current.name} />
              {mine && (tr ? ' — sıra sende!' : ' — your turn!')}
            </>
          )}
        </strong>
        <span className="turn-banner__status">{status}</span>
      </div>
      <ol className="turn-order" aria-label={tr ? 'Sıra düzeni' : 'Turn order'}>
        {order.map((p, i) => (
          <li
            key={p.id}
            className={i === 0 ? 'is-now' : ''}
            style={{ '--pc': p.color } as React.CSSProperties}
            title={p.name}
          >
            {p.name.slice(0, 1).toLocaleUpperCase(lang)}
          </li>
        ))}
      </ol>
      {remaining !== null && total > 0 && (
        <div
          className={`timer ${low ? 'is-low' : ''}`}
          aria-label={tr ? `${Math.ceil(remaining)} saniye kaldı` : `${Math.ceil(remaining)} seconds left`}
        >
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
