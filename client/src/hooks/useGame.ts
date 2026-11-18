import { useEffect, useMemo, useState } from 'react';
import { countAll, type PlayerView } from '@bolge/shared';
import { useStore } from '../store';

/** Odadaki kendi oyuncu kaydım. */
export function useMe(): PlayerView | undefined {
  const room = useStore((s) => s.room);
  const session = useStore((s) => s.session);
  return room?.players.find((p) => p.id === session?.playerId);
}

/**
 * Tek cihazda çoklu oyuncu desteği.
 * mine:   bu cihazdan yönetilen oyuncular (ben + eklediğim yerel oyuncular)
 * acting: sıra bu cihazdaki bir oyuncudaysa o oyuncu, değilse ben
 */
export function useSeatControl(): { me: PlayerView | undefined; mine: PlayerView[]; acting: PlayerView | undefined } {
  const room = useStore((s) => s.room);
  const session = useStore((s) => s.session);
  return useMemo(() => {
    const players = room?.players ?? [];
    const me = players.find((p) => p.id === session?.playerId);
    const mine = me ? players.filter((p) => p.id === me.id || p.controllerId === me.id) : [];
    const turn = room?.phase === 'playing' ? mine.find((p) => p.seat === room.game?.turnSeat) : undefined;
    return { me, mine, acting: turn ?? me };
  }, [room, session]);
}

/** Koltuk → oyuncu eşlemesi */
export function usePlayersBySeat(): Map<number, PlayerView> {
  const players = useStore((s) => s.room?.players);
  return useMemo(() => new Map((players ?? []).map((p) => [p.seat, p])), [players]);
}

/** Koltuk → kare sayısı */
export function useCounts(): Map<number, number> {
  const owners = useStore((s) => s.room?.game?.owners);
  return useMemo(() => (owners ? countAll(owners) : new Map<number, number>()), [owners]);
}

/** Sunucu saatine göre kalan süre (saniye, ondalıklı). endsAt null ise null. */
export function useCountdown(endsAt: number | null | undefined): number | null {
  const offset = useStore((s) => s.clockOffset);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, [endsAt]);
  if (!endsAt) return null;
  return Math.max(0, (endsAt - (now + offset)) / 1000);
}
