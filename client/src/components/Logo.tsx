/** Territory War logosu: iki gücün paylaştığı 3×3 harita, ortadaki kare çekişmeli. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="logo__mark" width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="Territory War">
      <rect x="0" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d" />
      <rect x="12.75" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d" />
      <rect x="25.5" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d" opacity=".4" />
      <rect x="0" y="12.75" width="10.5" height="10.5" rx="2.2" fill="#f2b33d" />
      <g className="logo__contested">
        <path d="M15 12.75h8.25L12.75 23.25V15a2.25 2.25 0 0 1 2.25-2.25z" fill="#f2b33d" />
        <path d="M23.25 12.75V21a2.25 2.25 0 0 1-2.25 2.25h-8.25z" fill="#4c8dff" />
      </g>
      <rect x="25.5" y="12.75" width="10.5" height="10.5" rx="2.2" fill="#4c8dff" />
      <rect x="0" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff" opacity=".4" />
      <rect x="12.75" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff" />
      <rect x="25.5" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff" />
    </svg>
  );
}

export function Logo({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return (
    <span className={`logo logo--${size}`} lang="en">
      <LogoMark size={size === 'lg' ? 76 : 26} />
      <span className="logo__word">
        Territory <b>War</b>
      </span>
    </span>
  );
}
