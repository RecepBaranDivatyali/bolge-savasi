import { useCallback, useEffect, useMemo, useState } from 'react';
import { adjacentSeats, maxRequest, neighbors, planAttack } from '@bolge/shared';
import { AttackPanel, type AttackMode } from '../components/AttackPanel';
import { Board } from '../components/Board';
import { CoinFlip } from '../components/CoinFlip';
import { GameLog } from '../components/GameLog';
import { GameOver } from '../components/GameOver';
import { LangToggle } from '../components/LangToggle';
import { Leaderboard } from '../components/Leaderboard';
import { Logo } from '../components/Logo';
import { PlayerName } from '../components/PlayerName';
import { TurnBanner } from '../components/TurnBanner';
import { useCounts, usePlayersBySeat, useSeatControl } from '../hooks/useGame';
import { MAP_PRESET_TEXT, fmtPct, fmtSignedPct } from '../i18n';
import { playClick, playTurnStart } from '../sound';
import { useStore } from '../store';

const EMPTY = new Set<number>();

export function Game() {
  const room = useStore((s) => s.room)!;
  const soundMuted = useStore((s) => s.soundMuted);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
  const game = room.game!;
  const { propose, pass, leaveRoom, backToLobby, toast, toggleSound, sendDraft } = useStore.getState();
  // Tek cihazda çoklu oyuncu: sıra bu cihazdaki hangi oyuncudaysa tahta onun gözünden gösterilir
  const { me: self, mine, acting: me } = useSeatControl();
  const bySeat = usePlayersBySeat();
  const counts = useCounts();
  const { owners, width: w, height: h } = game;

  const mySeat = me?.seat ?? null;
  const alive = !!me && !me.eliminated && !me.left;
  const myTurn = room.phase === 'playing' && alive && mySeat === game.turnSeat;
  const planning = myTurn && game.stage === 'planning';

  const [defender, setDefender] = useState<number | null>(null);
  const [mode, setMode] = useState<AttackMode>('amount');
  const [amount, setAmount] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [hideOver, setHideOver] = useState(false);

  // Her yeni turda planı sıfırla ve sıra bize geldiyse ses çal
  useEffect(() => {
    setDefender(null);
    setSelected([]);
    if (myTurn) playTurnStart();
  }, [game.turnNumber, myTurn]);

  const targets = useMemo(
    () => (planning && mySeat !== null ? adjacentSeats(owners, w, h, mySeat) : []),
    [planning, owners, w, h, mySeat],
  );
  const targetSet = useMemo(() => new Set(targets), [targets]);
  const cap = defender !== null && mySeat !== null ? maxRequest(counts.get(mySeat) ?? 0, counts.get(defender) ?? 0) : 0;

  useEffect(() => {
    if (cap > 0 && amount > cap) setAmount(cap);
  }, [cap, amount]);

  const chooseDefender = useCallback(
    (seat: number) => {
      if (seat === defender) return;
      setDefender(seat);
      setSelected([]);
      const c = mySeat !== null ? maxRequest(counts.get(mySeat) ?? 0, counts.get(seat) ?? 0) : 1;
      setAmount(Math.max(1, Math.ceil(c / 2)));
    },
    [defender, mySeat, counts],
  );

  const defPlayer = defender !== null ? bySeat.get(defender) : undefined;

  const plan = useMemo(() => {
    if (!planning || defender === null || mySeat === null) return null;
    const opts = {
      attackerStreak: me?.streak ?? 0,
      defenderStreak: defPlayer?.streak ?? 0,
      attackerLucky: me?.luckyActive ?? false,
      defenderShielded: defPlayer?.shielded ?? false,
    };
    if (mode === 'amount') return planAttack(owners, w, h, mySeat, { defenderSeat: defender, amount }, opts);
    if (!selected.length) return null;
    return planAttack(owners, w, h, mySeat, { defenderSeat: defender, cells: selected }, opts);
  }, [planning, defender, mySeat, mode, amount, selected, owners, w, h, me?.streak, me?.luckyActive, defPlayer?.streak, defPlayer?.shielded]);

  /** Kendi bölgemden, seçili kareler üzerinden ulaşılamayan seçimleri ayıkla. */
  const prune = useCallback(
    (cells: number[]) => {
      const sel = new Set(cells);
      const reached = new Set<number>();
      const stack = cells.filter((c) => neighbors(c, w, h).some((n) => owners[n] === mySeat));
      stack.forEach((c) => reached.add(c));
      while (stack.length) {
        const c = stack.pop()!;
        for (const n of neighbors(c, w, h)) if (sel.has(n) && !reached.has(n)) (reached.add(n), stack.push(n));
      }
      return cells.filter((c) => reached.has(c));
    },
    [owners, w, h, mySeat],
  );

  // Sabotaj gibi haritayı değiştiren bir güç kullanıldığında artık hedefe ait olmayan seçili kareleri temizle
  useEffect(() => {
    if (defender === null) return;
    setSelected((prev) => (prev.length ? prune(prev.filter((c) => owners[c] === defender)) : prev));
  }, [game.changeId, defender, owners, prune]);

  // Biz blok seçerken diğer oyuncuların da haritada canlı görmesi için taslağı sunucuya gönder
  useEffect(() => {
    if (!planning) return;
    if (defender === null) {
      sendDraft(null);
      return;
    }
    if (mode === 'amount') {
      sendDraft({ defenderSeat: defender, amount });
    } else if (selected.length > 0) {
      sendDraft({ defenderSeat: defender, cells: selected });
    } else {
      sendDraft(null);
    }
  }, [planning, defender, mode, amount, selected, me?.luckyActive, defPlayer?.shielded, defPlayer?.streak, sendDraft]);

  const onCellClick = useCallback(
    (i: number) => {
      const o = owners[i];
      if (!targetSet.has(o)) return;
      playClick();
      const current = o === defender ? selected : [];
      if (o !== defender) {
        chooseDefender(o);
        if (mode === 'amount') return;
      }
      setMode('cells');

      if (current.includes(i)) {
        setSelected(prune(current.filter((c) => c !== i)));
        return;
      }
      const touches = neighbors(i, w, h).some((n) => owners[n] === mySeat || current.includes(n));
      if (!touches) {
        return toast(
          tr ? 'Seçtiğin kare kendi bölgene ya da seçimine bitişik olmalı.' : 'Selected cell must border your territory or current selection.',
          'info',
        );
      }
      const limit = mySeat !== null ? maxRequest(counts.get(mySeat) ?? 0, counts.get(o) ?? 0) : 0;
      if (current.length >= limit) {
        return toast(tr ? `En fazla ${limit} kare isteyebilirsin.` : `You can request at most ${limit} cells.`, 'info');
      }
      setSelected([...current, i]);
    },
    [owners, targetSet, defender, selected, mode, chooseDefender, prune, w, h, mySeat, counts, toast, tr],
  );

  const onConfirm = async () => {
    if (!plan?.ok || defender === null) return;
    playClick();
    setBusy(true);
    await propose(mode === 'amount' ? { defenderSeat: defender, amount } : { defenderSeat: defender, cells: selected });
    setBusy(false);
  };

  const onPass = async () => {
    playClick();
    setBusy(true);
    await pass();
    setBusy(false);
  };

  const onLeave = () => {
    const msg =
      room.phase === 'playing' && mine.some((p) => !p.eliminated)
        ? tr
          ? 'Oyundan ayrılırsan sıran hep atlanır ama bölgen haritada kalır. Emin misin?'
          : 'If you leave, your turns will be skipped while your territory remains on the map. Are you sure?'
        : tr
          ? 'Ana menüye dönmek istiyor musun?'
          : 'Return to the main menu?';
    if (confirm(msg)) leaveRoom();
  };

  // ── Harita vurguları (Hem kendi seçimimiz hem de rakip/botun canlı blok seçimi haritada gösterilir!) ──
  const pending = game.stage !== 'planning' ? game.pending : null;
  const remoteDraft = !planning && game.stage === 'planning' ? game.draft : null;
  const watchedAttack = pending ?? remoteDraft;

  let winCells: ReadonlySet<number> = EMPTY;
  let lossCells: ReadonlySet<number> = EMPTY;
  let focus: ReadonlySet<number> | null = null;
  let attackerSeat: number | null = null;
  let defenderSeat: number | null = null;

  if (watchedAttack && room.phase === 'playing') {
    winCells = new Set(watchedAttack.winCells);
    lossCells = new Set(watchedAttack.lossCells);
    focus = new Set([watchedAttack.attackerSeat, watchedAttack.defenderSeat]);
    attackerSeat = watchedAttack.attackerSeat;
    defenderSeat = watchedAttack.defenderSeat;
  } else if (planning && defender !== null && mySeat !== null) {
    winCells = new Set(plan?.ok ? plan.winCells : mode === 'cells' ? selected : []);
    lossCells = new Set(plan?.ok ? plan.lossCells : []);
    focus = new Set([mySeat, defender]);
    attackerSeat = mySeat;
    defenderSeat = defender;
  } else if (planning && mySeat !== null) {
    focus = new Set([mySeat, ...targets]);
  } else if (room.phase === 'playing' && game.turnSeat >= 0) {
    focus = new Set([game.turnSeat, ...adjacentSeats(owners, w, h, game.turnSeat)]);
  }

  const names = useMemo(() => new Map([...bySeat].map(([s, p]) => [s, p.name])), [bySeat]);
  const current = bySeat.get(game.turnSeat);
  const watchedDefender = watchedAttack ? bySeat.get(watchedAttack.defenderSeat) : undefined;
  const attackerCount = current ? counts.get(current.seat) ?? 0 : 0;
  const cellWord = tr ? 'kare' : 'cells';

  return (
    <div className="game">
      <header className="topbar">
        <Logo />
        <div className="topbar__meta">
          <span className="chip">
            {tr ? 'Oda' : 'Room'} <b>{room.code}</b>
          </span>
          <span className="chip">{MAP_PRESET_TEXT[lang][room.settings.mapPreset].name}</span>
          {self && (
            <span className="chip">
              <span className="dot" style={{ background: self.color }} /> {self.name}
              {mine.length > 1 && ` +${mine.length - 1}`}
            </span>
          )}
        </div>
        <div className="row gap">
          <LangToggle />
          <button
            className="btn btn--ghost btn--sm"
            onClick={toggleSound}
            title={soundMuted ? (tr ? 'Sesi aç' : 'Unmute') : tr ? 'Sesi kapat' : 'Mute'}
          >
            {soundMuted ? '🔇' : '🔊'}
          </button>
          <button className="btn btn--ghost btn--sm" onClick={onLeave}>
            {tr ? 'Çık' : 'Exit'}
          </button>
        </div>
      </header>

      <main className="game__main">
        <section className="game__board">
          <TurnBanner />
          {mine.length > 0 && mine.every((p) => p.eliminated) && room.phase === 'playing' && (
            <div className="spectator-banner row between">
              <span>
                {tr
                  ? '💀 Elendin — izleyici modundasın. Oyunu izlemeye devam edebilirsin.'
                  : '💀 Eliminated — you are spectating. You can keep watching the match.'}
              </span>
              {self?.isHost && !room.players.some((p) => !p.botDifficulty && !p.eliminated && !p.left) && (
                <button className="btn btn--sm" onClick={() => backToLobby()}>
                  {tr ? 'Lobiye dön' : 'Back to lobby'}
                </button>
              )}
            </div>
          )}
          <div className="board-wrap" style={{ '--ar': w / h } as React.CSSProperties}>
            <Board
              game={game}
              mySeat={mySeat}
              targetableSeats={planning ? targetSet : EMPTY}
              focusSeats={focus}
              winCells={winCells}
              lossCells={lossCells}
              attackerSeat={attackerSeat}
              defenderSeat={defenderSeat}
              suspense={game.stage === 'flipping'}
              names={names}
              playersBySeat={bySeat}
              onCellClick={planning ? onCellClick : undefined}
            />
          </div>
          {(winCells.size > 0 || lossCells.size > 0) && (
            <div className="legend small">
              <span>
                <i className="legend__win" />{' '}
                {tr
                  ? `Kazanılırsa el değiştirecek (${winCells.size} kare)`
                  : `Gained on win (${winCells.size} ${winCells.size === 1 ? 'cell' : 'cells'})`}
              </span>
              <span>
                <i className="legend__loss" />{' '}
                {tr
                  ? `Kaybedilirse el değiştirecek (${lossCells.size} kare)`
                  : `Lost on defeat (${lossCells.size} ${lossCells.size === 1 ? 'cell' : 'cells'})`}
              </span>
            </div>
          )}
        </section>

        <aside className="game__side">
          <CoinFlip />

          {planning && mySeat !== null ? (
            <AttackPanel
              mySeat={mySeat}
              targets={targets}
              defender={defender}
              onDefender={chooseDefender}
              mode={mode}
              onMode={(m) => {
                setMode(m);
                setSelected([]);
              }}
              amount={amount}
              onAmount={(n) => setAmount(Math.max(1, Math.min(cap, n)))}
              selectedCount={selected.length}
              onClearSelection={() => setSelected([])}
              cap={cap}
              plan={plan}
              canPass={game.canPass}
              busy={busy}
              onConfirm={onConfirm}
              onPass={onPass}
            />
          ) : room.phase === 'playing' && current && !myTurn && game.stage !== 'flipping' ? (
            <section className="card waiting waiting--live">
              <div className="card__head">
                <h2>{tr ? 'Canlı Hamle' : 'Live Move'}</h2>
                <span className="badge badge--bot">
                  {game.stage === 'planning'
                    ? watchedAttack
                      ? tr
                        ? '🎯 Blok seçiyor'
                        : '🎯 Targeting'
                      : tr
                        ? '🤔 Düşünüyor'
                        : '🤔 Thinking'
                    : tr
                      ? '⚔️ Saldırı onaylandı'
                      : '⚔️ Attack locked'}
                </span>
              </div>

              {watchedAttack && watchedDefender ? (
                <div className="live-attack">
                  <p className="live-attack__matchup">
                    <PlayerName seat={current.seat} name={current.name} /> <span className="muted">→</span>{' '}
                    <PlayerName seat={watchedDefender.seat} name={watchedDefender.name} />
                  </p>
                  <p className="muted small">
                    {tr ? (
                      <>
                        Haritada işaretli <b>{watchedAttack.winCells.length} kare</b> için{' '}
                        {game.stage === 'planning' ? 'hedef ayarlanıyor…' : 'yazı-tura seçiliyor…'}
                      </>
                    ) : (
                      <>
                        {game.stage === 'planning' ? 'Planning attack for' : 'Calling coin flip for'}{' '}
                        <b>
                          {watchedAttack.winCells.length} {watchedAttack.winCells.length === 1 ? 'cell' : 'cells'}
                        </b>
                        …
                      </>
                    )}
                  </p>
                  <div className="stakes">
                    <span
                      className={`stakes__odds ${watchedAttack.odds.total > 50 ? 'is-boosted' : watchedAttack.odds.total < 50 ? 'is-reduced' : ''}`}
                      title={tr ? 'Kazanma ihtimali' : 'Win odds'}
                    >
                      {fmtPct(watchedAttack.odds.total, lang)}
                    </span>
                    <div className="stakes__win">
                      <span>{tr ? 'Kazanırsa' : 'On win'}</span>
                      <b>+{watchedAttack.winCells.length}</b>
                      <small>
                        {attackerCount} → {attackerCount + watchedAttack.winCells.length} {cellWord}
                      </small>
                    </div>
                    <div className="stakes__lose">
                      <span>{tr ? 'Kaybederse' : 'On loss'}</span>
                      <b>−{watchedAttack.lossCells.length}</b>
                      <small>
                        {attackerCount} → {attackerCount - watchedAttack.lossCells.length} {cellWord}
                      </small>
                    </div>
                  </div>
                  {(watchedAttack.odds.underdogBonus > 0 ||
                    watchedAttack.odds.streakBonus > 0 ||
                    watchedAttack.odds.defenderStreakPenalty > 0 ||
                    watchedAttack.odds.luckyBonus > 0 ||
                    watchedAttack.odds.shieldPenalty > 0) && (
                    <div className="odds-breakdown">
                      <span>
                        {tr ? 'Taban' : 'Base'} {fmtPct(watchedAttack.odds.base, lang)}
                      </span>
                      {watchedAttack.odds.underdogBonus > 0 && (
                        <span className="odds-tag odds-tag--pos">
                          🌱 {tr ? 'Küçüklük' : 'Underdog'} {fmtSignedPct(watchedAttack.odds.underdogBonus, lang, '+')}
                        </span>
                      )}
                      {watchedAttack.odds.streakBonus > 0 && (
                        <span className="odds-tag odds-tag--pos">
                          🔥 {tr ? 'Seri' : 'Streak'} {fmtSignedPct(watchedAttack.odds.streakBonus, lang, '+')}
                        </span>
                      )}
                      {watchedAttack.odds.luckyBonus > 0 && (
                        <span className="odds-tag odds-tag--pos">
                          🎯 {tr ? 'Keskin Göz' : 'Keen Eye'} {fmtSignedPct(watchedAttack.odds.luckyBonus, lang, '+')}
                        </span>
                      )}
                      {watchedAttack.odds.defenderStreakPenalty > 0 && (
                        <span className="odds-tag odds-tag--neg">
                          🔥 {tr ? 'Rakip Serisi' : 'Rival Streak'}{' '}
                          {fmtSignedPct(watchedAttack.odds.defenderStreakPenalty, lang, '−')}
                        </span>
                      )}
                      {watchedAttack.odds.shieldPenalty > 0 && (
                        <span className="odds-tag odds-tag--neg">
                          🛡️ {tr ? 'Kalkan' : 'Shield'} {fmtSignedPct(watchedAttack.odds.shieldPenalty, lang, '−')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p>
                  <PlayerName seat={current.seat} name={current.name} />{' '}
                  {tr
                    ? 'komşu bölgeleri inceliyor ve saldıracağı blokları seçiyor…'
                    : 'is scouting neighboring territories and choosing a target…'}
                </p>
              )}
            </section>
          ) : null}
          <Leaderboard />
          <GameLog />
        </aside>
      </main>

      {room.phase === 'finished' &&
        (hideOver ? (
          <button className="btn btn--primary results-fab" onClick={() => setHideOver(false)}>
            {tr ? '🏆 Sonuçlar' : '🏆 Results'}
          </button>
        ) : (
          <GameOver onHide={() => setHideOver(true)} />
        ))}
    </div>
  );
}
