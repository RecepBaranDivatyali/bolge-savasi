import { useMemo, useState, type FormEvent } from 'react';
import {
  BOT_DIFFICULTY_LABELS,
  CELLS_PER_PLAYER_OPTIONS,
  COMEBACK_THRESHOLD,
  MAP_PRESET_LABELS,
  MAP_PRESET_OPTIONS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_MAX_LENGTH,
  TURN_SECONDS_OPTIONS,
  generateMap,
  type BotDifficulty,
} from '@bolge/shared';
import { Logo } from '../components/Logo';
import { ColorDot } from '../components/PlayerName';
import { useMe } from '../hooks/useGame';
import { playClick } from '../sound';
import { useStore } from '../store';

export function Lobby() {
  const room = useStore((s) => s.room)!;
  const soundMuted = useStore((s) => s.soundMuted);
  const {
    setReady,
    updateSettings,
    startGame,
    leaveRoom,
    toast,
    addLocal,
    removeLocal,
    addBot,
    removeBot,
    kick,
    toggleSound,
  } = useStore.getState();
  const [localName, setLocalName] = useState('');
  const me = useMe();
  const isHost = me?.isHost ?? false;
  const [starting, setStarting] = useState(false);

  const others = room.players.filter((p) => !p.isHost && !p.controllerId && !p.botDifficulty);
  const full = room.players.length >= MAX_PLAYERS;
  const onAddLocal = async (e: FormEvent) => {
    e.preventDefault();
    if (!localName.trim()) return;
    playClick();
    if (await addLocal(localName.trim())) setLocalName('');
  };
  const onAddBot = async (difficulty: BotDifficulty) => {
    playClick();
    await addBot(difficulty);
  };
  const notReady = others.filter((p) => !p.ready);
  const offline = room.players.filter((p) => !p.connected);
  const startBlocker =
    room.players.length < MIN_PLAYERS
      ? `En az ${MIN_PLAYERS} oyuncu gerekli`
      : offline.length
        ? 'Bağlantısı kopuk oyuncu var'
        : notReady.length
          ? `${notReady.length} oyuncu hazır değil`
          : null;

  const mapSize = useMemo(() => {
    const n = Math.max(MIN_PLAYERS, room.players.length);
    const m = generateMap(
      Array.from({ length: n }, (_, i) => i),
      room.settings.cellsPerPlayer,
      room.settings.mapPreset,
    );
    return `${m.width}×${m.height}`;
  }, [room.players.length, room.settings.cellsPerPlayer, room.settings.mapPreset]);

  const link = `${location.origin}${location.pathname}?oda=${room.code}`;
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} kopyalandı`, 'info');
    } catch {
      toast('Kopyalanamadı, elle seç.');
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Territory War', text: `Territory War oyununa katıl! Kod: ${room.code}`, url: link });
        return;
      } catch {
        /* iptal */
      }
    }
    copy(link, 'Davet linki');
  };

  const onStart = async () => {
    playClick();
    setStarting(true);
    await startGame();
    setStarting(false);
  };

  return (
    <div className="lobby">
      <header className="topbar">
        <Logo />
        <div className="row gap">
          <button
            className="btn btn--ghost btn--sm"
            onClick={toggleSound}
            title={soundMuted ? 'Sesi aç' : 'Sesi kapat'}
          >
            {soundMuted ? '🔇 Sessiz' : '🔊 Ses açık'}
          </button>
          <button className="btn btn--ghost btn--sm" onClick={leaveRoom}>
            Odadan çık
          </button>
        </div>
      </header>

      <div className="lobby__grid">
        <section className="card invite">
          <span className="eyebrow">Davet kodu</span>
          <button className="invite__code" onClick={() => copy(room.code, 'Kod')} title="Kopyala">
            {room.code.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </button>
          <div className="row gap">
            <button className="btn btn--sm" onClick={() => copy(room.code, 'Kod')}>
              Kodu kopyala
            </button>
            <button className="btn btn--sm" onClick={share}>
              Linki paylaş
            </button>
          </div>
          <p className="muted small">Arkadaşların bu kodu ana ekrana girerek katılabilir ya da bot ekleyerek hemen başlayabilirsin.</p>
        </section>

        <section className="card players">
          <div className="card__head">
            <h2>Oyuncular</h2>
            <span className="muted">
              {room.players.length}/{MAX_PLAYERS}
            </span>
          </div>
          <ul className="player-list">
            {room.players.map((p) => (
              <li key={p.id} className={`player-row ${p.id === me?.id ? 'is-me' : ''}`}>
                <ColorDot seat={p.seat} size={14} />
                <span className="player-row__name">
                  {p.name}
                  {p.id === me?.id && <span className="tag">sen</span>}
                </span>
                {p.isHost && <span className="badge badge--host">👑 Kurucu</span>}
                {p.botDifficulty && (
                  <span className="badge badge--bot" title="Yapay zeka oyuncusu">
                    🤖 {BOT_DIFFICULTY_LABELS[p.botDifficulty]}
                  </span>
                )}
                {p.controllerId && (
                  <span className="badge" title="Aynı cihazdan oynayan oyuncu">
                    📱 {p.controllerId === me?.id ? 'Bu cihaz' : 'Yerel'}
                  </span>
                )}
                {p.controllerId === me?.id && (
                  <button className="btn btn--ghost btn--sm" onClick={() => removeLocal(p.id)} aria-label={`${p.name} oyuncusunu çıkar`}>
                    ✕
                  </button>
                )}
                {isHost && p.botDifficulty && (
                  <button className="btn btn--ghost btn--sm" onClick={() => removeBot(p.id)} aria-label={`${p.name} botunu çıkar`}>
                    ✕
                  </button>
                )}
                {isHost && p.id !== me?.id && p.controllerId !== me?.id && !p.botDifficulty && (
                  <button
                    className="btn btn--ghost btn--sm btn--danger"
                    onClick={() => confirm(`${p.name} odadan atılsın mı?`) && kick(p.id)}
                  >
                    At
                  </button>
                )}
                {!p.connected ? (
                  <span className="badge badge--off">bağlantı yok</span>
                ) : p.isHost || p.controllerId || p.botDifficulty ? null : p.ready ? (
                  <span className="badge badge--ready">✓ Hazır</span>
                ) : (
                  <span className="badge">Bekliyor</span>
                )}
              </li>
            ))}
            {Array.from({ length: Math.max(0, MIN_PLAYERS - room.players.length) }, (_, i) => (
              <li key={`empty-${i}`} className="player-row player-row--empty">
                Oyuncu veya bot bekleniyor…
              </li>
            ))}
          </ul>

          {isHost && (
            <div className="local-add">
              <span className="setting__label">🤖 Yapay zeka (Bot) ekle</span>
              <div className="row gap wrap">
                {(['easy', 'normal', 'hard'] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    className="btn btn--sm"
                    disabled={full}
                    onClick={() => onAddBot(diff)}
                  >
                    + {BOT_DIFFICULTY_LABELS[diff]} Bot
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="local-add" onSubmit={onAddLocal}>
            <span className="setting__label">Aynı cihazdan oyuncu ekle</span>
            <div className="join-row">
              <input
                className="local-add__input"
                value={localName}
                maxLength={NAME_MAX_LENGTH}
                placeholder="Oyuncu adı"
                disabled={full}
                aria-label="Yerel oyuncu adı"
                onChange={(e) => setLocalName(e.target.value)}
              />
              <button className="btn" type="submit" disabled={full || !localName.trim()}>
                + Ekle
              </button>
            </div>
            <span className="muted small">Bu ekranı paylaşan arkadaşların sırayla aynı cihazdan oynar.</span>
          </form>
        </section>

        <section className="card settings">
          <div className="card__head">
            <h2>Ayarlar</h2>
            {!isHost && <span className="muted small">Kurucu belirler</span>}
          </div>

          <div className="setting">
            <span className="setting__label">Harita modu</span>
            <div className="preset-grid">
              {MAP_PRESET_OPTIONS.map((preset) => {
                const info = MAP_PRESET_LABELS[preset];
                const active = room.settings.mapPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={!isHost}
                    className={`preset-btn ${active ? 'active' : ''}`}
                    onClick={() => {
                      playClick();
                      updateSettings({ mapPreset: preset });
                    }}
                  >
                    <b>{info.name}</b>
                    <small>{info.desc}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="setting">
            <span className="setting__label">Oyuncu başına kare</span>
            <div className="segmented">
              {CELLS_PER_PLAYER_OPTIONS.map((v) => (
                <button
                  key={v}
                  disabled={!isHost}
                  className={room.settings.cellsPerPlayer === v ? 'active' : ''}
                  onClick={() => {
                    playClick();
                    updateSettings({ cellsPerPlayer: v });
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
            <span className="muted small">Harita: {mapSize} ızgara</span>
          </div>

          <div className="setting">
            <span className="setting__label">Hamle süresi</span>
            <div className="segmented">
              {TURN_SECONDS_OPTIONS.map((v) => (
                <button
                  key={v}
                  disabled={!isHost}
                  className={room.settings.turnSeconds === v ? 'active' : ''}
                  onClick={() => {
                    playClick();
                    updateSettings({ turnSeconds: v });
                  }}
                >
                  {v === 0 ? 'Sınırsız' : `${v} sn`}
                </button>
              ))}
            </div>
          </div>

          <ul className="mini-rules muted small">
            <li>🌱 <b>Mazlum Bonusu:</b> Kendinden büyük bir rakibe saldırırken kazanma şansın +%12&apos;ye kadar artar.</li>
            <li>🔥 <b>Galibiyet Serisi (Streak):</b> Üst üste kazandığın her savaş şansını +%4 artırır (tavan %70) ve ekstra enerji verir.</li>
            <li>⚡ <b>Özel Güçler:</b> Biriken enerjiyle Keskin Göz (+%15 şans), Demir Kalkan, Çift Taarruz veya Sabotaj kullanabilirsin.</li>
            <li>🔥 <b>Son Şans:</b> {COMEBACK_THRESHOLD} kareden azı kalan oyuncu 10 kare isteyebilir.</li>
          </ul>
        </section>
      </div>

      <footer className="lobby__actions">
        {isHost ? (
          <>
            <button className="btn btn--primary btn--lg" disabled={!!startBlocker || starting} onClick={onStart}>
              {starting ? 'Başlatılıyor…' : 'Oyunu başlat'}
            </button>
            {startBlocker && <span className="muted small">{startBlocker}</span>}
          </>
        ) : (
          <>
            <button
              className={`btn btn--lg ${me?.ready ? 'btn--success' : 'btn--primary'}`}
              onClick={() => setReady(!me?.ready)}
            >
              {me?.ready ? '✓ Hazırım (geri al)' : 'Hazırım'}
            </button>
            <span className="muted small">Kurucu oyunu başlattığında harita açılacak.</span>
          </>
        )}
      </footer>
    </div>
  );
}
