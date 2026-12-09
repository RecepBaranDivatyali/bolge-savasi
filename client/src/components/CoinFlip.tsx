import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { COIN_SPIN_MS, type CoinSide, type PendingAttack } from '@bolge/shared';
import { usePlayersBySeat, useSeatControl } from '../hooks/useGame';
import { COIN_FACE_TEXT, COIN_TEXT, fmtPct, type Lang } from '../i18n';
import { playAttackLose, playAttackWin, playCoinSpin, playShieldBreak } from '../sound';
import { useStore } from '../store';
import { PlayerName } from './PlayerName';

function Coin({ spinTo, lang }: { spinTo?: CoinSide; lang: Lang }) {
  // Heads/Yazı face 0°, Tails/Tura face 180°. Spins 6 full turns and lands on the result face.
  const end = spinTo ? 360 * 6 + (spinTo === 'tura' ? 180 : 0) : 0;
  const faces = COIN_FACE_TEXT[lang];
  return (
    <div className={`coin-stage ${spinTo ? 'is-tossing' : ''}`}>
      <div
        className={`coin ${spinTo ? 'is-spinning' : 'is-idle'}`}
        style={{ '--end': `${end}deg`, '--spin-ms': `${COIN_SPIN_MS}ms` } as CSSProperties}
      >
        <div className="coin__face coin__face--yazi">
          <span className="coin__big">1</span>
          <span className="coin__txt">{faces.yazi}</span>
        </div>
        <div className="coin__face coin__face--tura">
          <span className="coin__big">☾★</span>
          <span className="coin__txt">{faces.tura}</span>
        </div>
      </div>
      <div className="coin-shadow" />
    </div>
  );
}

const LINGER_MS = 1400;

