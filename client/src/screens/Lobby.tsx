import { useMemo, useState, type FormEvent } from 'react';
import {
  CELLS_PER_PLAYER_OPTIONS,
  COMEBACK_THRESHOLD,
  MAP_PRESET_OPTIONS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_MAX_LENGTH,
  TURN_SECONDS_OPTIONS,
  generateMap,
  type BotDifficulty,
} from '@bolge/shared';
import { LangToggle } from '../components/LangToggle';
import { Logo } from '../components/Logo';
import { ColorDot } from '../components/PlayerName';
import { useMe } from '../hooks/useGame';
import { BOT_DIFFICULTY_TEXT, MAP_PRESET_TEXT } from '../i18n';
import { playClick } from '../sound';
import { useStore } from '../store';

export function Lobby() {
  const room = useStore((s) => s.room)!;
  const soundMuted = useStore((s) => s.soundMuted);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';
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
      ? tr
        ? `En az ${MIN_PLAYERS} oyuncu gerekli`
        : `At least ${MIN_PLAYERS} players required`
      : offline.length
        ? tr
          ? 'Bağlantısı kopuk oyuncu var'
          : 'A player is disconnected'
        : notReady.length
          ? tr
            ? `${notReady.length} oyuncu hazır değil`
            : `${notReady.length} player${notReady.length > 1 ? 's' : ''} not ready`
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
      toast(tr ? `${what} kopyalandı` : `${what} copied`, 'info');
    } catch {
      toast(tr ? 'Kopyalanamadı, elle seç.' : 'Could not copy, select manually.');
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Territory War',
          text: tr ? `Territory War oyununa katıl! Kod: ${room.code}` : `Join my Territory War match! Code: ${room.code}`,
          url: link,
        });
        return;
      } catch {
        /* cancelled */
      }
    }
    copy(link, tr ? 'Davet linki' : 'Invite link');
  };

  const onStart = async () => {
    playClick();
    setStarting(true);
    await startGame();
    setStarting(false);
  };

  const mapLabels = MAP_PRESET_TEXT[lang];
  const botLabels = BOT_DIFFICULTY_TEXT[lang];

  return (
    <div className="lobby">
      <header className="topbar">
        <Logo />
        <div className="row gap">
          <LangToggle />
          <button
            className="btn btn--ghost btn--sm"
            onClick={toggleSound}
            title={soundMuted ? (tr ? 'Sesi aç' : 'Unmute') : tr ? 'Sesi kapat' : 'Mute'}
          >
            {soundMuted ? (tr ? '🔇 Sessiz' : '🔇 Muted') : tr ? '🔊 Ses açık' : '🔊 Sound on'}
          </button>
          <button className="btn btn--ghost btn--sm" onClick={leaveRoom}>
            {tr ? 'Odadan çık' : 'Leave room'}
          </button>
        </div>
      </header>

      <div className="lobby__grid">
        <section className="card invite">
          <span className="eyebrow">{tr ? 'Davet kodu' : 'Invite code'}</span>
          <button
            className="invite__code"
            onClick={() => copy(room.code, tr ? 'Kod' : 'Code')}
            title={tr ? 'Kopyala' : 'Copy'}
          >
            {room.code.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </button>
          <div className="row gap">
            <button className="btn btn--sm" onClick={() => copy(room.code, tr ? 'Kod' : 'Code')}>
              {tr ? 'Kodu kopyala' : 'Copy code'}
            </button>
            <button className="btn btn--sm" onClick={share}>
              {tr ? 'Linki paylaş' : 'Share link'}
            </button>
          </div>
          <p className="muted small">
            {tr
              ? 'Arkadaşların bu kodu ana ekrana girerek katılabilir ya da bot ekleyerek hemen başlayabilirsin.'
              : 'Friends can enter this code on the home screen to join, or add bots to start right away.'}
          </p>
        </section>

        <section className="card players">
          <div className="card__head">
            <h2>{tr ? 'Oyuncular' : 'Players'}</h2>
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
                  {p.id === me?.id && <span className="tag">{tr ? 'sen' : 'you'}</span>}
                </span>
                {p.isHost && <span className="badge badge--host">{tr ? '👑 Kurucu' : '👑 Host'}</span>}
                {p.botDifficulty && (
                  <span className="badge badge--bot" title={tr ? 'Yapay zeka oyuncusu' : 'AI bot player'}>
                    🤖 {botLabels[p.botDifficulty]}
                  </span>
                )}
                {p.controllerId && (
                  <span className="badge" title={tr ? 'Aynı cihazdan oynayan oyuncu' : 'Pass-and-play local player'}>
                    📱 {p.controllerId === me?.id ? (tr ? 'Bu cihaz' : 'This device') : tr ? 'Yerel' : 'Local'}
                  </span>
                )}
                {p.controllerId === me?.id && (
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => removeLocal(p.id)}
                    aria-label={tr ? `${p.name} oyuncusunu çıkar` : `Remove ${p.name}`}
                  >
                    ✕
                  </button>
                )}
                {isHost && p.botDifficulty && (
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => removeBot(p.id)}
                    aria-label={tr ? `${p.name} botunu çıkar` : `Remove bot ${p.name}`}
                  >
                    ✕
                  </button>
                )}
                {isHost && p.id !== me?.id && p.controllerId !== me?.id && !p.botDifficulty && (
                  <button
                    className="btn btn--ghost btn--sm btn--danger"
                    onClick={() =>
                      confirm(tr ? `${p.name} odadan atılsın mı?` : `Kick ${p.name} from the room?`) && kick(p.id)
                    }
                  >
                    {tr ? 'At' : 'Kick'}
                  </button>
                )}
                {!p.connected ? (
                  <span className="badge badge--off">{tr ? 'bağlantı yok' : 'offline'}</span>
                ) : p.isHost || p.controllerId || p.botDifficulty ? null : p.ready ? (
                  <span className="badge badge--ready">{tr ? '✓ Hazır' : '✓ Ready'}</span>
                ) : (
                  <span className="badge">{tr ? 'Bekliyor' : 'Waiting'}</span>
                )}
              </li>
            ))}
            {Array.from({ length: Math.max(0, MIN_PLAYERS - room.players.length) }, (_, i) => (
              <li key={`empty-${i}`} className="player-row player-row--empty">
                {tr ? 'Oyuncu veya bot bekleniyor…' : 'Waiting for player or bot…'}
              </li>
            ))}
          </ul>

          {isHost && (
            <div className="local-add">
              <span className="setting__label">{tr ? '🤖 Yapay zeka (Bot) ekle' : '🤖 Add AI Bot'}</span>
              <div className="row gap wrap">
                {(['easy', 'normal', 'hard'] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    className="btn btn--sm"
                    disabled={full}
                    onClick={() => onAddBot(diff)}
                  >
                    + {botLabels[diff]} {tr ? 'Bot' : 'Bot'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="local-add" onSubmit={onAddLocal}>
            <span className="setting__label">{tr ? 'Aynı cihazdan oyuncu ekle' : 'Add local pass-and-play player'}</span>
            <div className="join-row">
              <input
                className="local-add__input"
                value={localName}
                maxLength={NAME_MAX_LENGTH}
                placeholder={tr ? 'Oyuncu adı' : 'Player name'}
                disabled={full}
                aria-label={tr ? 'Yerel oyuncu adı' : 'Local player name'}
                onChange={(e) => setLocalName(e.target.value)}
              />
              <button className="btn" type="submit" disabled={full || !localName.trim()}>
                {tr ? '+ Ekle' : '+ Add'}
              </button>
            </div>
            <span className="muted small">
              {tr
                ? 'Bu ekranı paylaşan arkadaşların sırayla aynı cihazdan oynar.'
                : 'Friends sharing this screen take turns on the same device.'}
            </span>
          </form>
        </section>

        <section className="card settings">
          <div className="card__head">
            <h2>{tr ? 'Ayarlar' : 'Settings'}</h2>
            {!isHost && <span className="muted small">{tr ? 'Kurucu belirler' : 'Host controls'}</span>}
          </div>

          <div className="setting">
            <span className="setting__label">{tr ? 'Harita modu' : 'Map mode'}</span>
            <div className="preset-grid">
              {MAP_PRESET_OPTIONS.map((preset) => {
                const info = mapLabels[preset];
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
            <span className="setting__label">{tr ? 'Oyuncu başına kare' : 'Cells per player'}</span>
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
            <span className="muted small">
              {tr ? `Harita: ${mapSize} ızgara` : `Map grid: ${mapSize}`}
            </span>
          </div>

          <div className="setting">
            <span className="setting__label">{tr ? 'Hamle süresi' : 'Turn timer'}</span>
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
                  {v === 0 ? (tr ? 'Sınırsız' : 'None') : tr ? `${v} sn` : `${v}s`}
                </button>
              ))}
            </div>
          </div>

          <ul className="mini-rules muted small">
            {tr ? (
              <>
                <li>
                  🌱 <b>Mazlum Bonusu:</b> Kendinden büyük bir rakibe saldırırken kazanma şansın +%12&apos;ye kadar
                  artar.
                </li>
                <li>
                  🔥 <b>Galibiyet Serisi (Streak):</b> Üst üste kazandığın her savaş şansını +%4 artırır (tavan %70) ve
                  ekstra enerji verir.
                </li>
                <li>
                  ⚡ <b>Özel Güçler:</b> Biriken enerjiyle Keskin Göz (+%15 şans), Demir Kalkan, Çift Taarruz veya
                  Sabotaj kullanabilirsin.
                </li>
                <li>
                  🔥 <b>Son Şans:</b> {COMEBACK_THRESHOLD} kareden azı kalan oyuncu 10 kare isteyebilir.
                </li>
              </>
            ) : (
              <>
                <li>
                  🌱 <b>Underdog Bonus:</b> Attacking a larger opponent boosts your win odds by up to +12%.
                </li>
                <li>
                  🔥 <b>Win Streak:</b> Each consecutive win adds +4% odds (natural cap 70%) and grants bonus energy.
                </li>
                <li>
                  ⚡ <b>Special Powers:</b> Spend energy on Keen Eye (+15% odds), Iron Shield, Double Strike, or
                  Sabotage.
                </li>
                <li>
                  🔥 <b>Last Stand:</b> Players with fewer than {COMEBACK_THRESHOLD} cells can still claim up to 10
                  cells.
                </li>
              </>
            )}
          </ul>
        </section>
      </div>

      <footer className="lobby__actions">
        {isHost ? (
          <>
            <button className="btn btn--primary btn--lg" disabled={!!startBlocker || starting} onClick={onStart}>
              {starting ? (tr ? 'Başlatılıyor…' : 'Starting…') : tr ? 'Oyunu başlat' : 'Start match'}
            </button>
            {startBlocker && <span className="muted small">{startBlocker}</span>}
          </>
        ) : (
          <>
            <button
              className={`btn btn--lg ${me?.ready ? 'btn--success' : 'btn--primary'}`}
              onClick={() => setReady(!me?.ready)}
            >
              {me?.ready ? (tr ? '✓ Hazırım (geri al)' : '✓ Ready (cancel)') : tr ? 'Hazırım' : 'Ready'}
            </button>
            <span className="muted small">
              {tr ? 'Kurucu oyunu başlattığında harita açılacak.' : 'The map will open once the host starts the match.'}
            </span>
          </>
        )}
      </footer>
    </div>
  );
}
