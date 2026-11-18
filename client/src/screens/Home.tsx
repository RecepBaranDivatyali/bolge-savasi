import { useEffect, useState, type FormEvent } from 'react';
import { CODE_LENGTH, NAME_MAX_LENGTH } from '@bolge/shared';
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
  const createRoom = useStore((s) => s.createRoom);
  const joinRoom = useStore((s) => s.joinRoom);
  const toast = useStore((s) => s.toast);

  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(codeFromUrl);
  const [busy, setBusy] = useState(false);
  const [invited, setInvited] = useState(() => codeFromUrl().length === CODE_LENGTH);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(() => isIosSafariBrowser());
  const [serverInput, setServerInput] = useState(() => getSavedServerUrl() || resolveServerUrl() || '');
  const [showServerConfig, setShowServerConfig] = useState(() => isNativeApp() && !getSavedServerUrl());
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
      toast('Önce bir isim gir.');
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
    if (code.length !== CODE_LENGTH) return toast(`Davet kodu ${CODE_LENGTH} karakter olmalı.`);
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
      <div className="home__hero">
        <h1>
          <Logo size="lg" />
        </h1>
        <p className="home__tagline">Sınırını genişlet. Yazı-turaya güven. Haritayı ele geçir.</p>
        <ul className="home__facts" aria-label="Oyun özeti">
          <li>2–8 oyuncu + Botlar</li>
          <li>Özel güçler &amp; Seri sistemi</li>
          <li>Web · Android · iOS</li>
        </ul>
        {installPrompt && (
          <button className="btn btn--sm" onClick={onInstallApp} style={{ marginTop: 6 }}>
            📲 Uygulamayı Cihaza Yükle
          </button>
        )}
        {showIosHint && (
          <div className="ios-hint small">
            <span>
              🍏 iPhone/iPad&apos;e yüklemek için Safari&apos;de <b>Paylaş (↑)</b> → <b>Ana Ekrana Ekle</b>&apos;ye dokun.
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setShowIosHint(false)}
              aria-label="Kapat"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      <div className="card home__card">
        <label className="field">
          <span>Oyuncu adın</span>
          <input
            id="name"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            placeholder="ör. Ahmet"
            autoComplete="nickname"
            autoFocus={!savedName && !isNativeApp()}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        {!invited && (
          <>
            <button className="btn btn--primary btn--lg" disabled={busy} onClick={onCreate}>
              Yeni oda kur
            </button>
            <div className="divider">
              <span>ya da davet koduyla katıl</span>
            </div>
          </>
        )}

        <form className="join-row" onSubmit={onJoin}>
          <input
            className="code-input"
            value={code}
            placeholder="KOD"
            maxLength={CODE_LENGTH}
            autoCapitalize="characters"
            spellCheck={false}
            aria-label="Davet kodu"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <button className={`btn ${invited ? 'btn--primary' : ''}`} disabled={busy} type="submit">
            Katıl
          </button>
        </form>

        {invited && (
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => (history.replaceState(null, '', location.pathname), setCode(''), setInvited(false))}
          >
            Davet yerine yeni oda kur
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
                🌐 Sunucu Adresi Ayarla ({connected ? 'Bağlı' : 'Bağlantı Yok'})
              </button>
            ) : (
              <form className="field" onSubmit={onSaveServer}>
                <span>
                  🌐 Oyun Sunucusu Adresi ({platform === 'ios' ? 'iOS' : platform === 'android' ? 'Android' : 'Web'})
                </span>
                <div className="join-row">
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={serverInput}
                    placeholder="https://oyun.onrender.com veya http://192.168.1.15:3001"
                    onChange={(e) => setServerInput(e.target.value)}
                  />
                  <button className="btn btn--sm" type="submit">
                    Kaydet
                  </button>
                </div>
                <small className="muted">
                  Bulut sunucu adresini (<code>https://…</code>) veya aynı Wi-Fi&apos;daki bilgisayarın IP adresini (
                  <code>http://192.168.1.15:3001</code>) gir.
                </small>
              </form>
            )}
          </div>
        )}
      </div>

      <details className="card rules">
        <summary>Nasıl oynanır?</summary>
        <ol>
          <li>Herkes haritada eşit sayıda kareyle, tek parça bir bölgeyle başlar (Klasik, Göller veya Köprüler haritası).</li>
          <li>Sıran geldiğinde <b>sınır komşun</b> olan bir rakip seç ve ondan kaç kare istediğini belirle (ya da kareleri haritadan seç).</li>
          <li>
            <b>Dinamik Şans &amp; Seri:</b> Kendinden büyük bir rakibe saldırırken <b>🌱 Küçüklük Bonusu</b> (+%12&apos;ye kadar), üst üste savaş (saldırı veya savunma!) kazandıkça <b>🔥 Seri Bonusu</b> (galibiyet başına +%4) alırsın.
          </li>
          <li>
            <b>⚡ Özel Güçler:</b> Savaşlardan biriken enerjiyle <b>🎯 Keskin Göz (+%15 şans)</b>, <b>🛡️ Demir Kalkan</b>, <b>⚡ Çift Taarruz</b> veya <b>💣 Sabotaj</b> kullanabilirsin.
          </li>
          <li>Bölgeler daima <b>tek parça</b> kalır. Karesi kalmayan elenir, haritada son kalan kazanır!</li>
        </ol>
      </details>
    </div>
  );
}
