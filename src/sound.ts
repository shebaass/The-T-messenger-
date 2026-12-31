// Lightweight Web Audio API sound effects (zero external MP3 dependencies)

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtxCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    audioCtx = new AudioCtxCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  delay = 0,
  volume = 0.08,
  type: OscillatorType = 'sine'
) {
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playMessageSound() {
  // Warm classic IM two-note chime
  playTone(659.25, 0.14, 0, 0.06, 'triangle');
  playTone(880, 0.22, 0.09, 0.055, 'sine');
}

export function playBuzzSound() {
  // Classic vibrating messenger buzz alert
  playTone(210, 0.07, 0, 0.07, 'sawtooth');
  playTone(260, 0.07, 0.08, 0.07, 'sawtooth');
  playTone(210, 0.07, 0.16, 0.07, 'sawtooth');
  playTone(320, 0.12, 0.24, 0.06, 'triangle');
}

export function playVoiceJoinSound() {
  playTone(523.25, 0.12, 0, 0.06, 'sine');
  playTone(659.25, 0.12, 0.08, 0.06, 'sine');
  playTone(783.99, 0.2, 0.16, 0.05, 'sine');
}

export function playVoiceLeaveSound() {
  playTone(587.33, 0.12, 0, 0.05, 'sine');
  playTone(392.0, 0.2, 0.09, 0.05, 'sine');
}
