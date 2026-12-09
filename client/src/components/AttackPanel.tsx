import {
  COMEBACK_AMOUNT,
  MAX_ENERGY,
  POWER_CONFIG,
  computeWinOdds,
  isComeback,
  type AttackPlanResult,
  type PowerId,
} from '@bolge/shared';
import { useCounts, usePlayersBySeat } from '../hooks/useGame';
import { POWER_TEXT, fmtPct, fmtSignedPct, translateServerError } from '../i18n';
import { playClick } from '../sound';
import { useStore } from '../store';
import { ColorDot } from './PlayerName';

export type AttackMode = 'amount' | 'cells';

interface Props {
  mySeat: number;
  targets: number[];
  defender: number | null;
  onDefender: (seat: number) => void;
  mode: AttackMode;
  onMode: (m: AttackMode) => void;
  amount: number;
  onAmount: (n: number) => void;
  selectedCount: number;
  onClearSelection: () => void;
  cap: number;
  plan: AttackPlanResult | null;
  canPass: boolean;
  busy: boolean;
  onConfirm: () => void;
  onPass: () => void;
}

export function AttackPanel(p: Props) {
  const counts = useCounts();
  const bySeat = usePlayersBySeat();
  const usePower = useStore((s) => s.usePower);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
  const me = bySeat.get(p.mySeat);
  const myCount = counts.get(p.mySeat) ?? 0;
  const comeback = isComeback(myCount);
  const def = p.defender !== null ? bySeat.get(p.defender) : undefined;
  const plan = p.plan;
  const winN = plan?.ok ? plan.winCells.length : 0;
  const lossN = plan?.ok ? plan.lossCells.length : 0;
  const energy = me?.energy ?? 0;
  const powerLabels = POWER_TEXT[lang];
  const cellWord = tr ? 'kare' : 'cells';

  const handlePower = async (power: PowerId) => {
    if (power === 'sabotage') {
      if (p.defender === null) return;
      await usePower('sabotage', p.defender);
    } else {
      await usePower(power);
    }
  };

  return (
    <section className="card attack">
      <div className="card__head">
        <h2>{tr ? 'Saldırı planla' : 'Plan attack'}</h2>
        <div className="row gap">
          {me && me.streak > 0 && (
            <span
              className="badge badge--streak"
              title={tr ? `Üst üste ${me.streak} galibiyet serisi` : `${me.streak} consecutive wins`}
            >
              🔥 {me.streak} {tr ? 'Seri' : 'Streak'}
            </span>
          )}
          {comeback && (
            <span
              className="badge badge--comeback"
              title={
                tr
                  ? `10 kareden azın kaldığı için ${COMEBACK_AMOUNT} kare isteyebilirsin`
                  : `Below 10 cells — you can request up to ${COMEBACK_AMOUNT} cells`
              }
            >
              🔥 {tr ? 'Son Şans' : 'Last Stand'}
            </span>
          )}
        </div>
      </div>

      {/* Özel Güçler ve Enerji Paneli */}
      <div className="power-box">
        <div className="power-box__head">
          <span className="step__label">{tr ? '⚡ Özel Güçler' : '⚡ Special Powers'}</span>
          <span
            className="energy-pill"
            title={tr ? 'Saldırı ve seri yaptıkça enerji kazanırsın' : 'Earn energy from attacks and win streaks'}
          >
            ⚡ <b>{energy}</b>/{MAX_ENERGY} {tr ? 'Enerji' : 'Energy'}
          </span>
        </div>
        <div className="power-grid">
          {(Object.keys(POWER_CONFIG) as PowerId[]).map((pid) => {
            const cfg = POWER_CONFIG[pid];
            const txt = powerLabels[pid];
            const isActive =
              (pid === 'lucky' && me?.luckyActive) ||
              (pid === 'shield' && me?.shielded) ||
              (pid === 'double' && me?.doubleAttackActive);
            const needsTarget = pid === 'sabotage' && p.defender === null;
            const disabled = p.busy || isActive || energy < cfg.cost || needsTarget;

            return (
              <button
                key={pid}
                type="button"
                className={`power-btn ${isActive ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => handlePower(pid)}
                title={
                  needsTarget
                    ? tr
                      ? `${txt.desc} (Önce bir komşu hedef seçmelisin)`
                      : `${txt.desc} (Select a bordering target first)`
                    : txt.desc
                }
              >
                <div className="power-btn__top">
                  <span className="power-btn__name">
                    {cfg.icon} {txt.name}
                  </span>
                  <span className="power-btn__cost">{isActive ? (tr ? 'Aktif' : 'Active') : `${cfg.cost}⚡`}</span>
                </div>
                <small className="power-btn__desc">
                  {pid === 'sabotage' && p.defender === null
                    ? tr
                      ? 'Önce aşağıdan komşu seç'
                      : 'Select a target below first'
                    : txt.desc}
                </small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="step">
        <span className="step__label">{tr ? '1 · Hedef seç' : '1 · Pick target'}</span>
        {p.targets.length === 0 ? (
          <p className="muted small">{tr ? 'Sınır komşun olan rakip yok.' : 'No bordering opponents.'}</p>
        ) : (
          <div className="target-list">
            {p.targets.map((seat) => {
              const t = bySeat.get(seat);
              if (!t) return null;
              const tCount = counts.get(seat) ?? 0;
              const previewOdds = computeWinOdds({
                attackerCells: myCount,
                defenderCells: tCount,
                attackerStreak: me?.streak ?? 0,
                defenderStreak: t.streak,
                attackerLucky: me?.luckyActive ?? false,
                defenderShielded: t.shielded,
              });
              return (
                <button
                  key={seat}
                  className={`target ${p.defender === seat ? 'active' : ''}`}
                  style={{ '--pc': t.color } as React.CSSProperties}
                  onClick={() => {
                    playClick();
                    p.onDefender(seat);
                  }}
                >
                  <ColorDot seat={seat} />
                  <span>
                    {t.name}
                    {t.shielded && ' 🛡️'}
                    {t.streak > 0 && ` 🔥${t.streak}`}
                  </span>
                  <span className="target__odds" title={tr ? 'Kazanma ihtimali' : 'Win odds'}>
                    {fmtPct(previewOdds.total, lang)}
                  </span>
                  <b>{tCount}</b>
                </button>
              );
            })}
          </div>
        )}
        <p className="muted small hint">
          {tr
            ? 'İpucu: Haritada komşu bir rakibin karesine tıklayarak da seçebilirsin.'
            : 'Tip: You can also tap a bordering opponent directly on the map.'}
        </p>
      </div>

      {def && (
        <div className="step">
          <span className="step__label">{tr ? '2 · Ne kadar alan?' : '2 · How much territory?'}</span>
          <div className="segmented segmented--full">
            <button
              className={p.mode === 'amount' ? 'active' : ''}
              onClick={() => {
                playClick();
                p.onMode('amount');
              }}
            >
              {tr ? 'Miktar gir' : 'Set amount'}
            </button>
            <button
              className={p.mode === 'cells' ? 'active' : ''}
              onClick={() => {
                playClick();
                p.onMode('cells');
              }}
            >
              {tr ? 'Haritadan seç' : 'Pick on map'}
            </button>
          </div>

          {p.mode === 'amount' ? (
            <div className="amount">
              <button
                className="btn btn--icon"
                disabled={p.amount <= 1}
                onClick={() => {
                  playClick();
                  p.onAmount(p.amount - 1);
                }}
                aria-label={tr ? 'Azalt' : 'Decrease'}
              >
                −
              </button>
              <div className="amount__value">
                <b>{p.amount}</b>
                <span className="muted small">{tr ? `/ en fazla ${p.cap}` : `/ max ${p.cap}`}</span>
              </div>
              <button
                className="btn btn--icon"
                disabled={p.amount >= p.cap}
                onClick={() => {
                  playClick();
                  p.onAmount(p.amount + 1);
                }}
                aria-label={tr ? 'Artır' : 'Increase'}
              >
                +
              </button>
              <input
                type="range"
                min={1}
                max={Math.max(1, p.cap)}
                value={p.amount}
                onChange={(e) => p.onAmount(Number(e.target.value))}
                aria-label={tr ? 'İstenen kare sayısı' : 'Requested cell count'}
              />
              <div className="row gap">
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(Math.max(1, Math.round(p.cap / 4)))}>
                  ¼
                </button>
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(Math.max(1, Math.round(p.cap / 2)))}>
                  ½
                </button>
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(p.cap)}>
                  {tr ? 'Maks' : 'Max'}
                </button>
              </div>
            </div>
          ) : (
            <div className="cells-mode">
              <p className="small">
                {tr ? (
                  <>
                    <b>{def.name}</b> bölgesinde, kendi sınırına bitişik karelere tıkla. Seçim tek parça olmalı ve
                    rakibin bölgesini bölmemeli.
                  </>
                ) : (
                  <>
                    Tap cells in <b>{def.name}</b>&apos;s territory bordering yours. Selection must stay contiguous
                    without splitting their territory.
                  </>
                )}
              </p>
              <div className="row between">
                <span>
                  {tr ? 'Seçili:' : 'Selected:'} <b>{p.selectedCount}</b> / {p.cap}
                </span>
                <button className="btn btn--sm btn--ghost" disabled={!p.selectedCount} onClick={p.onClearSelection}>
                  {tr ? 'Temizle' : 'Clear'}
                </button>
              </div>
            </div>
          )}

          {plan && !plan.ok && <p className="warn small">{translateServerError(plan.error, lang)}</p>}
          {plan?.ok && (
            <>
              <div className="stakes">
                <span
                  className={`stakes__odds ${plan.odds.total > 50 ? 'is-boosted' : plan.odds.total < 50 ? 'is-reduced' : ''}`}
                  title={tr ? 'Yazı-tura kazanma ihtimalin' : 'Your coin-flip win odds'}
                >
                  {fmtPct(plan.odds.total, lang)}
                </span>
                <div className="stakes__win">
                  <span>{tr ? 'Kazanırsan' : 'If you win'}</span>
                  <b>+{winN}</b>
                  <small>
                    {myCount} → {myCount + winN} {cellWord}
                  </small>
                </div>
                <div className="stakes__lose">
                  <span>{tr ? 'Kaybedersen' : 'If you lose'}</span>
                  <b>−{lossN}</b>
                  <small>
                    {myCount} → {myCount - lossN} {cellWord}
                    {myCount - lossN === 0 ? (tr ? ' (elenirsin!)' : ' (eliminated!)') : ''}
                  </small>
                </div>
              </div>

              {(plan.odds.underdogBonus > 0 ||
                plan.odds.streakBonus > 0 ||
                plan.odds.defenderStreakPenalty > 0 ||
                plan.odds.luckyBonus > 0 ||
                plan.odds.shieldPenalty > 0) && (
                <div className="odds-breakdown">
                  <span>
                    {tr ? 'Taban' : 'Base'} {fmtPct(plan.odds.base, lang)}
                  </span>
                  {plan.odds.underdogBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">
                      🌱 {tr ? 'Küçüklük' : 'Underdog'} {fmtSignedPct(plan.odds.underdogBonus, lang, '+')}
                    </span>
                  )}
                  {plan.odds.streakBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">
                      🔥 {tr ? 'Seri' : 'Streak'} {fmtSignedPct(plan.odds.streakBonus, lang, '+')}
                    </span>
                  )}
                  {plan.odds.luckyBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">
                      🎯 {tr ? 'Keskin Göz' : 'Keen Eye'} {fmtSignedPct(plan.odds.luckyBonus, lang, '+')}
                    </span>
                  )}
                  {plan.odds.defenderStreakPenalty > 0 && (
                    <span className="odds-tag odds-tag--neg">
                      🔥 {tr ? 'Rakip Serisi' : 'Rival Streak'}{' '}
                      {fmtSignedPct(plan.odds.defenderStreakPenalty, lang, '−')}
                    </span>
                  )}
                  {plan.odds.shieldPenalty > 0 && (
                    <span className="odds-tag odds-tag--neg">
                      🛡️ {tr ? 'Rakip Kalkanı' : 'Rival Shield'} {fmtSignedPct(plan.odds.shieldPenalty, lang, '−')}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
          {plan?.ok && plan.shieldTriggered && (
            <p className="warn small">
              {tr ? (
                <>
                  🛡️ Rakibin <b>Demir Kalkanı</b> aktif! Kazanırsan alacağın kare yarıya indi ({winN} kare) ve kalkanı
                  kırılacak.
                </>
              ) : (
                <>
                  🛡️ Opponent&apos;s <b>Iron Shield</b> is active! Your potential gain is halved ({winN}{' '}
                  {winN === 1 ? 'cell' : 'cells'}) and the shield will break.
                </>
              )}
            </p>
          )}
          {plan?.ok && !plan.shieldTriggered && p.mode === 'amount' && winN < p.amount && (
            <p className="warn small">
              {tr
                ? `Rakibin bölgesi bölünmeden en fazla ${winN} kare alınabiliyor.`
                : `At most ${winN} ${winN === 1 ? 'cell' : 'cells'} can be taken without splitting their territory.`}
            </p>
          )}
          {plan?.ok && lossN < winN && lossN < myCount && (
            <p className="muted small">
              {tr
                ? `Kendi bölgen bölünmeden en fazla ${lossN} kare kaybedebilirsin.`
                : `At most ${lossN} ${lossN === 1 ? 'cell' : 'cells'} can be lost without splitting your territory.`}
            </p>
          )}
        </div>
      )}

      <div className="attack__actions">
        <button className="btn btn--primary btn--lg" disabled={!plan?.ok || p.busy} onClick={p.onConfirm}>
          {tr ? 'Onayla → Yazı Tura' : 'Confirm → Coin Flip'} {plan?.ok ? `(${fmtPct(plan.odds.total, lang)})` : ''}
        </button>
        <button
          className="btn btn--ghost"
          disabled={p.busy || !p.canPass}
          title={
            p.canPass
              ? undefined
              : tr
                ? 'Üst üste iki kez pas geçemezsin'
                : 'You cannot pass twice in a row'
          }
          onClick={p.onPass}
        >
          {tr ? 'Pas geç' : 'Pass'}
        </button>
      </div>
      {!p.canPass && (
        <p className="muted small attack__nopass">
          {tr ? 'Geçen tur pas geçtin — bu tur saldırmak zorundasın.' : 'You passed last turn — you must attack this turn.'}
        </p>
      )}
    </section>
  );
}
