// Sound, synthesised with WebAudio and nothing else: no audio files, no
// network. The engine is one oscillator whose pitch follows the player's
// speed; beeps, thuds and chimes are short envelopes on top of it.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
  }

  function resume() {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  /** Engine note follows the player's speed, 0..1; silent on the title screen. */
  function engine(speed01, racing) {
    if (!ctx || !engineOsc || !engineGain) return;
    const target = muted || !racing ? 0 : 0.035 + speed01 * 0.05;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    engineOsc.frequency.setTargetAtTime(52 + speed01 * 165, ctx.currentTime, 0.06);
  }

  function blip(freq, dur, type, vol) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type ?? 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol ?? 0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration; a failure never stops the race */ }
  }

  function countdownBeep(final) {
    blip(final ? 880 : 440, final ? 0.5 : 0.18, 'square', final ? 0.16 : 0.11);
  }

  function thud() {
    blip(90, 0.16, 'triangle', 0.2);
  }

  function lapChime() {
    blip(660, 0.12, 'sine', 0.14);
    setTimeout(() => blip(990, 0.2, 'sine', 0.14), 110);
  }

  function finishFanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => blip(freq, 0.28, 'sine', 0.15), i * 130));
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { resume, engine, countdownBeep, thud, lapChime, finishFanfare, toggleMute, isMuted: () => muted };
}
