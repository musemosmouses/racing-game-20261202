// Synth audio: engine hum that follows speed, skid noise, boost sweeps,
// countdown beeps and a finish fanfare — all WebAudio, no assets.

export function createAudio() {
  const audio = {
    ctx: null, master: null, muted: false,
    engineOsc: null, engineOsc2: null, engineGain: null, engineFilter: null,
    skidSrc: null, skidGain: null, musicTimer: null, musicStep: 0,
    ready: false,
  };
  return audio;
}

export function ensureAudio(audio) {
  if (audio.ready) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.ctx.destination);

    // Engine: two detuned saws through a low-pass.
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 55;
    audio.engineOsc2 = audio.ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineOsc2.frequency.value = 28;
    audio.engineFilter = audio.ctx.createBiquadFilter();
    audio.engineFilter.type = 'lowpass';
    audio.engineFilter.frequency.value = 420;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(audio.engineFilter);
    audio.engineOsc2.connect(audio.engineFilter);
    audio.engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    audio.engineOsc2.start();

    // Skid: looped filtered noise.
    const len = audio.ctx.sampleRate * 0.5;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    audio.skidSrc = audio.ctx.createBufferSource();
    audio.skidSrc.buffer = buf;
    audio.skidSrc.loop = true;
    const bp = audio.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
    audio.skidGain = audio.ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidSrc.connect(bp); bp.connect(audio.skidGain); audio.skidGain.connect(audio.master);
    audio.skidSrc.start();

    audio.ready = true;
  } catch (e) { /* audio unavailable — the game stays silent */ }
}

export function resumeAudio(audio) {
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}

// Called every frame while racing: engine pitch + skid volume.
export function updateEngine(audio, speedNorm, drifting, racing) {
  if (!audio.ready) return;
  const t = audio.ctx.currentTime;
  const f = 52 + speedNorm * 190 + (drifting ? 26 : 0);
  audio.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
  audio.engineOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  audio.engineFilter.frequency.setTargetAtTime(320 + speedNorm * 1400, t, 0.08);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedNorm * 0.075 : 0.0, t, 0.1);
  audio.skidGain.gain.setTargetAtTime(drifting && racing ? 0.10 : 0.0, t, 0.05);
}

function beep(audio, freq, dur, type, vol, when = 0) {
  if (!audio.ready || audio.muted) return;
  const t = audio.ctx.currentTime + when;
  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  o.type = type || 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.16, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(audio.master);
  o.start(t); o.stop(t + dur + 0.02);
}

export function playCountBeep(audio, step) {
  // step 0..2 = red lights, 3 = GO (higher, longer).
  if (step >= 3) { beep(audio, 880, 0.5, 'square', 0.2); beep(audio, 1320, 0.4, 'sine', 0.12, 0.02); }
  else beep(audio, 440, 0.18, 'square', 0.18);
}

export function playBoost(audio) {
  if (!audio.ready || audio.muted) return;
  const t = audio.ctx.currentTime;
  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(880, t + 0.35);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g); g.connect(audio.master);
  o.start(t); o.stop(t + 0.42);
}

export function playBump(audio) {
  beep(audio, 90, 0.16, 'triangle', 0.3);
  beep(audio, 65, 0.2, 'sine', 0.25, 0.01);
}

export function playLap(audio) {
  beep(audio, 660, 0.12, 'sine', 0.18);
  beep(audio, 990, 0.2, 'sine', 0.18, 0.1);
}

export function playFinish(audio, won) {
  const notes = won ? [523, 659, 784, 1047] : [392, 523, 659, 784];
  notes.forEach((f, i) => beep(audio, f, 0.28, 'triangle', 0.2, i * 0.14));
  if (won) beep(audio, 1319, 0.5, 'sine', 0.14, 0.6);
}

// Tiny menu bassline loop (scheduled per step while on the menu).
const BASS = [55, 0, 55, 0, 65.4, 0, 49, 0, 55, 0, 55, 0, 82.4, 0, 73.4, 0];
export function startMusic(audio) {
  if (!audio.ready || audio.musicTimer) return;
  audio.musicStep = 0;
  audio.musicTimer = setInterval(() => {
    if (audio.muted || !audio.ctx) return;
    const f = BASS[audio.musicStep % BASS.length];
    audio.musicStep++;
    if (f) beep(audio, f, 0.22, 'triangle', 0.10);
    if (audio.musicStep % 4 === 2) beep(audio, 220, 0.05, 'square', 0.03);
  }, 170);
}

export function stopMusic(audio) {
  if (audio.musicTimer) { clearInterval(audio.musicTimer); audio.musicTimer = null; }
}
