import { useEffect, useState, type FormEvent } from 'react';
import { CODE_LENGTH, NAME_MAX_LENGTH } from '@bolge/shared';
import { LangToggle } from '../components/LangToggle';
import { Logo } from '../components/Logo';
import {
  getAppPlatform,
  getSavedServerUrl,
  isIosSafariBrowser,
  isNativeApp,
  resolveServerUrl,
  setSavedServerUrl,
} from '../socket';
import { useStore } from '../store';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function codeFromUrl(): string {
  return (new URLSearchParams(location.search).get('oda') ?? '').toUpperCase().slice(0, CODE_LENGTH);
}

export function Home() {
  const savedName = useStore((s) => s.savedName);
  const connected = useStore((s) => s.connected);
  const lang = useStore((s) => s.lang);
  const createRoom = useStore((s) => s.createRoom);
  const joinRoom = useStore((s) => s.joinRoom);
  const toast = useStore((s) => s.toast);
  const tr = lang === 'tr';

  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(codeFromUrl);
  const [busy, setBusy] = useState(false);
  const [invited, setInvited] = useState(() => codeFromUrl().length === CODE_LENGTH);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(() => isIosSafariBrowser());
  const [serverInput, setServerInput] = useState(() => getSavedServerUrl() || resolveServerUrl() || '');
  const [showServerConfig, setShowServerConfig] = useState(false);
  const platform = getAppPlatform();

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const onInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const requireName = () => {
    if (!name.trim()) {
      toast(tr ? 'Önce bir isim gir.' : 'Please enter a name first.');
      document.getElementById('name')?.focus();
      return false;
    }
    return true;
  };

  const onCreate = async () => {
    if (!requireName()) return;
    setBusy(true);
    await createRoom(name.trim());
    setBusy(false);
  };

  const onJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireName()) return;
    if (code.length !== CODE_LENGTH) {
      return toast(
        tr ? `Davet kodu ${CODE_LENGTH} karakter olmalı.` : `Invite code must be ${CODE_LENGTH} characters.`,
      );
    }
    setBusy(true);
    await joinRoom(code, name.trim());
    setBusy(false);
  };

  const onSaveServer = (e: FormEvent) => {
    e.preventDefault();
    setSavedServerUrl(serverInput);
  };

  return (
    <div className="home">
      <div className="home__lang">
        <LangToggle />
      </div>
      <div className="home__hero">
        <h1>
          <Logo size="lg" />
        </h1>
        <p className="home__tagline">
          {tr
            ? 'Sınırını genişlet. Yazı-turaya güven. Haritayı ele geçir.'
            : 'Expand your borders. Trust the coin flip. Conquer the map.'}
        </p>
        <ul className="home__facts" aria-label={tr ? 'Oyun özeti' : 'Game highlights'}>
          <li>{tr ? '2–8 oyuncu + Botlar' : '2–8 Players + Bots'}</li>
          <li>{tr ? '5 Harita · Özel Güçler & Seri' : '5 Maps · Powers & Streaks'}</li>
          <li>Web · Android · iOS</li>
        </ul>
        {installPrompt && (
          <button className="btn btn--sm" onClick={onInstallApp} style={{ marginTop: 6 }}>
            {tr ? '📲 Uygulamayı Cihaza Yükle' : '📲 Install App'}
          </button>
        )}
        {showIosHint && (
          <div className="ios-hint small">
            <span>
              {tr ? (
                <>
                  🍏 iPhone/iPad&apos;e yüklemek için Safari&apos;de <b>Paylaş (↑)</b> → <b>Ana Ekrana Ekle</b>&apos;ye
                  dokun.
                </>
              ) : (
                <>
                  🍏 To install on iPhone/iPad, tap <b>Share (↑)</b> → <b>Add to Home Screen</b> in Safari.
                </>
              )}
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setShowIosHint(false)}
              aria-label={tr ? 'Kapat' : 'Close'}
            >
              ✕
            </button>
          </div>
        )}
      </div>

      <div className="card home__card">
        <label className="field">
          <span>{tr ? 'Oyuncu adın' : 'Your player name'}</span>
          <input
            id="name"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            placeholder={tr ? 'ör. Ahmet' : 'e.g. Alex'}
            autoComplete="nickname"
            autoFocus={!savedName && !isNativeApp()}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        {!invited && (
          <>
            <button className="btn btn--primary btn--lg" disabled={busy} onClick={onCreate}>
              {tr ? 'Yeni oda kur' : 'Create new room'}
            </button>
            <div className="divider">
              <span>{tr ? 'ya da davet koduyla katıl' : 'or join with an invite code'}</span>
            </div>
          </>
        )}

        <form className="join-row" onSubmit={onJoin}>
          <input
            className="code-input"
            value={code}
            placeholder={tr ? 'KOD' : 'CODE'}
            maxLength={CODE_LENGTH}
            autoCapitalize="characters"
            spellCheck={false}
            aria-label={tr ? 'Davet kodu' : 'Invite code'}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <button className={`btn ${invited ? 'btn--primary' : ''}`} disabled={busy} type="submit">
            {tr ? 'Katıl' : 'Join'}
          </button>
        </form>

        {invited && (
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => (history.replaceState(null, '', location.pathname), setCode(''), setInvited(false))}
          >
            {tr ? 'Davet yerine yeni oda kur' : 'Create a new room instead'}
          </button>
        )}

        {(isNativeApp() || !connected || showServerConfig || getSavedServerUrl()) && (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, marginTop: 4 }}>
            {!showServerConfig ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ width: '100%' }}
                onClick={() => setShowServerConfig(true)}
              >
                {tr
                  ? `🌐 Sunucu Adresi Ayarla (${connected ? 'Bağlı' : 'Bağlantı Yok'})`
                  : `🌐 Server URL Settings (${connected ? 'Connected' : 'Offline'})`}
              </button>
            ) : (
              <form className="field" onSubmit={onSaveServer}>
                <span>
                  {tr ? '🌐 Oyun Sunucusu Adresi' : '🌐 Game Server URL'} (
                  {platform === 'ios' ? 'iOS' : platform === 'android' ? 'Android' : 'Web'})
                </span>
                <div className="join-row">
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={serverInput}
                    placeholder="https://territory-war-idc5.onrender.com"
                    onChange={(e) => setServerInput(e.target.value)}
                  />
                  <button className="btn btn--sm" type="submit">
                    {tr ? 'Kaydet' : 'Save'}
                  </button>
                </div>
                <small className="muted">
                  {tr ? (
                    <>
                      Bulut sunucu adresini (<code>https://…</code>) veya aynı Wi-Fi&apos;daki bilgisayarın IP adresini (
                      <code>http://192.168.1.15:3001</code>) gir.
                    </>
                  ) : (
                    <>
                      Enter the cloud server URL (<code>https://…</code>) or a local Wi-Fi server address (
                      <code>http://192.168.1.15:3001</code>).
                    </>
                  )}
                </small>
              </form>
            )}
          </div>
        )}
      </div>

      <details className="card rules">
        <summary>{tr ? 'Nasıl oynanır?' : 'How to play?'}</summary>
        {tr ? (
          <ol>
            <li>
              Herkes haritada eşit sayıda kareyle, tek parça bir bölgeyle başlar (Klasik, Göller, Köprüler, Takımadalar
              veya Kale Surları).
            </li>
            <li>
              Sıran geldiğinde <b>sınır komşun</b> olan bir rakip seç ve ondan kaç kare istediğini belirle (ya da
              kareleri haritadan seç).
            </li>
            <li>
              <b>Dinamik Şans &amp; Seri:</b> Kendinden büyük bir rakibe saldırırken <b>🌱 Küçüklük Bonusu</b> (+%12&apos;ye
              kadar), üst üste savaş (saldırı veya savunma!) kazandıkça <b>🔥 Seri Bonusu</b> (galibiyet başına +%4)
              alırsın.
            </li>
            <li>
              <b>⚡ Özel Güçler:</b> Savaşlardan biriken enerjiyle <b>🎯 Keskin Göz (+%15 şans)</b>,{' '}
              <b>🛡️ Demir Kalkan</b>, <b>⚡ Çift Taarruz</b> veya <b>💣 Sabotaj</b> kullanabilirsin.
            </li>
            <li>Bölgeler daima <b>tek parça</b> kalır. Karesi kalmayan elenir, haritada son kalan kazanır!</li>
          </ol>
        ) : (
          <ol>
            <li>
              Everyone starts with equal cells in one contiguous territory across 5 map modes (Classic, Lakes, Bridges,
              Archipelago, or Citadel).
            </li>
            <li>
              On your turn, pick a <b>bordering opponent</b> and choose how many cells to claim (or pick specific cells
              directly on the map).
            </li>
            <li>
              <b>Dynamic Odds &amp; Streaks:</b> Attacking a larger rival grants an <b>🌱 Underdog Bonus</b> (up to
              +12%), and consecutive wins (attack or defense!) build a <b>🔥 Win Streak</b> (+4% per win).
            </li>
            <li>
              <b>⚡ Special Powers:</b> Spend battle energy on <b>🎯 Keen Eye (+15% odds)</b>, <b>🛡️ Iron Shield</b>,{' '}
              <b>⚡ Double Strike</b>, or <b>💣 Sabotage</b>.
            </li>
            <li>Territories always stay <b>contiguous</b>. Lose all cells and you&apos;re out — last player standing wins!</li>
          </ol>
        )}
      </details>
    </div>
  );
}
