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
  const me = bySeat.get(p.mySeat);
  const myCount = counts.get(p.mySeat) ?? 0;
  const comeback = isComeback(myCount);
  const def = p.defender !== null ? bySeat.get(p.defender) : undefined;
  const plan = p.plan;
  const winN = plan?.ok ? plan.winCells.length : 0;
  const lossN = plan?.ok ? plan.lossCells.length : 0;
  const energy = me?.energy ?? 0;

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
        <h2>Saldırı planla</h2>
        <div className="row gap">
          {me && me.streak > 0 && (
            <span className="badge badge--streak" title={`Üst üste ${me.streak} galibiyet serisi`}>
              🔥 {me.streak} Seri
            </span>
          )}
          {comeback && (
            <span className="badge badge--comeback" title={`10 kareden azın kaldığı için ${COMEBACK_AMOUNT} kare isteyebilirsin`}>
              🔥 Son Şans
            </span>
          )}
        </div>
      </div>

      {/* Özel Güçler ve Enerji Paneli */}
      <div className="power-box">
        <div className="power-box__head">
          <span className="step__label">⚡ Özel Güçler</span>
          <span className="energy-pill" title="Saldırı ve seri yaptıkça enerji kazanırsın">
            ⚡ <b>{energy}</b>/{MAX_ENERGY} Enerji
          </span>
        </div>
        <div className="power-grid">
          {(Object.keys(POWER_CONFIG) as PowerId[]).map((pid) => {
            const cfg = POWER_CONFIG[pid];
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
                    ? `${cfg.desc} (Önce bir komşu hedef seçmelisin)`
                    : cfg.desc
                }
              >
                <div className="power-btn__top">
                  <span className="power-btn__name">
                    {cfg.icon} {cfg.name}
                  </span>
                  <span className="power-btn__cost">{isActive ? 'Aktif' : `${cfg.cost}⚡`}</span>
                </div>
                <small className="power-btn__desc">
                  {pid === 'sabotage' && p.defender === null
                    ? 'Önce aşağıdan komşu seç'
                    : cfg.desc}
                </small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="step">
        <span className="step__label">1 · Hedef seç</span>
        {p.targets.length === 0 ? (
          <p className="muted small">Sınır komşun olan rakip yok.</p>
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
                  <span className="target__odds" title="Kazanma ihtimali">
                    %{previewOdds.total}
                  </span>
                  <b>{tCount}</b>
                </button>
              );
            })}
          </div>
        )}
        <p className="muted small hint">İpucu: Haritada komşu bir rakibin karesine tıklayarak da seçebilirsin.</p>
      </div>

      {def && (
        <div className="step">
          <span className="step__label">2 · Ne kadar alan?</span>
          <div className="segmented segmented--full">
            <button
              className={p.mode === 'amount' ? 'active' : ''}
              onClick={() => {
                playClick();
                p.onMode('amount');
              }}
            >
              Miktar gir
            </button>
            <button
              className={p.mode === 'cells' ? 'active' : ''}
              onClick={() => {
                playClick();
                p.onMode('cells');
              }}
            >
              Haritadan seç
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
                aria-label="Azalt"
              >
                −
              </button>
              <div className="amount__value">
                <b>{p.amount}</b>
                <span className="muted small">/ en fazla {p.cap}</span>
              </div>
              <button
                className="btn btn--icon"
                disabled={p.amount >= p.cap}
                onClick={() => {
                  playClick();
                  p.onAmount(p.amount + 1);
                }}
                aria-label="Artır"
              >
                +
              </button>
              <input
                type="range"
                min={1}
                max={Math.max(1, p.cap)}
                value={p.amount}
                onChange={(e) => p.onAmount(Number(e.target.value))}
                aria-label="İstenen kare sayısı"
              />
              <div className="row gap">
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(Math.max(1, Math.round(p.cap / 4)))}>
                  ¼
                </button>
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(Math.max(1, Math.round(p.cap / 2)))}>
                  ½
                </button>
                <button className="btn btn--sm btn--ghost" onClick={() => p.onAmount(p.cap)}>
                  Maks
                </button>
              </div>
            </div>
          ) : (
            <div className="cells-mode">
              <p className="small">
                <b>{def.name}</b> bölgesinde, kendi sınırına bitişik karelere tıkla. Seçim tek parça olmalı ve rakibin
                bölgesini bölmemeli.
              </p>
              <div className="row between">
                <span>
                  Seçili: <b>{p.selectedCount}</b> / {p.cap}
                </span>
                <button className="btn btn--sm btn--ghost" disabled={!p.selectedCount} onClick={p.onClearSelection}>
                  Temizle
                </button>
              </div>
            </div>
          )}

          {plan && !plan.ok && <p className="warn small">{plan.error}</p>}
          {plan?.ok && (
            <>
              <div className="stakes">
                <span
                  className={`stakes__odds ${plan.odds.total > 50 ? 'is-boosted' : plan.odds.total < 50 ? 'is-reduced' : ''}`}
                  title="Yazı-tura kazanma ihtimalin"
                >
                  %{plan.odds.total}
                </span>
                <div className="stakes__win">
                  <span>Kazanırsan</span>
                  <b>+{winN}</b>
                  <small>
                    {myCount} → {myCount + winN} kare
                  </small>
                </div>
                <div className="stakes__lose">
                  <span>Kaybedersen</span>
                  <b>−{lossN}</b>
                  <small>
                    {myCount} → {myCount - lossN} kare{myCount - lossN === 0 ? ' (elenirsin!)' : ''}
                  </small>
                </div>
              </div>

              {(plan.odds.underdogBonus > 0 ||
                plan.odds.streakBonus > 0 ||
                plan.odds.defenderStreakPenalty > 0 ||
                plan.odds.luckyBonus > 0 ||
                plan.odds.shieldPenalty > 0) && (
                <div className="odds-breakdown">
                  <span>Taban %{plan.odds.base}</span>
                  {plan.odds.underdogBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">🌱 Küçüklük +%{plan.odds.underdogBonus}</span>
                  )}
                  {plan.odds.streakBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">🔥 Seri +%{plan.odds.streakBonus}</span>
                  )}
                  {plan.odds.luckyBonus > 0 && (
                    <span className="odds-tag odds-tag--pos">🎯 Keskin Göz +%{plan.odds.luckyBonus}</span>
                  )}
                  {plan.odds.defenderStreakPenalty > 0 && (
                    <span className="odds-tag odds-tag--neg">🔥 Rakip Serisi −%{plan.odds.defenderStreakPenalty}</span>
                  )}
                  {plan.odds.shieldPenalty > 0 && (
                    <span className="odds-tag odds-tag--neg">🛡️ Rakip Kalkanı −%{plan.odds.shieldPenalty}</span>
                  )}
                </div>
              )}
            </>
          )}
          {plan?.ok && plan.shieldTriggered && (
            <p className="warn small">
              🛡️ Rakibin <b>Demir Kalkanı</b> aktif! Kazanırsan alacağın kare yarıya indi ({winN} kare) ve kalkanı kırılacak.
            </p>
          )}
          {plan?.ok && !plan.shieldTriggered && p.mode === 'amount' && winN < p.amount && (
            <p className="warn small">Rakibin bölgesi bölünmeden en fazla {winN} kare alınabiliyor.</p>
          )}
          {plan?.ok && lossN < winN && lossN < myCount && (
            <p className="muted small">Kendi bölgen bölünmeden en fazla {lossN} kare kaybedebilirsin.</p>
          )}
        </div>
      )}

      <div className="attack__actions">
        <button className="btn btn--primary btn--lg" disabled={!plan?.ok || p.busy} onClick={p.onConfirm}>
          Onayla → Yazı Tura {plan?.ok ? `(%${plan.odds.total})` : ''}
        </button>
        <button
          className="btn btn--ghost"
          disabled={p.busy || !p.canPass}
          title={p.canPass ? undefined : 'Üst üste iki kez pas geçemezsin'}
          onClick={p.onPass}
        >
          Pas geç
        </button>
      </div>
      {!p.canPass && <p className="muted small attack__nopass">Geçen tur pas geçtin — bu tur saldırmak zorundasın.</p>}
    </section>
  );
}
