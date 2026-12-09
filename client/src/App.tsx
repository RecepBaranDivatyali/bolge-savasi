import { Toasts } from './components/Toasts';
import { Game } from './screens/Game';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { useStore } from './store';

export function App() {
  const room = useStore((s) => s.room);
  const session = useStore((s) => s.session);
  const restoring = useStore((s) => s.restoring);
  const connected = useStore((s) => s.connected);
  const lang = useStore((s) => s.lang);
  const tr = lang === 'tr';

  let screen;
  if (restoring || (session && !room && connected) || (room && !session)) {
    screen = (
      <div className="splash">
        <div className="spinner" />
        <p>{tr ? 'Odaya bağlanılıyor…' : 'Connecting to room…'}</p>
      </div>
    );
  } else if (!room || !session) {
    screen = <Home />;
  } else if (room.phase === 'lobby') {
    screen = <Lobby />;
  } else {
    screen = <Game />;
  }

  return (
    <>
      {!connected && (
        <div className="conn-banner">
          {tr ? 'Sunucu bağlantısı yok — yeniden bağlanılıyor…' : 'Disconnected from server — reconnecting…'}
        </div>
      )}
      {screen}
      <Toasts />
    </>
  );
}
