// Sound. The engine, scrapes, thuds, beeps and Mikey's pizza pop are synthesised. The other effects
// are clips in public/audio, and so is the one music loop (dungeon.m4a, Action Dungeon's theme,
// on every level). Every clip is optional: until it has loaded, or if it never does, a synthesised
// sound plays instead. Starts on the first user gesture (autoplay rules).
const CLIPS = ['crash', 'boom', 'pickup', 'power', 'win', 'lose', 'sai', 'sai2', 'sai3', 'sai4', 'hover', 'cowabunga', 'zap', 'slash', 'saw', 'shield', 'nitro', 'harpoon'];
// gain: set from the track's measured RMS (-16.2 dB). tail: the ring-out cut off before looping.
const MUSIC = {
  dungeon: { gain: 0.23, tail: 3.0 },    // Action Dungeon (ShellSiege) theme
};
const SAI = [['sai', 6], ['sai2', 4.5], ['sai3', 1.3], ['sai4', 0.55]];
const DUCK = 0.33;                       // end screens: music at a third
export class Audio {
  constructor() {
    this.ctx = null; this.musicOn = true; this.sfxOn = true;
    this.buf = {}; this.track = null; this.want = null; this.musicSrc = null;
    try {
      const old = localStorage.getItem('wr_muted') === '1';      // the old single mute button
      this.musicOn = (localStorage.getItem('wr_music') ?? (old ? '0' : '1')) === '1';
      this.sfxOn = (localStorage.getItem('wr_sfx') ?? (old ? '0' : '1')) === '1';
    } catch (e) { /* storage blocked */ }
    const unlock = () => this.start();
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, unlock, { once: true }));
  }
  start() {
    if (this.ctx) { if (!this.paused) this.ctx.resume(); return; }   // a tap while paused (a settings switch) must not restart the sound
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.7; this.master.connect(c.destination);
    // two buses under the master, one per settings switch
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 1 : 0; this.sfx.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicOn ? 1 : 0; this.musicBus.connect(this.master);
    this.musicGain = c.createGain(); this.musicGain.gain.value = MUSIC.dungeon.gain; this.musicGain.connect(this.musicBus);
    CLIPS.forEach((n) => this._load(`/audio/${n}.mp3`).then((b) => { if (b) this.buf[n] = b; }));
    if (this.want) this.music(this.want);
    // noise buffer shared by every crunch
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    // Engine: a low idle that barely changes pitch. Speed opens the filter and quickens the chug
    // instead. (Two saws whose pitch followed speed sounded like a siren.)
    this.eng = c.createGain(); this.eng.gain.value = 0;
    this.engLp = c.createBiquadFilter(); this.engLp.type = 'lowpass'; this.engLp.frequency.value = 160; this.engLp.Q.value = 0.7;
    this.engO = [c.createOscillator(), c.createOscillator()];
    this.engO[0].type = 'sawtooth'; this.engO[0].frequency.value = 44;
    this.engO[1].type = 'square'; this.engO[1].frequency.value = 22;
    const mix = [0.6, 0.35];
    this.engO.forEach((o, i) => { const g = c.createGain(); g.gain.value = mix[i]; o.connect(g); g.connect(this.engLp); o.start(); });
    const rum = c.createBufferSource(); rum.buffer = nb; rum.loop = true;                // road rumble
    const rumLp = c.createBiquadFilter(); rumLp.type = 'lowpass'; rumLp.frequency.value = 110;
    this.rumG = c.createGain(); this.rumG.gain.value = 0.5;
    rum.connect(rumLp); rumLp.connect(this.rumG); this.rumG.connect(this.engLp); rum.start();
    this.chug = c.createGain(); this.chug.gain.value = 0.75;                             // cylinders
    this.lfo = c.createOscillator(); this.lfo.type = 'sine'; this.lfo.frequency.value = 9;
    const lfoG = c.createGain(); lfoG.gain.value = 0.25; this.lfo.connect(lfoG); lfoG.connect(this.chug.gain); this.lfo.start();
    this.engLp.connect(this.chug); this.chug.connect(this.eng); this.eng.connect(this.sfx);
  }
  async _load(url) {
    try { return await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch (e) { return null; }
  }
  // a fresh source per play, so the same clip can overlap itself; false when the clip isn't loaded
  _clip(name, gain = 1, rate = 1) {
    const b = this.buf[name]; if (!b) return false;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(this.sfx); s.start();
    return true;
  }
  // Looping music. Only one decoded track is held at a time (the 120 s one is about 46 MB of samples).
  async music(name) {
    this.want = name;
    if (!this.ctx || this.track === name) return;
    this.track = name;
    const b = await this._load(`/audio/${name}.m4a`);
    if (this.track !== name) return;              // another track was asked for meanwhile
    if (this.musicSrc) { try { this.musicSrc.stop(); } catch (e) { /* not started */ } this.musicSrc = null; }
    if (!b) { this.track = null; return; }
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = Math.max(1, b.duration - MUSIC[name].tail);
    s.connect(this.musicGain); s.start(); this.musicSrc = s;
    this.duck(this.ducked);
  }
  duck(on) {
    this.ducked = !!on;
    const g = (MUSIC[this.track] || MUSIC.dungeon).gain;
    if (this.ctx) this.musicGain.gain.setTargetAtTime(on ? g * DUCK : g, this.ctx.currentTime, 0.3);
  }
  setMusic(on) {
    this.musicOn = on;
    try { localStorage.setItem('wr_music', on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.musicBus) this.musicBus.gain.value = on ? 1 : 0;
  }
  setSfx(on) {
    this.sfxOn = on;
    try { localStorage.setItem('wr_sfx', on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.sfx) this.sfx.gain.value = on ? 1 : 0;
  }
  setPaused(p) { this.paused = p; if (this.ctx) (p ? this.ctx.suspend() : this.ctx.resume()); }
  engine(speed, on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = Math.min(1, Math.max(0, (speed - 15) / 35));
    this.engO[0].frequency.setTargetAtTime(42 + k * 10, t, 0.25);
    this.engO[1].frequency.setTargetAtTime(21 + k * 5, t, 0.25);
    this.engLp.frequency.setTargetAtTime(150 + k * 260, t, 0.2);
    this.lfo.frequency.setTargetAtTime(8 + k * 9, t, 0.25);
    this.eng.gain.setTargetAtTime(on ? 0.16 + k * 0.08 : 0, t, 0.2);
  }
  _noise(dur, f0, f1, gain, q = 1, type = 'lowpass') {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.6 + Math.random() * 0.5;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  _tone(f0, f1, dur, gain, type = 'sine', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  crunch(power = 1) {
    if (!this.ctx) return;
    // hits arrive in bursts (a pizza volley, a grind): at most one bump every 90 ms
    const now = this.ctx.currentTime; if (now - (this.lastCrash || 0) < 0.09) return; this.lastCrash = now;
    if (this._clip('crash', 0.6 * Math.min(1.2, Math.max(0.4, power)), 0.9 + Math.random() * 0.25)) return;
    this._noise(0.22, 2400, 300, 0.35 * Math.min(1.5, power), 2, 'bandpass');
    this._tone(110, 45, 0.18, 0.4 * Math.min(1.5, power), 'triangle');
  }
  scrape() { if (this.ctx) this._noise(0.12, 3800, 2600, 0.06, 6, 'bandpass'); }
  thud() { if (!this.ctx) return; this._tone(80, 35, 0.25, 0.5, 'sine'); this._noise(0.15, 800, 200, 0.2); }
  boom() {
    if (!this.ctx) return;
    if (this._clip('boom', 0.55, 0.92 + Math.random() * 0.16)) return;
    this._noise(1.1, 1800, 60, 0.7); this._tone(70, 25, 0.8, 0.8, 'sine');
    this._noise(0.4, 5000, 900, 0.18, 1, 'highpass');
  }
  pickup() { if (!this.ctx || this._clip('pickup', 0.6)) return; [660, 880, 1320].forEach((f, i) => this._tone(f, f * 1.01, 0.18, 0.18, 'square', i * 0.07)); }
  raph() {
    if (!this.ctx || this._clip('power', 0.8)) return;
    this._noise(0.5, 400, 6000, 0.25, 1.5, 'bandpass');
    this._tone(220, 880, 0.45, 0.2, 'sawtooth');
  }
  beep(hi) { if (this.ctx) this._tone(hi ? 1040 : 520, hi ? 1040 : 520, hi ? 0.4 : 0.15, 0.2, 'square'); }
  // The turtles' abilities, one clip each. Gains level them from measured loudness (the sai clip
  // came out 20 dB quieter than the rest). Until a clip has loaded, the scrape stands in.
  _ability(name, gain, vary = 0.12) { if (this.ctx && !this._clip(name, gain, 1 - vary / 2 + Math.random() * vary)) this.scrape(); }
  // Raph: each sai thrown picks one of four throw clips. Gains level them (they came out between
  // -35 and -13 dB), so the variety is in the sound, not the volume.
  sai() { const [n, g] = SAI[Math.floor(Math.random() * SAI.length)]; this._ability(n, g, 0.2); }
  cowabunga() { if (this.ctx && !this._clip('cowabunga', 0.9)) this.raph(); }   // Leo's call as he leaps
  // Donnie: a hum for as long as any car hangs in the air. One looping source, faded in and out.
  hover(on) {
    if (!this.ctx || !this.buf.hover) return;
    if (!this.hov) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.buf.hover; s.loop = true;
      this.hov = c.createGain(); this.hov.gain.value = 0; s.connect(this.hov); this.hov.connect(this.sfx); s.start();
    }
    if (on !== this.hovOn) { this.hovOn = on; this.hov.gain.setTargetAtTime(on ? 8 : 0, this.ctx.currentTime, on ? 0.08 : 0.15); }   // the clip is -41 dB
  }
  zap() { this._ability('zap', 0.9); }           // Donnie: each staff strike
  slash() { this._ability('slash', 1.4); }       // Leo: each katana cut
  saw() { this._ability('saw', 0.8, 0); }        // saw blades lock out
  shield() { this._ability('shield', 1); }       // riot shield bounces a shot back
  nitro() { this._ability('nitro', 0.7, 0); }    // nitro starts
  harpoon() { this._ability('harpoon', 0.7); }   // harpoon fires
  win() { if (this.ctx && !this._clip('win', 0.9)) this.beep(true); }
  over() { if (this.ctx && !this._clip('lose', 1)) [523, 659, 784, 1046].forEach((f, i) => this._tone(f, f, 0.25, 0.15, 'square', i * 0.12)); }
}
