// Sound for Rooftop Run. The music is the Sewer Shred set (three Suno tracks, played in
// rotation); every SFX is synthesised in WebAudio -- the same recipes as Sewer Shred's
// audio.js (hit / smash / kick-reward / pizza ladder), trimmed to what this game needs.
const MUSIC_GAIN = [1, 1.30, 1.155];     // levels the three tracks (RMS-measured in Sewer Shred)
const MUSIC = ['/audio/rr_music.mp3', '/audio/rr_music2.mp3', '/audio/rr_music3.mp3'];

export class Audio {
  constructor() {
    this.ctx = null; this.muted = false; this.paused = false;
    const ld = (k, d) => { try { const v = window.localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } };
    this.musicOn = ld('tmnt:music', false);      // music is OFF by default, sound effects ON
    this.sfxOn = ld('tmnt:sfx', true);
    const unlock = () => {
      if (this.paused) return;
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    };
    for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.sfxOn ? 0.85 : 0; this.sfx.connect(this.master);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0; this.musicGain.connect(this.master);
    this.musicLP = ctx.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 20000;
    this.musicLP.connect(this.musicGain);
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.loadMusic();
  }

  async loadMusic() {
    this.musicBufs = [];
    for (let i = 0; i < MUSIC.length; i++) {
      try {
        const buf = await (await fetch(MUSIC[i])).arrayBuffer();
        this.musicBufs[i] = await this.ctx.decodeAudioData(buf);
        if (i === 0 && this.wantMusic) this.startMusic();
      } catch (e) { /* music is optional */ }
    }
  }
  isMusicOn() { return this.musicOn; }
  isSfxOn() { return this.sfxOn; }
  setMusicOn(on) {
    this.musicOn = !!on; try { window.localStorage.setItem('tmnt:music', on ? '1' : '0'); } catch (e) { /* ok */ }
    if (!this.ctx) return;
    if (on) { this.startMusic(); this.musicGain.gain.setTargetAtTime(0.36, this.ctx.currentTime, 0.3); } else this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }
  setSfxOn(on) {
    this.sfxOn = !!on; try { window.localStorage.setItem('tmnt:sfx', on ? '1' : '0'); } catch (e) { /* ok */ }
    if (this.sfx) this.sfx.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.02);
  }
  startMusic() {
    this.wantMusic = true;
    if (!this.musicOn) return;
    const bufs = (this.musicBufs || []).filter(Boolean);
    if (!this.ctx || !bufs.length || this.musicSrc) return;
    this.musicI = this.musicI || 0;
    const i = this.musicI % this.musicBufs.length;
    const s = this.ctx.createBufferSource(); s.buffer = this.musicBufs[i] || bufs[0];
    const g = this.ctx.createGain(); g.gain.value = MUSIC_GAIN[i] ?? 1;
    s.connect(g).connect(this.musicLP);
    s.onended = () => { if (this.musicSrc !== s) return; this.musicSrc = null; this.musicI = (i + 1) % this.musicBufs.length; this.startMusic(); };
    s.start(); this.musicSrc = s;
    this.musicGain.gain.setTargetAtTime(this.musicOn ? 0.36 : 0, this.ctx.currentTime, 0.4);
  }
  /** Music ducks a little for the countdown / game over (not stopped). */
  muffle(on, time = 0.05) { if (this.ctx) this.musicLP.frequency.setTargetAtTime(on ? 500 : 20000, this.ctx.currentTime, time); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03); }
  setPaused(p) { this.paused = p; if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); }

  _env(node, t, a, peak, d) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  tone(freq, { type = 'square', dur = 0.12, vol = 0.18, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = this.ctx.createGain(); this._env(g, t, 0.005, vol, dur);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  noiseHit({ dur = 0.25, vol = 0.4, freq = 1200, q = 0.7, type = 'bandpass', sweep = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = this.ctx.createGain(); this._env(g, t, 0.004, vol, dur);
    s.connect(f).connect(g).connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---- the game's sounds ----
  jump() { this.tone(300, { type: 'square', dur: 0.12, vol: 0.1, slide: 2.2 }); this.noiseHit({ dur: 0.1, vol: 0.12, freq: 1800, sweep: 2, q: 1 }); }
  doubleJump() { this.tone(480, { type: 'triangle', dur: 0.16, vol: 0.16, slide: 2.6 }); this.tone(960, { type: 'sine', dur: 0.2, vol: 0.08, slide: 1.5, delay: 0.05 }); this.noiseHit({ dur: 0.18, vol: 0.18, freq: 2600, sweep: 2.5, q: 1.2 }); }
  land(hard = 0) { this.tone(90, { type: 'sine', dur: 0.18, vol: 0.18 + 0.2 * hard, slide: 0.5 }); this.noiseHit({ dur: 0.1, vol: 0.12 + 0.14 * hard, freq: 420, q: 0.6 }); }
  pizza(combo) {
    const base = 523.25 * Math.pow(2, (Math.min(combo, 12) * 2) / 12);
    this.tone(base, { type: 'square', dur: 0.07, vol: 0.1 });
    this.tone(base * 1.5, { type: 'square', dur: 0.1, vol: 0.08, delay: 0.05 });
    this.tone(base * 2, { type: 'triangle', dur: 0.14, vol: 0.07, delay: 0.1 });
  }
  heart() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.2, vol: 0.15, delay: i * 0.07 })); this.noiseHit({ dur: 0.5, vol: 0.1, freq: 3000, sweep: 0.3, q: 3 }); }
  /** A sword slash that lands: whoosh, a fat smack, then a rising reward arpeggio that climbs with the combo. */
  slash(combo = 1) {
    this.noiseHit({ dur: 0.16, vol: 0.35, freq: 500, sweep: 6, q: 2 });
    this.tone(150, { type: 'sine', dur: 0.22, vol: 0.8, slide: 0.3, delay: 0.05 });
    this.noiseHit({ dur: 0.12, vol: 0.9, freq: 2600, q: 0.9, delay: 0.05 });
    this.noiseHit({ dur: 0.06, vol: 0.5, freq: 6500, q: 0.7, delay: 0.05 });
    const base = 523.25 * Math.pow(2, Math.min(7, Math.max(0, combo - 1)) * 2 / 12);
    [1, 1.26, 1.5, 2].forEach((m, k) => this.tone(base * m, { type: 'triangle', dur: 0.15, vol: 0.2, delay: 0.1 + k * 0.05 }));
    this.tone(base * 4, { type: 'sine', dur: 0.3, vol: 0.1, delay: 0.3 });
  }
  /** A crate breaking under him: crack + splinters + a body thud + a down-slide groan. */
  smash() {
    this.noiseHit({ dur: 0.2, vol: 0.9, freq: 2200, q: 1.2 });
    this.noiseHit({ dur: 0.4, vol: 0.6, freq: 700, q: 0.8, sweep: 0.3, delay: 0.02 });
    this.tone(70, { type: 'sine', dur: 0.4, vol: 0.8, slide: 0.5 });
    this.tone(190, { type: 'sawtooth', dur: 0.3, vol: 0.3, slide: 0.35, delay: 0.03 });
    for (let i = 0; i < 4; i++) this.noiseHit({ dur: 0.07, vol: 0.25, freq: 3000 + i * 600, q: 2, delay: 0.08 + i * 0.05 });   // splinters
  }
  /** Head into the underside of a plank deck: a wooden thunk, a crack and a few splinters. */
  bonk() {
    this.tone(120, { type: 'sine', dur: 0.2, vol: 0.6, slide: 0.5 });
    this.noiseHit({ dur: 0.12, vol: 0.55, freq: 1400, q: 1.1 });
    for (let i = 0; i < 3; i++) this.noiseHit({ dur: 0.06, vol: 0.2, freq: 3200 + i * 700, q: 2, delay: 0.05 + i * 0.05 });
  }
  hurt() { this.tone(260, { type: 'square', dur: 0.32, vol: 0.28, slide: 0.35, delay: 0.08 }); this.tone(190, { type: 'sawtooth', dur: 0.4, vol: 0.2, slide: 0.4, delay: 0.1 }); }
  fall() { this.tone(500, { type: 'sine', dur: 0.6, vol: 0.2, slide: 0.15 }); this.noiseHit({ dur: 0.5, vol: 0.2, freq: 1200, sweep: 0.15, q: 0.7 }); }
  beep(hi) { this.tone(hi ? 1046 : 523, { type: 'square', dur: hi ? 0.35 : 0.12, vol: 0.14 }); }
  over() { this.muffle(true, 0.3); [392, 330, 262, 196].forEach((f, i) => this.tone(f, { type: 'square', dur: 0.22, vol: 0.13, delay: i * 0.16 })); }
}