export function CoinFlip() {
  const game = useStore((s) => s.room?.game);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
  const { callCoin, cancelAttack } = useStore.getState();
  const { me, mine: myPlayers } = useSeatControl();
  const bySeat = usePlayersBySeat();
  const [flip, setFlip] = useState<{ pending: PendingAttack; turn: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const lingerRef = useRef<number | null>(null);

  const flipping = game?.stage === 'flipping' && !!game.pending?.result;

  // Para atışı başladığında anlık görüntüyü sakla (sunucu sonucu uyguladıktan sonra da kısa süre göster)
  useEffect(() => {
    if (flipping && game) {
      if (lingerRef.current) {
        clearTimeout(lingerRef.current);
        lingerRef.current = null;
      }
      setFlip((prev) => (prev?.turn === game.turnNumber ? prev : { pending: game.pending!, turn: game.turnNumber }));
    } else if (flip && !lingerRef.current) {
      lingerRef.current = window.setTimeout(() => {
        lingerRef.current = null;
        setFlip(null);
      }, LINGER_MS);
    }
  }, [flipping, game, flip]);

  useEffect(() => {
    if (!flip) return;
    setRevealed(false);
    playCoinSpin();
    const t = setTimeout(() => {
      setRevealed(true);
      const pa = flip.pending;
      const attacker = bySeat.get(pa.attackerSeat);
      const defender = bySeat.get(pa.defenderSeat);
      const iAmDefender = me?.seat === pa.defenderSeat;
      if (pa.shieldTriggered && pa.success) playShieldBreak();
      if (pa.success) {
        if (iAmDefender) playAttackLose();
        else playAttackWin((attacker?.streak ?? 0) + 1);
      } else {
        if (iAmDefender) playAttackWin((defender?.streak ?? 0) + 1);
        else playAttackLose();
      }
    }, COIN_SPIN_MS + 100);
    return () => clearTimeout(t);
  }, [flip, bySeat, me?.seat]);

  useEffect(() => () => void (lingerRef.current && clearTimeout(lingerRef.current)), []);

  const coinLabels = COIN_TEXT[lang];
  const cellWord = (n: number) => (tr ? 'kare' : n === 1 ? 'cell' : 'cells');

  // 1) Para atışı animasyonu (yan panelde gösterilir, haritayı kapatmaz!)
  if (flip) {
    const pa = flip.pending;
    const a = bySeat.get(pa.attackerSeat);
    const d = bySeat.get(pa.defenderSeat);
    const amount = pa.success ? pa.winCells.length : pa.lossCells.length;
    const mine = me?.seat === pa.attackerSeat;
    return (
      <section
        className={`card coin-card coin-card--docked ${revealed ? (pa.success ? 'is-win' : 'is-lose') : ''}`}
        aria-live="assertive"
      >
        <p className="coin-card__matchup">
          {a && <PlayerName seat={a.seat} name={a.name} />} <span className="muted">→</span>{' '}
          {d && <PlayerName seat={d.seat} name={d.name} />}
        </p>
        <p className="coin-card__call">
          {tr ? (
            <>
              {mine ? 'Sen' : a?.name} <b>{coinLabels[pa.call!]}</b> dedi · <b>{pa.winCells.length} kare</b> ·{' '}
              <span className="badge badge--odds">{fmtPct(pa.odds.total, lang)} Şans</span>
            </>
          ) : (
            <>
              {mine ? 'You' : a?.name} called <b>{coinLabels[pa.call!]}</b> ·{' '}
              <b>
                {pa.winCells.length} {cellWord(pa.winCells.length)}
              </b>{' '}
              · <span className="badge badge--odds">{fmtPct(pa.odds.total, lang)} Odds</span>
            </>
          )}
        </p>
        <Coin spinTo={pa.result!} lang={lang} />
        <div className={`coin-card__result ${revealed ? 'is-shown' : ''}`}>
          <span className="coin-card__side">{coinLabels[pa.result!]}!</span>
          {pa.success ? (
            <strong className="win">
              {mine ? (tr ? 'Kazandın' : 'You won') : tr ? `${a?.name} kazandı` : `${a?.name} won`} · +{amount}{' '}
              {cellWord(amount)}
            </strong>
          ) : (
            <strong className="lose">
              {mine ? (tr ? 'Kaybettin' : 'You lost') : tr ? `${a?.name} kaybetti` : `${a?.name} lost`} · −{amount}{' '}
              {cellWord(amount)}
            </strong>
          )}
        </div>
      </section>
    );
  }

  // 2) Saldıran oyuncu yazı/tura seçer (yan panelde gösterilir, harita açık kalır)
  if (game?.stage === 'calling' && game.pending && myPlayers.some((p) => p.seat === game.pending!.attackerSeat)) {
    const pa = game.pending;
    const a = bySeat.get(pa.attackerSeat);
    const d = bySeat.get(pa.defenderSeat);
    const choose = async (side: CoinSide) => {
      setBusy(true);
      await callCoin(side);
      setBusy(false);
    };
    return (
      <section className="card coin-card coin-card--docked">
        {a && a.id !== me?.id && (
          <p className="coin-card__matchup">
            <PlayerName seat={a.seat} name={a.name} />
          </p>
        )}
        <h3>{tr ? 'Yazı mı, Tura mı?' : 'Heads or Tails?'}</h3>
        <p className="muted">
          {tr ? (
            <>
              {d && <PlayerName seat={d.seat} name={d.name} />} oyuncusundan <b>{pa.winCells.length}</b> kare
              istiyorsun.
              <br />
              Kazanma ihtimalin: <b className="win">{fmtPct(pa.odds.total, lang)}</b> · Bilirsen{' '}
              <b className="win">+{pa.winCells.length}</b>, bilemezsen <b className="lose">−{pa.lossCells.length}</b>.
            </>
          ) : (
            <>
              Claiming <b>{pa.winCells.length}</b> {cellWord(pa.winCells.length)} from{' '}
              {d && <PlayerName seat={d.seat} name={d.name} />}.
              <br />
              Win odds: <b className="win">{fmtPct(pa.odds.total, lang)}</b> · Win{' '}
              <b className="win">+{pa.winCells.length}</b>, lose <b className="lose">−{pa.lossCells.length}</b>.
            </>
          )}
        </p>
        <Coin lang={lang} />
        <div className="coin-card__choices">
          <button className="btn btn--choice" disabled={busy} onClick={() => choose('yazi')}>
            {coinLabels.yazi}
          </button>
          <button className="btn btn--choice" disabled={busy} onClick={() => choose('tura')}>
            {coinLabels.tura}
          </button>
        </div>
        <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => cancelAttack()}>
          {tr ? '← Geri dön, hamleyi değiştir' : '← Go back & change move'}
        </button>
      </section>
    );
  }

  return null;
}
