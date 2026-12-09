const SOUND_KEY = 'bolge:muted';

let ctx: AudioContext | null = null;
let unlocked = false;

function createAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  return ctx;
}

/** iOS Safari ve iOS WKWebView'da ses motorunu ilk kullanıcı dokunuşunda uyandırır. */
function unlockAudioOnGesture() {
  if (unlocked || isSoundMuted()) return;
  const c = createAudioCtx();
  if (!c) return;
  if (c.state === 'suspended') {
    c.resume().catch(() => {});
  }
  try {
    const buf = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(c.destination);
    src.start(0);
    unlocked = true;
  } catch {
    /* ignore */
  }
}

if (typeof window !== 'undefined') {
  const opts = { passive: true } as const;
  const onFirstGesture = () => {
    unlockAudioOnGesture();
    if (unlocked) {
      window.removeEventListener('touchstart', onFirstGesture);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    }
  };
  window.addEventListener('touchstart', onFirstGesture, opts);
  window.addEventListener('pointerdown', onFirstGesture, opts);
  window.addEventListener('keydown', onFirstGesture, opts);
}

function getCtx(): AudioContext | null {
  if (isSoundMuted()) return null;
  const c = createAudioCtx();
  if (!c) return null;
  if (c.state === 'suspended') {
    c.resume().catch(() => {});
  }
  return c;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(SOUND_KEY, '1');
    else localStorage.removeItem(SOUND_KEY);
  } catch {
    /* ignore */
  }
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainVal = 0.12,
  delay = 0,
  endFreq?: number,
) {
  const c = getCtx();
  if (!c) return;
  const start = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(gainVal, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function haptic(pattern: number | number[]) {
  if (typeof navigator === 'undefined' || isSoundMuted()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}

/** Kare seçimi / buton tıklaması */
export function playClick() {
  tone(520, 0.06, 'triangle', 0.08, 0, 680);
}

/** Sıra oyuncuya geldiğinde */
export function playTurnStart() {
  tone(440, 0.11, 'sine', 0.1, 0);
  tone(660, 0.16, 'sine', 0.11, 0.09);
  haptic(18);
}

/** Özel güç kullanıldığında */
export function playPowerSound() {
  tone(330, 0.12, 'triangle', 0.12, 0, 520);
  tone(520, 0.14, 'triangle', 0.13, 0.09, 780);
  tone(780, 0.22, 'sine', 0.14, 0.18, 1040);
  haptic([15, 30, 20]);
}

/** Sabotaj patlaması */
export function playSabotageSound() {
  tone(220, 0.16, 'sawtooth', 0.12, 0, 95);
  tone(150, 0.24, 'square', 0.09, 0.07, 62);
  haptic([25, 25, 40]);
}

/** Demir Kalkan kırıldığında */
export function playShieldBreak() {
  tone(920, 0.09, 'triangle', 0.11, 0, 420);
  tone(640, 0.16, 'sawtooth', 0.08, 0.06, 210);
  haptic([20, 20, 25]);
}

/** Yazı-tura havaya atıldığında */
export function playCoinSpin() {
  for (let i = 0; i < 6; i++) {
    tone(900 + i * 95, 0.055, 'sine', 0.07, i * 0.14);
  }
  haptic(14);
}

/** Saldırı kazanıldığında (streak varsa daha coşkulu) */
export function playAttackWin(streak = 1) {
  const boost = Math.min(3, Math.max(0, streak - 1)) * 60;
  tone(523.25 + boost, 0.12, 'triangle', 0.13, 0);
  tone(659.25 + boost, 0.14, 'triangle', 0.14, 0.1);
  tone(783.99 + boost, 0.26, 'triangle', 0.16, 0.2);
  haptic([18, 24, 30]);
}

/** Saldırı kaybedildiğinde */
export function playAttackLose() {
  tone(340, 0.16, 'sawtooth', 0.09, 0, 280);
  tone(250, 0.28, 'sawtooth', 0.1, 0.14, 170);
  haptic([35, 30, 35]);
}

/** Oyun bittiğinde zafer melodisi */
export function playVictory() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.14, i * 0.12));
  haptic([25, 40, 25, 40, 60]);
}
