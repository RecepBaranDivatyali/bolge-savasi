import { PLAYER_COLORS } from '@bolge/shared';

export function PlayerName({ seat, name }: { seat: number; name: string }) {
  return (
    <span className="pname" style={{ '--pc': PLAYER_COLORS[seat % PLAYER_COLORS.length] } as React.CSSProperties}>
      {name}
    </span>
  );
}

export function ColorDot({ seat, size = 12 }: { seat: number; size?: number }) {
  return (
    <span
      className="dot"
      style={{ background: PLAYER_COLORS[seat % PLAYER_COLORS.length], width: size, height: size }}
      aria-hidden
    />
  );
}
