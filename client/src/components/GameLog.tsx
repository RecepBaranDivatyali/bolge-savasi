import { useEffect, useRef } from 'react';
import { COIN_LABELS, POWER_CONFIG, type LogEntry } from '@bolge/shared';
import { useStore } from '../store';
import { PlayerName } from './PlayerName';

function LogLine({ e }: { e: LogEntry }) {
  switch (e.kind) {
    case 'start':
      return (
        <>
          🚩 Oyun başladı! İlk sıra: <PlayerName {...e.a} />
        </>
      );
    case 'attack': {
      const shrunk = e.amount < e.requested;
      return e.success ? (
        <>
          ⚔️ <PlayerName {...e.a} />, <PlayerName {...e.d} /> oyuncusundan {e.requested} kare istedi (%{e.odds} şans) ve{' '}
          <b>{COIN_LABELS[e.call]}</b> bilerek <b className="win">kazandı!</b>
          {shrunk && <span className="muted"> ({e.amount} kare alındı{e.shielded ? ' · 🛡️ Kalkan!' : ''})</span>}
          {e.streak >= 2 && <span className="badge badge--streak"> 🔥 {e.streak}x Seri!</span>}
        </>
      ) : (
        <>
          🛡️ <PlayerName {...e.a} />, <PlayerName {...e.d} /> oyuncusundan {e.requested} kare istedi (%{e.odds} şans);{' '}
          <b>{COIN_LABELS[e.call]}</b> dedi ama <b>{COIN_LABELS[e.result]}</b> geldi.{' '}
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
    case 'power': {
      const cfg = POWER_CONFIG[e.power];
      if (e.power === 'sabotage' && e.target) {
        return (
          <>
            {cfg.icon} <PlayerName {...e.a} />, <PlayerName {...e.target} /> bölgesine <b>Sabotaj</b> düzenledi!
            {e.stolenCells ? ` (+${e.stolenCells} kare ele geçirildi, kalkan/seri sıfırlandı)` : ' (Kalkan ve seri sıfırlandı)'}
          </>
        );
      }
      return (
        <>
          {cfg.icon} <PlayerName {...e.a} /> <b>{cfg.name}</b> özel gücünü aktifleştirdi!
        </>
      );
    }
    case 'eliminated':
      return (
        <>
          💀 <PlayerName {...e.a} /> elendi ve izleyici oldu.
        </>
      );
    case 'timeout':
      return (
        <>
          ⏱️ <PlayerName {...e.a} /> süresini doldurdu, sıra geçti.
        </>
      );
    case 'pass':
      return (
        <>
          ⏭️ <PlayerName {...e.a} /> pas geçti.
        </>
      );
    case 'left':
      return (
        <>
          🚪 <PlayerName {...e.a} /> oyundan ayrıldı. Bölgesi haritada kalıyor.
        </>
      );
    case 'kicked':
      return (
        <>
          🚫 <PlayerName {...e.a} /> kurucu tarafından oyundan çıkarıldı. Bölgesi haritada kalıyor.
        </>
      );
    case 'disconnect-skip':
      return (
        <>
          📡 <PlayerName {...e.a} /> bağlantısı koptuğu için sırası atlandı.
        </>
      );
    case 'winner':
      return (
        <>
          🏆 <PlayerName {...e.a} /> oyunu kazandı!
        </>
      );
  }
}

export function GameLog() {
  const log = useStore((s) => s.room?.log ?? []);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [log.length]);

  return (
    <section className="card log">
      <div className="card__head">
        <h2>Hamle günlüğü</h2>
      </div>
      <ol className="log__list" ref={listRef}>
        {[...log].reverse().map((e) => (
          <li key={e.id} className={`log__item log__item--${e.kind} ${e.kind === 'attack' ? (e.success ? 'is-win' : 'is-lose') : ''}`}>
            <LogLine e={e} />
          </li>
        ))}
        {log.length === 0 && <li className="muted small">Henüz hamle yok.</li>}
      </ol>
    </section>
  );
}
