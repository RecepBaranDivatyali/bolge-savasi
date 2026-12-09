import { useEffect, useRef } from 'react';
import { POWER_CONFIG, type LogEntry } from '@bolge/shared';
import { COIN_TEXT, POWER_TEXT, fmtPct, type Lang } from '../i18n';
import { useStore } from '../store';
import { PlayerName } from './PlayerName';

function LogLine({ e, lang }: { e: LogEntry; lang: Lang }) {
  const tr = lang === 'tr';
  const coinLabels = COIN_TEXT[lang];
  const powerLabels = POWER_TEXT[lang];

  switch (e.kind) {
    case 'start':
      return tr ? (
        <>
          🚩 Oyun başladı! İlk sıra: <PlayerName {...e.a} />
        </>
      ) : (
        <>
          🚩 Match started! First turn: <PlayerName {...e.a} />
        </>
      );
    case 'attack': {
      const shrunk = e.amount < e.requested;
      if (tr) {
        return e.success ? (
          <>
            ⚔️ <PlayerName {...e.a} />, <PlayerName {...e.d} /> oyuncusundan {e.requested} kare istedi (
            {fmtPct(e.odds, lang)} şans) ve <b>{coinLabels[e.call]}</b> bilerek <b className="win">kazandı!</b>
            {shrunk && (
              <span className="muted">
                {' '}
                ({e.amount} kare alındı{e.shielded ? ' · 🛡️ Kalkan!' : ''})
              </span>
            )}
            {e.streak >= 2 && <span className="badge badge--streak"> 🔥 {e.streak}x Seri!</span>}
          </>
        ) : (
          <>
            🛡️ <PlayerName {...e.a} />, <PlayerName {...e.d} /> oyuncusundan {e.requested} kare istedi (
            {fmtPct(e.odds, lang)} şans); <b>{coinLabels[e.call]}</b> dedi ama <b>{coinLabels[e.result]}</b> geldi.{' '}
            <b className="lose">{e.amount} kare kaybetti!</b>
            {e.streak >= 2 && (
              <span className="badge badge--streak">
                {' '}
                🔥 {e.d.name} {e.streak}x Seri!
              </span>
            )}
          </>
        );
      }
      return e.success ? (
        <>
          ⚔️ <PlayerName {...e.a} /> attacked <PlayerName {...e.d} /> for {e.requested}{' '}
          {e.requested === 1 ? 'cell' : 'cells'} ({fmtPct(e.odds, lang)}), called <b>{coinLabels[e.call]}</b> and{' '}
          <b className="win">won!</b>
          {shrunk && (
            <span className="muted">
              {' '}
              ({e.amount} claimed{e.shielded ? ' · 🛡️ Shielded!' : ''})
            </span>
          )}
          {e.streak >= 2 && <span className="badge badge--streak"> 🔥 {e.streak}x Streak!</span>}
        </>
      ) : (
        <>
          🛡️ <PlayerName {...e.a} /> attacked <PlayerName {...e.d} /> for {e.requested}{' '}
          {e.requested === 1 ? 'cell' : 'cells'} ({fmtPct(e.odds, lang)}), called <b>{coinLabels[e.call]}</b> — landed{' '}
          <b>{coinLabels[e.result]}</b>.{' '}
          <b className="lose">
            Lost {e.amount} {e.amount === 1 ? 'cell' : 'cells'}!
          </b>
          {e.streak >= 2 && (
            <span className="badge badge--streak">
              {' '}
              🔥 {e.d.name} {e.streak}x Streak!
            </span>
          )}
        </>
      );
    }
    case 'power': {
      const cfg = POWER_CONFIG[e.power];
      const pName = powerLabels[e.power].name;
      if (e.power === 'sabotage' && e.target) {
        return tr ? (
          <>
            {cfg.icon} <PlayerName {...e.a} />, <PlayerName {...e.target} /> bölgesine <b>{pName}</b> düzenledi!
            {e.stolenCells
              ? ` (+${e.stolenCells} kare ele geçirildi, kalkan/seri sıfırlandı)`
              : ' (Kalkan ve seri sıfırlandı)'}
          </>
        ) : (
          <>
            {cfg.icon} <PlayerName {...e.a} /> used <b>{pName}</b> on <PlayerName {...e.target} />!
            {e.stolenCells
              ? ` (+${e.stolenCells} cell stolen, shield/streak cleared)`
              : ' (Shield & streak cleared)'}
          </>
        );
      }
      return tr ? (
        <>
          {cfg.icon} <PlayerName {...e.a} /> <b>{pName}</b> özel gücünü aktifleştirdi!
        </>
      ) : (
        <>
          {cfg.icon} <PlayerName {...e.a} /> activated <b>{pName}</b>!
        </>
      );
    }
    case 'eliminated':
      return tr ? (
        <>
          💀 <PlayerName {...e.a} /> elendi ve izleyici oldu.
        </>
      ) : (
        <>
          💀 <PlayerName {...e.a} /> was eliminated and is now spectating.
        </>
      );
    case 'timeout':
      return tr ? (
        <>
          ⏱️ <PlayerName {...e.a} /> süresini doldurdu, sıra geçti.
        </>
      ) : (
        <>
          ⏱️ <PlayerName {...e.a} /> ran out of time — turn skipped.
        </>
      );
    case 'pass':
      return tr ? (
        <>
          ⏭️ <PlayerName {...e.a} /> pas geçti.
        </>
      ) : (
        <>
          ⏭️ <PlayerName {...e.a} /> passed their turn.
        </>
      );
    case 'left':
      return tr ? (
        <>
          🚪 <PlayerName {...e.a} /> oyundan ayrıldı. Bölgesi haritada kalıyor.
        </>
      ) : (
        <>
          🚪 <PlayerName {...e.a} /> left the match. Their territory stays on the map.
        </>
      );
    case 'kicked':
      return tr ? (
        <>
          🚫 <PlayerName {...e.a} /> kurucu tarafından oyundan çıkarıldı. Bölgesi haritada kalıyor.
        </>
      ) : (
        <>
          🚫 <PlayerName {...e.a} /> was kicked by the host. Their territory stays on the map.
        </>
      );
    case 'disconnect-skip':
      return tr ? (
        <>
          📡 <PlayerName {...e.a} /> bağlantısı koptuğu için sırası atlandı.
        </>
      ) : (
        <>
          📡 <PlayerName {...e.a} /> disconnected — turn skipped.
        </>
      );
    case 'winner':
      return tr ? (
        <>
          🏆 <PlayerName {...e.a} /> oyunu kazandı!
        </>
      ) : (
        <>
          🏆 <PlayerName {...e.a} /> won the match!
        </>
      );
  }
}

export function GameLog() {
  const log = useStore((s) => s.room?.log ?? []);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [log.length]);

  return (
    <section className="card log">
      <div className="card__head">
        <h2>{tr ? 'Hamle günlüğü' : 'Battle log'}</h2>
      </div>
      <ol className="log__list" ref={listRef}>
        {[...log].reverse().map((e) => (
          <li
            key={e.id}
            className={`log__item log__item--${e.kind} ${e.kind === 'attack' ? (e.success ? 'is-win' : 'is-lose') : ''}`}
          >
            <LogLine e={e} lang={lang} />
          </li>
        ))}
        {log.length === 0 && <li className="muted small">{tr ? 'Henüz hamle yok.' : 'No moves yet.'}</li>}
      </ol>
    </section>
  );
}
