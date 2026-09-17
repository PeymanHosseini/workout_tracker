/**
 * The "rest is over" signal: a short double beep plus a vibration where supported.
 *
 * Browsers (iOS Safari especially) only let a page make sound after a user gesture, so
 * `primeRestSound` is called from the tap that ticks a set; the countdown ending later can then
 * play through the already-unlocked context.
 */
let context: AudioContext | null = null;

export function primeRestSound() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    context ??= new Ctor();
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

export function playRestOver() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // Not supported (iOS): the sound and the on-screen state still signal it.
  }
  if (!context) return;
  const start = context.currentTime;
  [0, 0.22].forEach((offset) => {
    const osc = context!.createOscillator();
    const gain = context!.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.3, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
    osc.connect(gain).connect(context!.destination);
    osc.start(start + offset);
    osc.stop(start + offset + 0.2);
  });
}
